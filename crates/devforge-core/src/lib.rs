pub mod diff;
pub mod encoding;
pub mod hash;
pub mod json;
pub mod jwt;

use devforge_common::{detect_input, ToolError};
use serde::Serialize;
use wasm_bindgen::prelude::*;

fn to_js_err(err: ToolError) -> JsValue {
    JsValue::from_str(&err.to_json_string())
}

fn to_json_result<T: Serialize>(value: &T) -> Result<String, JsValue> {
    serde_json::to_string(value).map_err(|e| to_js_err(ToolError::new("SERIALIZE", e.to_string())))
}

#[wasm_bindgen]
pub fn detect_clipboard(input: &str) -> Result<String, JsValue> {
    to_json_result(&detect_input(input))
}

#[wasm_bindgen]
pub fn json_format(
    input: &str,
    indent: usize,
    use_tabs: bool,
    sort_keys: bool,
) -> Result<String, JsValue> {
    let out = json::format_json(input, indent, use_tabs, sort_keys).map_err(to_js_err)?;
    to_json_result(&out)
}

#[wasm_bindgen]
pub fn json_minify(input: &str) -> Result<String, JsValue> {
    let out = json::minify_json(input).map_err(to_js_err)?;
    to_json_result(&out)
}

#[wasm_bindgen]
pub fn json_repair(input: &str, indent: usize) -> Result<String, JsValue> {
    let out = json::repair_json(input, indent).map_err(to_js_err)?;
    to_json_result(&out)
}

#[wasm_bindgen]
pub fn json_query(input: &str, query: &str, indent: usize) -> Result<String, JsValue> {
    json::query_json_path(input, query, indent).map_err(to_js_err)
}

#[wasm_bindgen]
pub fn base64_encode_text(
    input: &str,
    url_safe: bool,
    no_pad: bool,
    wrap_76: bool,
) -> String {
    encoding::encode_base64(input.as_bytes(), url_safe, no_pad, wrap_76)
}

#[wasm_bindgen]
pub fn base64_encode_bytes(
    bytes: &[u8],
    url_safe: bool,
    no_pad: bool,
    wrap_76: bool,
) -> String {
    encoding::encode_base64(bytes, url_safe, no_pad, wrap_76)
}

#[wasm_bindgen]
pub fn base64_decode_text(input: &str) -> Result<String, JsValue> {
    let bytes = encoding::decode_base64(input).map_err(to_js_err)?;
    String::from_utf8(bytes)
        .map_err(|e| to_js_err(ToolError::new("UTF8_ERROR", e.to_string())))
}

#[wasm_bindgen]
pub fn base64_decode_bytes(input: &str) -> Result<Vec<u8>, JsValue> {
    encoding::decode_base64(input).map_err(to_js_err)
}

#[wasm_bindgen]
pub fn base32_encode_text(input: &str) -> String {
    encoding::encode_base32(input.as_bytes())
}

#[wasm_bindgen]
pub fn base32_decode_text(input: &str) -> Result<String, JsValue> {
    let bytes = encoding::decode_base32(input).map_err(to_js_err)?;
    String::from_utf8(bytes)
        .map_err(|e| to_js_err(ToolError::new("UTF8_ERROR", e.to_string())))
}

#[wasm_bindgen]
pub fn base58_encode_text(input: &str) -> String {
    encoding::encode_base58(input.as_bytes())
}

#[wasm_bindgen]
pub fn base58_decode_text(input: &str) -> Result<String, JsValue> {
    let bytes = encoding::decode_base58(input).map_err(to_js_err)?;
    String::from_utf8(bytes)
        .map_err(|e| to_js_err(ToolError::new("UTF8_ERROR", e.to_string())))
}

#[wasm_bindgen]
pub fn hex_encode_text(input: &str, uppercase: bool) -> String {
    encoding::encode_hex(input.as_bytes(), uppercase)
}

#[wasm_bindgen]
pub fn hex_decode_text(input: &str) -> Result<String, JsValue> {
    let bytes = encoding::decode_hex(input).map_err(to_js_err)?;
    String::from_utf8(bytes)
        .map_err(|e| to_js_err(ToolError::new("UTF8_ERROR", e.to_string())))
}

#[wasm_bindgen]
pub fn url_parse_info(input: &str) -> Result<String, JsValue> {
    let info = encoding::parse_url(input).map_err(to_js_err)?;
    to_json_result(&info)
}

#[wasm_bindgen]
pub fn url_encode_component(input: &str) -> String {
    encoding::encode_url_component(input)
}

#[wasm_bindgen]
pub fn url_decode_component(input: &str, plus_as_space: bool) -> Result<String, JsValue> {
    encoding::decode_url_component(input, plus_as_space).map_err(to_js_err)
}

#[wasm_bindgen]
pub fn jwt_decode(token: &str) -> Result<String, JsValue> {
    let decoded = jwt::decode_jwt(token).map_err(to_js_err)?;
    to_json_result(&decoded)
}

#[wasm_bindgen]
pub fn diff_compute(
    left: &str,
    right: &str,
    mode: &str,
    ignore_whitespace: bool,
    ignore_case: bool,
) -> Result<String, JsValue> {
    let out = diff::compute_diff(left, right, mode, ignore_whitespace, ignore_case);
    to_json_result(&out)
}

#[wasm_bindgen]
pub fn hash_compute_text(input: &str, hmac_key: Option<String>) -> Result<String, JsValue> {
    let key_bytes = hmac_key.as_ref().map(|k| k.as_bytes());
    let report = hash::hash_bytes(input.as_bytes(), key_bytes);
    to_json_result(&report)
}

#[wasm_bindgen]
pub fn hash_compute_bytes(bytes: &[u8], hmac_key: Option<String>) -> Result<String, JsValue> {
    let key_bytes = hmac_key.as_ref().map(|k| k.as_bytes());
    let report = hash::hash_bytes(bytes, key_bytes);
    to_json_result(&report)
}
