const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });
const CHUNK_SIZE = 0x8000; // 32 KB chunks avoid call-stack limits on large binary files

export function utf8ToBytes(text) {
  return textEncoder.encode(text);
}

export function bytesToUtf8(bytes) {
  return textDecoder.decode(bytes);
}

export function tryBytesToUtf8(bytes) {
  try {
    return textDecoder.decode(bytes);
  } catch {
    return null;
  }
}

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i += CHUNK_SIZE) {
    const slice = arr.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64) {
  const cleaned = String(base64)
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  if (!cleaned) {
    return new Uint8Array(0);
  }

  const padded = cleaned.length % 4 === 0
    ? cleaned
    : cleaned + '='.repeat(4 - (cleaned.length % 4));

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    throw new Error('Invalid Base64 input. Make sure it only contains valid Base64 characters.');
  }
}

export function bytesToHex(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const hex = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    hex[i] = arr[i].toString(16).padStart(2, '0');
  }
  return hex.join('');
}

export function hexToBytes(hex) {
  const cleaned = String(hex).replace(/\s+/g, '').toLowerCase();
  if (cleaned.length % 2 !== 0 || !/^[0-9a-f]*$/.test(cleaned)) {
    throw new Error('Invalid hex string.');
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return bytes;
}

export function formatBytes(numBytes) {
  if (numBytes < 1024) return `${numBytes} B`;
  if (numBytes < 1024 * 1024) return `${(numBytes / 1024).toFixed(1)} KB`;
  return `${(numBytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function randomBytes(length) {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  return buf;
}
