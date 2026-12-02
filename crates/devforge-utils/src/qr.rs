use devforge_common::ToolError;
use qrcode::render::svg;
use qrcode::render::Renderer;
use qrcode::{Color, EcLevel, QrCode, Version};
use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct QrCodeResult {
    pub svg: String,
    pub modules: String,
    pub module_count: usize,
    pub quiet_zone: u32,
    pub version: i16,
    pub ec_level: String,
    pub byte_length: usize,
}

fn parse_ec_level(level: &str) -> Result<(EcLevel, &'static str), ToolError> {
    match level.trim().to_ascii_uppercase().as_str() {
        "L" => Ok((EcLevel::L, "L")),
        "M" | "" => Ok((EcLevel::M, "M")),
        "Q" => Ok((EcLevel::Q, "Q")),
        "H" => Ok((EcLevel::H, "H")),
        other => Err(ToolError::new(
            "QR_INVALID_EC",
            format!("Invalid error correction level '{other}'. Expected L, M, Q, or H."),
        )),
    }
}

fn validate_svg_color(raw: &str, allow_transparent: bool) -> Result<String, ToolError> {
    let trimmed = raw.trim();
    if allow_transparent && trimmed.eq_ignore_ascii_case("transparent") {
        return Ok("transparent".to_string());
    }
    let bytes = trimmed.as_bytes();
    let valid_hex = matches!(bytes.len(), 4 | 7 | 9)
        && bytes.first() == Some(&b'#')
        && bytes[1..].iter().all(|b| b.is_ascii_hexdigit());
    if valid_hex {
        Ok(trimmed.to_ascii_lowercase())
    } else {
        Err(ToolError::new(
            "QR_INVALID_COLOR",
            format!("Invalid hex color '{trimmed}'. Expected #RGB, #RRGGBB, or #RRGGBBAA."),
        ))
    }
}

/// Generate a QR code SVG and compact module bitstring using the Rust `qrcode` crate.
pub fn generate_qr(
    input: &str,
    ec_level: &str,
    quiet_zone: u32,
    min_size_px: u32,
    fg_color: &str,
    bg_color: &str,
) -> Result<QrCodeResult, ToolError> {
    if input.is_empty() {
        return Err(ToolError::new(
            "QR_EMPTY_INPUT",
            "Enter text, a URL, Wi-Fi config, or vCard data to generate a QR code.",
        ));
    }

    let (ec, ec_label) = parse_ec_level(ec_level)?;
    let fg = validate_svg_color(fg_color, false)?;
    let bg = validate_svg_color(bg_color, true)?;
    let clamped_margin = quiet_zone.min(12);
    let clamped_size = min_size_px.clamp(64, 4096);

    let code = QrCode::with_error_correction_level(input.as_bytes(), ec).map_err(|err| {
        ToolError::new(
            "QR_ENCODE_ERROR",
            format!("Unable to encode QR payload ({} bytes): {err}", input.len()),
        )
    })?;

    let colors = code.to_colors();
    let module_count = code.width();

    let mut renderer = Renderer::<svg::Color>::new(&colors, module_count, clamped_margin);
    renderer
        .quiet_zone(clamped_margin > 0)
        .min_dimensions(clamped_size, clamped_size)
        .dark_color(svg::Color(&fg))
        .light_color(svg::Color(&bg));
    let svg_xml = renderer.build();

    let mut modules = String::with_capacity(colors.len());
    for c in &colors {
        modules.push(if *c == Color::Dark { '1' } else { '0' });
    }

    let version = match code.version() {
        Version::Normal(v) | Version::Micro(v) => v,
    };

    Ok(QrCodeResult {
        svg: svg_xml,
        modules,
        module_count,
        quiet_zone: clamped_margin,
        version,
        ec_level: ec_label.to_string(),
        byte_length: input.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_valid_svg_and_modules() {
        let res = generate_qr(
            "https://forgedevbox.github.io/",
            "M",
            4,
            512,
            "#000000",
            "#ffffff",
        )
        .expect("should encode URL");
        assert!(res.svg.contains("<svg"));
        assert!(res.svg.contains("fill=\"#000000\""));
        assert!(res.svg.contains("fill=\"#ffffff\""));
        assert_eq!(res.ec_level, "M");
        assert_eq!(res.quiet_zone, 4);
        assert!(res.module_count >= 21);
        assert_eq!(res.modules.len(), res.module_count * res.module_count);
    }

    #[test]
    fn supports_transparent_bg_and_zero_quiet_zone() {
        let res = generate_qr("hello", "H", 0, 256, "#4f46e5", "transparent").unwrap();
        assert!(res.svg.contains("fill=\"transparent\""));
        assert!(res.svg.contains("fill=\"#4f46e5\""));
        assert_eq!(res.quiet_zone, 0);
        assert_eq!(res.ec_level, "H");
    }

    #[test]
    fn rejects_empty_input_and_invalid_colors() {
        let empty = generate_qr("", "M", 4, 256, "#000000", "#ffffff").unwrap_err();
        assert_eq!(empty.code, "QR_EMPTY_INPUT");

        let bad_color =
            generate_qr("abc", "M", 4, 256, "red\" onclick=\"alert(1)", "#ffffff").unwrap_err();
        assert_eq!(bad_color.code, "QR_INVALID_COLOR");
    }
}
