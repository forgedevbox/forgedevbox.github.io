use devforge_common::ToolError;
use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct ColorAnalysis {
    pub hex: String,
    pub rgb: String,
    pub hsl: String,
    pub oklch: String,
    pub cmyk: String,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub luminance: f64,
    pub tailwind_nearest: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct ContrastReport {
    pub fg: ColorAnalysis,
    pub bg: ColorAnalysis,
    pub ratio: f64,
    pub aa_normal: bool,
    pub aa_large: bool,
    pub aaa_normal: bool,
    pub aaa_large: bool,
}

fn srgb_to_linear(c: f64) -> f64 {
    if c <= 0.04045 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

fn linear_to_srgb(c: f64) -> f64 {
    let clamped = c.clamp(0.0, 1.0);
    if clamped <= 0.0031308 {
        clamped * 12.92
    } else {
        1.055 * clamped.powf(1.0 / 2.4) - 0.055
    }
}

fn rgb_to_hsl(r: u8, g: u8, b: u8) -> (f64, f64, f64) {
    let rf = f64::from(r) / 255.0;
    let gf = f64::from(g) / 255.0;
    let bf = f64::from(b) / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let l = (max + min) / 2.0;

    if (max - min).abs() < 1e-9 {
        return (0.0, 0.0, l * 100.0);
    }

    let d = max - min;
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let h = if (max - rf).abs() < 1e-9 {
        ((gf - bf) / d + if gf < bf { 6.0 } else { 0.0 }) * 60.0
    } else if (max - gf).abs() < 1e-9 {
        ((bf - rf) / d + 2.0) * 60.0
    } else {
        ((rf - gf) / d + 4.0) * 60.0
    };
    (h, s * 100.0, l * 100.0)
}

fn hsl_to_rgb(h: f64, s_pct: f64, l_pct: f64) -> (u8, u8, u8) {
    let h_norm = ((h % 360.0) + 360.0) % 360.0 / 360.0;
    let s = (s_pct / 100.0).clamp(0.0, 1.0);
    let l = (l_pct / 100.0).clamp(0.0, 1.0);

    if s == 0.0 {
        let v = (l * 255.0).round() as u8;
        return (v, v, v);
    }

    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;

    let hue_to_rgb = |t_in: f64| -> f64 {
        let mut t = t_in;
        if t < 0.0 {
            t += 1.0;
        }
        if t > 1.0 {
            t -= 1.0;
        }
        if t < 1.0 / 6.0 {
            return p + (q - p) * 6.0 * t;
        }
        if t < 0.5 {
            return q;
        }
        if t < 2.0 / 3.0 {
            return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
        }
        p
    };

    let r = (hue_to_rgb(h_norm + 1.0 / 3.0) * 255.0).round() as u8;
    let g = (hue_to_rgb(h_norm) * 255.0).round() as u8;
    let b = (hue_to_rgb(h_norm - 1.0 / 3.0) * 255.0).round() as u8;
    (r, g, b)
}

fn rgb_to_oklch(r: u8, g: u8, b: u8) -> (f64, f64, f64) {
    let lr = srgb_to_linear(f64::from(r) / 255.0);
    let lg = srgb_to_linear(f64::from(g) / 255.0);
    let lb = srgb_to_linear(f64::from(b) / 255.0);

    let l = (0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb).cbrt();
    let m = (0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb).cbrt();
    let s = (0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb).cbrt();

    let ok_l = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    let ok_a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    let ok_b = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

    let c = (ok_a * ok_a + ok_b * ok_b).sqrt();
    let mut h = ok_b.atan2(ok_a).to_degrees();
    if h < 0.0 {
        h += 360.0;
    }
    (ok_l * 100.0, c, if c < 1e-4 { 0.0 } else { h })
}

fn oklch_to_rgb(l_pct: f64, c: f64, h_deg: f64) -> (u8, u8, u8) {
    let ok_l = l_pct / 100.0;
    let h_rad = h_deg.to_radians();
    let ok_a = c * h_rad.cos();
    let ok_b = c * h_rad.sin();

    let l_ = ok_l + 0.3963377774 * ok_a + 0.2158037573 * ok_b;
    let m_ = ok_l - 0.1055613458 * ok_a - 0.0638541728 * ok_b;
    let s_ = ok_l - 0.0894841775 * ok_a - 1.2914855480 * ok_b;

    let l = l_ * l_ * l_;
    let m = m_ * m_ * m_;
    let s = s_ * s_ * s_;

    let lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    let lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    let lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    let r = (linear_to_srgb(lr) * 255.0).round() as u8;
    let g = (linear_to_srgb(lg) * 255.0).round() as u8;
    let b = (linear_to_srgb(lb) * 255.0).round() as u8;
    (r, g, b)
}

fn nearest_tailwind(r: u8, g: u8, b: u8) -> String {
    const PALETTE: &[(&str, u8, u8, u8)] = &[
        ("slate-950", 2, 6, 23),
        ("slate-500", 100, 116, 139),
        ("slate-50", 248, 250, 252),
        ("zinc-900", 24, 24, 27),
        ("zinc-100", 244, 244, 245),
        ("indigo-600", 79, 70, 229),
        ("indigo-500", 99, 102, 241),
        ("indigo-400", 129, 140, 248),
        ("emerald-500", 16, 185, 129),
        ("emerald-400", 52, 211, 153),
        ("rose-500", 244, 63, 94),
        ("amber-500", 245, 158, 11),
        ("sky-500", 14, 165, 233),
        ("violet-500", 139, 92, 246),
    ];

    let mut best_name = "custom";
    let mut best_dist = i64::MAX;
    for &(name, pr, pg, pb) in PALETTE {
        let dr = i64::from(r) - i64::from(pr);
        let dg = i64::from(g) - i64::from(pg);
        let db = i64::from(b) - i64::from(pb);
        let d = dr * dr + dg * dg + db * db;
        if d < best_dist {
            best_dist = d;
            best_name = name;
        }
    }
    best_name.to_string()
}

pub fn parse_color_rgb(raw: &str) -> Result<(u8, u8, u8), ToolError> {
    let s = raw.trim().to_ascii_lowercase();
    if let Some(hex) = s.strip_prefix('#') {
        if hex.len() == 3 {
            let cs: Vec<u8> = hex
                .bytes()
                .map(|b| u8::from_str_radix(&format!("{}{}", b as char, b as char), 16))
                .collect::<Result<Vec<_>, _>>()
                .map_err(|_| ToolError::new("COLOR_PARSE", "Invalid 3-digit hex color"))?;
            return Ok((cs[0], cs[1], cs[2]));
        }
        if hex.len() == 6 || hex.len() == 8 {
            let r = u8::from_str_radix(&hex[0..2], 16)
                .map_err(|_| ToolError::new("COLOR_PARSE", "Invalid hex red channel"))?;
            let g = u8::from_str_radix(&hex[2..4], 16)
                .map_err(|_| ToolError::new("COLOR_PARSE", "Invalid hex green channel"))?;
            let b = u8::from_str_radix(&hex[4..6], 16)
                .map_err(|_| ToolError::new("COLOR_PARSE", "Invalid hex blue channel"))?;
            return Ok((r, g, b));
        }
    }

    if let Some(inner) = s
        .strip_prefix("rgb(")
        .or_else(|| s.strip_prefix("rgba("))
        .and_then(|rest| rest.strip_suffix(')'))
    {
        let nums: Vec<f64> = inner
            .replace('/', " ")
            .replace(',', " ")
            .split_whitespace()
            .filter_map(|p| p.parse::<f64>().ok())
            .collect();
        if nums.len() >= 3 {
            return Ok((
                nums[0].clamp(0.0, 255.0).round() as u8,
                nums[1].clamp(0.0, 255.0).round() as u8,
                nums[2].clamp(0.0, 255.0).round() as u8,
            ));
        }
    }

    if let Some(inner) = s
        .strip_prefix("hsl(")
        .or_else(|| s.strip_prefix("hsla("))
        .and_then(|rest| rest.strip_suffix(')'))
    {
        let nums: Vec<f64> = inner
            .replace(['%', ',', '/', 'd', 'e', 'g'], " ")
            .split_whitespace()
            .filter_map(|p| p.parse::<f64>().ok())
            .collect();
        if nums.len() >= 3 {
            return Ok(hsl_to_rgb(nums[0], nums[1], nums[2]));
        }
    }

    if let Some(inner) = s
        .strip_prefix("oklch(")
        .and_then(|rest| rest.strip_suffix(')'))
    {
        let cleaned = inner.replace(',', " ");
        let parts: Vec<&str> = cleaned.split_whitespace().map(str::trim).collect();
        if parts.len() >= 3 {
            let l_pct = if let Some(p) = parts[0].strip_suffix('%') {
                p.parse::<f64>().unwrap_or(50.0)
            } else {
                parts[0].parse::<f64>().unwrap_or(0.5) * 100.0
            };
            let c = parts[1].parse::<f64>().unwrap_or(0.1);
            let h = parts[2]
                .trim_end_matches("deg")
                .parse::<f64>()
                .unwrap_or(0.0);
            return Ok(oklch_to_rgb(l_pct, c, h));
        }
    }

    Err(ToolError::new(
        "COLOR_PARSE",
        format!(
            "Unsupported color syntax: '{raw}'. Try #4f46e5, rgb(...), hsl(...), or oklch(...)."
        ),
    ))
}

pub fn analyze_color(raw: &str) -> Result<ColorAnalysis, ToolError> {
    let (r, g, b) = parse_color_rgb(raw)?;
    let hex = format!("#{r:02x}{g:02x}{b:02x}");
    let (h, s, l) = rgb_to_hsl(r, g, b);
    let (ok_l, ok_c, ok_h) = rgb_to_oklch(r, g, b);

    let rf = f64::from(r) / 255.0;
    let gf = f64::from(g) / 255.0;
    let bf = f64::from(b) / 255.0;
    let k = 1.0 - rf.max(gf).max(bf);
    let (c_pct, m_pct, y_pct) = if (1.0 - k).abs() < 1e-9 {
        (0.0, 0.0, 0.0)
    } else {
        (
            ((1.0 - rf - k) / (1.0 - k)) * 100.0,
            ((1.0 - gf - k) / (1.0 - k)) * 100.0,
            ((1.0 - bf - k) / (1.0 - k)) * 100.0,
        )
    };

    let luminance =
        0.2126 * srgb_to_linear(rf) + 0.7152 * srgb_to_linear(gf) + 0.0722 * srgb_to_linear(bf);

    Ok(ColorAnalysis {
        hex,
        rgb: format!("rgb({r}, {g}, {b})"),
        hsl: format!("hsl({:.0}, {:.0}%, {:.0}%)", h, s, l),
        oklch: format!("oklch({:.1}% {:.3} {:.1})", ok_l, ok_c, ok_h),
        cmyk: format!(
            "cmyk({:.0}%, {:.0}%, {:.0}%, {:.0}%)",
            c_pct,
            m_pct,
            y_pct,
            k * 100.0
        ),
        r,
        g,
        b,
        luminance,
        tailwind_nearest: nearest_tailwind(r, g, b),
    })
}

pub fn check_contrast(fg_raw: &str, bg_raw: &str) -> Result<ContrastReport, ToolError> {
    let fg = analyze_color(fg_raw)?;
    let bg = analyze_color(bg_raw)?;
    let l1 = fg.luminance.max(bg.luminance);
    let l2 = fg.luminance.min(bg.luminance);
    let ratio = ((l1 + 0.05) / (l2 + 0.05) * 100.0).round() / 100.0;

    Ok(ContrastReport {
        fg,
        bg,
        ratio,
        aa_normal: ratio >= 4.5,
        aa_large: ratio >= 3.0,
        aaa_normal: ratio >= 7.0,
        aaa_large: ratio >= 4.5,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_colors_and_wcag_contrast() {
        let rep = check_contrast("#ffffff", "#09090b").unwrap();
        assert!(rep.ratio > 19.0);
        assert!(rep.aaa_normal);

        let parsed = analyze_color("rgb(79, 70, 229)").unwrap();
        assert_eq!(parsed.hex, "#4f46e5");
        assert_eq!(parsed.tailwind_nearest, "indigo-600");
    }
}
