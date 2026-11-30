use devforge_common::ToolError;
use serde::Serialize;
use serde_json::{Map, Value};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct JsonStats {
    pub keys: usize,
    pub nodes: usize,
    pub max_depth: usize,
    pub bytes_in: usize,
    pub bytes_out: usize,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct JsonProcessOutput {
    pub formatted: String,
    pub stats: JsonStats,
}

fn collect_stats(value: &Value, depth: usize, stats: &mut JsonStats) {
    stats.nodes += 1;
    if depth > stats.max_depth {
        stats.max_depth = depth;
    }

    match value {
        Value::Object(map) => {
            stats.keys += map.len();
            for v in map.values() {
                collect_stats(v, depth + 1, stats);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                collect_stats(v, depth + 1, stats);
            }
        }
        _ => {}
    }
}

fn sort_value_keys(value: Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut sorted = BTreeMap::new();
            for (k, v) in map {
                sorted.insert(k, sort_value_keys(v));
            }
            let mut out = Map::new();
            for (k, v) in sorted {
                out.insert(k, v);
            }
            Value::Object(out)
        }
        Value::Array(arr) => Value::Array(arr.into_iter().map(sort_value_keys).collect()),
        other => other,
    }
}

fn serialize_pretty(value: &Value, indent: usize, use_tabs: bool) -> Result<String, ToolError> {
    let indent_str = if use_tabs {
        "\t".to_string()
    } else {
        " ".repeat(indent.clamp(1, 8))
    };
    let formatter = serde_json::ser::PrettyFormatter::with_indent(indent_str.as_bytes());
    let mut buf = Vec::new();
    let mut serializer = serde_json::Serializer::with_formatter(&mut buf, formatter);
    serde::Serialize::serialize(value, &mut serializer)
        .map_err(|e| ToolError::new("JSON_SERIALIZE", e.to_string()))?;
    String::from_utf8(buf).map_err(|e| ToolError::new("UTF8_ERROR", e.to_string()))
}

pub fn format_json(
    input: &str,
    indent: usize,
    use_tabs: bool,
    sort_keys: bool,
) -> Result<JsonProcessOutput, ToolError> {
    let parsed: Value = serde_json::from_str(input).map_err(|e| {
        ToolError::with_location("JSON_SYNTAX", e.to_string(), e.line(), e.column())
    })?;

    let final_value = if sort_keys {
        sort_value_keys(parsed)
    } else {
        parsed
    };

    let formatted = serialize_pretty(&final_value, indent, use_tabs)?;
    let mut stats = JsonStats {
        keys: 0,
        nodes: 0,
        max_depth: 0,
        bytes_in: input.len(),
        bytes_out: formatted.len(),
    };
    collect_stats(&final_value, 1, &mut stats);

    Ok(JsonProcessOutput { formatted, stats })
}

pub fn minify_json(input: &str) -> Result<JsonProcessOutput, ToolError> {
    let parsed: Value = serde_json::from_str(input).map_err(|e| {
        ToolError::with_location("JSON_SYNTAX", e.to_string(), e.line(), e.column())
    })?;
    let formatted = serde_json::to_string(&parsed)
        .map_err(|e| ToolError::new("JSON_SERIALIZE", e.to_string()))?;

    let mut stats = JsonStats {
        keys: 0,
        nodes: 0,
        max_depth: 0,
        bytes_in: input.len(),
        bytes_out: formatted.len(),
    };
    collect_stats(&parsed, 1, &mut stats);

    Ok(JsonProcessOutput { formatted, stats })
}

/// Strips JS-style comments (`//` and `/* */`) and trailing commas outside string literals.
pub fn strip_comments_and_trailing_commas(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    let mut in_string = false;
    let mut escape = false;

    while i < bytes.len() {
        let rest = &input[i..];
        let Some(ch) = rest.chars().next() else {
            break;
        };
        let char_len = ch.len_utf8();

        if in_string {
            out.push(ch);
            if escape {
                escape = false;
            } else if ch == '\\' {
                escape = true;
            } else if ch == '"' {
                in_string = false;
            }
            i += char_len;
            continue;
        }

        if ch == '"' {
            in_string = true;
            out.push(ch);
            i += char_len;
            continue;
        }

        // Line comment //
        if ch == '/' && i + 1 < bytes.len() && bytes[i + 1] == b'/' {
            i += 2;
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }

        // Block comment /* ... */
        if ch == '/' && i + 1 < bytes.len() && bytes[i + 1] == b'*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                if bytes[i] == b'\n' {
                    out.push('\n');
                }
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            continue;
        }

        // Trailing comma before } or ]
        if ch == ',' {
            let mut look = i + 1;
            while look < bytes.len() && (bytes[look] as char).is_ascii_whitespace() {
                look += 1;
            }
            if look < bytes.len() && (bytes[look] == b'}' || bytes[look] == b']') {
                i += 1;
                continue;
            }
        }

        out.push(ch);
        i += char_len;
    }

    out
}

pub fn repair_json(input: &str, indent: usize) -> Result<JsonProcessOutput, ToolError> {
    let cleaned = strip_comments_and_trailing_commas(input);
    format_json(&cleaned, indent, false, false)
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum PathSegment {
    Key(String),
    Index(isize),
    Wildcard,
    RecursiveKey(String),
}

fn parse_json_path(path: &str) -> Result<Vec<PathSegment>, ToolError> {
    let trimmed = path.trim();
    if trimmed.is_empty() || trimmed == "$" {
        return Ok(Vec::new());
    }
    let rest = trimmed.strip_prefix('$').unwrap_or(trimmed);
    let chars: Vec<char> = rest.chars().collect();
    let mut i = 0;
    let mut segments = Vec::new();

    while i < chars.len() {
        if chars[i] == '.' {
            if i + 1 < chars.len() && chars[i + 1] == '.' {
                i += 2;
                let start = i;
                while i < chars.len() && chars[i] != '.' && chars[i] != '[' {
                    i += 1;
                }
                let key: String = chars[start..i].iter().collect();
                if key.is_empty() {
                    return Err(ToolError::new(
                        "JSONPATH_SYNTAX",
                        "Expected field name after '..'",
                    ));
                }
                segments.push(PathSegment::RecursiveKey(key));
            } else {
                i += 1;
                if i < chars.len() && chars[i] == '*' {
                    segments.push(PathSegment::Wildcard);
                    i += 1;
                    continue;
                }
                let start = i;
                while i < chars.len() && chars[i] != '.' && chars[i] != '[' {
                    i += 1;
                }
                let key: String = chars[start..i].iter().collect();
                if key.is_empty() {
                    return Err(ToolError::new(
                        "JSONPATH_SYNTAX",
                        "Expected field name after '.'",
                    ));
                }
                segments.push(PathSegment::Key(key));
            }
        } else if chars[i] == '[' {
            i += 1;
            let start = i;
            while i < chars.len() && chars[i] != ']' {
                i += 1;
            }
            if i >= chars.len() {
                return Err(ToolError::new("JSONPATH_SYNTAX", "Unclosed '[' bracket"));
            }
            let inner: String = chars[start..i].iter().collect();
            let inner = inner.trim();
            i += 1; // skip ']'

            if inner == "*" {
                segments.push(PathSegment::Wildcard);
            } else if (inner.starts_with('\'') && inner.ends_with('\'') && inner.len() >= 2)
                || (inner.starts_with('"') && inner.ends_with('"') && inner.len() >= 2)
            {
                segments.push(PathSegment::Key(inner[1..inner.len() - 1].to_string()));
            } else if let Ok(idx) = inner.parse::<isize>() {
                segments.push(PathSegment::Index(idx));
            } else {
                return Err(ToolError::new(
                    "JSONPATH_SYNTAX",
                    format!("Unsupported bracket expression '[{inner}]'"),
                ));
            }
        } else {
            let start = i;
            while i < chars.len() && chars[i] != '.' && chars[i] != '[' {
                i += 1;
            }
            let key: String = chars[start..i].iter().collect();
            segments.push(PathSegment::Key(key));
        }
    }

    Ok(segments)
}

fn collect_recursive_key<'a>(val: &'a Value, target: &str, out: &mut Vec<&'a Value>) {
    match val {
        Value::Object(map) => {
            if let Some(found) = map.get(target) {
                out.push(found);
            }
            for child in map.values() {
                collect_recursive_key(child, target, out);
            }
        }
        Value::Array(arr) => {
            for child in arr {
                collect_recursive_key(child, target, out);
            }
        }
        _ => {}
    }
}

pub fn query_json_path(input: &str, query: &str, indent: usize) -> Result<String, ToolError> {
    let root: Value = serde_json::from_str(input).map_err(|e| {
        ToolError::with_location("JSON_SYNTAX", e.to_string(), e.line(), e.column())
    })?;
    let segments = parse_json_path(query)?;
    let mut current: Vec<&Value> = vec![&root];

    for seg in &segments {
        let mut next = Vec::new();
        for node in current {
            match seg {
                PathSegment::Key(k) => {
                    if let Value::Object(map) = node {
                        if let Some(v) = map.get(k) {
                            next.push(v);
                        }
                    }
                }
                PathSegment::Index(idx) => {
                    if let Value::Array(arr) = node {
                        let resolved = if *idx < 0 {
                            let abs = idx.unsigned_abs();
                            arr.len().checked_sub(abs)
                        } else {
                            Some(*idx as usize)
                        };
                        if let Some(pos) = resolved {
                            if let Some(v) = arr.get(pos) {
                                next.push(v);
                            }
                        }
                    }
                }
                PathSegment::Wildcard => match node {
                    Value::Array(arr) => next.extend(arr.iter()),
                    Value::Object(map) => next.extend(map.values()),
                    _ => {}
                },
                PathSegment::RecursiveKey(k) => {
                    collect_recursive_key(node, k, &mut next);
                }
            }
        }
        current = next;
    }

    let result_val = Value::Array(current.into_iter().cloned().collect());
    serialize_pretty(&result_val, indent, false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_and_sorts_keys() {
        let raw = r#"{"z":1,"a":{"d":4,"b":2}}"#;
        let out = format_json(raw, 2, false, true).unwrap();
        assert!(out.formatted.starts_with("{\n  \"a\": {\n    \"b\": 2"));
        assert_eq!(out.stats.keys, 4);
    }

    #[test]
    fn reports_exact_syntax_location() {
        let raw = "{\n  \"ok\": true,\n  \"bad\": }\n";
        let err = format_json(raw, 2, false, false).unwrap_err();
        assert_eq!(err.code, "JSON_SYNTAX");
        assert_eq!(err.line, Some(3));
    }

    #[test]
    fn repairs_comments_and_trailing_commas() {
        let raw = "{\n // comment\n \"a\": [1, 2,],\n /* block */ \"b\": true,\n}";
        let out = repair_json(raw, 2).unwrap();
        assert!(out.formatted.contains("\"a\": [\n    1,\n    2\n  ]"));
    }

    #[test]
    fn evaluates_jsonpath_queries() {
        let raw = r#"{"users":[{"name":"Ada"},{"name":"Linus"}]}"#;
        let res = query_json_path(raw, "$.users[*].name", 2).unwrap();
        assert!(res.contains("Ada") && res.contains("Linus"));
    }
}
