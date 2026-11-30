use base64::engine::general_purpose::{STANDARD, URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;
use devforge_common::ToolError;
use flate2::read::{DeflateDecoder, GzDecoder, ZlibDecoder};
use flate2::write::{DeflateEncoder, GzEncoder, ZlibEncoder};
use flate2::Compression;
use serde::Serialize;
use std::io::{Read, Write};

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct CompressionResult {
    pub output: String,
    pub raw_bytes: usize,
    pub compressed_bytes: usize,
    pub ratio_percent: f64,
    pub detected_algorithm: String,
}

pub fn compress_text(
    input: &str,
    algorithm: &str,
    output_encoding: &str,
) -> Result<CompressionResult, ToolError> {
    let raw = input.as_bytes();
    let compressed: Vec<u8> = match algorithm.to_ascii_lowercase().as_str() {
        "gzip" => {
            let mut enc = GzEncoder::new(Vec::new(), Compression::default());
            enc.write_all(raw)
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?;
            enc.finish()
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?
        }
        "zlib" => {
            let mut enc = ZlibEncoder::new(Vec::new(), Compression::default());
            enc.write_all(raw)
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?;
            enc.finish()
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?
        }
        "deflate" => {
            let mut enc = DeflateEncoder::new(Vec::new(), Compression::default());
            enc.write_all(raw)
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?;
            enc.finish()
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?
        }
        "brotli" | "br" => {
            let mut out = Vec::new();
            let mut params = brotli::enc::BrotliEncoderParams::default();
            params.quality = 6;
            brotli::BrotliCompress(&mut &raw[..], &mut out, &params)
                .map_err(|e| ToolError::new("COMPRESS_ERR", e.to_string()))?;
            out
        }
        other => {
            return Err(ToolError::new(
                "UNSUPPORTED_ALGO",
                format!("Unsupported compression algorithm: {other}"),
            ));
        }
    };

    let encoded = if output_encoding.eq_ignore_ascii_case("hex") {
        hex::encode(&compressed)
    } else {
        STANDARD.encode(&compressed)
    };

    let ratio_percent = if raw.is_empty() {
        0.0
    } else {
        ((1.0 - (compressed.len() as f64 / raw.len() as f64)) * 1000.0).round() / 10.0
    };

    Ok(CompressionResult {
        output: encoded,
        raw_bytes: raw.len(),
        compressed_bytes: compressed.len(),
        ratio_percent,
        detected_algorithm: algorithm.to_ascii_lowercase(),
    })
}

fn decode_payload_bytes(input: &str, encoding: &str) -> Result<Vec<u8>, ToolError> {
    let cleaned: String = input.chars().filter(|c| !c.is_whitespace()).collect();
    if encoding.eq_ignore_ascii_case("hex") {
        return hex::decode(&cleaned)
            .map_err(|e| ToolError::new("HEX_DECODE", e.to_string()));
    }
    if encoding.eq_ignore_ascii_case("auto")
        && cleaned.len() % 2 == 0
        && !cleaned.is_empty()
        && cleaned.bytes().all(|b| b.is_ascii_hexdigit())
    {
        if let Ok(b) = hex::decode(&cleaned) {
            return Ok(b);
        }
    }
    STANDARD
        .decode(&cleaned)
        .or_else(|_| URL_SAFE.decode(&cleaned))
        .or_else(|_| URL_SAFE_NO_PAD.decode(&cleaned))
        .map_err(|e| ToolError::new("BASE64_DECODE", e.to_string()))
}

pub fn decompress_payload(
    input: &str,
    algorithm: &str,
    input_encoding: &str,
) -> Result<CompressionResult, ToolError> {
    let compressed = decode_payload_bytes(input, input_encoding)?;
    let chosen_algo = if algorithm.eq_ignore_ascii_case("auto") {
        if compressed.len() >= 2 && compressed[0] == 0x1f && compressed[1] == 0x8b {
            "gzip"
        } else if compressed.len() >= 2 && compressed[0] == 0x78 {
            "zlib"
        } else {
            "deflate"
        }
    } else {
        algorithm
    };

    let mut decompressed = Vec::new();
    match chosen_algo.to_ascii_lowercase().as_str() {
        "gzip" => {
            let mut dec = GzDecoder::new(&compressed[..]);
            dec.read_to_end(&mut decompressed)
                .map_err(|e| ToolError::new("DECOMPRESS_ERR", e.to_string()))?;
        }
        "zlib" => {
            let mut dec = ZlibDecoder::new(&compressed[..]);
            dec.read_to_end(&mut decompressed)
                .map_err(|e| ToolError::new("DECOMPRESS_ERR", e.to_string()))?;
        }
        "deflate" => {
            let mut dec = DeflateDecoder::new(&compressed[..]);
            dec.read_to_end(&mut decompressed)
                .map_err(|e| ToolError::new("DECOMPRESS_ERR", e.to_string()))?;
        }
        "brotli" | "br" => {
            brotli::BrotliDecompress(&mut &compressed[..], &mut decompressed)
                .map_err(|e| ToolError::new("DECOMPRESS_ERR", e.to_string()))?;
        }
        other => {
            return Err(ToolError::new(
                "UNSUPPORTED_ALGO",
                format!("Unsupported compression algorithm: {other}"),
            ));
        }
    }

    let text = String::from_utf8(decompressed.clone())
        .map_err(|e| ToolError::new("UTF8_ERROR", e.to_string()))?;

    let ratio_percent = if decompressed.is_empty() {
        0.0
    } else {
        ((1.0 - (compressed.len() as f64 / decompressed.len() as f64)) * 1000.0).round() / 10.0
    };

    Ok(CompressionResult {
        output: text,
        raw_bytes: decompressed.len(),
        compressed_bytes: compressed.len(),
        ratio_percent,
        detected_algorithm: chosen_algo.to_ascii_lowercase(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrips_gzip_and_brotli() {
        let sample = "DevForge Rust WASM compression test! ".repeat(20);
        let gz = compress_text(&sample, "gzip", "base64").unwrap();
        assert!(gz.compressed_bytes < gz.raw_bytes);
        let back_gz = decompress_payload(&gz.output, "auto", "auto").unwrap();
        assert_eq!(back_gz.output, sample);
        assert_eq!(back_gz.detected_algorithm, "gzip");

        let br = compress_text(&sample, "brotli", "base64").unwrap();
        let back_br = decompress_payload(&br.output, "brotli", "base64").unwrap();
        assert_eq!(back_br.output, sample);
    }
}
