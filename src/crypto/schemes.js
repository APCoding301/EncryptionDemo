export const SCHEME_CATEGORIES = [
  {
    id: 'encoding',
    title: 'Encoding',
    subtitle: 'Not encryption — format conversion only'
  },
  {
    id: 'classical',
    title: 'Classical Ciphers',
    subtitle: 'Historical — educational only, easy to break'
  },
  {
    id: 'modern',
    title: 'Modern Encryption',
    subtitle: 'Strong & reversible with the right key'
  },
  {
    id: 'hashing',
    title: 'Cryptographic Hashing',
    subtitle: 'One-way digital fingerprints — cannot be decrypted'
  }
];

export const SCHEMES = {
  base64: {
    id: 'base64',
    name: 'Base64',
    category: 'encoding',
    tag: 'No key',
    supportsBinaryFile: true,
    reversible: 'Yes — anyone can decode (no key)',
    security: 'None (Encoding ≠ Encryption)',
    securityTone: 'warn',
    actionLabel: 'Encode as Base64',
    summary:
      'Base64 turns raw bytes or text into printable ASCII letters and digits so data can travel safely in text formats (like JSON or email). Anyone can reverse it immediately without a secret key.',
    pipeline: ['Input Bytes', '6-bit Grouping', 'Base64 Text']
  },
  caesar: {
    id: 'caesar',
    name: 'Caesar Cipher',
    category: 'classical',
    tag: 'Text only',
    supportsBinaryFile: false,
    reversible: 'Yes — with the shift number (1–25)',
    security: 'Broken (only 25 possible keys)',
    securityTone: 'bad',
    actionLabel: 'Encrypt with Caesar',
    summary:
      'Used in ancient Rome, the Caesar cipher shifts every A–Z letter forward by a fixed number of positions. Because there are only 25 shifts, a computer can try all of them in microseconds.',
    pipeline: ['Plaintext A–Z', '+ Fixed Shift', 'Shifted Text']
  },
  vigenere: {
    id: 'vigenere',
    name: 'Vigenère Cipher',
    category: 'classical',
    tag: 'Text only',
    supportsBinaryFile: false,
    reversible: 'Yes — with the keyword',
    security: 'Broken (vulnerable to frequency analysis)',
    securityTone: 'bad',
    actionLabel: 'Encrypt with Vigenère',
    summary:
      'Instead of one shift for the whole message, Vigenère uses a repeating keyword so the same letter can encrypt differently depending on its position. Still breakable with pattern analysis.',
    pipeline: ['Plaintext A–Z', '+ Repeating Keyword', 'Polyalphabetic Text']
  },
  'aes-gcm': {
    id: 'aes-gcm',
    name: 'AES-GCM',
    category: 'modern',
    tag: 'Passphrase',
    supportsBinaryFile: true,
    reversible: 'Yes — with the passphrase',
    security: 'Modern Standard (256-bit Authenticated)',
    securityTone: 'good',
    actionLabel: 'Encrypt with AES-GCM',
    summary:
      'AES-GCM is used in HTTPS, Wi-Fi, and disk encryption. Your passphrase is stretched with PBKDF2 + a random salt into a 256-bit key, and a fresh random IV guarantees identical inputs look completely different every time.',
    pipeline: ['Passphrase + Salt → PBKDF2', 'AES-256-GCM + Random IV', 'Ciphertext + Auth Tag']
  },
  'rsa-hybrid': {
    id: 'rsa-hybrid',
    name: 'RSA-OAEP / Hybrid',
    category: 'modern',
    tag: 'Public / Private Key',
    supportsBinaryFile: true,
    reversible: 'Yes — only with the Private Key',
    security: 'Modern Standard (RSA-2048 + AES-256)',
    securityTone: 'good',
    actionLabel: 'Encrypt with Hybrid RSA',
    summary:
      'Asymmetric encryption uses a Public Key to lock data and a separate Private Key to unlock it. Because RSA alone can only encrypt small chunks, real apps encrypt your data with a random AES key and wrap that key with RSA.',
    pipeline: ['Random AES Key', 'Encrypted Data (AES-GCM)', '+ Key Wrapped with RSA Public Key']
  },
  sha256: {
    id: 'sha256',
    name: 'SHA-256',
    category: 'hashing',
    tag: 'One-way',
    supportsBinaryFile: true,
    reversible: 'No — one-way fingerprint',
    security: 'Modern Standard (256-bit Digest)',
    securityTone: 'good',
    actionLabel: 'Compute SHA-256 Hash',
    summary:
      'SHA-256 creates a fixed 64-character hex fingerprint for any text or file. Changing even a single bit completely scrambles the hash (the avalanche effect), and you cannot work backward to recover the original data.',
    pipeline: ['Any Size Input', 'SHA-256 Compression', 'Fixed 256-bit Digest']
  },
  sha512: {
    id: 'sha512',
    name: 'SHA-512',
    category: 'hashing',
    tag: 'One-way',
    supportsBinaryFile: true,
    reversible: 'No — one-way fingerprint',
    security: 'Modern Standard (512-bit Digest)',
    securityTone: 'good',
    actionLabel: 'Compute SHA-512 Hash',
    summary:
      'Like SHA-256, SHA-512 produces an irreversible digital fingerprint—this time 512 bits (128 hex characters) long, offering an even larger margin against collisions.',
    pipeline: ['Any Size Input', 'SHA-512 Compression', 'Fixed 512-bit Digest']
  },
  'hmac-sha256': {
    id: 'hmac-sha256',
    name: 'HMAC-SHA256',
    category: 'hashing',
    tag: 'Keyed Hash',
    supportsBinaryFile: true,
    reversible: 'No — verifies authenticity with key',
    security: 'Modern Standard (Keyed Authentication)',
    securityTone: 'good',
    actionLabel: 'Compute HMAC-SHA256',
    summary:
      'A regular SHA-256 hash only checks if data changed; anyone could recompute it. HMAC mixes a secret key into SHA-256 so only someone with the same secret key can produce or verify the tag.',
    pipeline: ['Input + Secret Key', 'Inner & Outer SHA-256', '256-bit Auth Tag']
  }
};

export const SCHEME_LIST = Object.values(SCHEMES);
