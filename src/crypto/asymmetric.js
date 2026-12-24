import { base64ToBytes, bytesToBase64, randomBytes } from './encoding.js';
import { ENVELOPE_FORMAT } from './symmetric.js';

function arrayBufferToPem(buffer, label) {
  const b64 = bytesToBase64(new Uint8Array(buffer));
  const lines = b64.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

function pemToBytes(pem, expectedLabel) {
  const cleaned = String(pem || '')
    .replace(new RegExp(`-----BEGIN ${expectedLabel}-----`, 'g'), '')
    .replace(new RegExp(`-----END ${expectedLabel}-----`, 'g'), '')
    .replace(/\s+/g, '');

  if (!cleaned) {
    throw new Error(`Missing or invalid ${expectedLabel} PEM block.`);
  }
  return base64ToBytes(cleaned);
}

export async function generateRsaKeyPair() {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    true,
    ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
  );

  const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);

  return {
    publicKeyPem: arrayBufferToPem(spki, 'PUBLIC KEY'),
    privateKeyPem: arrayBufferToPem(pkcs8, 'PRIVATE KEY')
  };
}

async function importRsaPublicKey(publicKeyPem) {
  try {
    const spkiBytes = pemToBytes(publicKeyPem, 'PUBLIC KEY');
    return await crypto.subtle.importKey(
      'spki',
      spkiBytes,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['wrapKey']
    );
  } catch {
    throw new Error('Invalid RSA Public Key. Generate a key pair or paste a valid PEM PUBLIC KEY.');
  }
}

async function importRsaPrivateKey(privateKeyPem) {
  try {
    const pkcs8Bytes = pemToBytes(privateKeyPem, 'PRIVATE KEY');
    return await crypto.subtle.importKey(
      'pkcs8',
      pkcs8Bytes,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['unwrapKey']
    );
  } catch {
    throw new Error('Invalid RSA Private Key. Paste the matching PEM PRIVATE KEY.');
  }
}

export async function rsaHybridEncrypt({ bytes, publicKeyPem, inputType, filename, mimeType }) {
  const rsaPublicKey = await importRsaPublicKey(publicKeyPem);

  // Generate an ephemeral 256-bit AES-GCM key so arbitrary-length text or large files work seamlessly.
  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt']
  );

  const wrappedKeyBuffer = await crypto.subtle.wrapKey(
    'raw',
    aesKey,
    rsaPublicKey,
    { name: 'RSA-OAEP' }
  );

  const iv = randomBytes(12);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    bytes
  );

  const wrappedKeyBytes = new Uint8Array(wrappedKeyBuffer);
  const cipherBytes = new Uint8Array(cipherBuffer);

  const envelope = {
    format: ENVELOPE_FORMAT,
    scheme: 'rsa-hybrid',
    rsaAlgorithm: 'RSA-OAEP-SHA256',
    wrappedKey: bytesToBase64(wrappedKeyBytes),
    iv: bytesToBase64(iv),
    inputType,
    filename: filename || null,
    mimeType: mimeType || 'application/octet-stream',
    ciphertext: bytesToBase64(cipherBytes)
  };

  return {
    envelope,
    wrappedKeyBytes,
    ivBytes: iv,
    cipherBytes
  };
}

export async function rsaHybridDecrypt(envelope, privateKeyPem) {
  if (!envelope || envelope.format !== ENVELOPE_FORMAT || envelope.scheme !== 'rsa-hybrid') {
    throw new Error('This does not appear to be a valid EncryptionDemo RSA-Hybrid payload.');
  }

  const rsaPrivateKey = await importRsaPrivateKey(privateKeyPem);
  const wrappedKeyBytes = base64ToBytes(envelope.wrappedKey || '');
  const ivBytes = base64ToBytes(envelope.iv || '');
  const cipherBytes = base64ToBytes(envelope.ciphertext || '');

  try {
    const aesKey = await crypto.subtle.unwrapKey(
      'raw',
      wrappedKeyBytes,
      rsaPrivateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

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
    throw new Error('Decryption failed: wrong private key or the encrypted data was modified.');
  }
}
