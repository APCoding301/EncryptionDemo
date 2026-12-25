import {
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  formatBytes,
  tryBytesToUtf8,
  utf8ToBytes
} from './crypto/encoding.js';
import {
  caesarDecrypt,
  caesarEncrypt,
  vigenereDecrypt,
  vigenereEncrypt
} from './crypto/classical.js';
import { aesGcmDecrypt, aesGcmEncrypt, ENVELOPE_FORMAT } from './crypto/symmetric.js';
import {
  generateRsaKeyPair,
  rsaHybridDecrypt,
  rsaHybridEncrypt
} from './crypto/asymmetric.js';
import {
  computeHash,
  computeHmacSha256,
  verifyDigest
} from './crypto/hashing.js';
import { SCHEME_CATEGORIES, SCHEMES } from './crypto/schemes.js';
import { isTextFile, readFileAsBytes, saveGeneratedFile } from './utils/fileSave.js';
import { createAnimationController } from './ui/animations.js';

const PREVIEW_CHAR_LIMIT = 8000;
const animationController = createAnimationController(document.getElementById('animation-container'));

const state = {
  mode: 'encrypt', // 'encrypt' | 'decrypt'
  inputSource: 'text', // 'text' | 'file'
  plainText: '',
  selectedFile: null, // { name, size, type, bytes, isText }
  selectedScheme: null,

  // Scheme parameters
  caesarShift: 3,
  vigenereKey: 'SECRET',
  aesPassphrase: '',
  hmacKey: '',
  rsaPublicKeyPem: '',
  rsaPrivateKeyPem: '',

  // Output from encrypt/hash
  output: null, // { schemeId, views: [{ id, label, text }], activeView, saveContent, saveFilename, saveMimeType, breakdown }

  // Decrypt/verify state
  decryptScheme: 'auto',
  decryptLoadedFile: null, // { name, text }
  verifySource: 'text',
  verifyFile: null, // { name, size, bytes }
  decryptedFileResult: null // { bytes, filename, mimeType }
};

const $ = (id) => document.getElementById(id);

function show(el, visible) {
  el.classList.toggle('hidden', !visible);
}

function setAlert(el, message, tone = 'error') {
  if (!message) {
    el.textContent = '';
    el.className = 'alert hidden';
    return;
  }
  el.textContent = message;
  el.className = `alert ${tone === 'success' ? 'alert-success' : 'alert-error'}`;
}

function getBaseFilename(filename) {
  if (!filename) return 'encrypted-message';
  return filename;
}

function hasInput() {
  if (state.inputSource === 'text') {
    return state.plainText.length > 0;
  }
  return Boolean(state.selectedFile);
}

function isBinaryFileInput() {
  return state.inputSource === 'file' && state.selectedFile && !state.selectedFile.isText;
}

function resetOutput() {
  state.output = null;
  animationController.clear();
  show($('animation-card'), false);
  show($('step3-card'), false);
  setAlert($('encrypt-error'), '');
  setAlert($('save-status'), '');
}

function renderMode() {
  const isEncrypt = state.mode === 'encrypt';
  $('mode-encrypt-btn').classList.toggle('is-active', isEncrypt);
  $('mode-decrypt-btn').classList.toggle('is-active', !isEncrypt);
  show($('encrypt-view'), isEncrypt);
  show($('decrypt-view'), !isEncrypt);
}

function renderInputPanel() {
  const isText = state.inputSource === 'text';
  $('input-tab-text').classList.toggle('is-active', isText);
  $('input-tab-text').setAttribute('aria-selected', String(isText));
  $('input-tab-file').classList.toggle('is-active', !isText);
  $('input-tab-file').setAttribute('aria-selected', String(!isText));

  show($('text-input-panel'), isText);
  show($('file-input-panel'), !isText);

  const bytesLen = utf8ToBytes(state.plainText).length;
  $('text-stats').textContent = `${state.plainText.length} characters · ${formatBytes(bytesLen)}`;
  show($('clear-text-btn'), state.plainText.length > 0);

  if (state.selectedFile) {
    show($('dropzone-empty'), false);
    show($('dropzone-selected'), true);
    $('selected-file-name').textContent = state.selectedFile.name;
    $('selected-file-meta').textContent = `${formatBytes(state.selectedFile.size)} · ${state.selectedFile.type || 'binary file'}`;
  } else {
    show($('dropzone-empty'), true);
    show($('dropzone-selected'), false);
  }

  const ready = hasInput();
  show($('step2-card'), ready);
  if (!ready) {
    resetOutput();
  } else {
    renderSchemeGroups();
    if (state.selectedScheme && isBinaryFileInput() && !SCHEMES[state.selectedScheme].supportsBinaryFile) {
      state.selectedScheme = null;
    }
    renderSelectedSchemeDetails();
  }
}

function renderSchemeGroups() {
  const container = $('scheme-groups');
  container.textContent = '';
  const binaryFile = isBinaryFileInput();

  for (const cat of SCHEME_CATEGORIES) {
    const groupEl = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'scheme-group-head';
    const h3 = document.createElement('h3');
    h3.textContent = cat.title;
    const sub = document.createElement('span');
    sub.textContent = cat.subtitle;
    head.append(h3, sub);

    const grid = document.createElement('div');
    grid.className = 'scheme-grid';

    for (const scheme of Object.values(SCHEMES)) {
      if (scheme.category !== cat.id) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      const disabled = binaryFile && !scheme.supportsBinaryFile;
      btn.disabled = disabled;
      btn.className = `scheme-pill${state.selectedScheme === scheme.id ? ' is-selected' : ''}`;
      if (disabled) {
        btn.title = 'Classical letter ciphers only work on text, not binary files.';
      }

      const nameEl = document.createElement('span');
      nameEl.className = 'scheme-pill-name';
      nameEl.textContent = scheme.name;

      const tagEl = document.createElement('span');
      tagEl.className = 'scheme-pill-tag';
      tagEl.textContent = disabled ? 'Text files only' : scheme.tag;

      btn.append(nameEl, tagEl);
      btn.addEventListener('click', () => {
        state.selectedScheme = scheme.id;
        resetOutput();
        renderSchemeGroups();
        renderSelectedSchemeDetails();
      });

      grid.appendChild(btn);
    }

    groupEl.append(head, grid);
    container.appendChild(groupEl);
  }
}

function createPassphraseField({ id, label, value, placeholder, onInput, allowGenerate }) {
  const wrap = document.createElement('div');
  const head = document.createElement('div');
  head.className = 'field-header';
  const lbl = document.createElement('label');
  lbl.className = 'field-label';
  lbl.htmlFor = id;
  lbl.textContent = label;
  head.appendChild(lbl);

  if (allowGenerate) {
    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'link-btn';
    genBtn.textContent = 'Generate strong passphrase';
    genBtn.addEventListener('click', () => {
      const words = new Uint32Array(4);
      crypto.getRandomValues(words);
      const generated = Array.from(words, (n) => (n % 9000 + 1000).toString(36)).join('-');
      input.value = generated;
      onInput(generated);
    });
    head.appendChild(genBtn);
  }

  const row = document.createElement('div');
  row.className = 'password-row';

  const input = document.createElement('input');
  input.id = id;
  input.type = 'password';
  input.className = 'input';
  input.value = value;
  input.placeholder = placeholder;
  input.addEventListener('input', () => onInput(input.value));

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'btn btn-secondary';
  toggle.textContent = 'Show';
  toggle.addEventListener('click', () => {
    const hidden = input.type === 'password';
    input.type = hidden ? 'text' : 'password';
    toggle.textContent = hidden ? 'Hide' : 'Show';
  });

  row.append(input, toggle);
  wrap.append(head, row);
  return wrap;
}

function renderSelectedSchemeDetails() {
  const scheme = state.selectedScheme ? SCHEMES[state.selectedScheme] : null;
  const explainer = $('scheme-explainer');
  const options = $('scheme-options');
  const actionRow = $('encrypt-action-row');

  if (!scheme) {
    show(explainer, false);
    show(options, false);
    show(actionRow, false);
    return;
  }

  show(explainer, true);
  $('explainer-title').textContent = scheme.name;
  const secEl = $('explainer-security');
  secEl.textContent = scheme.security;
  secEl.className = `tone-pill tone-${scheme.securityTone}`;
  $('explainer-summary').textContent = scheme.summary;
  $('explainer-reversible').textContent = scheme.reversible;

  const pipeEl = $('explainer-pipeline');
  pipeEl.textContent = '';
  scheme.pipeline.forEach((step, idx) => {
    if (idx > 0) {
      const arrow = document.createElement('span');
      arrow.className = 'pipe-arrow';
      arrow.textContent = '→';
      pipeEl.appendChild(arrow);
    }
    const chip = document.createElement('span');
    chip.className = 'pipe-chip';
    chip.textContent = step;
    pipeEl.appendChild(chip);
  });

  options.textContent = '';
  if (scheme.id === 'caesar') {
    const row = document.createElement('div');
    const lbl = document.createElement('label');
    lbl.className = 'field-label';
    lbl.htmlFor = 'caesar-shift-range';
    lbl.textContent = 'Shift Amount (1–25)';

    const rangeRow = document.createElement('div');
    rangeRow.className = 'range-row';
    const range = document.createElement('input');
    range.id = 'caesar-shift-range';
    range.type = 'range';
    range.min = '1';
    range.max = '25';
    range.value = String(state.caesarShift);
    const val = document.createElement('span');
    val.className = 'range-value';
    val.textContent = String(state.caesarShift);
    range.addEventListener('input', () => {
      state.caesarShift = Number(range.value);
      val.textContent = String(state.caesarShift);
    });

    rangeRow.append(range, val);
    row.append(lbl, rangeRow);
    options.appendChild(row);
  } else if (scheme.id === 'vigenere') {
    const row = document.createElement('div');
    const lbl = document.createElement('label');
    lbl.className = 'field-label';
    lbl.htmlFor = 'vigenere-key-input';
    lbl.textContent = 'Keyword (letters A–Z)';
    const input = document.createElement('input');
    input.id = 'vigenere-key-input';
    input.type = 'text';
    input.className = 'input';
    input.value = state.vigenereKey;
    input.placeholder = 'e.g., SECRET';
    input.addEventListener('input', () => {
      state.vigenereKey = input.value;
    });
    row.append(lbl, input);
    options.appendChild(row);
  } else if (scheme.id === 'aes-gcm') {
    options.appendChild(
      createPassphraseField({
        id: 'aes-passphrase-input',
        label: 'Encryption Passphrase',
        value: state.aesPassphrase,
        placeholder: 'Enter a passphrase...',
        allowGenerate: true,
        onInput: (v) => {
          state.aesPassphrase = v;
        }
      })
    );
  } else if (scheme.id === 'hmac-sha256') {
    options.appendChild(
      createPassphraseField({
        id: 'hmac-key-input',
        label: 'Secret Key',
        value: state.hmacKey,
        placeholder: 'Enter a shared secret key...',
        allowGenerate: true,
        onInput: (v) => {
          state.hmacKey = v;
        }
      })
    );
  } else if (scheme.id === 'rsa-hybrid') {
    const box = document.createElement('div');
    box.className = 'keypair-box';

    const top = document.createElement('div');
    top.className = 'field-header';
    const title = document.createElement('strong');
    title.className = 'field-label';
    title.textContent = 'RSA-2048 Keys';
    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'btn btn-secondary';
    genBtn.textContent = state.rsaPublicKeyPem ? 'Regenerate Key Pair' : 'Generate Key Pair';
    top.append(title, genBtn);

    const pubLabel = document.createElement('label');
    pubLabel.className = 'field-label';
    pubLabel.htmlFor = 'rsa-pub-input';
    pubLabel.textContent = 'Public Key (used to encrypt)';
    const pubArea = document.createElement('textarea');
    pubArea.id = 'rsa-pub-input';
    pubArea.rows = 3;
    pubArea.className = 'mono-area';
    pubArea.placeholder = 'Click "Generate Key Pair" or paste a PEM PUBLIC KEY...';
    pubArea.value = state.rsaPublicKeyPem;
    pubArea.addEventListener('input', () => {
      state.rsaPublicKeyPem = pubArea.value;
    });

    box.append(top, pubLabel, pubArea);

    if (state.rsaPrivateKeyPem) {
      const privHead = document.createElement('div');
      privHead.className = 'field-header';
      const privLabel = document.createElement('span');
      privLabel.className = 'field-label';
      privLabel.textContent = 'Private Key (save this to decrypt later)';
      const privActions = document.createElement('div');
      privActions.className = 'inline-actions';
      const copyPrivBtn = document.createElement('button');
      copyPrivBtn.type = 'button';
      copyPrivBtn.className = 'link-btn';
      copyPrivBtn.textContent = 'Copy Private Key';
      copyPrivBtn.addEventListener('click', async () => {
        await navigator.clipboard.writeText(state.rsaPrivateKeyPem);
        copyPrivBtn.textContent = 'Copied!';
        setTimeout(() => { copyPrivBtn.textContent = 'Copy Private Key'; }, 1500);
      });
      const savePrivBtn = document.createElement('button');
      savePrivBtn.type = 'button';
      savePrivBtn.className = 'link-btn';
      savePrivBtn.textContent = 'Save .pem';
      savePrivBtn.addEventListener('click', () => {
        saveGeneratedFile({
          content: state.rsaPrivateKeyPem,
          filename: 'rsa-private-key.pem',
          mimeType: 'application/x-pem-file'
        });
      });
      privActions.append(copyPrivBtn, savePrivBtn);
      privHead.append(privLabel, privActions);

      const privNote = document.createElement('p');
      privNote.className = 'muted small';
      privNote.style.margin = '0';
      privNote.textContent = 'Your generated Private Key is ready in this session and can also be copied or saved.';
      box.append(privHead, privNote);
    }

    genBtn.addEventListener('click', async () => {
      genBtn.disabled = true;
      genBtn.textContent = 'Generating...';
      try {
        const pair = await generateRsaKeyPair();
        state.rsaPublicKeyPem = pair.publicKeyPem;
        state.rsaPrivateKeyPem = pair.privateKeyPem;
        renderSelectedSchemeDetails();
      } catch (err) {
        setAlert($('encrypt-error'), err.message);
      } finally {
        genBtn.disabled = false;
      }
    });

    options.appendChild(box);
  }

  show(options, options.childElementCount > 0);
  show(actionRow, true);
  $('run-encrypt-btn').textContent = scheme.actionLabel;
}

async function runEncryptOrHash() {
  setAlert($('encrypt-error'), '');
  setAlert($('save-status'), '');

  const schemeId = state.selectedScheme;
  if (!schemeId) return;

  const inputType = state.inputSource;
  const rawBytes = inputType === 'text'
    ? utf8ToBytes(state.plainText)
    : state.selectedFile.bytes;
  const filename = inputType === 'file' ? state.selectedFile.name : null;
  const mimeType = inputType === 'file' ? (state.selectedFile.type || 'application/octet-stream') : 'text/plain;charset=utf-8';
  const baseLabel = inputType === 'file' ? getBaseFilename(filename) : 'message';

  const btn = $('run-encrypt-btn');
  btn.disabled = true;

  try {
    let animData = null;

    if (schemeId === 'base64') {
      const b64 = bytesToBase64(rawBytes);
      state.output = {
        schemeId,
        views: [{ id: 'b64', label: 'Base64 Output', text: b64 }],
        activeView: 'b64',
        saveContent: b64,
        saveFilename: `${baseLabel}.b64.txt`,
        saveMimeType: 'text/plain;charset=utf-8',
        breakdown: [
          `Input: ${formatBytes(rawBytes.length)}`,
          `Output: ${formatBytes(b64.length)}`,
          'Key Required: None (Not Encrypted)'
        ]
      };
      animData = { schemeId, inputSource: inputType, rawBytes };
    } else if (schemeId === 'caesar') {
      const text = inputType === 'text' ? state.plainText : tryBytesToUtf8(rawBytes);
      if (text === null) throw new Error('Caesar cipher requires valid UTF-8 text.');
      const encrypted = caesarEncrypt(text, state.caesarShift);
      state.output = {
        schemeId,
        views: [{ id: 'text', label: 'Ciphertext', text: encrypted }],
        activeView: 'text',
        saveContent: encrypted,
        saveFilename: `${baseLabel}.caesar.txt`,
        saveMimeType: 'text/plain;charset=utf-8',
        breakdown: [
          `Shift: +${((Math.trunc(state.caesarShift) % 26) + 26) % 26}`,
          `Length: ${encrypted.length} chars`,
          'Reversible: Yes (with shift)'
        ]
      };
      animData = { schemeId, plainTextSample: text, shift: state.caesarShift };
    } else if (schemeId === 'vigenere') {
      const text = inputType === 'text' ? state.plainText : tryBytesToUtf8(rawBytes);
      if (text === null) throw new Error('Vigenère cipher requires valid UTF-8 text.');
      const encrypted = vigenereEncrypt(text, state.vigenereKey);
      state.output = {
        schemeId,
        views: [{ id: 'text', label: 'Ciphertext', text: encrypted }],
        activeView: 'text',
        saveContent: encrypted,
        saveFilename: `${baseLabel}.vigenere.txt`,
        saveMimeType: 'text/plain;charset=utf-8',
        breakdown: [
          `Keyword letters: ${state.vigenereKey.replace(/[^a-zA-Z]/g, '').length}`,
          `Length: ${encrypted.length} chars`,
          'Reversible: Yes (with keyword)'
        ]
      };
      animData = { schemeId, plainTextSample: text, keyword: state.vigenereKey };
    } else if (schemeId === 'aes-gcm') {
      const res = await aesGcmEncrypt({
        bytes: rawBytes,
        passphrase: state.aesPassphrase,
        inputType,
        filename,
        mimeType
      });
      const jsonStr = JSON.stringify(res.envelope, null, 2);
      state.output = {
        schemeId,
        views: [
          { id: 'json', label: 'Encrypted File (.enc.json)', text: jsonStr },
          { id: 'cipher', label: 'Ciphertext (Base64)', text: res.envelope.ciphertext }
        ],
        activeView: 'json',
        saveContent: jsonStr,
        saveFilename: inputType === 'file' ? `${filename}.enc.json` : 'encrypted-message.enc.json',
        saveMimeType: 'application/json;charset=utf-8',
        breakdown: [
          `Input: ${formatBytes(rawBytes.length)}`,
          `Salt: ${res.saltBytes.length} B`,
          `IV / Nonce: ${res.ivBytes.length} B`,
          `Ciphertext + Tag: ${formatBytes(res.cipherBytes.length)}`,
          'KDF: PBKDF2-SHA256 (250k)'
        ]
      };
      animData = {
        schemeId,
        rawBytes,
        saltBytes: res.saltBytes,
        ivBytes: res.ivBytes,
        cipherBytes: res.cipherBytes
      };
    } else if (schemeId === 'rsa-hybrid') {
      const res = await rsaHybridEncrypt({
        bytes: rawBytes,
        publicKeyPem: state.rsaPublicKeyPem,
        inputType,
        filename,
        mimeType
      });
      const jsonStr = JSON.stringify(res.envelope, null, 2);
      state.output = {
        schemeId,
        views: [
          { id: 'json', label: 'Encrypted File (.enc.json)', text: jsonStr },
          { id: 'cipher', label: 'Ciphertext (Base64)', text: res.envelope.ciphertext }
        ],
        activeView: 'json',
        saveContent: jsonStr,
        saveFilename: inputType === 'file' ? `${filename}.enc.json` : 'encrypted-message.enc.json',
        saveMimeType: 'application/json;charset=utf-8',
        breakdown: [
          `Input: ${formatBytes(rawBytes.length)}`,
          `RSA-Wrapped AES Key: ${res.wrappedKeyBytes.length} B`,
          `IV: ${res.ivBytes.length} B`,
          `Ciphertext + Tag: ${formatBytes(res.cipherBytes.length)}`
        ]
      };
      animData = {
        schemeId,
        rawBytes,
        wrappedKeyBytes: res.wrappedKeyBytes,
        ivBytes: res.ivBytes,
        cipherBytes: res.cipherBytes
      };
    } else if (schemeId === 'sha256' || schemeId === 'sha512') {
      const alg = schemeId === 'sha256' ? 'SHA-256' : 'SHA-512';
      const ext = schemeId === 'sha256' ? 'sha256.txt' : 'sha512.txt';
      const res = await computeHash(rawBytes, alg);
      const fileContent = `${res.hex}  ${filename || 'text-input.txt'}\n`;
      state.output = {
        schemeId,
        views: [
          { id: 'hex', label: 'Hex Digest', text: res.hex },
          { id: 'b64', label: 'Base64 Digest', text: res.base64 }
        ],
        activeView: 'hex',
        saveContent: fileContent,
        saveFilename: `${baseLabel}.${ext}`,
        saveMimeType: 'text/plain;charset=utf-8',
        breakdown: [
          `Input: ${formatBytes(rawBytes.length)}`,
          `Digest Size: ${res.digestBytes.length * 8} bits (${res.hex.length} hex chars)`,
          'One-Way: Cannot be decrypted'
        ]
      };
      animData = {
        schemeId,
        inputSource: inputType,
        plainTextSample: inputType === 'text' ? state.plainText : '',
        rawBytes,
        digestHex: res.hex
      };
    } else if (schemeId === 'hmac-sha256') {
      const res = await computeHmacSha256(rawBytes, state.hmacKey);
      const fileContent = `${res.hex}  ${filename || 'text-input.txt'}\n`;
      state.output = {
        schemeId,
        views: [
          { id: 'hex', label: 'Hex Tag', text: res.hex },
          { id: 'b64', label: 'Base64 Tag', text: res.base64 }
        ],
        activeView: 'hex',
        saveContent: fileContent,
        saveFilename: `${baseLabel}.hmac.txt`,
        saveMimeType: 'text/plain;charset=utf-8',
        breakdown: [
          `Input: ${formatBytes(rawBytes.length)}`,
          `Auth Tag: 256 bits (${res.hex.length} hex chars)`,
          'Requires Secret Key to Verify'
        ]
      };
      animData = {
        schemeId,
        inputSource: inputType,
        plainTextSample: inputType === 'text' ? state.plainText : '',
        rawBytes,
        hmacKey: state.hmacKey,
        digestHex: res.hex
      };
    }

    if (animData) {
      show($('animation-card'), true);
      animationController.play(animData);
    }
    renderOutputStep();
  } catch (err) {
    setAlert($('encrypt-error'), err.message || 'Operation failed.');
  } finally {
    btn.disabled = false;
  }
}

function getActiveOutputText() {
  if (!state.output) return '';
  const view = state.output.views.find((v) => v.id === state.output.activeView) || state.output.views[0];
  return view ? view.text : '';
}

function renderOutputStep() {
  if (!state.output) {
    show($('step3-card'), false);
    return;
  }

  show($('step3-card'), true);

  const tabsEl = $('output-format-tabs');
  tabsEl.textContent = '';
  if (state.output.views.length > 1) {
    show(tabsEl, true);
    for (const v of state.output.views) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seg-btn${v.id === state.output.activeView ? ' is-active' : ''}`;
      b.textContent = v.label;
      b.addEventListener('click', () => {
        state.output.activeView = v.id;
        renderOutputStep();
      });
      tabsEl.appendChild(b);
    }
  } else {
    show(tabsEl, false);
  }

  const fullText = getActiveOutputText();
  const isTruncated = fullText.length > PREVIEW_CHAR_LIMIT;
  $('output-preview').textContent = isTruncated
    ? fullText.slice(0, PREVIEW_CHAR_LIMIT) + '\n…'
    : fullText;

  const truncNote = $('output-truncation-note');
  if (isTruncated) {
    truncNote.textContent = `Showing first ${PREVIEW_CHAR_LIMIT.toLocaleString()} of ${fullText.length.toLocaleString()} characters. The complete output will be saved to your file.`;
    show(truncNote, true);
  } else {
    show(truncNote, false);
  }

  const breakdownEl = $('output-breakdown');
  breakdownEl.textContent = '';
  for (const item of state.output.breakdown) {
    const chip = document.createElement('span');
    chip.className = 'stat-chip';
    chip.textContent = item;
    breakdownEl.appendChild(chip);
  }

  const isHash = ['sha256', 'sha512', 'hmac-sha256'].includes(state.output.schemeId);
  const isB64 = state.output.schemeId === 'base64';
  $('save-description').textContent = isHash
    ? 'Save hash fingerprint to file'
    : isB64
      ? 'Save Base64 output to file'
      : state.inputSource === 'text'
        ? 'Create and store encrypted file from your text'
        : 'Save encrypted file';
  $('save-output-btn').textContent = isHash ? 'Save Hash File' : isB64 ? 'Save Base64 File' : 'Save Encrypted File';
  $('save-filename-hint').textContent = `Suggested file: ${state.output.saveFilename}`;
}

/* ---------- DECRYPT / VERIFY MODE ---------- */

function isVerifyMode(scheme) {
  return scheme === 'verify-sha256' || scheme === 'verify-sha512' || scheme === 'verify-hmac';
}

function detectSchemeFromFilename(filename) {
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.b64.txt')) return 'base64';
  if (lower.endsWith('.caesar.txt')) return 'caesar';
  if (lower.endsWith('.vigenere.txt')) return 'vigenere';
  if (lower.endsWith('.sha256.txt')) return 'verify-sha256';
  if (lower.endsWith('.sha512.txt')) return 'verify-sha512';
  if (lower.endsWith('.hmac.txt')) return 'verify-hmac';
  return null;
}

const DECRYPT_LABELS = {
  'aes-gcm': 'AES-GCM',
  'rsa-hybrid': 'RSA-OAEP / Hybrid',
  base64: 'Base64',
  caesar: 'Caesar Cipher',
  vigenere: 'Vigenère Cipher',
  'verify-sha256': 'SHA-256 Verify',
  'verify-sha512': 'SHA-512 Verify',
  'verify-hmac': 'HMAC-SHA256 Verify'
};

function resolveDecryptScheme() {
  if (state.decryptScheme !== 'auto') return state.decryptScheme;
  const raw = $('decrypt-text-input').value.trim();
  if (!raw) return 'auto';
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.format === ENVELOPE_FORMAT && (parsed.scheme === 'aes-gcm' || parsed.scheme === 'rsa-hybrid')) {
      return parsed.scheme;
    }
  } catch {
    // Not JSON
  }
  if (state.decryptLoadedFile) {
    const byExt = detectSchemeFromFilename(state.decryptLoadedFile.name);
    if (byExt) return byExt;
  }
  return 'auto';
}

function renderDecryptOptions() {
  const effective = resolveDecryptScheme();
  const verify = isVerifyMode(state.decryptScheme);

  show($('decrypt-payload-panel'), !verify);
  show($('verify-hash-panel'), verify);

  const opts = $('decrypt-options');
  opts.textContent = '';

  if (effective === 'aes-gcm') {
    opts.appendChild(
      createPassphraseField({
        id: 'decrypt-aes-passphrase',
        label: 'Decryption Passphrase',
        value: state.aesPassphrase,
        placeholder: 'Enter the passphrase used to encrypt...',
        allowGenerate: false,
        onInput: (v) => { state.aesPassphrase = v; }
      })
    );
  } else if (effective === 'rsa-hybrid') {
    const lbl = document.createElement('label');
    lbl.className = 'field-label';
    lbl.htmlFor = 'decrypt-rsa-priv';
    lbl.textContent = 'RSA Private Key (PEM)';
    const area = document.createElement('textarea');
    area.id = 'decrypt-rsa-priv';
    area.rows = 4;
    area.className = 'mono-area';
    area.placeholder = '-----BEGIN PRIVATE KEY-----\n...';
    area.value = state.rsaPrivateKeyPem;
    area.addEventListener('input', () => { state.rsaPrivateKeyPem = area.value; });
    opts.append(lbl, area);
  } else if (effective === 'caesar') {
    const lbl = document.createElement('label');
    lbl.className = 'field-label';
    lbl.htmlFor = 'decrypt-caesar-shift';
    lbl.textContent = 'Original Shift Amount (1–25)';
    const input = document.createElement('input');
    input.id = 'decrypt-caesar-shift';
    input.type = 'number';
    input.min = '1';
    input.max = '25';
    input.className = 'input';
    input.value = String(state.caesarShift);
    input.addEventListener('input', () => { state.caesarShift = Number(input.value); });
    opts.append(lbl, input);
  } else if (effective === 'vigenere') {
    const lbl = document.createElement('label');
    lbl.className = 'field-label';
    lbl.htmlFor = 'decrypt-vigenere-key';
    lbl.textContent = 'Keyword (letters A–Z)';
    const input = document.createElement('input');
    input.id = 'decrypt-vigenere-key';
    input.type = 'text';
    input.className = 'input';
    input.value = state.vigenereKey;
    input.addEventListener('input', () => { state.vigenereKey = input.value; });
    opts.append(lbl, input);
  } else if (effective === 'verify-hmac') {
    opts.appendChild(
      createPassphraseField({
        id: 'verify-hmac-key',
        label: 'Secret Key',
        value: state.hmacKey,
        placeholder: 'Enter the HMAC secret key...',
        allowGenerate: false,
        onInput: (v) => { state.hmacKey = v; }
      })
    );
  } else if (effective === 'auto') {
    const hint = document.createElement('p');
    hint.className = 'muted small';
    hint.style.margin = '0';
    hint.textContent = 'Load a saved CipherLab file (.enc.json, .b64.txt, .caesar.txt, .vigenere.txt, .sha256.txt, etc.) or select a specific method above.';
    opts.appendChild(hint);
  } else {
    const hint = document.createElement('p');
    hint.className = 'muted small';
    hint.style.margin = '0';
    hint.textContent = 'No secret key is needed for this operation.';
    opts.appendChild(hint);
  }

  $('run-decrypt-btn').textContent = verify
    ? 'Verify Hash'
    : effective === 'base64'
      ? 'Decode Base64'
      : 'Decrypt';
}

async function runDecryptOrVerify() {
  setAlert($('decrypt-error'), '');
  setAlert($('decrypt-save-status'), '');
  show($('decrypt-result-card'), false);
  show($('verify-result-banner'), false);
  show($('decrypt-output-preview'), false);
  show($('decrypt-save-bar'), false);
  state.decryptedFileResult = null;

  const effective = resolveDecryptScheme();

  try {
    if (isVerifyMode(state.decryptScheme)) {
      const bytes = state.verifySource === 'text'
        ? utf8ToBytes($('verify-original-text').value)
        : state.verifyFile
          ? state.verifyFile.bytes
          : null;

      if (!bytes || (state.verifySource === 'text' && !$('verify-original-text').value.length)) {
        throw new Error('Provide the original text or file to verify.');
      }

      const schemeMap = {
        'verify-sha256': 'sha256',
        'verify-sha512': 'sha512',
        'verify-hmac': 'hmac-sha256'
      };
      const result = await verifyDigest({
        bytes,
        expectedText: $('verify-expected-hash').value,
        scheme: schemeMap[state.decryptScheme],
        secretKey: state.hmacKey
      });

      show($('decrypt-result-card'), true);
      const banner = $('verify-result-banner');
      show(banner, true);
      banner.className = `alert ${result.match ? 'alert-success' : 'alert-error'}`;
      banner.textContent = result.match
        ? 'Match! The computed digest matches the expected hash — the data is intact.'
        : 'Mismatch! The data or key does not match the expected hash.';

      const preview = $('decrypt-output-preview');
      preview.textContent = `Expected: ${result.expectedHex}\nComputed: ${result.actualHex}`;
      show(preview, true);
      return;
    }

    const payloadText = $('decrypt-text-input').value.trim();
    if (!payloadText) {
      throw new Error('Paste encrypted content or load a saved file first.');
    }

    if (effective === 'auto') {
      throw new Error('Could not auto-detect format. Choose a method from the dropdown (e.g., Base64, Caesar, or Vigenère).');
    }

    if (effective === 'caesar') {
      const plain = caesarDecrypt(payloadText, state.caesarShift);
      show($('decrypt-result-card'), true);
      $('decrypt-output-preview').textContent = plain;
      show($('decrypt-output-preview'), true);
      return;
    }

    if (effective === 'vigenere') {
      const plain = vigenereDecrypt(payloadText, state.vigenereKey);
      show($('decrypt-result-card'), true);
      $('decrypt-output-preview').textContent = plain;
      show($('decrypt-output-preview'), true);
      return;
    }

    if (effective === 'base64') {
      const bytes = base64ToBytes(payloadText);
      const utf8 = tryBytesToUtf8(bytes);
      show($('decrypt-result-card'), true);
      if (utf8 !== null) {
        $('decrypt-output-preview').textContent = utf8;
        show($('decrypt-output-preview'), true);
      }
      state.decryptedFileResult = {
        bytes,
        filename: 'decoded-output.bin',
        mimeType: 'application/octet-stream'
      };
      $('decrypt-save-title').textContent = 'Decoded bytes ready to save';
      $('decrypt-save-meta').textContent = `Size: ${formatBytes(bytes.length)}`;
      show($('decrypt-save-bar'), true);
      return;
    }

    let envelope;
    try {
      envelope = JSON.parse(payloadText);
    } catch {
      throw new Error('Expected a valid .enc.json payload.');
    }

    const decrypted = effective === 'aes-gcm'
      ? await aesGcmDecrypt(envelope, state.aesPassphrase)
      : await rsaHybridDecrypt(envelope, state.rsaPrivateKeyPem);

    show($('decrypt-result-card'), true);

    const utf8 = decrypted.inputType === 'text' ? tryBytesToUtf8(decrypted.bytes) : null;
    if (utf8 !== null) {
      $('decrypt-output-preview').textContent = utf8;
      show($('decrypt-output-preview'), true);
    }

    state.decryptedFileResult = {
      bytes: decrypted.bytes,
      filename: decrypted.filename || 'decrypted-output.txt',
      mimeType: decrypted.mimeType || 'application/octet-stream'
    };

    $('decrypt-save-title').textContent = decrypted.inputType === 'file'
      ? `Decrypted file: ${decrypted.filename}`
      : 'Decrypted message ready to save';
    $('decrypt-save-meta').textContent = `${formatBytes(decrypted.bytes.length)} · ${decrypted.mimeType}`;
    show($('decrypt-save-bar'), true);
  } catch (err) {
    setAlert($('decrypt-error'), err.message || 'Operation failed.');
  }
}

/* ---------- EVENT WIRING ---------- */

async function handleSelectedPlainFile(file) {
  if (!file) return;
  const bytes = await readFileAsBytes(file);
  state.selectedFile = {
    name: file.name,
    size: file.size,
    type: file.type,
    bytes,
    isText: isTextFile(file)
  };
  resetOutput();
  renderInputPanel();
}

function init() {
  $('mode-encrypt-btn').addEventListener('click', () => {
    state.mode = 'encrypt';
    renderMode();
  });
  $('mode-decrypt-btn').addEventListener('click', () => {
    state.mode = 'decrypt';
    renderMode();
    renderDecryptOptions();
  });

  $('input-tab-text').addEventListener('click', () => {
    if (state.inputSource === 'text') return;
    state.inputSource = 'text';
    resetOutput();
    renderInputPanel();
  });

  $('input-tab-file').addEventListener('click', () => {
    if (state.inputSource === 'file') return;
    state.inputSource = 'file';
    resetOutput();
    renderInputPanel();
  });

  $('plain-text-input').addEventListener('input', (e) => {
    state.plainText = e.target.value;
    resetOutput();
    renderInputPanel();
  });

  $('sample-text-btn').addEventListener('click', () => {
    state.plainText = 'Meet at the observatory at 21:30 UTC. Bring the verification key!';
    $('plain-text-input').value = state.plainText;
    resetOutput();
    renderInputPanel();
  });

  $('clear-text-btn').addEventListener('click', () => {
    state.plainText = '';
    $('plain-text-input').value = '';
    resetOutput();
    renderInputPanel();
  });

  $('choose-file-btn').addEventListener('click', () => $('plain-file-input').click());
  $('plain-file-input').addEventListener('change', (e) => {
    handleSelectedPlainFile(e.target.files[0]);
  });

  const dropzone = $('file-dropzone');
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('is-dragover');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedPlainFile(e.dataTransfer.files[0]);
    }
  });

  $('remove-file-btn').addEventListener('click', () => {
    state.selectedFile = null;
    $('plain-file-input').value = '';
    resetOutput();
    renderInputPanel();
  });

  $('run-encrypt-btn').addEventListener('click', runEncryptOrHash);

  $('copy-output-btn').addEventListener('click', async () => {
    const text = getActiveOutputText();
    if (!text) return;
    await navigator.clipboard.writeText(text);
    const btn = $('copy-output-btn');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy Output'; }, 1500);
  });

  $('save-output-btn').addEventListener('click', async () => {
    if (!state.output) return;
    try {
      const res = await saveGeneratedFile({
        content: state.output.saveContent,
        filename: state.output.saveFilename,
        mimeType: state.output.saveMimeType
      });
      if (!res.cancelled) {
        const msg = res.method === 'picker'
          ? `Saved ${res.filename} to the folder you chose.`
          : `Saved ${res.filename} to your browser's Downloads folder (press Ctrl+J to open it).`;
        setAlert($('save-status'), msg, 'success');
      }
    } catch (err) {
      setAlert($('encrypt-error'), err.message || 'Could not save file.');
    }
  });

  // Decrypt / verify events
  $('decrypt-scheme-select').addEventListener('change', (e) => {
    state.decryptScheme = e.target.value;
    setAlert($('decrypt-error'), '');
    renderDecryptOptions();
  });

  $('decrypt-text-input').addEventListener('input', () => {
    state.decryptLoadedFile = null;
    show($('decrypt-file-badge'), false);
    if (state.decryptScheme === 'auto') {
      renderDecryptOptions();
    }
  });

  $('decrypt-load-file-btn').addEventListener('click', () => $('decrypt-file-input').click());
  $('decrypt-file-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    state.decryptLoadedFile = { name: file.name, text };
    $('decrypt-text-input').value = text;

    const detected = state.decryptScheme === 'auto' ? resolveDecryptScheme() : state.decryptScheme;
    if (state.decryptScheme === 'auto' && isVerifyMode(detected)) {
      state.decryptScheme = detected;
      $('decrypt-scheme-select').value = detected;
      $('verify-expected-hash').value = text.trim();
    }

    const label = DECRYPT_LABELS[detected];
    $('decrypt-file-badge').textContent = label && state.decryptScheme === 'auto'
      ? `Loaded file: ${file.name} (${formatBytes(file.size)}) — Auto-detected: ${label}`
      : `Loaded file: ${file.name} (${formatBytes(file.size)})`;
    show($('decrypt-file-badge'), true);
    e.target.value = '';
    renderDecryptOptions();
  });

  $('verify-tab-text').addEventListener('click', () => {
    state.verifySource = 'text';
    $('verify-tab-text').classList.add('is-active');
    $('verify-tab-file').classList.remove('is-active');
    show($('verify-text-box'), true);
    show($('verify-file-box'), false);
  });

  $('verify-tab-file').addEventListener('click', () => {
    state.verifySource = 'file';
    $('verify-tab-file').classList.add('is-active');
    $('verify-tab-text').classList.remove('is-active');
    show($('verify-text-box'), false);
    show($('verify-file-box'), true);
  });

  $('verify-choose-file-btn').addEventListener('click', () => $('verify-original-file').click());
  $('verify-original-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const bytes = await readFileAsBytes(file);
    state.verifyFile = { name: file.name, size: file.size, bytes };
    $('verify-file-name').textContent = `${file.name} (${formatBytes(file.size)})`;
  });

  $('verify-load-hash-btn').addEventListener('click', () => $('verify-hash-file').click());
  $('verify-hash-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $('verify-expected-hash').value = (await file.text()).trim();
  });

  $('run-decrypt-btn').addEventListener('click', runDecryptOrVerify);

  $('decrypt-save-btn').addEventListener('click', async () => {
    if (!state.decryptedFileResult) return;
    try {
      const res = await saveGeneratedFile({
        content: state.decryptedFileResult.bytes,
        filename: state.decryptedFileResult.filename,
        mimeType: state.decryptedFileResult.mimeType
      });
      if (!res.cancelled) {
        const msg = res.method === 'picker'
          ? `Saved decrypted file ${res.filename} to the folder you chose.`
          : `Saved decrypted file ${res.filename} to your browser's Downloads folder (press Ctrl+J to open it).`;
        setAlert($('decrypt-save-status'), msg, 'success');
      }
    } catch (err) {
      setAlert($('decrypt-error'), err.message || 'Could not save decrypted file.');
    }
  });

  renderMode();
  renderInputPanel();
  renderDecryptOptions();
}

init();
