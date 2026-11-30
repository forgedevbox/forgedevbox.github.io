use base64::engine::general_purpose::{URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;
use devforge_common::ToolError;
use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct JwtSecurityNotice {
    pub level: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct JwtDecodedOutput {
    pub header_json: String,
    pub payload_json: String,
    pub header: Value,
    pub payload: Value,
    pub signing_input: String,
    pub signature_b64url: String,
    pub algorithm: String,
    pub token_type: Option<String>,
    pub key_id: Option<String>,
    pub exp: Option<i64>,
    pub iat: Option<i64>,
    pub nbf: Option<i64>,
    pub notices: Vec<JwtSecurityNotice>,
}

fn decode_b64url_json(segment: &str, part_name: &str) -> Result<Value, ToolError> {
    let bytes = URL_SAFE_NO_PAD
        .decode(segment)
        .or_else(|_| URL_SAFE.decode(segment))
        .map_err(|e| {
            ToolError::new(
                "JWT_BASE64",
                format!("Failed to Base64URL-decode JWT {part_name}: {e}"),
            )
        })?;

    serde_json::from_slice::<Value>(&bytes).map_err(|e| {
        ToolError::new(
            "JWT_JSON",
            format!("JWT {part_name} is not valid JSON: {e}"),
        )
    })
}

pub fn decode_jwt(raw_token: &str) -> Result<JwtDecodedOutput, ToolError> {
    let trimmed = raw_token.trim();
    let token = trimmed
        .strip_prefix("Bearer ")
        .or_else(|| trimmed.strip_prefix("bearer "))
        .unwrap_or(trimmed)
        .trim();

    if token.is_empty() {
        return Err(ToolError::new("JWT_EMPTY", "JWT input is empty"));
    }

    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return Err(ToolError::new(
            "JWT_FORMAT",
            format!(
                "Expected 3 dot-separated JWT segments (header.payload.signature), found {}",
                parts.len()
            ),
        ));
    }

    let header = decode_b64url_json(parts[0], "header")?;
    let payload = decode_b64url_json(parts[1], "payload")?;

    let header_json = serde_json::to_string_pretty(&header)
        .map_err(|e| ToolError::new("JWT_SERIALIZE", e.to_string()))?;
    let payload_json = serde_json::to_string_pretty(&payload)
        .map_err(|e| ToolError::new("JWT_SERIALIZE", e.to_string()))?;

    let algorithm = header
        .get("alg")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();
    let token_type = header
        .get("typ")
        .and_then(|v| v.as_str())
        .map(ToString::to_string);
    let key_id = header
        .get("kid")
        .and_then(|v| v.as_str())
        .map(ToString::to_string);

    let exp = payload.get("exp").and_then(|v| v.as_i64());
    let iat = payload.get("iat").and_then(|v| v.as_i64());
    let nbf = payload.get("nbf").and_then(|v| v.as_i64());

    let mut notices = Vec::new();
    if algorithm.eq_ignore_ascii_case("none") {
        notices.push(JwtSecurityNotice {
            level: "critical".into(),
            message: "Token declares 'alg: none' (unsigned JWT). Reject in production backends."
                .into(),
        });
    }
    if parts[2].is_empty() && !algorithm.eq_ignore_ascii_case("none") {
        notices.push(JwtSecurityNotice {
            level: "warning".into(),
            message: "Signature segment is empty despite non-'none' algorithm.".into(),
        });
    }
    if exp.is_none() {
        notices.push(JwtSecurityNotice {
            level: "info".into(),
            message: "Token does not include an 'exp' (expiration) claim.".into(),
        });
    }

    Ok(JwtDecodedOutput {
        header_json,
        payload_json,
        header,
        payload,
        signing_input: format!("{}.{}", parts[0], parts[1]),
        signature_b64url: parts[2].to_string(),
        algorithm,
        token_type,
        key_id,
        exp,
        iat,
        nbf,
        notices,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_standard_jwt_and_flags_none_alg() {
        let token = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRldkZvcmdlIiwiaWF0IjoxNzAwMDAwMDAwfQ.abc123";
        let decoded = decode_jwt(token).unwrap();
        assert_eq!(decoded.algorithm, "HS256");
        assert_eq!(decoded.iat, Some(1700000000));
        assert_eq!(decoded.signature_b64url, "abc123");

        let unsigned = "eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.";
        let u = decode_jwt(unsigned).unwrap();
        assert!(u.notices.iter().any(|n| n.level == "critical"));
    }
}
