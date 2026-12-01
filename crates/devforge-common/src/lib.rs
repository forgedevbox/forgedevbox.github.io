use base64::engine::general_purpose::{STANDARD, URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ToolError {
    pub code: String,
    pub message: String,
    pub line: Option<usize>,
    pub column: Option<usize>,
}

impl ToolError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            line: None,
            column: None,
        }
    }

    pub fn with_location(
        code: impl Into<String>,
        message: impl Into<String>,
        line: usize,
        column: usize,
    ) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            line: Some(line),
            column: Some(column),
        }
    }

    pub fn to_json_string(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| {
            format!(
                "{{\"code\":\"INTERNAL\",\"message\":\"{}\"}}",
                self.message.replace('"', "\\\"")
            )
        })
    }
}

impl fmt::Display for ToolError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match (self.line, self.column) {
            (Some(l), Some(c)) => write!(f, "{} (line {}, column {})", self.message, l, c),
            _ => write!(f, "{}", self.message),
        }
    }
}

impl std::error::Error for ToolError {}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SmartDetection {
    pub slug: String,
    pub label: String,
    pub confidence: u8,
    pub reason: String,
}

fn looks_like_jwt(trimmed: &str) -> bool {
    let candidate = trimmed
        .strip_prefix("Bearer ")
        .or_else(|| trimmed.strip_prefix("bearer "))
        .unwrap_or(trimmed)
        .trim();

    let parts: Vec<&str> = candidate.split('.').collect();
    if parts.len() != 3 || parts[0].is_empty() || parts[1].is_empty() {
        return false;
    }

    let Ok(header_bytes) = URL_SAFE_NO_PAD
        .decode(parts[0])
        .or_else(|_| URL_SAFE.decode(parts[0]))
    else {
        return false;
    };

    serde_json::from_slice::<serde_json::Value>(&header_bytes)
        .map(|val| val.is_object())
        .unwrap_or(false)
}

fn looks_like_base64(trimmed: &str) -> Option<String> {
    if trimmed.starts_with("data:") && trimmed.contains(";base64,") {
        return Some("Detected Base64 Data URI".to_string());
    }
    if trimmed.len() < 12 || trimmed.contains(' ') || trimmed.contains('\n') {
        return None;
    }

    let valid_chars = trimmed.bytes().all(|b| {
        b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'-' || b == b'_' || b == b'='
    });
    if !valid_chars {
        return None;
    }

    let decoded = STANDARD
        .decode(trimmed)
        .or_else(|_| URL_SAFE.decode(trimmed))
        .or_else(|_| URL_SAFE_NO_PAD.decode(trimmed))
        .ok()?;

    if decoded.is_empty() {
        return None;
    }

    // Check Gzip magic header (0x1f 0x8b)
    if decoded.len() >= 2 && decoded[0] == 0x1f && decoded[1] == 0x8b {
        return Some("Gzip-compressed Base64 payload detected".to_string());
    }

    let printable = decoded
        .iter()
        .filter(|&&b| b.is_ascii_graphic() || b.is_ascii_whitespace())
        .count();
    if printable * 10 >= decoded.len() * 8 {
        Some("Decodes cleanly to readable text".to_string())
    } else {
        None
    }
}

fn looks_like_uuid(trimmed: &str) -> bool {
    let parts: Vec<&str> = trimmed.split('-').collect();
    parts.len() == 5
        && parts[0].len() == 8
        && parts[1].len() == 4
        && parts[2].len() == 4
        && parts[3].len() == 4
        && parts[4].len() == 12
        && parts
            .iter()
            .all(|p| p.bytes().all(|b| b.is_ascii_hexdigit()))
}

fn looks_like_ulid(trimmed: &str) -> bool {
    trimmed.len() == 26
        && trimmed.bytes().all(|b| {
            matches!(
                b.to_ascii_uppercase(),
                b'0'..=b'9' | b'A'..=b'H' | b'J'..=b'K' | b'M'..=b'N' | b'P'..=b'T' | b'V'..=b'Z'
            )
        })
}

fn looks_like_cron(trimmed: &str) -> bool {
    if trimmed.contains('\n') {
        return false;
    }
    let fields: Vec<&str> = trimmed.split_whitespace().collect();
    if !(fields.len() == 5 || fields.len() == 6) {
        return false;
    }
    fields.iter().all(|f| {
        !f.is_empty()
            && f.bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'*' | b'/' | b'-' | b',' | b'?'))
    }) && fields.iter().any(|f| f.contains('*') || f.contains('/'))
}

fn looks_like_color(trimmed: &str) -> bool {
    let lower = trimmed.to_ascii_lowercase();
    if let Some(hex) = lower.strip_prefix('#') {
        return matches!(hex.len(), 3 | 4 | 6 | 8) && hex.bytes().all(|b| b.is_ascii_hexdigit());
    }
    (lower.starts_with("rgb(")
        || lower.starts_with("rgba(")
        || lower.starts_with("hsl(")
        || lower.starts_with("oklch("))
        && lower.ends_with(')')
}

fn looks_like_sql(trimmed: &str) -> bool {
    let upper = trimmed.to_ascii_uppercase();
    (upper.starts_with("SELECT ") && upper.contains(" FROM "))
        || upper.starts_with("INSERT INTO ")
        || upper.starts_with("UPDATE ") && upper.contains(" SET ")
        || upper.starts_with("DELETE FROM ")
        || upper.starts_with("CREATE TABLE ")
        || upper.starts_with("WITH ") && upper.contains(" SELECT ")
}

pub fn detect_input(raw: &str) -> Vec<SmartDetection> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }

    let mut matches = Vec::new();

    if looks_like_jwt(trimmed) {
        matches.push(SmartDetection {
            slug: "jwt-decoder".into(),
            label: "JWT Decoder & Verifier".into(),
            confidence: 98,
            reason: "Valid 3-part Base64URL JWT header detected".into(),
        });
    }

    if (trimmed.starts_with('{') && trimmed.ends_with('}'))
        || (trimmed.starts_with('[') && trimmed.ends_with(']'))
    {
        if serde_json::from_str::<serde_json::Value>(trimmed).is_ok() {
            matches.push(SmartDetection {
                slug: "json-formatter".into(),
                label: "JSON Formatter & Validator".into(),
                confidence: 95,
                reason: "Valid JSON object or array".into(),
            });
            matches.push(SmartDetection {
                slug: "json-to-code".into(),
                label: "JSON to Code / Schema Generator".into(),
                confidence: 86,
                reason: "Generate TypeScript, Rust, Go, Zod, or JSON Schema".into(),
            });
            matches.push(SmartDetection {
                slug: "data-format-converter".into(),
                label: "Data Format Converter".into(),
                confidence: 84,
                reason: "Convert JSON to YAML, TOML, XML, or CSV".into(),
            });
        } else {
            matches.push(SmartDetection {
                slug: "json-formatter".into(),
                label: "JSON Formatter & Validator".into(),
                confidence: 80,
                reason: "Looks like JSON with syntax issues to inspect or repair".into(),
            });
        }
    }

    if looks_like_uuid(trimmed) || looks_like_ulid(trimmed) {
        matches.push(SmartDetection {
            slug: "uuid-timestamp-converter".into(),
            label: "UUID / ULID & Timestamp Inspector".into(),
            confidence: 94,
            reason: "UUID or ULID identifier detected".into(),
        });
    }

    if (trimmed.len() == 10 || trimmed.len() == 13) && trimmed.bytes().all(|b| b.is_ascii_digit()) {
        matches.push(SmartDetection {
            slug: "uuid-timestamp-converter".into(),
            label: "Timestamp Converter".into(),
            confidence: 88,
            reason: "Unix epoch timestamp detected".into(),
        });
    }

    if looks_like_color(trimmed) {
        matches.push(SmartDetection {
            slug: "color-contrast-converter".into(),
            label: "Color & WCAG Contrast Converter".into(),
            confidence: 95,
            reason: "CSS color value detected".into(),
        });
    }

    if looks_like_cron(trimmed) {
        matches.push(SmartDetection {
            slug: "cron-parser".into(),
            label: "Cron Expression Parser".into(),
            confidence: 92,
            reason: "Cron schedule expression detected".into(),
        });
    }

    if looks_like_sql(trimmed) {
        matches.push(SmartDetection {
            slug: "sql-formatter".into(),
            label: "SQL Formatter & Inspector".into(),
            confidence: 91,
            reason: "SQL query detected".into(),
        });
    }

    if trimmed.starts_with('<') && trimmed.ends_with('>') && trimmed.contains("</") {
        matches.push(SmartDetection {
            slug: "data-format-converter".into(),
            label: "Data Format Converter (XML)".into(),
            confidence: 88,
            reason: "XML markup detected".into(),
        });
    }

    if trimmed.starts_with("http://")
        || trimmed.starts_with("https://")
        || (trimmed.contains('%') && trimmed.contains('='))
    {
        matches.push(SmartDetection {
            slug: "url-encoder-decoder".into(),
            label: "URL Encoder & Query Parser".into(),
            confidence: 90,
            reason: "URL or percent-encoded query string detected".into(),
        });
    }

    if let Some(reason) = looks_like_base64(trimmed) {
        if reason.contains("Gzip") {
            matches.push(SmartDetection {
                slug: "gzip-brotli-compressor".into(),
                label: "Gzip / Brotli Decompressor".into(),
                confidence: 94,
                reason: reason.clone(),
            });
        }
        matches.push(SmartDetection {
            slug: "base64-encoder-decoder".into(),
            label: "Base64 Encoder & Decoder".into(),
            confidence: 82,
            reason,
        });
    }

    if trimmed.starts_with('/') && trimmed.rfind('/').is_some_and(|idx| idx > 1) {
        matches.push(SmartDetection {
            slug: "regex-tester".into(),
            label: "Regex Tester & Debugger".into(),
            confidence: 78,
            reason: "Slash-delimited regular expression literal".into(),
        });
    }

    let is_hex_digest = matches!(trimmed.len(), 32 | 40 | 64 | 128)
        && trimmed.bytes().all(|b| b.is_ascii_hexdigit());
    if is_hex_digest {
        matches.push(SmartDetection {
            slug: "hash-generator".into(),
            label: "Hash & Checksum Generator".into(),
            confidence: 75,
            reason: format!("{}-char hexadecimal hash digest detected", trimmed.len()),
        });
    }

    let md_signals = [
        trimmed.contains("# ") || trimmed.contains("## "),
        trimmed.contains("```"),
        trimmed.contains("- [ ]") || trimmed.contains("- [x]"),
        trimmed.contains("]("),
    ]
    .into_iter()
    .filter(|&x| x)
    .count();
    if md_signals >= 2 {
        matches.push(SmartDetection {
            slug: "markdown-previewer".into(),
            label: "Markdown Live Previewer".into(),
            confidence: 76,
            reason: "Multiple Markdown syntax constructs detected".into(),
        });
    }

    matches.sort_by(|a, b| b.confidence.cmp(&a.confidence));
    matches
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_jwt_with_bearer_prefix() {
        let jwt = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
        let detections = detect_input(jwt);
        assert_eq!(detections[0].slug, "jwt-decoder");
        assert!(detections[0].confidence >= 95);
    }

    #[test]
    fn detects_valid_json_and_wave2_suggestions() {
        let detections = detect_input(r#"{"hello": "world", "count": 42}"#);
        assert_eq!(detections[0].slug, "json-formatter");
        assert!(detections.iter().any(|d| d.slug == "json-to-code"));
    }

    #[test]
    fn detects_url_with_query() {
        let detections = detect_input("https://devforge.dev/tools?q=hello%20world&tab=1");
        assert_eq!(detections[0].slug, "url-encoder-decoder");
    }

    #[test]
    fn detects_base64_text() {
        let detections = detect_input("SGVsbG8sIERldkZvcmdlIFdBU00h");
        assert!(detections
            .iter()
            .any(|d| d.slug == "base64-encoder-decoder"));
    }

    #[test]
    fn detects_cron_sql_color_and_uuid() {
        assert_eq!(detect_input("*/15 * * * 1-5")[0].slug, "cron-parser");
        assert_eq!(
            detect_input("SELECT id, email FROM users WHERE active = true")[0].slug,
            "sql-formatter"
        );
        assert_eq!(detect_input("#4f46e5")[0].slug, "color-contrast-converter");
        assert_eq!(
            detect_input("550e8400-e29b-41d4-a716-446655440000")[0].slug,
            "uuid-timestamp-converter"
        );
    }
}
