pub mod color;
pub mod cron_tool;
pub mod ids;
pub mod qr;
pub mod sql;
pub mod text_utils;

use devforge_common::ToolError;
use serde::Serialize;
use wasm_bindgen::prelude::*;

fn to_js_err(err: ToolError) -> JsValue {
    JsValue::from_str(&err.to_json_string())
}

fn to_json_result<T: Serialize>(value: &T) -> Result<String, JsValue> {
    serde_json::to_string(value).map_err(|e| to_js_err(ToolError::new("SERIALIZE", e.to_string())))
}

#[wasm_bindgen]
pub fn sql_format(input: &str, indent_spaces: u8, use_tabs: bool, uppercase: bool) -> String {
    sql::format_sql(input, indent_spaces, use_tabs, uppercase)
}

#[wasm_bindgen]
pub fn cron_analyze(expr: &str, now_ms: f64, count: usize) -> Result<String, JsValue> {
    let res = cron_tool::analyze_cron(expr, now_ms as i64, count).map_err(to_js_err)?;
    to_json_result(&res)
}

#[wasm_bindgen]
pub fn text_cases(input: &str) -> Result<String, JsValue> {
    to_json_result(&text_utils::convert_all_cases(input))
}

#[wasm_bindgen]
pub fn text_line_op(input: &str, op: &str) -> String {
    text_utils::transform_lines(input, op)
}

#[wasm_bindgen]
pub fn text_unicode_inspect(input: &str) -> Result<String, JsValue> {
    to_json_result(&text_utils::inspect_unicode(input))
}

#[wasm_bindgen]
pub fn ids_generate(
    kind: &str,
    count: usize,
    timestamp_ms: f64,
    entropy: &[u8],
    nanoid_len: usize,
) -> Result<String, JsValue> {
    let list = ids::generate_ids(kind, count, timestamp_ms as u64, entropy, nanoid_len)
        .map_err(to_js_err)?;
    to_json_result(&list)
}

#[wasm_bindgen]
pub fn ids_inspect(raw: &str) -> Result<String, JsValue> {
    let res = ids::inspect_id(raw).map_err(to_js_err)?;
    to_json_result(&res)
}

#[wasm_bindgen]
pub fn color_contrast(fg: &str, bg: &str) -> Result<String, JsValue> {
    let res = color::check_contrast(fg, bg).map_err(to_js_err)?;
    to_json_result(&res)
}

#[wasm_bindgen]
pub fn qr_generate(
    input: &str,
    ec_level: &str,
    quiet_zone: u32,
    min_size_px: u32,
    fg_color: &str,
    bg_color: &str,
) -> Result<String, JsValue> {
    let res = qr::generate_qr(input, ec_level, quiet_zone, min_size_px, fg_color, bg_color)
        .map_err(to_js_err)?;
    to_json_result(&res)
}
