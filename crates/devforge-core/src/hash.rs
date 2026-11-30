use devforge_common::ToolError;
use hmac::{Hmac, Mac};
use md5::Md5;
use serde::Serialize;
use sha1::Sha1;
use sha2::{Digest, Sha256, Sha384, Sha512};
use sha3::Sha3_256;
use wasm_bindgen::prelude::*;

type HmacSha256 = Hmac<Sha256>;
type HmacSha512 = Hmac<Sha512>;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct HashReport {
    pub md5: String,
    pub sha1: String,
    pub sha256: String,
    pub sha384: String,
    pub sha512: String,
    pub sha3_256: String,
    pub blake3: String,
    pub crc32: String,
    pub hmac_sha256: Option<String>,
    pub hmac_sha512: Option<String>,
    pub byte_length: usize,
}

pub fn hash_bytes(data: &[u8], hmac_key: Option<&[u8]>) -> HashReport {
    let md5_val = hex::encode(Md5::digest(data));
    let sha1_val = hex::encode(Sha1::digest(data));
    let sha256_val = hex::encode(Sha256::digest(data));
    let sha384_val = hex::encode(Sha384::digest(data));
    let sha512_val = hex::encode(Sha512::digest(data));
    let sha3_256_val = hex::encode(Sha3_256::digest(data));
    let blake3_val = blake3::hash(data).to_hex().to_string();

    let mut crc = crc32fast::Hasher::new();
    crc.update(data);
    let crc32_val = format!("{:08x}", crc.finalize());

    let (hmac_sha256, hmac_sha512) = if let Some(key) = hmac_key {
        let mut h256 = HmacSha256::new_from_slice(key).expect("HMAC accepts any key length");
        h256.update(data);
        let h256_hex = hex::encode(h256.finalize().into_bytes());

        let mut h512 = HmacSha512::new_from_slice(key).expect("HMAC accepts any key length");
        h512.update(data);
        let h512_hex = hex::encode(h512.finalize().into_bytes());
        (Some(h256_hex), Some(h512_hex))
    } else {
        (None, None)
    };

    HashReport {
        md5: md5_val,
        sha1: sha1_val,
        sha256: sha256_val,
        sha384: sha384_val,
        sha512: sha512_val,
        sha3_256: sha3_256_val,
        blake3: blake3_val,
        crc32: crc32_val,
        hmac_sha256,
        hmac_sha512,
        byte_length: data.len(),
    }
}

enum StreamState {
    Md5(Md5),
    Sha1(Sha1),
    Sha256(Sha256),
    Sha512(Sha512),
    Sha3_256(Sha3_256),
    Blake3(Box<blake3::Hasher>),
    Crc32(crc32fast::Hasher),
}

#[wasm_bindgen]
pub struct StreamingHasher {
    inner: StreamState,
}

#[wasm_bindgen]
impl StreamingHasher {
    #[wasm_bindgen(constructor)]
    pub fn new(algorithm: &str) -> Result<StreamingHasher, JsValue> {
        let inner = match algorithm.to_ascii_lowercase().as_str() {
            "md5" => StreamState::Md5(Md5::new()),
            "sha1" => StreamState::Sha1(Sha1::new()),
            "sha256" => StreamState::Sha256(Sha256::new()),
            "sha512" => StreamState::Sha512(Sha512::new()),
            "sha3-256" | "sha3_256" => StreamState::Sha3_256(Sha3_256::new()),
            "blake3" => StreamState::Blake3(Box::new(blake3::Hasher::new())),
            "crc32" => StreamState::Crc32(crc32fast::Hasher::new()),
            other => {
                return Err(JsValue::from_str(
                    &ToolError::new("UNKNOWN_ALGO", format!("Unsupported algorithm: {other}"))
                        .to_json_string(),
                ));
            }
        };
        Ok(Self { inner })
    }

    pub fn update(&mut self, chunk: &[u8]) {
        match &mut self.inner {
            StreamState::Md5(h) => h.update(chunk),
            StreamState::Sha1(h) => h.update(chunk),
            StreamState::Sha256(h) => h.update(chunk),
            StreamState::Sha512(h) => h.update(chunk),
            StreamState::Sha3_256(h) => h.update(chunk),
            StreamState::Blake3(h) => {
                h.update(chunk);
            }
            StreamState::Crc32(h) => h.update(chunk),
        }
    }

    pub fn finalize_hex(self) -> String {
        match self.inner {
            StreamState::Md5(h) => hex::encode(h.finalize()),
            StreamState::Sha1(h) => hex::encode(h.finalize()),
            StreamState::Sha256(h) => hex::encode(h.finalize()),
            StreamState::Sha512(h) => hex::encode(h.finalize()),
            StreamState::Sha3_256(h) => hex::encode(h.finalize()),
            StreamState::Blake3(h) => h.finalize().to_hex().to_string(),
            StreamState::Crc32(h) => format!("{:08x}", h.finalize()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_known_test_vectors() {
        let report = hash_bytes(b"abc", Some(b"secret"));
        assert_eq!(report.md5, "900150983cd24fb0d6963f7d28e17f72");
        assert_eq!(
            report.sha256,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(report.crc32, "352441c2");
        assert!(report.hmac_sha256.is_some());
    }

    #[test]
    fn streaming_matches_one_shot() {
        let mut s = StreamingHasher::new("blake3").unwrap();
        s.update(b"hello ");
        s.update(b"world");
        let stream_hex = s.finalize_hex();
        let direct = hash_bytes(b"hello world", None).blake3;
        assert_eq!(stream_hex, direct);
    }
}
