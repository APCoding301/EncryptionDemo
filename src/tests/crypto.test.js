import { base64ToBytes, bytesToBase64, bytesToHex, utf8ToBytes, bytesToUtf8 } from '../crypto/encoding.js';
import { caesarDecrypt, caesarEncrypt, vigenereDecrypt, vigenereEncrypt } from '../crypto/classical.js';
import { aesGcmDecrypt, aesGcmEncrypt } from '../crypto/symmetric.js';
import { generateRsaKeyPair, rsaHybridDecrypt, rsaHybridEncrypt } from '../crypto/asymmetric.js';
import { computeHash, computeHmacSha256, verifyDigest } from '../crypto/hashing.js';

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

function assertEqual(actual, expected, msg = '') {
  if (actual !== expected) {
    throw new Error(`${msg} Expected "${expected}", got "${actual}"`);
  }
}

function assertBytesEqual(actual, expected, msg = '') {
  if (actual.length !== expected.length) {
    throw new Error(`${msg} Length mismatch: ${actual.length} vs ${expected.length}`);
  }
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== expected[i]) {
      throw new Error(`${msg} Byte mismatch at index ${i}`);
    }
  }
}

async function assertRejects(promise, msg = '') {
  let rejected = false;
  try {
    await promise;
  } catch {
    rejected = true;
  }
  if (!rejected) {
    throw new Error(msg || 'Expected promise to reject.');
  }
}

test('Base64 encodes & decodes UTF-8 and binary bytes cleanly', () => {
  const sample = utf8ToBytes('Hello, CipherLab! 🔐');
  const b64 = bytesToBase64(sample);
  const decoded = base64ToBytes(b64);
  assertBytesEqual(decoded, sample);
  assertEqual(bytesToUtf8(decoded), 'Hello, CipherLab! 🔐');

  // Large binary array (> 64KB) chunking test
  const large = new Uint8Array(100000);
  for (let i = 0; i < large.length; i++) large[i] = i % 251;
  assertBytesEqual(base64ToBytes(bytesToBase64(large)), large);
});

test('Caesar cipher round-trips and preserves case & punctuation', () => {
  const msg = 'Attack at Dawn! (123)';
  const enc = caesarEncrypt(msg, 3);
  assertEqual(enc, 'Dwwdfn dw Gdzq! (123)');
  assertEqual(caesarDecrypt(enc, 3), msg);
  assertEqual(caesarDecrypt(caesarEncrypt(msg, 29), 29), msg);
});

test('Vigenere cipher round-trips with mixed case and symbols', () => {
  const msg = 'Hello, World! 2026';
  const enc = vigenereEncrypt(msg, 'KEY');
  assertEqual(enc, 'Rijvs, Uyvjn! 2026');
  assertEqual(vigenereDecrypt(enc, 'KEY'), msg);
});

test('AES-GCM encrypt/decrypt round-trip & rejects wrong passphrase', async () => {
  const plain = utf8ToBytes('Secret payload for AES-GCM');
  const res = await aesGcmEncrypt({
    bytes: plain,
    passphrase: 'correct-horse-battery-staple',
    inputType: 'text',
    filename: null,
    mimeType: 'text/plain'
  });

  const dec = await aesGcmDecrypt(res.envelope, 'correct-horse-battery-staple');
  assertBytesEqual(dec.bytes, plain);

  await assertRejects(
    aesGcmDecrypt(res.envelope, 'wrong-passphrase'),
    'AES-GCM should reject wrong passphrase'
  );
});

test('RSA-OAEP Hybrid encrypt/decrypt round-trip & rejects wrong key', async () => {
  const pair1 = await generateRsaKeyPair();
  const pair2 = await generateRsaKeyPair();
  const binaryPayload = new Uint8Array(5000);
  crypto.getRandomValues(binaryPayload);

  const enc = await rsaHybridEncrypt({
    bytes: binaryPayload,
    publicKeyPem: pair1.publicKeyPem,
    inputType: 'file',
    filename: 'sample.bin',
    mimeType: 'application/octet-stream'
  });

  const dec = await rsaHybridDecrypt(enc.envelope, pair1.privateKeyPem);
  assertBytesEqual(dec.bytes, binaryPayload);
  assertEqual(dec.filename, 'sample.bin');

  await assertRejects(
    rsaHybridDecrypt(enc.envelope, pair2.privateKeyPem),
    'RSA-Hybrid should reject mismatched private key'
  );
});

test('SHA-256 and SHA-512 match standard NIST vectors for "abc"', async () => {
  const abc = utf8ToBytes('abc');
  const sha256 = await computeHash(abc, 'SHA-256');
  assertEqual(
    sha256.hex,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );

  const sha512 = await computeHash(abc, 'SHA-512');
  assertEqual(
    sha512.hex,
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f'
  );
});

test('HMAC-SHA256 matches RFC 4231 test vector #2 and verifies', async () => {
  const key = 'Jefe';
  const data = utf8ToBytes('what do ya want for nothing?');
  const hmac = await computeHmacSha256(data, key);
  assertEqual(
    hmac.hex,
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'
  );

  const ok = await verifyDigest({
    bytes: data,
    expectedText: `${hmac.hex}  test.txt`,
    scheme: 'hmac-sha256',
    secretKey: key
  });
  assertEqual(ok.match, true);

  const bad = await verifyDigest({
    bytes: data,
    expectedText: hmac.hex,
    scheme: 'hmac-sha256',
    secretKey: 'wrong-key'
  });
  assertEqual(bad.match, false);
});

async function runAll() {
  const resultsEl = document.getElementById('results');
  const summaryEl = document.getElementById('summary');
  let passed = 0;

  for (const t of tests) {
    const li = document.createElement('li');
    try {
      await t.fn();
      passed++;
      li.textContent = `PASS: ${t.name}`;
    } catch (err) {
      li.textContent = `FAIL: ${t.name} — ${err.message}`;
    }
    resultsEl.appendChild(li);
  }

  const allPass = passed === tests.length;
  summaryEl.className = `summary ${allPass ? 'pass' : 'fail'}`;
  summaryEl.textContent = `${passed} / ${tests.length} tests passed`;
  window.__TEST_RESULTS__ = { passed, total: tests.length, allPass };
}

runAll();
