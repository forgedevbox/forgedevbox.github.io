use serde::Serialize;
use similar::{ChangeTag, TextDiff};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DiffSegment {
    pub tag: String,
    pub value: String,
    pub old_index: Option<usize>,
    pub new_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DiffStats {
    pub insertions: usize,
    pub deletions: usize,
    pub unchanged: usize,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DiffOutput {
    pub changes: Vec<DiffSegment>,
    pub unified_patch: String,
    pub stats: DiffStats,
}

fn normalize_text(input: &str, ignore_whitespace: bool, ignore_case: bool) -> String {
    let mut s = if ignore_case {
        input.to_lowercase()
    } else {
        input.to_string()
    };
    if ignore_whitespace {
        s = s
            .lines()
            .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
            .collect::<Vec<_>>()
            .join("\n");
        if input.ends_with('\n') {
            s.push('\n');
        }
    }
    s
}

pub fn compute_diff(
    left: &str,
    right: &str,
    mode: &str,
    ignore_whitespace: bool,
    ignore_case: bool,
) -> DiffOutput {
    let left_norm = normalize_text(left, ignore_whitespace, ignore_case);
    let right_norm = normalize_text(right, ignore_whitespace, ignore_case);

    let diff = match mode {
        "words" => TextDiff::from_words(&left_norm, &right_norm),
        "chars" => TextDiff::from_chars(&left_norm, &right_norm),
        _ => TextDiff::from_lines(&left_norm, &right_norm),
    };

    let mut changes = Vec::new();
    let mut insertions = 0;
    let mut deletions = 0;
    let mut unchanged = 0;

    for change in diff.iter_all_changes() {
        let tag = match change.tag() {
            ChangeTag::Equal => {
                unchanged += 1;
                "equal"
            }
            ChangeTag::Insert => {
                insertions += 1;
                "insert"
            }
            ChangeTag::Delete => {
                deletions += 1;
                "delete"
            }
        };

        changes.push(DiffSegment {
            tag: tag.to_string(),
            value: change.value().to_string(),
            old_index: change.old_index().map(|i| i + 1),
            new_index: change.new_index().map(|i| i + 1),
        });
    }

    let unified_patch = TextDiff::from_lines(&left_norm, &right_norm)
        .unified_diff()
        .context_radius(3)
        .header("a/original", "b/modified")
        .to_string();

    DiffOutput {
        changes,
        unified_patch,
        stats: DiffStats {
            insertions,
            deletions,
            unchanged,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_line_diff_and_patch() {
        let a = "alpha\nbeta\ngamma\n";
        let b = "alpha\nbeta-2\ngamma\ndelta\n";
        let res = compute_diff(a, b, "lines", false, false);
        assert_eq!(res.stats.deletions, 1);
        assert_eq!(res.stats.insertions, 2);
        assert!(res.unified_patch.contains("-beta"));
        assert!(res.unified_patch.contains("+delta"));
    }
}
