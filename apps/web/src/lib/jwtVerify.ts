export interface JwtVerifyResult {
  supported: boolean;
  verified: boolean;
  message: string;
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(
    Math.ceil(b64url.length / 4) * 4,
    '='
  );
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const bytes = decodeBase64ToBytes(body);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const HMAC_HASH: Record<string, string> = {
  HS256: 'SHA-256',
  HS384: 'SHA-384',
  HS512: 'SHA-512',
};

const RSA_HASH: Record<string, { name: string; hash: string }> = {
  RS256: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
  RS384: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' },
  RS512: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' },
  PS256: { name: 'RSA-PSS', hash: 'SHA-256' },
  PS384: { name: 'RSA-PSS', hash: 'SHA-384' },
  PS512: { name: 'RSA-PSS', hash: 'SHA-512' },
};

const EC_CURVE: Record<string, { namedCurve: string; hash: string }> = {
  ES256: { namedCurve: 'P-256', hash: 'SHA-256' },
  ES384: { namedCurve: 'P-384', hash: 'SHA-384' },
  ES512: { namedCurve: 'P-521', hash: 'SHA-512' },
};

export async function verifyJwtSignatureLocal(params: {
  algorithm: string;
  signingInput: string;
  signatureB64url: string;
  keyInput: string;
  secretIsBase64?: boolean;
}): Promise<JwtVerifyResult> {
  const { algorithm, signingInput, signatureB64url, keyInput, secretIsBase64 } = params;
  const alg = algorithm.toUpperCase();

  if (!keyInput.trim()) {
    return {
      supported: true,
      verified: false,
      message: 'Enter a secret or public key to verify the signature locally.',
    };
  }

  const encoder = new TextEncoder();
  const dataBytes = encoder.encode(signingInput);
  const sigBytes = base64UrlToBytes(signatureB64url);

  try {
    if (alg in HMAC_HASH) {
      const secretBytes = secretIsBase64
        ? decodeBase64ToBytes(keyInput)
        : encoder.encode(keyInput);
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        secretBytes.buffer.slice(secretBytes.byteOffset, secretBytes.byteOffset + secretBytes.byteLength) as ArrayBuffer,
        { name: 'HMAC', hash: HMAC_HASH[alg] },
        false,
        ['verify']
      );
      const valid = await crypto.subtle.verify(
        'HMAC',
        cryptoKey,
        sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
        dataBytes
      );
      return {
        supported: true,
        verified: valid,
        message: valid ? `Valid ${alg} signature` : `Invalid ${alg} signature`,
      };
    }

    if (alg in RSA_HASH) {
      const spec = RSA_HASH[alg];
      const trimmed = keyInput.trim();
      const cryptoKey = trimmed.startsWith('{')
        ? await crypto.subtle.importKey(
            'jwk',
            JSON.parse(trimmed),
            { name: spec.name, hash: spec.hash },
            false,
            ['verify']
          )
        : await crypto.subtle.importKey(
            'spki',
            pemToArrayBuffer(trimmed),
            { name: spec.name, hash: spec.hash },
            false,
            ['verify']
          );

      const verifyAlg =
        spec.name === 'RSA-PSS'
          ? { name: 'RSA-PSS', saltLength: spec.hash === 'SHA-512' ? 64 : spec.hash === 'SHA-384' ? 48 : 32 }
          : spec.name;

      const valid = await crypto.subtle.verify(
        verifyAlg,
        cryptoKey,
        sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
        dataBytes
      );
      return {
        supported: true,
        verified: valid,
        message: valid ? `Valid ${alg} signature` : `Invalid ${alg} signature`,
      };
    }

    if (alg in EC_CURVE) {
      const spec = EC_CURVE[alg];
      const trimmed = keyInput.trim();
      const cryptoKey = trimmed.startsWith('{')
        ? await crypto.subtle.importKey(
            'jwk',
            JSON.parse(trimmed),
            { name: 'ECDSA', namedCurve: spec.namedCurve },
            false,
            ['verify']
          )
        : await crypto.subtle.importKey(
            'spki',
            pemToArrayBuffer(trimmed),
            { name: 'ECDSA', namedCurve: spec.namedCurve },
            false,
            ['verify']
          );

      const valid = await crypto.subtle.verify(
        { name: 'ECDSA', hash: spec.hash },
        cryptoKey,
        sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
        dataBytes
      );
      return {
        supported: true,
        verified: valid,
        message: valid ? `Valid ${alg} signature` : `Invalid ${alg} signature`,
      };
    }

    return {
      supported: false,
      verified: false,
      message: `Algorithm '${alg}' is decoded, but local WebCrypto verification supports HS*, RS*, PS*, and ES* algorithms.`,
    };
  } catch (err) {
    return {
      supported: true,
      verified: false,
      message: `Verification failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
