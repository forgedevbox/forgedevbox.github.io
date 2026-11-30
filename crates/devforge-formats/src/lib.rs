pub mod codegen;
pub mod compress;
pub mod convert;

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
pub fn formats_convert(
    input: &str,
    from: &str,
    to: &str,
    indent: usize,
) -> Result<String, JsValue> {
    convert::convert_data_format(input, from, to, indent).map_err(to_js_err)
}

#[wasm_bindgen]
pub fn json_codegen(
    json_input: &str,
    target: &str,
    root_name: &str,
) -> Result<String, JsValue> {
    codegen::generate_code(json_input, target, root_name).map_err(to_js_err)
}

#[wasm_bindgen]
pub fn json_validate_schema(instance: &str, schema: &str) -> Result<String, JsValue> {
    let res = codegen::validate_json_schema(instance, schema).map_err(to_js_err)?;
    to_json_result(&res)
}

#[wasm_bindgen]
pub fn payload_compress(
    input: &str,
    algorithm: &str,
    output_encoding: &str,
) -> Result<String, JsValue> {
    let res = compress::compress_text(input, algorithm, output_encoding).map_err(to_js_err)?;
    to_json_result(&res)
}

#[wasm_bindgen]
pub fn payload_decompress(
    input: &str,
    algorithm: &str,
    input_encoding: &str,
) -> Result<String, JsValue> {
    let res = compress::decompress_payload(input, algorithm, input_encoding).map_err(to_js_err)?;
    to_json_result(&res)
}
