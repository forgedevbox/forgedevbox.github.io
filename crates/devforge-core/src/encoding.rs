use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;
use data_encoding::BASE32;
use devforge_common::ToolError;
use serde::Serialize;
use url::Url;

pub fn encode_base64(bytes: &[u8], url_safe: bool, no_pad: bool, wrap_76: bool) -> String {
    let encoded = match (url_safe, no_pad) {
        (false, false) => STANDARD.encode(bytes),
        (false, true) => STANDARD_NO_PAD.encode(bytes),
        (true, false) => URL_SAFE.encode(bytes),
        (true, true) => URL_SAFE_NO_PAD.encode(bytes),
    };

    if !wrap_76 || encoded.len() <= 76 {
        return encoded;
    }

    encoded
        .as_bytes()
        .chunks(76)
        .filter_map(|chunk| std::str::from_utf8(chunk).ok())
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn decode_base64(input: &str) -> Result<Vec<u8>, ToolError> {
    let trimmed = input.trim();
    let payload = if let Some((_, after)) = trimmed.split_once(";base64,") {
        after
    } else {
        trimmed
    };

    let cleaned: String = payload.chars().filter(|c| !c.is_whitespace()).collect();
    if cleaned.is_empty() {
        return Ok(Vec::new());
    }

    STANDARD
        .decode(&cleaned)
        .or_else(|_| STANDARD_NO_PAD.decode(&cleaned))
        .or_else(|_| URL_SAFE.decode(&cleaned))
        .or_else(|_| URL_SAFE_NO_PAD.decode(&cleaned))
        .map_err(|e| ToolError::new("BASE64_DECODE", format!("Invalid Base64 input: {e}")))
}

pub fn encode_base32(bytes: &[u8]) -> String {
    BASE32.encode(bytes)
}

pub fn decode_base32(input: &str) -> Result<Vec<u8>, ToolError> {
    let cleaned: String = input
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect::<String>()
        .to_ascii_uppercase();
    BASE32
        .decode(cleaned.as_bytes())
        .map_err(|e| ToolError::new("BASE32_DECODE", format!("Invalid Base32 input: {e}")))
}

pub fn encode_base58(bytes: &[u8]) -> String {
    bs58::encode(bytes).into_string()
}

pub fn decode_base58(input: &str) -> Result<Vec<u8>, ToolError> {
    bs58::decode(input.trim())
        .into_vec()
        .map_err(|e| ToolError::new("BASE58_DECODE", format!("Invalid Base58 input: {e}")))
}

pub fn encode_hex(bytes: &[u8], uppercase: bool) -> String {
    if uppercase {
        hex::encode_upper(bytes)
    } else {
        hex::encode(bytes)
    }
}

pub fn decode_hex(input: &str) -> Result<Vec<u8>, ToolError> {
    let cleaned: String = input
        .trim()
        .strip_prefix("0x")
        .or_else(|| input.trim().strip_prefix("0X"))
        .unwrap_or(input.trim())
        .chars()
        .filter(|c| !c.is_whitespace() && *c != ':')
        .collect();
    hex::decode(cleaned)
        .map_err(|e| ToolError::new("HEX_DECODE", format!("Invalid Hex input: {e}")))
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct QueryParamItem {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct ParsedUrlInfo {
    pub valid: bool,
    pub normalized: String,
    pub scheme: String,
    pub username: String,
    pub host: String,
    pub port: Option<u16>,
    pub path: String,
    pub query: String,
    pub fragment: String,
    pub params: Vec<QueryParamItem>,
}

pub fn parse_url(input: &str) -> Result<ParsedUrlInfo, ToolError> {
    let trimmed = input.trim();
    let parsed = Url::parse(trimmed)
        .map_err(|e| ToolError::new("URL_PARSE", format!("Invalid URL: {e}")))?;

    let params = parsed
        .query_pairs()
        .map(|(k, v)| QueryParamItem {
            key: k.into_owned(),
            value: v.into_owned(),
        })
        .collect();

    Ok(ParsedUrlInfo {
        valid: true,
        normalized: parsed.to_string(),
        scheme: parsed.scheme().to_string(),
        username: parsed.username().to_string(),
        host: parsed.host_str().unwrap_or_default().to_string(),
        port: parsed.port(),
        path: parsed.path().to_string(),
        query: parsed.query().unwrap_or_default().to_string(),
        fragment: parsed.fragment().unwrap_or_default().to_string(),
        params,
    })
}

pub fn encode_url_component(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for &b in input.as_bytes() {
        let unreserved = b.is_ascii_alphanumeric()
            || matches!(
                b,
                b'-' | b'_' | b'.' | b'!' | b'~' | b'*' | b'\'' | b'(' | b')'
            );
        if unreserved {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

pub fn decode_url_component(input: &str, plus_as_space: bool) -> Result<String, ToolError> {
    let normalized = if plus_as_space {
        input.replace('+', " ")
    } else {
        input.to_string()
    };
    let bytes = normalized.as_bytes();
    let mut raw = Vec::with_capacity(bytes.len());
    let mut i = 0;

    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err(ToolError::new(
                    "URL_DECODE",
                    "Incomplete percent-encoding sequence at end of input",
                ));
            }
            let hex_str = std::str::from_utf8(&bytes[i + 1..i + 3])
                .map_err(|_| ToolError::new("URL_DECODE", "Invalid percent sequence"))?;
            let val = u8::from_str_radix(hex_str, 16)
                .map_err(|_| ToolError::new("URL_DECODE", format!("Invalid hex '%{hex_str}'")))?;
            raw.push(val);
            i += 3;
        } else {
            raw.push(bytes[i]);
            i += 1;
        }
    }

    String::from_utf8(raw).map_err(|e| {
        ToolError::new(
            "UTF8_ERROR",
            format!("Decoded bytes are not valid UTF-8: {e}"),
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrips_encodings() {
        let sample = b"DevForge Rust/WASM 2026!";
        let b64 = encode_base64(sample, true, true, false);
        assert_eq!(decode_base64(&b64).unwrap(), sample);

        let b32 = encode_base32(sample);
        assert_eq!(decode_base32(&b32).unwrap(), sample);

        let b58 = encode_base58(sample);
        assert_eq!(decode_base58(&b58).unwrap(), sample);

        let hx = encode_hex(sample, false);
        assert_eq!(decode_hex(&hx).unwrap(), sample);
    }

    #[test]
    fn parses_url_and_percent_encodes() {
        let info = parse_url("https://devforge.dev:8443/tools/jwt?alg=HS256&q=a+b#sec").unwrap();
        assert_eq!(info.host, "devforge.dev");
        assert_eq!(info.port, Some(8443));
        assert_eq!(info.params[1].value, "a b");

        let enc = encode_url_component("hello world/devforge?x=1");
        assert_eq!(enc, "hello%20world%2Fdevforge%3Fx%3D1");
        assert_eq!(
            decode_url_component(&enc, false).unwrap(),
            "hello world/devforge?x=1"
        );
    }
}
