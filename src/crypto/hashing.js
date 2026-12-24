import { bytesToBase64, bytesToHex, utf8ToBytes } from './encoding.js';

export async function computeHash(bytes, algorithm = 'SHA-256') {
  const digestBuffer = await crypto.subtle.digest(algorithm, bytes);
  const digestBytes = new Uint8Array(digestBuffer);
  return {
    algorithm,
    digestBytes,
    hex: bytesToHex(digestBytes),
    base64: bytesToBase64(digestBytes)
  };
}

export async function computeHmacSha256(bytes, secretKey) {
  if (!secretKey || !secretKey.length) {
    throw new Error('Enter a secret key to compute an HMAC-SHA256 tag.');
  }

  const key = await crypto.subtle.importKey(
    'raw',
    utf8ToBytes(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign('HMAC', key, bytes);
  const digestBytes = new Uint8Array(signatureBuffer);

  return {
    algorithm: 'HMAC-SHA256',
    digestBytes,
    hex: bytesToHex(digestBytes),
    base64: bytesToBase64(digestBytes)
  };
}

export function parseHashInput(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    throw new Error('Enter or load an expected hex hash digest.');
  }
  const firstLine = trimmed.split(/\r?\n/)[0].trim();
  const token = firstLine.split(/\s+/)[0].toLowerCase();
  if (!/^[0-9a-f]+$/.test(token)) {
    throw new Error('Expected digest must start with a valid hexadecimal hash.');
  }
  return token;
}

export async function verifyDigest({ bytes, expectedText, scheme, secretKey }) {
  const expectedHex = parseHashInput(expectedText);
  let computed;
  if (scheme === 'sha256') {
    computed = await computeHash(bytes, 'SHA-256');
  } else if (scheme === 'sha512') {
    computed = await computeHash(bytes, 'SHA-512');
  } else if (scheme === 'hmac-sha256') {
    computed = await computeHmacSha256(bytes, secretKey);
  } else {
    throw new Error('Unsupported hash algorithm.');
  }

  return {
    match: computed.hex === expectedHex,
    expectedHex,
    actualHex: computed.hex
  };
}
