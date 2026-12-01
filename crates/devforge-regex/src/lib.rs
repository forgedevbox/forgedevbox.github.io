use devforge_common::ToolError;
use regex::RegexBuilder;
use serde::Serialize;
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct RegexCaptureGroup {
    pub index: usize,
    pub name: Option<String>,
    pub value: Option<String>,
    pub start_utf16: Option<usize>,
    pub end_utf16: Option<usize>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct RegexMatchItem {
    pub index: usize,
    pub value: String,
    pub start_utf16: usize,
    pub end_utf16: usize,
    pub groups: Vec<RegexCaptureGroup>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct RegexTestOutput {
    pub match_count: usize,
    pub truncated: bool,
    pub matches: Vec<RegexMatchItem>,
    pub replaced: Option<String>,
}

const MAX_MATCHES: usize = 2000;

fn build_byte_to_utf16_table(text: &str) -> Vec<usize> {
    let mut table = vec![0usize; text.len() + 1];
    let mut utf16_pos = 0usize;
    for (byte_idx, ch) in text.char_indices() {
        table[byte_idx] = utf16_pos;
        utf16_pos += ch.len_utf16();
    }
    table[text.len()] = utf16_pos;
    table
}

pub fn run_regex(
    pattern: &str,
    text: &str,
    flags: &str,
    replacement: Option<&str>,
) -> Result<RegexTestOutput, ToolError> {
    if pattern.is_empty() {
        return Ok(RegexTestOutput {
            match_count: 0,
            truncated: false,
            matches: Vec::new(),
            replaced: replacement.map(|_| text.to_string()),
        });
    }

    let mut builder = RegexBuilder::new(pattern);
    builder
        .case_insensitive(flags.contains('i'))
        .multi_line(flags.contains('m'))
        .dot_matches_new_line(flags.contains('s'))
        .ignore_whitespace(flags.contains('x'))
        .unicode(true)
        .size_limit(10 * (1 << 20));

    let re = builder
        .build()
        .map_err(|e| ToolError::new("REGEX_SYNTAX", e.to_string()))?;

    let utf16_map = build_byte_to_utf16_table(text);
    let capture_names: Vec<Option<String>> = re
        .capture_names()
        .map(|n| n.map(ToString::to_string))
        .collect();

    let global = flags.contains('g');
    let mut matches = Vec::new();
    let mut total_count = 0usize;
    let mut truncated = false;

    for (idx, caps) in re.captures_iter(text).enumerate() {
        if !global && idx > 0 {
            break;
        }
        total_count += 1;
        if matches.len() >= MAX_MATCHES {
            truncated = true;
            continue;
        }

        let Some(full) = caps.get(0) else {
            continue;
        };

        let mut groups = Vec::new();
        for g_idx in 1..caps.len() {
            let name = capture_names.get(g_idx).cloned().flatten();
            if let Some(m) = caps.get(g_idx) {
                groups.push(RegexCaptureGroup {
                    index: g_idx,
                    name,
                    value: Some(m.as_str().to_string()),
                    start_utf16: Some(utf16_map[m.start()]),
                    end_utf16: Some(utf16_map[m.end()]),
                });
            } else {
                groups.push(RegexCaptureGroup {
                    index: g_idx,
                    name,
                    value: None,
                    start_utf16: None,
                    end_utf16: None,
                });
            }
        }

        matches.push(RegexMatchItem {
            index: idx,
            value: full.as_str().to_string(),
            start_utf16: utf16_map[full.start()],
            end_utf16: utf16_map[full.end()],
            groups,
        });
    }

    let replaced = replacement.map(|rep| {
        if global {
            re.replace_all(text, rep).into_owned()
        } else {
            re.replace(text, rep).into_owned()
        }
    });

    Ok(RegexTestOutput {
        match_count: total_count,
        truncated,
        matches,
        replaced,
    })
}

#[wasm_bindgen]
pub fn regex_test(
    pattern: &str,
    text: &str,
    flags: &str,
    replacement: Option<String>,
) -> Result<String, JsValue> {
    let out = run_regex(pattern, text, flags, replacement.as_deref())
        .map_err(|e| JsValue::from_str(&e.to_json_string()))?;
    serde_json::to_string(&out).map_err(|e| {
        JsValue::from_str(&ToolError::new("SERIALIZE", e.to_string()).to_json_string())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_utf16_offsets_accurately_around_emojis() {
        // Rocket emoji takes 4 UTF-8 bytes and 2 UTF-16 code units
        let text = "🚀 token=abc123";
        let res = run_regex(r"(?P<val>abc\d+)", text, "g", Some("REDACTED")).unwrap();
        assert_eq!(res.match_count, 1);
        let m = &res.matches[0];
        assert_eq!(m.value, "abc123");
        // "🚀 token=" -> 2 (emoji) + 7 (" token=") = 9 UTF-16 code units
        assert_eq!(m.start_utf16, 9);
        assert_eq!(m.end_utf16, 15);
        assert_eq!(m.groups[0].name.as_deref(), Some("val"));
        assert_eq!(res.replaced.as_deref(), Some("🚀 token=REDACTED"));
    }
}
