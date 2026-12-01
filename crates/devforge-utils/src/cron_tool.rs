use chrono::DateTime;
use cron::Schedule;
use devforge_common::ToolError;
use serde::Serialize;
use std::str::FromStr;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct CronRunItem {
    pub iso_utc: String,
    pub epoch_ms: i64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct CronAnalysis {
    pub normalized: String,
    pub field_count: usize,
    pub description: String,
    pub next_runs: Vec<CronRunItem>,
}

fn describe_field(val: &str, unit: &str, names: Option<&[&str]>) -> String {
    if val == "*" || val == "?" {
        return format!("every {unit}");
    }
    if let Some(step) = val.strip_prefix("*/") {
        return format!("every {step} {unit}s");
    }
    if let Some(map) = names {
        if let Ok(idx) = val.parse::<usize>() {
            if let Some(name) = map.get(idx) {
                return (*name).to_string();
            }
        }
    }
    format!("at {unit} {val}")
}

fn build_human_description(fields: &[&str]) -> String {
    let months = [
        "", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    let (sec, min, hr, dom, mon, dow) = if fields.len() == 5 {
        ("0", fields[0], fields[1], fields[2], fields[3], fields[4])
    } else {
        (
            fields[0], fields[1], fields[2], fields[3], fields[4], fields[5],
        )
    };

    if min == "*" && hr == "*" && dom == "*" && mon == "*" && dow == "*" {
        return if fields.len() >= 6 && sec != "0" {
            format!("Runs {}", describe_field(sec, "second", None))
        } else {
            "Runs every minute".to_string()
        };
    }

    let mut parts = Vec::new();
    if fields.len() >= 6 && sec != "0" {
        parts.push(describe_field(sec, "second", None));
    }

    if let Some(step) = min.strip_prefix("*/") {
        parts.push(format!("Every {step} minutes"));
        if hr != "*" {
            parts.push(format!("during hour(s) {hr}"));
        }
    } else if hr != "*"
        && !hr.contains('/')
        && !hr.contains(',')
        && !hr.contains('-')
        && min.chars().all(|c| c.is_ascii_digit())
    {
        parts.push(format!("At {:0>2}:{:0>2}", hr, min));
    } else {
        parts.push(describe_field(min, "minute", None));
        if hr != "*" {
            parts.push(describe_field(hr, "hour", None));
        }
    }

    if dom != "*" && dom != "?" {
        parts.push(format!("on day {dom} of month"));
    }
    if mon != "*" {
        parts.push(format!(
            "in {}",
            describe_field(mon, "month", Some(&months))
        ));
    }
    if dow != "*" && dow != "?" {
        let day_desc = if let Ok(idx) = dow.parse::<usize>() {
            weekdays
                .get(idx)
                .map(|s| (*s).to_string())
                .unwrap_or_else(|| dow.to_string())
        } else {
            format!("weekday(s) {dow}")
        };
        parts.push(format!("on {day_desc}"));
    }

    parts.join(", ")
}

pub fn analyze_cron(expr: &str, now_ms: i64, count: usize) -> Result<CronAnalysis, ToolError> {
    let fields: Vec<&str> = expr.split_whitespace().collect();
    if fields.len() < 5 || fields.len() > 7 {
        return Err(ToolError::new(
            "CRON_FORMAT",
            format!(
                "Expected 5 (Unix), 6 (with seconds), or 7 cron fields; found {}",
                fields.len()
            ),
        ));
    }

    let normalized = if fields.len() == 5 {
        format!("0 {}", fields.join(" "))
    } else {
        fields.join(" ")
    };

    let schedule = Schedule::from_str(&normalized)
        .map_err(|e| ToolError::new("CRON_PARSE", format!("Invalid cron expression: {e}")))?;

    let anchor = DateTime::from_timestamp_millis(now_ms)
        .ok_or_else(|| ToolError::new("INVALID_TIME", "Invalid timestamp"))?;

    let next_runs = schedule
        .after(&anchor)
        .take(count.clamp(1, 50))
        .map(|dt| CronRunItem {
            iso_utc: dt.to_rfc3339(),
            epoch_ms: dt.timestamp_millis(),
        })
        .collect();

    Ok(CronAnalysis {
        normalized,
        field_count: fields.len(),
        description: build_human_description(&fields),
        next_runs,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_5_field_unix_cron_and_computes_next_runs() {
        // 2026-01-01T00:00:00Z = 1767225600000 ms
        let res = analyze_cron("*/15 * * * *", 1767225600000, 4).unwrap();
        assert_eq!(res.field_count, 5);
        assert_eq!(res.next_runs.len(), 4);
        assert_eq!(res.next_runs[0].iso_utc, "2026-01-01T00:15:00+00:00");
        assert!(res.description.contains("Every 15 minutes"));
    }
}
