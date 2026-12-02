export interface ToolError {
  code: string;
  message: string;
  line?: number | null;
  column?: number | null;
}

export interface SmartDetection {
  slug: string;
  label: string;
  confidence: number;
  reason: string;
}

export interface JsonStats {
  keys: number;
  nodes: number;
  max_depth: number;
  bytes_in: number;
  bytes_out: number;
}

export interface JsonProcessOutput {
  formatted: string;
  stats: JsonStats;
}

export interface ParsedUrlInfo {
  valid: boolean;
  normalized: string;
  scheme: string;
  username: string;
  host: string;
  port: number | null;
  path: string;
  query: string;
  fragment: string;
  params: Array<{ key: string; value: string }>;
}

export interface JwtSecurityNotice {
  level: 'critical' | 'warning' | 'info' | string;
  message: string;
}

export interface JwtDecodedOutput {
  header_json: string;
  payload_json: string;
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signing_input: string;
  signature_b64url: string;
  algorithm: string;
  token_type: string | null;
  key_id: string | null;
  exp: number | null;
  iat: number | null;
  nbf: number | null;
  notices: JwtSecurityNotice[];
}

export interface DiffSegment {
  tag: 'equal' | 'insert' | 'delete';
  value: string;
  old_index: number | null;
  new_index: number | null;
}

export interface DiffOutput {
  changes: DiffSegment[];
  unified_patch: string;
  stats: {
    insertions: number;
    deletions: number;
    unchanged: number;
  };
}

export interface HashReport {
  md5: string;
  sha1: string;
  sha256: string;
  sha384: string;
  sha512: string;
  sha3_256: string;
  blake3: string;
  crc32: string;
  hmac_sha256: string | null;
  hmac_sha512: string | null;
  byte_length: number;
}

export interface TocEntry {
  level: number;
  text: string;
  id: string;
}

export interface MarkdownRenderOutput {
  html: string;
  toc: TocEntry[];
  stats: {
    words: number;
    chars: number;
    lines: number;
    reading_minutes: number;
    has_mermaid: boolean;
    has_math: boolean;
  };
}

export interface RegexCaptureGroup {
  index: number;
  name: string | null;
  value: string | null;
  start_utf16: number | null;
  end_utf16: number | null;
}

export interface RegexMatchItem {
  index: number;
  value: string;
  start_utf16: number;
  end_utf16: number;
  groups: RegexCaptureGroup[];
}

export interface RegexTestOutput {
  match_count: number;
  truncated: boolean;
  matches: RegexMatchItem[];
  replaced: string | null;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: Array<{ path: string; message: string }>;
}

export interface CompressionResult {
  output: string;
  raw_bytes: number;
  compressed_bytes: number;
  ratio_percent: number;
  detected_algorithm: string;
}

export interface CronAnalysis {
  normalized: string;
  field_count: number;
  description: string;
  next_runs: Array<{ iso_utc: string; epoch_ms: number }>;
}

export interface CaseVariants {
  camel: string;
  pascal: string;
  snake: string;
  screaming_snake: string;
  kebab: string;
  title: string;
  train: string;
  lowercase: string;
  uppercase: string;
}

export interface UnicodeReport {
  total_chars: number;
  total_bytes: number;
  non_ascii_count: number;
  invisible_count: number;
  issues: Array<{
    index: number;
    code_point: string;
    name: string;
    category: string;
  }>;
  stripped: string;
}

export interface IdInspection {
  kind: string;
  valid: boolean;
  version: number | null;
  variant: string | null;
  timestamp_ms: number | null;
  notes: string;
}

export interface ColorAnalysis {
  hex: string;
  rgb: string;
  hsl: string;
  oklch: string;
  cmyk: string;
  r: number;
  g: number;
  b: number;
  luminance: number;
  tailwind_nearest: string;
}

export interface ContrastReport {
  fg: ColorAnalysis;
  bg: ColorAnalysis;
  ratio: number;
  aa_normal: boolean;
  aa_large: boolean;
  aaa_normal: boolean;
  aaa_large: boolean;
}

export interface QrCodeResult {
  svg: string;
  modules: string;
  module_count: number;
  quiet_zone: number;
  version: number;
  ec_level: string;
  byte_length: number;
}
