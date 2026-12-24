import { base64ToBytes, bytesToBase64, randomBytes, utf8ToBytes } from './encoding.js';

export const ENVELOPE_FORMAT = 'EncryptionDemo-v1';
const PBKDF2_ITERATIONS = 250000;

async function deriveAesKeyFromPassphrase(passphrase, saltBytes, usages) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    utf8ToBytes(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function aesGcmEncrypt({ bytes, passphrase, inputType, filename, mimeType }) {
  if (!passphrase || !passphrase.length) {
    throw new Error('Enter a passphrase to encrypt with AES-GCM.');
  }

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const aesKey = await deriveAesKeyFromPassphrase(passphrase, salt, ['encrypt']);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    bytes
  );

  const cipherBytes = new Uint8Array(cipherBuffer);

  const envelope = {
    format: ENVELOPE_FORMAT,
    scheme: 'aes-gcm',
    kdf: {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt)
    },
    iv: bytesToBase64(iv),
    inputType,
    filename: filename || null,
    mimeType: mimeType || 'application/octet-stream',
    ciphertext: bytesToBase64(cipherBytes)
  };

  return {
    envelope,
    cipherBytes,
    saltBytes: salt,
    ivBytes: iv
  };
}

export async function aesGcmDecrypt(envelope, passphrase) {
  if (!envelope || envelope.format !== ENVELOPE_FORMAT || envelope.scheme !== 'aes-gcm') {
    throw new Error('This does not appear to be a valid EncryptionDemo AES-GCM payload.');
  }
  if (!passphrase || !passphrase.length) {
    throw new Error('Enter the passphrase used to encrypt this payload.');
  }

  const saltBytes = base64ToBytes(envelope.kdf?.salt || '');
  const ivBytes = base64ToBytes(envelope.iv || '');
  const cipherBytes = base64ToBytes(envelope.ciphertext || '');

  const aesKey = await deriveAesKeyFromPassphrase(passphrase, saltBytes, ['decrypt']);

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      aesKey,
      cipherBytes
    );
    return {
      bytes: new Uint8Array(plainBuffer),
      inputType: envelope.inputType || 'text',
      filename: envelope.filename || 'decrypted-file',
      mimeType: envelope.mimeType || 'application/octet-stream'
    };
  } catch {
    throw new Error('Decryption failed: wrong passphrase or the encrypted data was modified.');
  }
}
