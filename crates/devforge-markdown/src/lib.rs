use ammonia::Builder;
use devforge_common::ToolError;
use pulldown_cmark::{html, CodeBlockKind, Event, HeadingLevel, Options, Parser, Tag, TagEnd};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct TocEntry {
    pub level: u8,
    pub text: String,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct MarkdownStats {
    pub words: usize,
    pub chars: usize,
    pub lines: usize,
    pub reading_minutes: usize,
    pub has_mermaid: bool,
    pub has_math: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct MarkdownRenderOutput {
    pub html: String,
    pub toc: Vec<TocEntry>,
    pub stats: MarkdownStats,
}

fn escape_html(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

fn slugify(text: &str) -> String {
    let mut slug = String::with_capacity(text.len());
    let mut prev_dash = false;
    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if (ch.is_whitespace() || ch == '-' || ch == '_') && !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
    }
    while slug.ends_with('-') {
        slug.pop();
    }
    if slug.is_empty() {
        "section".to_string()
    } else {
        slug
    }
}

fn heading_level_num(level: HeadingLevel) -> u8 {
    match level {
        HeadingLevel::H1 => 1,
        HeadingLevel::H2 => 2,
        HeadingLevel::H3 => 3,
        HeadingLevel::H4 => 4,
        HeadingLevel::H5 => 5,
        HeadingLevel::H6 => 6,
    }
}

pub fn render_markdown(input: &str) -> MarkdownRenderOutput {
    let options = Options::ENABLE_TABLES
        | Options::ENABLE_FOOTNOTES
        | Options::ENABLE_STRIKETHROUGH
        | Options::ENABLE_TASKLISTS
        | Options::ENABLE_HEADING_ATTRIBUTES
        | Options::ENABLE_MATH;

    let parser = Parser::new_ext(input, options);
    let mut events_out: Vec<Event<'_>> = Vec::new();
    let mut toc: Vec<TocEntry> = Vec::new();
    let mut slug_counts: HashMap<String, usize> = HashMap::new();
    let mut has_mermaid = false;
    let mut has_math = false;

    let mut heading_buf: Option<(u8, Vec<Event<'_>>, String)> = None;

    for event in parser {
        if let Some((lvl, ref mut inner_events, ref mut text_acc)) = heading_buf {
            match &event {
                Event::Text(t) | Event::Code(t) => {
                    text_acc.push_str(t);
                    inner_events.push(event);
                }
                Event::End(TagEnd::Heading(_)) => {
                    let base_slug = slugify(text_acc);
                    let count = slug_counts.entry(base_slug.clone()).or_insert(0);
                    let unique_id = if *count == 0 {
                        base_slug
                    } else {
                        format!("{base_slug}-{}", *count)
                    };
                    *count += 1;

                    toc.push(TocEntry {
                        level: lvl,
                        text: text_acc.trim().to_string(),
                        id: unique_id.clone(),
                    });

                    events_out.push(Event::Html(
                        format!("<h{lvl} id=\"{}\">", escape_html(&unique_id)).into(),
                    ));
                    events_out.append(inner_events);
                    events_out.push(Event::Html(format!("</h{lvl}>\n").into()));
                    heading_buf = None;
                }
                _ => inner_events.push(event),
            }
            continue;
        }

        match event {
            Event::Start(Tag::Heading { level, .. }) => {
                heading_buf = Some((heading_level_num(level), Vec::new(), String::new()));
            }
            Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(ref info))) => {
                let lang = info.split_whitespace().next().unwrap_or("").trim();
                if lang.eq_ignore_ascii_case("mermaid") {
                    has_mermaid = true;
                }
                let escaped_lang = escape_html(lang);
                events_out.push(Event::Html(
                    format!(
                        "<pre data-lang=\"{escaped_lang}\"><code data-lang=\"{escaped_lang}\">"
                    )
                    .into(),
                ));
            }
            Event::End(TagEnd::CodeBlock) => {
                events_out.push(Event::Html("</code></pre>\n".into()));
            }
            Event::InlineMath(tex) => {
                has_math = true;
                events_out.push(Event::Html(
                    format!("<span data-math=\"inline\">{}</span>", escape_html(&tex)).into(),
                ));
            }
            Event::DisplayMath(tex) => {
                has_math = true;
                events_out.push(Event::Html(
                    format!("<div data-math=\"display\">{}</div>\n", escape_html(&tex)).into(),
                ));
            }
            other => events_out.push(other),
        }
    }

    let mut raw_html = String::with_capacity(input.len() * 2);
    html::push_html(&mut raw_html, events_out.into_iter());

    let mut generic_attrs = HashSet::new();
    generic_attrs.insert("id");

    let mut cleaner = Builder::default();
    cleaner
        .add_tags(["input", "section", "sup"])
        .generic_attributes(generic_attrs)
        .add_tag_attributes("input", ["type", "checked", "disabled"])
        .add_tag_attributes("code", ["data-lang"])
        .add_tag_attributes("pre", ["data-lang"])
        .add_tag_attributes("span", ["data-math"])
        .add_tag_attributes("div", ["data-math"]);

    let sanitized_html = cleaner.clean(&raw_html).to_string();

    let words = input.split_whitespace().count();
    let chars = input.chars().count();
    let lines = if input.is_empty() {
        0
    } else {
        input.lines().count()
    };
    let reading_minutes = words.div_ceil(200).max(usize::from(words > 0));

    MarkdownRenderOutput {
        html: sanitized_html,
        toc,
        stats: MarkdownStats {
            words,
            chars,
            lines,
            reading_minutes,
            has_mermaid,
            has_math,
        },
    }
}

#[wasm_bindgen]
pub fn markdown_render(input: &str) -> Result<String, JsValue> {
    let out = render_markdown(input);
    serde_json::to_string(&out).map_err(|e| {
        JsValue::from_str(&ToolError::new("SERIALIZE", e.to_string()).to_json_string())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_gfm_toc_and_strips_xss() {
        let md = "# Hello World\n\n- [x] Done\n\n```mermaid\ngraph TD; A-->B;\n```\n\n<script>alert(1)</script><img src=x onerror=alert(2)>";
        let out = render_markdown(md);
        assert_eq!(out.toc.len(), 1);
        assert_eq!(out.toc[0].id, "hello-world");
        assert!(out.stats.has_mermaid);
        assert!(out.html.contains(r#"data-lang="mermaid""#));
        assert!(out.html.contains(r#"type="checkbox""#));
        assert!(!out.html.contains("<script>"));
        assert!(!out.html.contains("onerror"));
    }

    #[test]
    fn preserves_math_markers() {
        let md = "Inline $E = mc^2$ and block:\n\n$$\nx^2 + y^2 = z^2\n$$";
        let out = render_markdown(md);
        assert!(out.stats.has_math);
        assert!(out.html.contains(r#"data-math="inline""#));
        assert!(out.html.contains(r#"data-math="display""#));
    }
}
