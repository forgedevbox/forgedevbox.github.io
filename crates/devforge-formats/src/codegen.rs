use devforge_common::ToolError;
use heck::{ToPascalCase, ToSnakeCase};
use serde::Serialize;
use serde_json::{Map, Value};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
enum InferredType {
    Null,
    Boolean,
    Integer,
    Float,
    String,
    Array(Box<InferredType>),
    Struct(String),
    Union(Vec<InferredType>),
    Any,
}

struct CodegenCtx {
    structs: Vec<(String, Vec<(String, InferredType, bool)>)>,
    seen_names: BTreeSet<String>,
}

impl CodegenCtx {
    fn new() -> Self {
        Self {
            structs: Vec::new(),
            seen_names: BTreeSet::new(),
        }
    }

    fn unique_name(&mut self, hint: &str) -> String {
        let mut base = hint.to_pascal_case();
        if base.is_empty() || base.starts_with(|c: char| c.is_ascii_digit()) {
            base = format!("Type{base}");
        }
        if !self.seen_names.contains(&base) {
            self.seen_names.insert(base.clone());
            return base;
        }
        let mut idx = 2;
        loop {
            let candidate = format!("{base}{idx}");
            if !self.seen_names.contains(&candidate) {
                self.seen_names.insert(candidate.clone());
                return candidate;
            }
            idx += 1;
        }
    }

    fn merge_types(&mut self, types: Vec<InferredType>) -> InferredType {
        let mut set = BTreeSet::new();
        for t in types {
            match t {
                InferredType::Union(inner) => {
                    for u in inner {
                        set.insert(u);
                    }
                }
                other => {
                    set.insert(other);
                }
            }
        }
        if set.is_empty() {
            return InferredType::Any;
        }
        if set.len() == 1 {
            return set.into_iter().next().unwrap_or(InferredType::Any);
        }
        if set.len() == 2 && set.contains(&InferredType::Integer) && set.contains(&InferredType::Float)
        {
            return InferredType::Float;
        }
        InferredType::Union(set.into_iter().collect())
    }

    fn infer(&mut self, val: &Value, hint: &str) -> InferredType {
        match val {
            Value::Null => InferredType::Null,
            Value::Bool(_) => InferredType::Boolean,
            Value::Number(n) => {
                if n.is_i64() || n.is_u64() {
                    InferredType::Integer
                } else {
                    InferredType::Float
                }
            }
            Value::String(_) => InferredType::String,
            Value::Array(arr) => {
                if arr.is_empty() {
                    return InferredType::Array(Box::new(InferredType::Any));
                }
                // If array of objects, merge fields cleanly into one struct
                if arr.iter().all(|v| v.is_object()) {
                    let mut merged_fields: BTreeMap<String, Vec<&Value>> = BTreeMap::new();
                    for item in arr {
                        if let Value::Object(m) = item {
                            for (k, v) in m {
                                merged_fields.entry(k.clone()).or_default().push(v);
                            }
                        }
                    }
                    let struct_name = self.unique_name(&format!("{hint}Item"));
                    let mut fields = Vec::new();
                    for (k, vals) in merged_fields {
                        let optional = vals.len() < arr.len() || vals.iter().any(|v| v.is_null());
                        let non_null: Vec<InferredType> = vals
                            .into_iter()
                            .filter(|v| !v.is_null())
                            .map(|v| self.infer(v, &k))
                            .collect();
                        let field_ty = if non_null.is_empty() {
                            InferredType::Any
                        } else {
                            self.merge_types(non_null)
                        };
                        fields.push((k, field_ty, optional));
                    }
                    self.structs.push((struct_name.clone(), fields));
                    return InferredType::Array(Box::new(InferredType::Struct(struct_name)));
                }
                let item_types: Vec<InferredType> = arr
                    .iter()
                    .map(|v| self.infer(v, &format!("{hint}Item")))
                    .collect();
                InferredType::Array(Box::new(self.merge_types(item_types)))
            }
            Value::Object(map) => {
                let struct_name = self.unique_name(hint);
                let mut fields = Vec::new();
                for (k, v) in map {
                    let optional = v.is_null();
                    let ty = self.infer(v, k);
                    fields.push((k.clone(), ty, optional));
                }
                self.structs.push((struct_name.clone(), fields));
                InferredType::Struct(struct_name)
            }
        }
    }
}

fn ts_type(ty: &InferredType) -> String {
    match ty {
        InferredType::Null => "null".into(),
        InferredType::Boolean => "boolean".into(),
        InferredType::Integer | InferredType::Float => "number".into(),
        InferredType::String => "string".into(),
        InferredType::Any => "unknown".into(),
        InferredType::Struct(name) => name.clone(),
        InferredType::Array(inner) => {
            let s = ts_type(inner);
            if matches!(**inner, InferredType::Union(_)) {
                format!("({s})[]")
            } else {
                format!("{s}[]")
            }
        }
        InferredType::Union(items) => items.iter().map(ts_type).collect::<Vec<_>>().join(" | "),
    }
}

fn zod_type(ty: &InferredType) -> String {
    match ty {
        InferredType::Null => "z.null()".into(),
        InferredType::Boolean => "z.boolean()".into(),
        InferredType::Integer => "z.number().int()".into(),
        InferredType::Float => "z.number()".into(),
        InferredType::String => "z.string()".into(),
        InferredType::Any => "z.unknown()".into(),
        InferredType::Struct(name) => format!("{name}Schema"),
        InferredType::Array(inner) => format!("z.array({})", zod_type(inner)),
        InferredType::Union(items) => {
            let inner = items.iter().map(zod_type).collect::<Vec<_>>().join(", ");
            format!("z.union([{inner}])")
        }
    }
}

fn rust_type(ty: &InferredType, optional: bool) -> String {
    let base = match ty {
        InferredType::Null | InferredType::Any => "serde_json::Value".into(),
        InferredType::Boolean => "bool".into(),
        InferredType::Integer => "i64".into(),
        InferredType::Float => "f64".into(),
        InferredType::String => "String".into(),
        InferredType::Struct(name) => name.clone(),
        InferredType::Array(inner) => format!("Vec<{}>", rust_type(inner, false)),
        InferredType::Union(_) => "serde_json::Value".into(),
    };
    if optional && base != "serde_json::Value" {
        format!("Option<{base}>")
    } else {
        base
    }
}

fn go_type(ty: &InferredType) -> String {
    match ty {
        InferredType::Null | InferredType::Any | InferredType::Union(_) => "any".into(),
        InferredType::Boolean => "bool".into(),
        InferredType::Integer => "int64".into(),
        InferredType::Float => "float64".into(),
        InferredType::String => "string".into(),
        InferredType::Struct(name) => name.clone(),
        InferredType::Array(inner) => format!("[]{}", go_type(inner)),
    }
}

fn py_type(ty: &InferredType, optional: bool) -> String {
    let base = match ty {
        InferredType::Null => "None".into(),
        InferredType::Boolean => "bool".into(),
        InferredType::Integer => "int".into(),
        InferredType::Float => "float".into(),
        InferredType::String => "str".into(),
        InferredType::Any => "Any".into(),
        InferredType::Struct(name) => name.clone(),
        InferredType::Array(inner) => format!("list[{}]", py_type(inner, false)),
        InferredType::Union(items) => items
            .iter()
            .map(|t| py_type(t, false))
            .collect::<Vec<_>>()
            .join(" | "),
    };
    if optional && base != "None" {
        format!("{base} | None = None")
    } else {
        base
    }
}

fn value_to_json_schema(val: &Value) -> Value {
    let mut map = Map::new();
    match val {
        Value::Null => {
            map.insert("type".into(), Value::String("null".into()));
        }
        Value::Bool(_) => {
            map.insert("type".into(), Value::String("boolean".into()));
        }
        Value::Number(n) => {
            map.insert(
                "type".into(),
                Value::String(if n.is_i64() || n.is_u64() {
                    "integer".into()
                } else {
                    "number".into()
                }),
            );
        }
        Value::String(_) => {
            map.insert("type".into(), Value::String("string".into()));
        }
        Value::Array(arr) => {
            map.insert("type".into(), Value::String("array".into()));
            if let Some(first) = arr.first() {
                map.insert("items".into(), value_to_json_schema(first));
            }
        }
        Value::Object(obj) => {
            map.insert("type".into(), Value::String("object".into()));
            let mut props = Map::new();
            let mut required = Vec::new();
            for (k, v) in obj {
                props.insert(k.clone(), value_to_json_schema(v));
                if !v.is_null() {
                    required.push(Value::String(k.clone()));
                }
            }
            map.insert("properties".into(), Value::Object(props));
            if !required.is_empty() {
                map.insert("required".into(), Value::Array(required));
            }
        }
    }
    Value::Object(map)
}

pub fn generate_code(
    json_input: &str,
    target: &str,
    root_name: &str,
) -> Result<String, ToolError> {
    let root_val: Value = serde_json::from_str(json_input).map_err(|e| {
        ToolError::with_location("JSON_SYNTAX", e.to_string(), e.line(), e.column())
    })?;

    if target.eq_ignore_ascii_case("json-schema") {
        let mut schema = match value_to_json_schema(&root_val) {
            Value::Object(m) => m,
            _ => Map::new(),
        };
        schema.insert(
            "$schema".into(),
            Value::String("https://json-schema.org/draft/2020-12/schema".into()),
        );
        schema.insert(
            "title".into(),
            Value::String(if root_name.trim().is_empty() {
                "Root".into()
            } else {
                root_name.to_pascal_case()
            }),
        );
        return serde_json::to_string_pretty(&Value::Object(schema))
            .map_err(|e| ToolError::new("SERIALIZE", e.to_string()));
    }

    let clean_root = if root_name.trim().is_empty() {
        "Root"
    } else {
        root_name.trim()
    };

    let mut ctx = CodegenCtx::new();
    let root_ty = ctx.infer(&root_val, clean_root);

    let mut out = Vec::new();
    match target.to_ascii_lowercase().as_str() {
        "typescript" | "ts" => {
            for (name, fields) in &ctx.structs {
                let mut block = format!("export interface {name} {{\n");
                for (k, ty, opt) in fields {
                    let safe_key = if k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
                        k.clone()
                    } else {
                        serde_json::to_string(k).unwrap_or_else(|_| k.clone())
                    };
                    let q = if *opt { "?" } else { "" };
                    block.push_str(&format!("  {safe_key}{q}: {};\n", ts_type(ty)));
                }
                block.push('}');
                out.push(block);
            }
            if !matches!(root_ty, InferredType::Struct(_)) {
                out.push(format!(
                    "export type {} = {};",
                    clean_root.to_pascal_case(),
                    ts_type(&root_ty)
                ));
            }
        }
        "zod" => {
            out.push("import { z } from 'zod';\n".to_string());
            for (name, fields) in &ctx.structs {
                let mut block = format!("export const {name}Schema = z.object({{\n");
                for (k, ty, opt) in fields {
                    let safe_key = if k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
                        k.clone()
                    } else {
                        serde_json::to_string(k).unwrap_or_else(|_| k.clone())
                    };
                    let opt_suffix = if *opt { ".optional()" } else { "" };
                    block.push_str(&format!("  {safe_key}: {}{opt_suffix},\n", zod_type(ty)));
                }
                block.push_str("});");
                out.push(block);
            }
            if !matches!(root_ty, InferredType::Struct(_)) {
                out.push(format!(
                    "export const {}Schema = {};",
                    clean_root.to_pascal_case(),
                    zod_type(&root_ty)
                ));
            }
        }
        "rust" => {
            out.push("use serde::{Deserialize, Serialize};\n".to_string());
            for (name, fields) in &ctx.structs {
                let mut block = format!(
                    "#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct {name} {{\n"
                );
                for (k, ty, opt) in fields {
                    let snake = k.to_snake_case();
                    let field_name = if snake.is_empty() || snake == "type" || snake == "match" {
                        format!("r#{snake}")
                    } else {
                        snake.clone()
                    };
                    if snake != *k {
                        block.push_str(&format!("    #[serde(rename = {k:?})]\n"));
                    }
                    block.push_str(&format!("    pub {field_name}: {},\n", rust_type(ty, *opt)));
                }
                block.push('}');
                out.push(block);
            }
            if !matches!(root_ty, InferredType::Struct(_)) {
                out.push(format!(
                    "pub type {} = {};",
                    clean_root.to_pascal_case(),
                    rust_type(&root_ty, false)
                ));
            }
        }
        "go" => {
            for (name, fields) in &ctx.structs {
                let mut block = format!("type {name} struct {{\n");
                for (k, ty, _) in fields {
                    let go_field = k.to_pascal_case();
                    block.push_str(&format!(
                        "\t{go_field} {} `json:\"{k}\"`\n",
                        go_type(ty)
                    ));
                }
                block.push('}');
                out.push(block);
            }
            if !matches!(root_ty, InferredType::Struct(_)) {
                out.push(format!(
                    "type {} {}",
                    clean_root.to_pascal_case(),
                    go_type(&root_ty)
                ));
            }
        }
        "python" => {
            out.push("from typing import Any\nfrom pydantic import BaseModel\n".to_string());
            for (name, fields) in &ctx.structs {
                let mut block = format!("class {name}(BaseModel):\n");
                if fields.is_empty() {
                    block.push_str("    pass");
                } else {
                    for (k, ty, opt) in fields {
                        let py_field = k.to_snake_case();
                        block.push_str(&format!("    {py_field}: {}\n", py_type(ty, *opt)));
                    }
                }
                out.push(block.trim_end().to_string());
            }
        }
        other => {
            return Err(ToolError::new(
                "UNSUPPORTED_TARGET",
                format!("Unsupported target language: {other}"),
            ));
        }
    }

    Ok(out.join("\n\n"))
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SchemaValidationIssue {
    pub path: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SchemaValidationResult {
    pub valid: bool,
    pub errors: Vec<SchemaValidationIssue>,
}

fn resolve_ref<'a>(root_schema: &'a Value, ref_str: &str) -> Option<&'a Value> {
    let ptr = ref_str.strip_prefix('#')?;
    if ptr.is_empty() {
        return Some(root_schema);
    }
    root_schema.pointer(ptr)
}

fn matches_json_type(val: &Value, expected: &str) -> bool {
    match expected {
        "null" => val.is_null(),
        "boolean" => val.is_boolean(),
        "string" => val.is_string(),
        "integer" => val.as_i64().is_some() || val.as_u64().is_some(),
        "number" => val.is_number(),
        "array" => val.is_array(),
        "object" => val.is_object(),
        _ => true,
    }
}

fn validate_node(
    val: &Value,
    schema: &Value,
    root_schema: &Value,
    path: &str,
    errors: &mut Vec<SchemaValidationIssue>,
) {
    if let Some(ref_str) = schema.get("$ref").and_then(|v| v.as_str()) {
        if let Some(target) = resolve_ref(root_schema, ref_str) {
            validate_node(val, target, root_schema, path, errors);
        } else {
            errors.push(SchemaValidationIssue {
                path: path.to_string(),
                message: format!("Unresolved schema $ref '{ref_str}'"),
            });
        }
        return;
    }

    if let Some(type_val) = schema.get("type") {
        let valid_type = match type_val {
            Value::String(s) => matches_json_type(val, s),
            Value::Array(arr) => arr
                .iter()
                .filter_map(|v| v.as_str())
                .any(|t| matches_json_type(val, t)),
            _ => true,
        };
        if !valid_type {
            errors.push(SchemaValidationIssue {
                path: path.to_string(),
                message: format!("Expected type {type_val}"),
            });
            return;
        }
    }

    if let Some(const_val) = schema.get("const") {
        if val != const_val {
            errors.push(SchemaValidationIssue {
                path: path.to_string(),
                message: format!("Value must equal constant {const_val}"),
            });
        }
    }

    if let Some(Value::Array(enum_vals)) = schema.get("enum") {
        if !enum_vals.contains(val) {
            errors.push(SchemaValidationIssue {
                path: path.to_string(),
                message: "Value is not in allowed enum list".to_string(),
            });
        }
    }

    if let Some(s) = val.as_str() {
        let len = s.chars().count();
        if let Some(min_l) = schema.get("minLength").and_then(|v| v.as_u64()) {
            if (len as u64) < min_l {
                errors.push(SchemaValidationIssue {
                    path: path.to_string(),
                    message: format!("String length {len} is less than minLength {min_l}"),
                });
            }
        }
        if let Some(max_l) = schema.get("maxLength").and_then(|v| v.as_u64()) {
            if (len as u64) > max_l {
                errors.push(SchemaValidationIssue {
                    path: path.to_string(),
                    message: format!("String length {len} exceeds maxLength {max_l}"),
                });
            }
        }
    }

    if let Some(num) = val.as_f64() {
        if let Some(min_n) = schema.get("minimum").and_then(|v| v.as_f64()) {
            if num < min_n {
                errors.push(SchemaValidationIssue {
                    path: path.to_string(),
                    message: format!("{num} is less than minimum {min_n}"),
                });
            }
        }
        if let Some(max_n) = schema.get("maximum").and_then(|v| v.as_f64()) {
            if num > max_n {
                errors.push(SchemaValidationIssue {
                    path: path.to_string(),
                    message: format!("{num} exceeds maximum {max_n}"),
                });
            }
        }
    }

    if let Some(arr) = val.as_array() {
        if let Some(min_i) = schema.get("minItems").and_then(|v| v.as_u64()) {
            if (arr.len() as u64) < min_i {
                errors.push(SchemaValidationIssue {
                    path: path.to_string(),
                    message: format!("Array has {} items, minimum is {min_i}", arr.len()),
                });
            }
        }
        if let Some(max_i) = schema.get("maxItems").and_then(|v| v.as_u64()) {
            if (arr.len() as u64) > max_i {
                errors.push(SchemaValidationIssue {
                    path: path.to_string(),
                    message: format!("Array has {} items, maximum is {max_i}", arr.len()),
                });
            }
        }
        if let Some(item_schema) = schema.get("items") {
            for (idx, item) in arr.iter().enumerate() {
                validate_node(
                    item,
                    item_schema,
                    root_schema,
                    &format!("{path}[{idx}]"),
                    errors,
                );
            }
        }
    }

    if let Some(obj) = val.as_object() {
        if let Some(Value::Array(req)) = schema.get("required") {
            for r in req.iter().filter_map(|v| v.as_str()) {
                if !obj.contains_key(r) {
                    errors.push(SchemaValidationIssue {
                        path: format!("{path}.{r}"),
                        message: format!("Missing required property '{r}'"),
                    });
                }
            }
        }
        if let Some(Value::Object(props)) = schema.get("properties") {
            for (k, prop_schema) in props {
                if let Some(prop_val) = obj.get(k) {
                    validate_node(
                        prop_val,
                        prop_schema,
                        root_schema,
                        &format!("{path}.{k}"),
                        errors,
                    );
                }
            }
            if schema
                .get("additionalProperties")
                .and_then(|v| v.as_bool())
                == Some(false)
            {
                for k in obj.keys() {
                    if !props.contains_key(k) {
                        errors.push(SchemaValidationIssue {
                            path: format!("{path}.{k}"),
                            message: format!("Additional property '{k}' is not allowed"),
                        });
                    }
                }
            }
        }
    }
}

pub fn validate_json_schema(
    instance_str: &str,
    schema_str: &str,
) -> Result<SchemaValidationResult, ToolError> {
    let instance: Value = serde_json::from_str(instance_str).map_err(|e| {
        ToolError::with_location("JSON_SYNTAX", e.to_string(), e.line(), e.column())
    })?;
    let schema: Value = serde_json::from_str(schema_str).map_err(|e| {
        ToolError::with_location("SCHEMA_SYNTAX", e.to_string(), e.line(), e.column())
    })?;

    let mut errors = Vec::new();
    validate_node(&instance, &schema, &schema, "$", &mut errors);

    Ok(SchemaValidationResult {
        valid: errors.is_empty(),
        errors,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_typescript_and_rust_structs() {
        let json = r#"{"userId": 1, "active": true, "tags": ["rust"]}"#;
        let ts = generate_code(json, "typescript", "User").unwrap();
        assert!(ts.contains("export interface User"));
        assert!(ts.contains("userId: number;"));

        let rs = generate_code(json, "rust", "User").unwrap();
        assert!(rs.contains("pub struct User"));
        assert!(rs.contains("#[serde(rename = \"userId\")]"));
    }

    #[test]
    fn validates_against_json_schema() {
        let schema = r#"{"type":"object","required":["id"],"properties":{"id":{"type":"integer","minimum":1}}}"#;
        assert!(validate_json_schema(r#"{"id": 5}"#, schema).unwrap().valid);
        let bad = validate_json_schema(r#"{"id": 0}"#, schema).unwrap();
        assert!(!bad.valid);
        assert_eq!(bad.errors[0].path, "$.id");
    }
}
