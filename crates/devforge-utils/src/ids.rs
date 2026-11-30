use devforge_common::ToolError;
use serde::Serialize;

const CROCKFORD: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const DEFAULT_NANOID_ALPHABET: &[u8] =
    b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";

fn format_uuid_bytes(b: &[u8; 16]) -> String {
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]
    )
}

fn encode_ulid(timestamp_ms: u64, rand10: &[u8]) -> String {
    let mut out = [b'0'; 26];
    let mut ts = timestamp_ms;
    for i in (0..10).rev() {
        out[i] = CROCKFORD[(ts & 0x1F) as usize];
        ts >>= 5;
    }

    // Encode 80 random bits (10 bytes) into 16 Crockford chars
    let mut val: u128 = 0;
    for &byte in rand10.iter().take(10) {
        val = (val << 8) | u128::from(byte);
    }
    for i in (10..26).rev() {
        out[i] = CROCKFORD[(val & 0x1F) as usize];
        val >>= 5;
    }
    String::from_utf8_lossy(&out).to_string()
}

pub fn generate_ids(
    kind: &str,
    count: usize,
    timestamp_ms: u64,
    entropy: &[u8],
    nanoid_len: usize,
) -> Result<Vec<String>, ToolError> {
    let n = count.clamp(1, 100);
    let mut out = Vec::with_capacity(n);

    for i in 0..n {
        let mut chunk = [0u8; 32];
        for (j, byte) in chunk.iter_mut().enumerate() {
            let idx = (i * 32 + j) % entropy.len().max(1);
            *byte = entropy.get(idx).copied().unwrap_or((i + j) as u8);
        }

        match kind.to_ascii_lowercase().as_str() {
            "uuidv4" | "uuid-v4" => {
                let mut b: [u8; 16] = chunk[..16].try_into().unwrap_or([0; 16]);
                b[6] = (b[6] & 0x0F) | 0x40;
                b[8] = (b[8] & 0x3F) | 0x80;
                out.push(format_uuid_bytes(&b));
            }
            "uuidv7" | "uuid-v7" => {
                let ts = timestamp_ms + (i as u64);
                let mut b: [u8; 16] = chunk[..16].try_into().unwrap_or([0; 16]);
                let ts_bytes = ts.to_be_bytes(); // 8 bytes, lowest 6 are 48-bit ms
                b[0..6].copy_from_slice(&ts_bytes[2..8]);
                b[6] = (b[6] & 0x0F) | 0x70;
                b[8] = (b[8] & 0x3F) | 0x80;
                out.push(format_uuid_bytes(&b));
            }
            "ulid" => {
                out.push(encode_ulid(timestamp_ms + (i as u64), &chunk[..10]));
            }
            "nanoid" => {
                let len = nanoid_len.clamp(4, 64);
                let mut s = String::with_capacity(len);
                for j in 0..len {
                    let b = entropy
                        .get((i * len + j) % entropy.len().max(1))
                        .copied()
                        .unwrap_or(j as u8);
                    s.push(DEFAULT_NANOID_ALPHABET[(b as usize) & 63] as char);
                }
                out.push(s);
            }
            other => {
                return Err(ToolError::new(
                    "UNKNOWN_ID_TYPE",
                    format!("Unsupported ID type: {other}"),
                ));
            }
        }
    }

    Ok(out)
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct IdInspection {
    pub kind: String,
    pub valid: bool,
    pub version: Option<u8>,
    pub variant: Option<String>,
    pub timestamp_ms: Option<i64>,
    pub notes: String,
}

fn decode_crockford_char(c: u8) -> Option<u8> {
    match c.to_ascii_uppercase() {
        b'0' | b'O' => Some(0),
        b'1' | b'I' | b'L' => Some(1),
        b'2' => Some(2),
        b'3' => Some(3),
        b'4' => Some(4),
        b'5' => Some(5),
        b'6' => Some(6),
        b'7' => Some(7),
        b'8' => Some(8),
        b'9' => Some(9),
        b'A' => Some(10),
        b'B' => Some(11),
        b'C' => Some(12),
        b'D' => Some(13),
        b'E' => Some(14),
        b'F' => Some(15),
        b'G' => Some(16),
        b'H' => Some(17),
        b'J' => Some(18),
        b'K' => Some(19),
        b'M' => Some(20),
        b'N' => Some(21),
        b'P' => Some(22),
        b'Q' => Some(23),
        b'R' => Some(24),
        b'S' => Some(25),
        b'T' => Some(26),
        b'V' => Some(27),
        b'W' => Some(28),
        b'X' => Some(29),
        b'Y' => Some(30),
        b'Z' => Some(31),
        _ => None,
    }
}

pub fn inspect_id(raw: &str) -> Result<IdInspection, ToolError> {
    let trimmed = raw.trim();
    let hex_only: String = trimmed.chars().filter(|c| *c != '-').collect();

    if hex_only.len() == 32 && hex_only.bytes().all(|b| b.is_ascii_hexdigit()) {
        let mut bytes = [0u8; 16];
        for i in 0..16 {
            bytes[i] = u8::from_str_radix(&hex_only[i * 2..i * 2 + 2], 16)
                .map_err(|e| ToolError::new("UUID_PARSE", e.to_string()))?;
        }
        let version = bytes[6] >> 4;
        let variant = match bytes[8] >> 6 {
            0b00 | 0b01 => "NCS",
            0b10 => "RFC 4122 / RFC 9562",
            _ => "Microsoft / Future",
        };
        let timestamp_ms = if version == 7 {
            let mut ts_bytes = [0u8; 8];
            ts_bytes[2..8].copy_from_slice(&bytes[0..6]);
            Some(u64::from_be_bytes(ts_bytes) as i64)
        } else {
            None
        };
        return Ok(IdInspection {
            kind: format!("UUID v{version}"),
            valid: true,
            version: Some(version),
            variant: Some(variant.to_string()),
            timestamp_ms,
            notes: if version == 7 {
                "Time-ordered UUID v7 with embedded 48-bit Unix millisecond timestamp".into()
            } else {
                format!("Standard UUID version {version}")
            },
        });
    }

    if trimmed.len() == 26 {
        let mut ts: u64 = 0;
        let bytes = trimmed.as_bytes();
        let mut valid_all = true;
        for (idx, &ch) in bytes.iter().enumerate() {
            if let Some(val) = decode_crockford_char(ch) {
                if idx < 10 {
                    ts = (ts << 5) | u64::from(val);
                }
            } else {
                valid_all = false;
                break;
            }
        }
        if valid_all {
            return Ok(IdInspection {
                kind: "ULID".into(),
                valid: true,
                version: None,
                variant: Some("Crockford Base32".into()),
                timestamp_ms: Some(ts as i64),
                notes: "26-char lexicographically sortable ULID with 48-bit ms timestamp".into(),
            });
        }
    }

    if trimmed.len() == 24 && trimmed.bytes().all(|b| b.is_ascii_hexdigit()) {
        let secs = u32::from_str_radix(&trimmed[0..8], 16)
            .map_err(|e| ToolError::new("OID_PARSE", e.to_string()))?;
        return Ok(IdInspection {
            kind: "MongoDB ObjectId".into(),
            valid: true,
            version: None,
            variant: Some("12-byte BSON ObjectId".into()),
            timestamp_ms: Some(i64::from(secs) * 1000),
            notes: "Embedded 4-byte big-endian Unix seconds timestamp".into(),
        });
    }

    Err(ToolError::new(
        "UNRECOGNIZED_ID",
        "Could not recognize UUID, ULID, or MongoDB ObjectId format",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_and_inspects_uuidv7_and_ulid() {
        let entropy = [7u8; 64];
        let ts = 1767225600123u64;
        let uuids = generate_ids("uuidv7", 1, ts, &entropy, 21).unwrap();
        let info = inspect_id(&uuids[0]).unwrap();
        assert_eq!(info.version, Some(7));
        assert_eq!(info.timestamp_ms, Some(ts as i64));

        let ulids = generate_ids("ulid", 1, ts, &entropy, 21).unwrap();
        let uinfo = inspect_id(&ulids[0]).unwrap();
        assert_eq!(uinfo.kind, "ULID");
        assert_eq!(uinfo.timestamp_ms, Some(ts as i64));
    }
}
