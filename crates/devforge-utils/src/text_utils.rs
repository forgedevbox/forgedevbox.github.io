use heck::{
    ToKebabCase, ToLowerCamelCase, ToPascalCase, ToShoutySnakeCase, ToSnakeCase, ToTitleCase,
    ToTrainCase,
};
use serde::Serialize;
use std::collections::BTreeSet;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct CaseVariants {
    pub camel: String,
    pub pascal: String,
    pub snake: String,
    pub screaming_snake: String,
    pub kebab: String,
    pub title: String,
    pub train: String,
    pub lowercase: String,
    pub uppercase: String,
}

pub fn convert_all_cases(input: &str) -> CaseVariants {
    let lines: Vec<&str> = input.lines().collect();
    let map_lines = |f: fn(&str) -> String| -> String {
        lines.iter().map(|l| f(l)).collect::<Vec<_>>().join("\n")
    };

    CaseVariants {
        camel: map_lines(|s| s.to_lower_camel_case()),
        pascal: map_lines(|s| s.to_pascal_case()),
        snake: map_lines(|s| s.to_snake_case()),
        screaming_snake: map_lines(|s| s.to_shouty_snake_case()),
        kebab: map_lines(|s| s.to_kebab_case()),
        title: map_lines(|s| s.to_title_case()),
        train: map_lines(|s| s.to_train_case()),
        lowercase: input.to_lowercase(),
        uppercase: input.to_uppercase(),
    }
}

pub fn transform_lines(input: &str, op: &str) -> String {
    let mut lines: Vec<String> = input.lines().map(ToString::to_string).collect();
    match op {
        "sort_asc" => lines.sort(),
        "sort_desc" => {
            lines.sort();
            lines.reverse();
        }
        "sort_len" => lines.sort_by_key(|a| a.chars().count()),
        "dedupe" => {
            let mut seen = BTreeSet::new();
            lines.retain(|l| seen.insert(l.clone()));
        }
        "reverse" => lines.reverse(),
        "trim" => {
            for l in &mut lines {
                *l = l.trim().to_string();
            }
        }
        "remove_empty" => lines.retain(|l| !l.trim().is_empty()),
        "number" => {
            for (i, l) in lines.iter_mut().enumerate() {
                *l = format!("{}. {l}", i + 1);
            }
        }
        _ => {}
    }
    lines.join("\n")
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct UnicodeIssue {
    pub index: usize,
    pub code_point: String,
    pub name: String,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct UnicodeReport {
    pub total_chars: usize,
    pub total_bytes: usize,
    pub non_ascii_count: usize,
    pub invisible_count: usize,
    pub issues: Vec<UnicodeIssue>,
    pub stripped: String,
}

fn describe_special_char(ch: char) -> Option<(&'static str, &'static str)> {
    match ch {
        '\u{200B}' => Some(("ZERO WIDTH SPACE", "invisible")),
        '\u{200C}' => Some(("ZERO WIDTH NON-JOINER", "invisible")),
        '\u{200D}' => Some(("ZERO WIDTH JOINER", "invisible")),
        '\u{FEFF}' => Some(("ZERO WIDTH NO-BREAK SPACE (BOM)", "invisible")),
        '\u{00A0}' => Some(("NO-BREAK SPACE", "whitespace")),
        '\u{202E}' => Some(("RIGHT-TO-LEFT OVERRIDE (Trojan Source)", "bidi")),
        '\u{202A}' | '\u{202B}' | '\u{202C}' | '\u{202D}' | '\u{2066}' | '\u{2067}'
        | '\u{2068}' | '\u{2069}' => Some(("BIDI CONTROL CHARACTER", "bidi")),
        '\u{2018}' | '\u{2019}' => Some(("CURLY SINGLE QUOTE", "smart-punctuation")),
        '\u{201C}' | '\u{201D}' => Some(("CURLY DOUBLE QUOTE", "smart-punctuation")),
        _ if !ch.is_ascii() => Some(("NON-ASCII CHARACTER", "non-ascii")),
        _ => None,
    }
}

pub fn inspect_unicode(input: &str) -> UnicodeReport {
    let mut non_ascii_count = 0usize;
    let mut invisible_count = 0usize;
    let mut issues = Vec::new();
    let mut stripped = String::with_capacity(input.len());

    for (idx, ch) in input.chars().enumerate() {
        if !ch.is_ascii() {
            non_ascii_count += 1;
        }
        if let Some((name, cat)) = describe_special_char(ch) {
            if cat == "invisible" || cat == "bidi" {
                invisible_count += 1;
            } else if ch == '\u{00A0}' {
                stripped.push(' ');
            } else {
                stripped.push(ch);
            }
            if issues.len() < 200 {
                issues.push(UnicodeIssue {
                    index: idx,
                    code_point: format!("U+{:04X}", ch as u32),
                    name: name.to_string(),
                    category: cat.to_string(),
                });
            }
        } else {
            stripped.push(ch);
        }
    }

    UnicodeReport {
        total_chars: input.chars().count(),
        total_bytes: input.len(),
        non_ascii_count,
        invisible_count,
        issues,
        stripped,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_cases_and_detects_zero_width_chars() {
        let cases = convert_all_cases("devForge_wasm tool");
        assert_eq!(cases.camel, "devForgeWasmTool");
        assert_eq!(cases.snake, "dev_forge_wasm_tool");
        assert_eq!(cases.kebab, "dev-forge-wasm-tool");

        let report = inspect_unicode("hello\u{200B}world");
        assert_eq!(report.invisible_count, 1);
        assert_eq!(report.stripped, "helloworld");
        assert_eq!(report.issues[0].code_point, "U+200B");
    }
}
