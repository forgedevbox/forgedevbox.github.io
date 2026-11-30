use devforge_common::ToolError;
use quick_xml::events::{BytesEnd, BytesStart, BytesText, Event};
use quick_xml::{Reader, Writer};
use serde_json::{Map, Value};
use std::collections::BTreeSet;
use std::io::Cursor;

fn xml_escape_text(val: &Value) -> String {
    match val {
        Value::Null => String::new(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::String(s) => s.clone(),
        _ => String::new(),
    }
}

fn parse_xml_to_value(input: &str) -> Result<Value, ToolError> {
    let mut reader = Reader::from_str(input);
    reader.config_mut().trim_text(true);

    #[derive(Debug)]
    struct XmlNode {
        name: String,
        attrs: Map<String, Value>,
        children: Vec<(String, Value)>,
        text: String,
    }

    let mut stack: Vec<XmlNode> = Vec::new();
    let mut root_map = Map::new();

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let mut attrs = Map::new();
                for attr in e.attributes().flatten() {
                    let k = format!("@{}", String::from_utf8_lossy(attr.key.as_ref()));
                    let v = attr
                        .unescape_value()
                        .map(|c| c.into_owned())
                        .unwrap_or_default();
                    attrs.insert(k, Value::String(v));
                }
                stack.push(XmlNode {
                    name,
                    attrs,
                    children: Vec::new(),
                    text: String::new(),
                });
            }
            Ok(Event::Empty(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let mut attrs = Map::new();
                for attr in e.attributes().flatten() {
                    let k = format!("@{}", String::from_utf8_lossy(attr.key.as_ref()));
                    let v = attr
                        .unescape_value()
                        .map(|c| c.into_owned())
                        .unwrap_or_default();
                    attrs.insert(k, Value::String(v));
                }
                let node_val = if attrs.is_empty() {
                    Value::String(String::new())
                } else {
                    Value::Object(attrs)
                };
                if let Some(parent) = stack.last_mut() {
                    parent.children.push((name, node_val));
                } else {
                    root_map.insert(name, node_val);
                }
            }
            Ok(Event::Text(e)) => {
                let txt = e
                    .unescape()
                    .map(|c| c.into_owned())
                    .unwrap_or_default();
                if let Some(top) = stack.last_mut() {
                    if !top.text.is_empty() && !txt.is_empty() {
                        top.text.push(' ');
                    }
                    top.text.push_str(&txt);
                }
            }
            Ok(Event::CData(e)) => {
                let txt = String::from_utf8_lossy(e.as_ref()).to_string();
                if let Some(top) = stack.last_mut() {
                    top.text.push_str(&txt);
                }
            }
            Ok(Event::End(_)) => {
                let Some(node) = stack.pop() else {
                    return Err(ToolError::new("XML_PARSE", "Unexpected closing XML tag"));
                };

                let node_val = if node.attrs.is_empty() && node.children.is_empty() {
                    Value::String(node.text)
                } else {
                    let mut map = node.attrs;
                    for (k, v) in node.children {
                        match map.get_mut(&k) {
                            Some(Value::Array(arr)) => arr.push(v),
                            Some(existing) => {
                                let prev = existing.clone();
                                *existing = Value::Array(vec![prev, v]);
                            }
                            None => {
                                map.insert(k, v);
                            }
                        }
                    }
                    if !node.text.is_empty() {
                        map.insert("#text".into(), Value::String(node.text));
                    }
                    Value::Object(map)
                };

                if let Some(parent) = stack.last_mut() {
                    parent.children.push((node.name, node_val));
                } else {
                    root_map.insert(node.name, node_val);
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => {
                return Err(ToolError::new(
                    "XML_PARSE",
                    format!("XML syntax error at byte {}: {e}", reader.error_position()),
                ));
            }
            _ => {}
        }
    }

    if !stack.is_empty() {
        return Err(ToolError::new("XML_PARSE", "Unclosed XML element"));
    }
    if root_map.is_empty() {
        return Err(ToolError::new("XML_PARSE", "No XML root element found"));
    }

    Ok(Value::Object(root_map))
}

fn write_xml_element(
    writer: &mut Writer<Cursor<Vec<u8>>>,
    tag: &str,
    val: &Value,
) -> Result<(), ToolError> {
    let safe_tag = if tag.is_empty() || tag.starts_with(|c: char| c.is_ascii_digit()) {
        format!("item_{tag}")
    } else {
        tag.replace(|c: char| !c.is_ascii_alphanumeric() && c != '_' && c != '-', "_")
    };

    match val {
        Value::Array(arr) => {
            for item in arr {
                write_xml_element(writer, &safe_tag, item)?;
            }
        }
        Value::Object(map) => {
            let mut start = BytesStart::new(&safe_tag);
            let mut child_entries = Vec::new();
            let mut text_node: Option<&str> = None;

            for (k, v) in map {
                if let Some(attr_name) = k.strip_prefix('@') {
                    start.push_attribute((attr_name, xml_escape_text(v).as_str()));
                } else if k == "#text" {
                    text_node = v.as_str();
                } else {
                    child_entries.push((k, v));
                }
            }

            if child_entries.is_empty() && text_node.is_none() {
                writer
                    .write_event(Event::Empty(start))
                    .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
            } else {
                writer
                    .write_event(Event::Start(start))
                    .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
                if let Some(t) = text_node {
                    writer
                        .write_event(Event::Text(BytesText::new(t)))
                        .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
                }
                for (ck, cv) in child_entries {
                    write_xml_element(writer, ck, cv)?;
                }
                writer
                    .write_event(Event::End(BytesEnd::new(&safe_tag)))
                    .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
            }
        }
        scalar => {
            writer
                .write_event(Event::Start(BytesStart::new(&safe_tag)))
                .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
            writer
                .write_event(Event::Text(BytesText::new(&xml_escape_text(scalar))))
                .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
            writer
                .write_event(Event::End(BytesEnd::new(&safe_tag)))
                .map_err(|e| ToolError::new("XML_WRITE", e.to_string()))?;
        }
    }
    Ok(())
}

fn serialize_value_to_xml(val: &Value, indent: usize) -> Result<String, ToolError> {
    let mut writer = Writer::new_with_indent(Cursor::new(Vec::new()), b' ', indent.clamp(1, 8));
    match val {
        Value::Object(map) if map.len() == 1 => {
            if let Some((k, v)) = map.iter().next() {
                write_xml_element(&mut writer, k, v)?;
            }
        }
        other => {
            write_xml_element(&mut writer, "root", other)?;
        }
    }
    let bytes = writer.into_inner().into_inner();
    let body = String::from_utf8(bytes).map_err(|e| ToolError::new("UTF8_ERROR", e.to_string()))?;
    Ok(format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n{body}"))
}

fn parse_csv_scalar(cell: &str) -> Value {
    let trimmed = cell.trim();
    if trimmed == "true" {
        Value::Bool(true)
    } else if trimmed == "false" {
        Value::Bool(false)
    } else if let Ok(i) = trimmed.parse::<i64>() {
        Value::Number(i.into())
    } else if let Ok(f) = trimmed.parse::<f64>() {
        serde_json::Number::from_f64(f)
            .map(Value::Number)
            .unwrap_or_else(|| Value::String(cell.to_string()))
    } else {
        Value::String(cell.to_string())
    }
}

fn parse_csv_to_value(input: &str) -> Result<Value, ToolError> {
    let mut rdr = csv::ReaderBuilder::new()
        .has_headers(true)
        .from_reader(input.as_bytes());
    let headers: Vec<String> = rdr
        .headers()
        .map_err(|e| ToolError::new("CSV_PARSE", e.to_string()))?
        .iter()
        .map(ToString::to_string)
        .collect();

    let mut rows = Vec::new();
    for rec in rdr.records() {
        let record = rec.map_err(|e| ToolError::new("CSV_PARSE", e.to_string()))?;
        let mut obj = Map::new();
        for (idx, h) in headers.iter().enumerate() {
            let cell = record.get(idx).unwrap_or("");
            obj.insert(h.clone(), parse_csv_scalar(cell));
        }
        rows.push(Value::Object(obj));
    }
    Ok(Value::Array(rows))
}

fn flatten_object(prefix: &str, val: &Value, out: &mut Map<String, Value>) {
    match val {
        Value::Object(map) => {
            for (k, v) in map {
                let next_key = if prefix.is_empty() {
                    k.clone()
                } else {
                    format!("{prefix}.{k}")
                };
                flatten_object(&next_key, v, out);
            }
        }
        Value::Array(arr) => {
            out.insert(
                prefix.to_string(),
                Value::String(serde_json::to_string(arr).unwrap_or_default()),
            );
        }
        other => {
            out.insert(prefix.to_string(), other.clone());
        }
    }
}

fn serialize_value_to_csv(val: &Value) -> Result<String, ToolError> {
    let rows: Vec<Value> = match val {
        Value::Array(arr) => arr.clone(),
        Value::Object(_) => vec![val.clone()],
        other => {
            let mut m = Map::new();
            m.insert("value".into(), other.clone());
            vec![Value::Object(m)]
        }
    };

    let mut flat_rows = Vec::with_capacity(rows.len());
    let mut header_set = BTreeSet::new();

    for row in &rows {
        let mut flat = Map::new();
        match row {
            Value::Object(_) => flatten_object("", row, &mut flat),
            other => {
                flat.insert("value".into(), other.clone());
            }
        }
        for k in flat.keys() {
            header_set.insert(k.clone());
        }
        flat_rows.push(flat);
    }

    let headers: Vec<String> = header_set.into_iter().collect();
    let mut wtr = csv::Writer::from_writer(Vec::new());
    wtr.write_record(&headers)
        .map_err(|e| ToolError::new("CSV_WRITE", e.to_string()))?;

    for row in flat_rows {
        let fields: Vec<String> = headers
            .iter()
            .map(|h| match row.get(h) {
                Some(Value::String(s)) => s.clone(),
                Some(Value::Null) | None => String::new(),
                Some(other) => other.to_string(),
            })
            .collect();
        wtr.write_record(&fields)
            .map_err(|e| ToolError::new("CSV_WRITE", e.to_string()))?;
    }

    let bytes = wtr
        .into_inner()
        .map_err(|e| ToolError::new("CSV_WRITE", e.to_string()))?;
    String::from_utf8(bytes).map_err(|e| ToolError::new("UTF8_ERROR", e.to_string()))
}

fn parse_env_to_value(input: &str) -> Result<Value, ToolError> {
    let mut map = Map::new();
    for line in input.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let cleaned = trimmed.strip_prefix("export ").unwrap_or(trimmed).trim();
        let Some((k, raw_v)) = cleaned.split_once('=') else {
            continue;
        };
        let key = k.trim();
        if key.is_empty() {
            continue;
        }
        let mut val = raw_v.trim();
        if (val.starts_with('"') && val.ends_with('"') && val.len() >= 2)
            || (val.starts_with('\'') && val.ends_with('\'') && val.len() >= 2)
        {
            val = &val[1..val.len() - 1];
        }
        map.insert(key.to_string(), Value::String(val.to_string()));
    }
    Ok(Value::Object(map))
}

fn serialize_value_to_env(val: &Value) -> Result<String, ToolError> {
    let mut flat = Map::new();
    match val {
        Value::Object(_) => flatten_object("", val, &mut flat),
        other => {
            flat.insert("VALUE".into(), other.clone());
        }
    }

    let mut lines = Vec::with_capacity(flat.len());
    for (k, v) in flat {
        let env_key = k
            .replace(['.', '-', ' '], "_")
            .to_ascii_uppercase();
        let raw_val = match v {
            Value::String(s) => s,
            Value::Null => String::new(),
            other => other.to_string(),
        };
        let needs_quotes = raw_val.contains(' ')
            || raw_val.contains('#')
            || raw_val.contains('\n')
            || raw_val.contains('"');
        if needs_quotes {
            lines.push(format!("{env_key}=\"{}\"", raw_val.replace('"', "\\\"")));
        } else {
            lines.push(format!("{env_key}={raw_val}"));
        }
    }
    Ok(lines.join("\n"))
}

pub fn parse_format(input: &str, format: &str) -> Result<Value, ToolError> {
    match format.to_ascii_lowercase().as_str() {
        "json" => serde_json::from_str::<Value>(input).map_err(|e| {
            ToolError::with_location("JSON_PARSE", e.to_string(), e.line(), e.column())
        }),
        "yaml" | "yml" => serde_yaml_ng::from_str::<Value>(input)
            .map_err(|e| ToolError::new("YAML_PARSE", e.to_string())),
        "toml" => {
            let tv: toml::Value = toml::from_str(input)
                .map_err(|e| ToolError::new("TOML_PARSE", e.to_string()))?;
            serde_json::to_value(tv).map_err(|e| ToolError::new("TOML_CONVERT", e.to_string()))
        }
        "xml" => parse_xml_to_value(input),
        "csv" => parse_csv_to_value(input),
        "env" => parse_env_to_value(input),
        other => Err(ToolError::new(
            "UNSUPPORTED_FORMAT",
            format!("Unsupported input format: {other}"),
        )),
    }
}

pub fn serialize_format(value: &Value, format: &str, indent: usize) -> Result<String, ToolError> {
    match format.to_ascii_lowercase().as_str() {
        "json" => {
            let indent_str = " ".repeat(indent.clamp(1, 8));
            let formatter = serde_json::ser::PrettyFormatter::with_indent(indent_str.as_bytes());
            let mut buf = Vec::new();
            let mut ser = serde_json::Serializer::with_formatter(&mut buf, formatter);
            serde::Serialize::serialize(value, &mut ser)
                .map_err(|e| ToolError::new("JSON_SERIALIZE", e.to_string()))?;
            String::from_utf8(buf).map_err(|e| ToolError::new("UTF8_ERROR", e.to_string()))
        }
        "yaml" | "yml" => serde_yaml_ng::to_string(value)
            .map_err(|e| ToolError::new("YAML_SERIALIZE", e.to_string())),
        "toml" => {
            let root_obj = match value {
                Value::Object(_) => value.clone(),
                other => {
                    let mut wrapper = Map::new();
                    wrapper.insert("items".into(), other.clone());
                    Value::Object(wrapper)
                }
            };
            let tv: toml::Value = serde_json::from_value(root_obj)
                .map_err(|e| ToolError::new("TOML_CONVERT", e.to_string()))?;
            toml::to_string_pretty(&tv)
                .map_err(|e| ToolError::new("TOML_SERIALIZE", e.to_string()))
        }
        "xml" => serialize_value_to_xml(value, indent),
        "csv" => serialize_value_to_csv(value),
        "env" => serialize_value_to_env(value),
        other => Err(ToolError::new(
            "UNSUPPORTED_FORMAT",
            format!("Unsupported output format: {other}"),
        )),
    }
}

pub fn convert_data_format(
    input: &str,
    from: &str,
    to: &str,
    indent: usize,
) -> Result<String, ToolError> {
    let val = parse_format(input, from)?;
    serialize_format(&val, to, indent)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_json_yaml_toml_xml_csv_env() {
        let json = r#"{"app":{"name":"DevForge","port":4321},"tags":["rust","wasm"]}"#;
        let yaml = convert_data_format(json, "json", "yaml", 2).unwrap();
        assert!(yaml.contains("name: DevForge"));

        let back_to_json = convert_data_format(&yaml, "yaml", "json", 2).unwrap();
        assert!(back_to_json.contains("\"port\": 4321"));

        let toml_out = convert_data_format(json, "json", "toml", 2).unwrap();
        assert!(toml_out.contains("[app]"));

        let xml_out = convert_data_format(json, "json", "xml", 2).unwrap();
        assert!(xml_out.contains("<name>DevForge</name>"));
        let from_xml = convert_data_format(&xml_out, "xml", "json", 2).unwrap();
        assert!(from_xml.contains("DevForge"));

        let env_out = convert_data_format(json, "json", "env", 2).unwrap();
        assert!(env_out.contains("APP_NAME=DevForge"));

        let csv_in = "id,name,active\n1,Ada,true\n2,Linus,false\n";
        let csv_json = convert_data_format(csv_in, "csv", "json", 2).unwrap();
        assert!(csv_json.contains("\"active\": true"));
    }
}
