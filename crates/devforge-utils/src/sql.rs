use sqlformat::{format, FormatOptions, Indent, QueryParams};

pub fn format_sql(input: &str, indent_spaces: u8, use_tabs: bool, uppercase: bool) -> String {
    let indent = if use_tabs {
        Indent::Tabs
    } else {
        Indent::Spaces(indent_spaces.clamp(1, 8))
    };

    let options = FormatOptions {
        indent,
        uppercase: Some(uppercase),
        ..FormatOptions::default()
    };

    format(input, &QueryParams::None, &options)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_sql_query() {
        let out = format_sql(
            "select id, email from users where active = true order by created_at desc;",
            2,
            false,
            true,
        );
        assert!(out.contains("SELECT"));
        assert!(out.contains("FROM"));
        assert!(out.contains("WHERE"));
    }
}
