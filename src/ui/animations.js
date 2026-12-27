import { bytesToHex, utf8ToBytes } from '../crypto/encoding.js';
import { computeHash, computeHmacSha256 } from '../crypto/hashing.js';

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const AUTO_ADVANCE_MS = 3000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function sampleHex(bytes, maxBytes = 8) {
  const slice = bytes.slice(0, maxBytes);
  const hex = bytesToHex(slice).match(/.{1,2}/g) || [];
  return {
    hexPairs: hex,
    truncated: bytes.length > maxBytes
  };
}

function formatPrintableChar(ch) {
  if (ch === ' ') return '␣';
  if (ch === '\n') return '↵';
  if (ch === '\t') return '⇥';
  if (ch === '\r') return '␍';
  return ch;
}

function byteToDisplayChar(b) {
  if (b === 32) return '␣';
  if (b >= 33 && b <= 126) return String.fromCharCode(b);
  return '·';
}

function makeSampleBadge(text = 'showing sample') {
  return el('span', 'anim-sample-badge', text);
}

function makeTile(top, bottom, extraClass = '') {
  const tile = el('div', `anim-tile ${extraClass}`.trim());
  tile.append(el('span', 'anim-tile-main', top));
  if (bottom !== undefined && bottom !== null && bottom !== '') {
    tile.append(el('span', 'anim-tile-sub', bottom));
  }
  return tile;
}

function makeFlowArrow(label) {
  const wrap = el('div', 'anim-flow-arrow');
  if (label) wrap.append(el('span', 'anim-flow-label', label));
  wrap.append(el('span', 'anim-flow-symbol', '→'));
  return wrap;
}

function makeSvgIcon(pathMarkup, viewBox = '0 0 24 24', className = 'anim-svg-icon') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = pathMarkup;
  return svg;
}

const SVG_LOCK = '<rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const SVG_KEY = '<circle cx="8" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 12h9M18 12v3M21 12v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const SVG_SHIELD = '<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const SVG_MIX = '<path d="M4 7h4l8 10h4M4 17h4l3-3.75M13 10.75L16 7h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';

function flipOneByteOrChar(rawBytes, inputSource, plainText) {
  if (inputSource === 'text' && plainText.length > 0) {
    const ch = plainText[0];
    const code = ch.charCodeAt(0);
    let flippedChar;
    if (ch >= 'a' && ch <= 'z') {
      flippedChar = ch === 'z' ? 'a' : String.fromCharCode(code + 1);
    } else if (ch >= 'A' && ch <= 'Z') {
      flippedChar = ch === 'Z' ? 'A' : String.fromCharCode(code + 1);
    } else if (ch >= '0' && ch <= '9') {
      flippedChar = ch === '9' ? '0' : String.fromCharCode(code + 1);
    } else {
      flippedChar = String.fromCharCode(code ^ 1);
    }
    const flippedText = flippedChar + plainText.slice(1);
    return {
      label: `Changed first character: "${formatPrintableChar(ch)}" → "${formatPrintableChar(flippedChar)}"`,
      bytes: utf8ToBytes(flippedText)
    };
  }

  const copy = new Uint8Array(rawBytes);
  if (copy.length > 0) {
    const orig = copy[0];
    copy[0] = orig ^ 0x01;
    return {
      label: `Flipped 1 bit in byte 0: 0x${orig.toString(16).padStart(2, '0')} → 0x${copy[0].toString(16).padStart(2, '0')}`,
      bytes: copy
    };
  }
  return { label: 'Flipped 1 bit', bytes: copy };
}

/* ---------- STEP BUILDERS PER SCHEME ---------- */

function buildBase64Steps(data) {
  const maxBytes = 6;
  const sample = Array.from(data.rawBytes.slice(0, maxBytes));
  const truncated = data.rawBytes.length > maxBytes;
  const bitStrings = sample.map((b) => b.toString(2).padStart(8, '0'));
  const stream = bitStrings.join('');

  const chunks = [];
  for (let i = 0; i < stream.length; i += 6) {
    const raw = stream.slice(i, i + 6);
    const padded = raw.padEnd(6, '0');
    const padZeros = padded.length - raw.length;
    const index = parseInt(padded, 2);
    chunks.push({ raw, padded, padZeros, index, char: B64_ALPHABET[index] });
  }

  const eqPad = sample.length % 3 === 0 ? 0 : 3 - (sample.length % 3);

  return [
    {
      title: 'Start with raw input bytes',
      caption: 'Base64 operates on bytes — each character or file byte is a number from 0 to 255.',
      truncated,
      render() {
        const row = el('div', 'anim-row');
        sample.forEach((b, i) => {
          const tile = makeTile(
            `0x${b.toString(16).padStart(2, '0').toUpperCase()}`,
            data.inputSource === 'text' ? byteToDisplayChar(b) : `B${i}`,
            'anim-tile-accent'
          );
          tile.style.animationDelay = `${i * 70}ms`;
          row.append(tile);
        });
        return row;
      }
    },
    {
      title: 'Convert each byte to 8-bit binary',
      caption: 'Each byte becomes 8 bits (0s and 1s), forming one continuous binary stream.',
      truncated,
      render() {
        const row = el('div', 'anim-row');
        bitStrings.forEach((bits, i) => {
          const tile = makeTile(bits, `0x${sample[i].toString(16).padStart(2, '0')}`, 'anim-tile-mono');
          tile.style.animationDelay = `${i * 80}ms`;
          row.append(tile);
        });
        return row;
      }
    },
    {
      title: 'Regroup into 6-bit chunks',
      caption: 'Instead of 8 bits per group, Base64 slices the stream into 6-bit chunks (0–63), padding with trailing 0s if needed.',
      truncated,
      render() {
        const row = el('div', 'anim-row');
        chunks.forEach((c, i) => {
          const sub = c.padZeros > 0 ? `+${c.padZeros} pad bit${c.padZeros > 1 ? 's' : ''}` : `value ${c.index}`;
          const tile = makeTile(c.padded, sub, 'anim-tile-warm');
          tile.style.animationDelay = `${i * 65}ms`;
          row.append(tile);
        });
        return row;
      }
    },
    {
      title: 'Map each 6-bit value to a Base64 character',
      caption: 'Each value (0–63) maps to A–Z, a–z, 0–9, +, or /. Anyone can reverse this — no secret key is used.',
      truncated,
      render() {
        const row = el('div', 'anim-row');
        chunks.forEach((c, i) => {
          const tile = makeTile(c.char, `${c.index} →`, 'anim-tile-good');
          tile.style.animationDelay = `${i * 60}ms`;
          row.append(tile);
        });
        for (let p = 0; p < eqPad; p++) {
          const padTile = makeTile('=', 'pad', 'anim-tile-muted');
          padTile.style.animationDelay = `${(chunks.length + p) * 60}ms`;
          row.append(padTile);
        }
        return row;
      }
    }
  ];
}

function buildCaesarSteps(data) {
  const text = data.plainTextSample;
  const shift = ((Math.trunc(data.shift) % 26) + 26) % 26;
  const maxChars = 10;
  const chars = Array.from(text).slice(0, maxChars);
  const truncated = Array.from(text).length > maxChars;

  const shiftedInfo = chars.map((ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      const idx = code - 65;
      const newIdx = (idx + shift) % 26;
      return { orig: ch, out: String.fromCharCode(newIdx + 65), isLetter: true, idx, newIdx, wrapped: idx + shift >= 26 };
    }
    if (code >= 97 && code <= 122) {
      const idx = code - 97;
      const newIdx = (idx + shift) % 26;
      return { orig: ch, out: String.fromCharCode(newIdx + 97), isLetter: true, idx, newIdx, wrapped: idx + shift >= 26 };
    }
    return { orig: ch, out: ch, isLetter: false, idx: -1, newIdx: -1, wrapped: false };
  });

  const firstLetter = shiftedInfo.find((x) => x.isLetter);

  function renderAlphabetStrip(highlightFrom = -1, highlightTo = -1, showShifted = false) {
    const strip = el('div', 'anim-alpha-strip');
    for (let i = 0; i < 26; i++) {
      const letter = showShifted ? ALPHABET[(i + shift) % 26] : ALPHABET[i];
      let cls = 'anim-alpha-cell';
      if (i === highlightFrom) cls += ' is-source';
      if (i === highlightTo) cls += ' is-target';
      strip.append(el('span', cls, letter));
    }
    return strip;
  }

  return [
    {
      title: 'Take the plaintext letters',
      caption: 'Caesar only shifts English letters A–Z (spaces and punctuation stay untouched).',
      truncated,
      render() {
        const wrap = el('div', 'anim-stack');
        const row = el('div', 'anim-row');
        shiftedInfo.forEach((info, i) => {
          const tile = makeTile(
            formatPrintableChar(info.orig),
            info.isLetter ? `#${info.idx}` : 'skip',
            info.isLetter ? 'anim-tile-accent' : 'anim-tile-muted'
          );
          tile.style.animationDelay = `${i * 55}ms`;
          row.append(tile);
        });
        wrap.append(row, renderAlphabetStrip(firstLetter ? firstLetter.idx : -1, -1, false));
        return wrap;
      }
    },
    {
      title: `Shift the alphabet forward by +${shift}`,
      caption: firstLetter
        ? `Example: "${firstLetter.orig.toUpperCase()}" shifts +${shift} positions to "${firstLetter.out.toUpperCase()}"${firstLetter.wrapped ? ' (wrapping past Z back to A)' : ''}.`
        : `Every letter moves forward by +${shift}, wrapping past Z back to A.`,
      truncated,
      render() {
        const wrap = el('div', 'anim-stack');
        const topLabel = el('div', 'anim-strip-label', 'Plain alphabet');
        const botLabel = el('div', 'anim-strip-label', `Shifted +${shift} (wraps Z → A)`);
        const midArrow = el('div', 'anim-shift-indicator', `↓  +${shift} positions  ↓`);
        wrap.append(
          topLabel,
          renderAlphabetStrip(firstLetter ? firstLetter.idx : -1, -1, false),
          midArrow,
          botLabel,
          renderAlphabetStrip(-1, firstLetter ? firstLetter.idx : -1, true)
        );
        return wrap;
      }
    },
    {
      title: 'Read out the shifted ciphertext',
      caption: 'Because every letter uses the exact same shift, there are only 25 possible keys — easy to brute-force.',
      truncated,
      render() {
        const row = el('div', 'anim-row');
        shiftedInfo.forEach((info, i) => {
          const col = el('div', 'anim-map-col');
          col.style.animationDelay = `${i * 60}ms`;
          col.append(
            el('span', 'anim-map-top', formatPrintableChar(info.orig)),
            el('span', 'anim-map-mid', info.isLetter ? `+${shift}` : '·'),
            el('span', `anim-map-bot${info.isLetter ? ' is-accent' : ''}`, formatPrintableChar(info.out))
          );
          row.append(col);
        });
        return row;
      }
    }
  ];
}

function buildVigenereSteps(data) {
  const key = String(data.keyword || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  const maxChars = 10;
  const chars = Array.from(data.plainTextSample).slice(0, maxChars);
  const truncated = Array.from(data.plainTextSample).length > maxChars;

  let keyIdx = 0;
  const mapped = chars.map((ch) => {
    const code = ch.charCodeAt(0);
    const isUpper = code >= 65 && code <= 90;
    const isLower = code >= 97 && code <= 122;
    if (!isUpper && !isLower) {
      return { orig: ch, keyChar: '·', shift: null, out: ch, isLetter: false };
    }
    const kChar = key[keyIdx % key.length];
    const shift = kChar.charCodeAt(0) - 65;
    keyIdx++;
    const base = isUpper ? 65 : 97;
    const out = String.fromCharCode(((code - base + shift) % 26) + base);
    return { orig: ch, keyChar: kChar, shift, out, isLetter: true };
  });

  return [
    {
      title: 'Align the repeating keyword',
      caption: `Keyword "${key}" repeats over each A–Z letter. Non-letters are skipped so the keyword stays aligned.`,
      truncated,
      render() {
        const grid = el('div', 'anim-vig-grid');
        mapped.forEach((m, i) => {
          const col = el('div', 'anim-vig-col');
          col.style.animationDelay = `${i * 55}ms`;
          col.append(
            el('span', `anim-tile-mini${m.isLetter ? ' is-accent' : ' is-muted'}`, formatPrintableChar(m.orig)),
            el('span', `anim-tile-mini${m.isLetter ? ' is-warm' : ' is-muted'}`, m.keyChar)
          );
          grid.append(col);
        });
        const legend = el('div', 'anim-legend');
        legend.append(
          el('span', 'anim-legend-item', 'Top: plaintext'),
          el('span', 'anim-legend-item', `Bottom: repeating "${key}"`)
        );
        const wrap = el('div', 'anim-stack');
        wrap.append(grid, legend);
        return wrap;
      }
    },
    {
      title: 'Turn each keyword letter into a shift',
      caption: 'A = +0, B = +1, C = +2 … Z = +25. Different positions get different shifts.',
      truncated,
      render() {
        const grid = el('div', 'anim-vig-grid');
        mapped.forEach((m, i) => {
          const col = el('div', 'anim-vig-col');
          col.style.animationDelay = `${i * 60}ms`;
          col.append(
            el('span', 'anim-tile-mini is-warm', m.keyChar),
            el('span', 'anim-map-mid', m.isLetter ? `+${m.shift}` : 'skip')
          );
          grid.append(col);
        });
        return grid;
      }
    },
    {
      title: 'Produce polyalphabetic ciphertext',
      caption: 'The same plaintext letter can encrypt differently depending on where it sits under the keyword.',
      truncated,
      render() {
        const grid = el('div', 'anim-vig-grid');
        mapped.forEach((m, i) => {
          const col = el('div', 'anim-vig-col');
          col.style.animationDelay = `${i * 60}ms`;
          col.append(
            el('span', 'anim-map-top', formatPrintableChar(m.orig)),
            el('span', 'anim-map-mid', m.isLetter ? `+${m.shift}` : '·'),
            el('span', `anim-map-bot${m.isLetter ? ' is-good' : ''}`, formatPrintableChar(m.out))
          );
          grid.append(col);
        });
        return grid;
      }
    }
  ];
}

function buildAesGcmSteps(data) {
  const saltSample = sampleHex(data.saltBytes, 8);
  const ivSample = sampleHex(data.ivBytes, 8);
  const plainSample = sampleHex(data.rawBytes, 6);
  const cipherSample = sampleHex(data.cipherBytes, 6);

  return [
    {
      title: 'Combine passphrase with a fresh random salt',
      caption: `Your passphrase stays secret; the random ${data.saltBytes.length}-byte salt is saved in .enc.json so identical passphrases never derive the same key.`,
      truncated: saltSample.truncated,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const passCard = el('div', 'anim-node');
        passCard.append(makeSvgIcon(SVG_KEY), el('strong', '', 'Passphrase'), el('span', 'anim-node-sub', '••••••••'));

        const saltCard = el('div', 'anim-node anim-node-warm');
        saltCard.append(
          el('strong', '', `Random Salt (${data.saltBytes.length} B)`),
          el('span', 'anim-node-code', saltSample.hexPairs.join(' ') + (saltSample.truncated ? ' …' : ''))
        );

        row.append(passCard, el('span', 'anim-plus', '+'), saltCard);
        return row;
      }
    },
    {
      title: 'Stretch the key with PBKDF2-SHA256',
      caption: 'Running 250,000 rounds slows down password-guessing attacks before producing a strong 256-bit AES key.',
      truncated: false,
      render() {
        const wrap = el('div', 'anim-stack');
        const row = el('div', 'anim-pipeline-stage');
        const box = el('div', 'anim-node anim-node-accent');
        box.append(el('strong', '', 'PBKDF2-SHA256'), el('span', 'anim-node-sub', '250,000 iterations'));

        const progress = el('div', 'anim-progress-track');
        progress.append(el('div', 'anim-progress-fill'));
        box.append(progress);

        const keyOut = el('div', 'anim-node anim-node-good');
        keyOut.append(makeSvgIcon(SVG_KEY), el('strong', '', '256-bit AES Key'), el('span', 'anim-node-sub', 'Derived in memory'));

        row.append(box, makeFlowArrow('derives'), keyOut);
        wrap.append(row);
        return wrap;
      }
    },
    {
      title: 'Lock data with AES-256-GCM + random IV',
      caption: `A fresh ${data.ivBytes.length}-byte IV (nonce) ensures encrypting the exact same input twice yields completely different ciphertext.`,
      truncated: plainSample.truncated,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const inputCard = el('div', 'anim-node');
        inputCard.append(
          el('strong', '', 'Input bytes'),
          el('span', 'anim-node-code', plainSample.hexPairs.join(' ') + (plainSample.truncated ? ' …' : ''))
        );

        const lockCard = el('div', 'anim-node anim-node-accent');
        lockCard.append(
          makeSvgIcon(SVG_LOCK),
          el('strong', '', 'AES-256-GCM'),
          el('span', 'anim-node-sub', `IV: ${ivSample.hexPairs.slice(0, 4).join(' ')} …`)
        );

        row.append(inputCard, makeFlowArrow('encrypts'), lockCard);
        return row;
      }
    },
    {
      title: 'Output ciphertext + authentication tag',
      caption: 'GCM appends a 16-byte auth tag so any tampering or wrong passphrase is detected immediately on decrypt.',
      truncated: cipherSample.truncated,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const cCard = el('div', 'anim-node anim-node-good');
        cCard.append(
          el('strong', '', 'Ciphertext sample'),
          el('span', 'anim-node-code', cipherSample.hexPairs.join(' ') + (cipherSample.truncated ? ' …' : ''))
        );

        const tagCard = el('div', 'anim-node anim-node-good');
        tagCard.append(makeSvgIcon(SVG_SHIELD), el('strong', '', 'Auth Tag'), el('span', 'anim-node-sub', '16 B integrity check'));

        row.append(cCard, el('span', 'anim-plus', '+'), tagCard);
        return row;
      }
    }
  ];
}

function buildRsaHybridSteps(data) {
  const plainSample = sampleHex(data.rawBytes, 6);
  const cipherSample = sampleHex(data.cipherBytes, 6);
  const ivSample = sampleHex(data.ivBytes, 6);
  const wrappedSample = sampleHex(data.wrappedKeyBytes, 6);

  return [
    {
      title: 'Generate a one-time AES session key',
      caption: 'RSA can only encrypt small chunks directly, so hybrid encryption generates a fast random AES-256 key for your data.',
      truncated: false,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const aesCard = el('div', 'anim-node anim-node-accent');
        aesCard.append(
          makeSvgIcon(SVG_KEY),
          el('strong', '', 'Random AES-256 Key'),
          el('span', 'anim-node-sub', 'Fresh ephemeral session key')
        );
        row.append(aesCard);
        return row;
      }
    },
    {
      title: 'Encrypt your data with AES-256-GCM',
      caption: 'The AES session key and a random IV quickly encrypt text or large binary files (PDFs, images, etc.).',
      truncated: plainSample.truncated,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const inCard = el('div', 'anim-node');
        inCard.append(
          el('strong', '', 'Input bytes'),
          el('span', 'anim-node-code', plainSample.hexPairs.join(' ') + (plainSample.truncated ? ' …' : ''))
        );
        const outCard = el('div', 'anim-node anim-node-good');
        outCard.append(
          el('strong', '', 'Ciphertext + Tag'),
          el('span', 'anim-node-code', cipherSample.hexPairs.join(' ') + (cipherSample.truncated ? ' …' : ''))
        );
        row.append(inCard, makeFlowArrow('AES-GCM'), outCard);
        return row;
      }
    },
    {
      title: 'Wrap the AES key with the RSA-2048 Public Key',
      caption: 'The small AES key is locked with the recipient’s Public Key. Only the matching Private Key can unwrap it.',
      truncated: wrappedSample.truncated,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const keyCard = el('div', 'anim-node anim-node-accent');
        keyCard.append(makeSvgIcon(SVG_KEY), el('strong', '', 'AES Key'), el('span', 'anim-node-sub', '32 B'));

        const pubCard = el('div', 'anim-node anim-node-warm');
        pubCard.append(
          makeSvgIcon(SVG_LOCK),
          el('strong', '', `RSA-OAEP (${data.wrappedKeyBytes.length} B)`),
          el('span', 'anim-node-code', wrappedSample.hexPairs.join(' ') + ' …')
        );

        row.append(keyCard, makeFlowArrow('locked by'), pubCard);
        return row;
      }
    },
    {
      title: 'Bundle into .enc.json envelope',
      caption: 'Both pieces travel together: anyone can inspect the metadata, but only the Private Key unlocks the data.',
      truncated: false,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const p1 = el('div', 'anim-node anim-node-warm');
        p1.append(el('strong', '', 'wrappedKey'), el('span', 'anim-node-sub', `${data.wrappedKeyBytes.length} B`));
        const p2 = el('div', 'anim-node');
        p2.append(el('strong', '', 'iv'), el('span', 'anim-node-code', ivSample.hexPairs.slice(0, 4).join(' ') + ' …'));
        const p3 = el('div', 'anim-node anim-node-good');
        p3.append(el('strong', '', 'ciphertext'), el('span', 'anim-node-sub', `${data.cipherBytes.length} B`));
        row.append(p1, el('span', 'anim-plus', '+'), p2, el('span', 'anim-plus', '+'), p3);
        return row;
      }
    }
  ];
}

function renderHexChunks(hex, compareHex = null) {
  const wrap = el('div', 'anim-hex-grid');
  let changed = 0;
  for (let i = 0; i < hex.length; i++) {
    const isDiff = compareHex !== null && hex[i] !== compareHex[i];
    if (isDiff) changed++;
    const span = el('span', isDiff ? 'anim-hex-ch is-diff' : 'anim-hex-ch', hex[i]);
    wrap.append(span);
  }
  return { node: wrap, changed };
}

function buildHashSteps(data) {
  const isHmac = data.schemeId === 'hmac-sha256';
  const algName = data.schemeId === 'sha512' ? 'SHA-512' : 'SHA-256';
  const bits = data.schemeId === 'sha512' ? 512 : 256;
  const byteSample = sampleHex(data.rawBytes, 8);

  const steps = [
    {
      title: isHmac ? 'Combine input bytes + secret key' : 'Take the input bytes',
      caption: isHmac
        ? 'HMAC mixes your shared secret key into the hash so only someone with the same key can reproduce the tag.'
        : `Any input size — 1 letter or a huge PDF — feeds into ${algName}.`,
      truncated: byteSample.truncated,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        const inCard = el('div', 'anim-node');
        inCard.append(
          el('strong', '', 'Input sample'),
          el('span', 'anim-node-code', byteSample.hexPairs.join(' ') + (byteSample.truncated ? ' …' : ''))
        );
        row.append(inCard);
        if (isHmac) {
          const keyCard = el('div', 'anim-node anim-node-warm');
          keyCard.append(makeSvgIcon(SVG_KEY), el('strong', '', 'Secret Key'), el('span', 'anim-node-sub', '••••••••'));
          row.append(el('span', 'anim-plus', '+'), keyCard);
        }
        return row;
      }
    },
    {
      title: isHmac ? 'Run Inner & Outer SHA-256' : `One-way ${algName} compression`,
      caption: isHmac
        ? 'HMAC hashes (key ⊕ ipad ‖ message) first, then hashes (key ⊕ opad ‖ inner hash) to prevent forgery.'
        : 'Bits are mixed through mathematical compression rounds. This cannot be reversed to recover the original data.',
      truncated: false,
      render() {
        const row = el('div', 'anim-pipeline-stage');
        if (isHmac) {
          const inner = el('div', 'anim-node anim-node-accent');
          inner.append(makeSvgIcon(SVG_MIX), el('strong', '', 'Inner Hash'), el('span', 'anim-node-sub', 'SHA-256(key ⊕ ipad ‖ data)'));
          const outer = el('div', 'anim-node anim-node-accent');
          outer.append(makeSvgIcon(SVG_SHIELD), el('strong', '', 'Outer Hash'), el('span', 'anim-node-sub', 'SHA-256(key ⊕ opad ‖ inner)'));
          row.append(inner, makeFlowArrow('feeds'), outer);
        } else {
          const mix = el('div', 'anim-node anim-node-accent');
          mix.append(makeSvgIcon(SVG_MIX), el('strong', '', `${algName} Mixer`), el('span', 'anim-node-sub', 'One-way compression rounds'));
          const badge = el('div', 'anim-node anim-node-muted');
          badge.append(el('strong', '', 'No reverse'), el('span', 'anim-node-sub', 'Not encryption'));
          row.append(mix, makeFlowArrow('outputs'), badge);
        }
        return row;
      }
    },
    {
      title: isHmac ? 'Fixed 256-bit authentication tag' : `Fixed ${bits}-bit digital fingerprint`,
      caption: `Always ${data.digestHex.length} hex characters long. Try flipping 1 character below to watch the avalanche effect.`,
      truncated: false,
      render() {
        const wrap = el('div', 'anim-stack');
        const { node } = renderHexChunks(data.digestHex);
        wrap.append(node);
        return wrap;
      }
    }
  ];

  return steps;
}

function buildSteps(data) {
  switch (data.schemeId) {
    case 'base64':
      return buildBase64Steps(data);
    case 'caesar':
      return buildCaesarSteps(data);
    case 'vigenere':
      return buildVigenereSteps(data);
    case 'aes-gcm':
      return buildAesGcmSteps(data);
    case 'rsa-hybrid':
      return buildRsaHybridSteps(data);
    case 'sha256':
    case 'sha512':
    case 'hmac-sha256':
      return buildHashSteps(data);
    default:
      return [];
  }
}

const CAESAR_VIDEO_SRC = './assets/videos/caesar-cipher-explainer.mp4';

/* ---------- PUBLIC CONTROLLER ---------- */

export function createAnimationController(containerEl) {
  let timer = null;
  let activeVideo = null;
  let currentData = null;
  let steps = [];
  let stepIndex = 0;
  let avalancheActive = false;
  let avalancheResult = null; // { label, flippedHex }

  function stopVideo() {
    if (activeVideo) {
      activeVideo.pause();
      activeVideo.removeAttribute('src');
      activeVideo.load();
      activeVideo = null;
    }
  }

  function stopTimer() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function startAutoPlay() {
    stopTimer();
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || steps.length <= 1) {
      stepIndex = Math.max(0, steps.length - 1);
      render();
      return;
    }
    stepIndex = 0;
    render();
    timer = setInterval(() => {
      if (stepIndex < steps.length - 1) {
        stepIndex++;
        render();
      } else {
        stopTimer();
      }
    }, AUTO_ADVANCE_MS);
  }

  async function toggleAvalanche() {
    if (!currentData) return;
    if (avalancheActive) {
      avalancheActive = false;
      render();
      return;
    }
    if (!avalancheResult) {
      const flipped = flipOneByteOrChar(currentData.rawBytes, currentData.inputSource, currentData.plainTextSample);
      let res;
      if (currentData.schemeId === 'sha256') {
        res = await computeHash(flipped.bytes, 'SHA-256');
      } else if (currentData.schemeId === 'sha512') {
        res = await computeHash(flipped.bytes, 'SHA-512');
      } else if (currentData.schemeId === 'hmac-sha256') {
        res = await computeHmacSha256(flipped.bytes, currentData.hmacKey);
      }
      avalancheResult = {
        label: flipped.label,
        flippedHex: res ? res.hex : ''
      };
    }
    avalancheActive = true;
    // Jump to digest step if still early
    stopTimer();
    stepIndex = steps.length - 1;
    render();
  }

  function render() {
    containerEl.textContent = '';
    if (!currentData || steps.length === 0) return;

    const step = steps[stepIndex];
    const isHash = ['sha256', 'sha512', 'hmac-sha256'].includes(currentData.schemeId);

    // Header row: step counter + title + optional sample badge
    const head = el('div', 'anim-head');
    const left = el('div', 'anim-head-left');
    left.append(el('span', 'anim-step-counter', `Step ${stepIndex + 1} of ${steps.length}`));
    left.append(el('strong', 'anim-step-title', step.title));
    if (step.truncated) left.append(makeSampleBadge());

    // Minimal controls: Step Back, Step Forward, Replay
    const controls = el('div', 'anim-controls');
    const backBtn = el('button', 'btn btn-ghost anim-ctrl-btn', '← Back');
    backBtn.type = 'button';
    backBtn.disabled = stepIndex === 0;
    backBtn.addEventListener('click', () => {
      stopTimer();
      stepIndex = Math.max(0, stepIndex - 1);
      render();
    });

    const nextBtn = el('button', 'btn btn-ghost anim-ctrl-btn', 'Next →');
    nextBtn.type = 'button';
    nextBtn.disabled = stepIndex === steps.length - 1;
    nextBtn.addEventListener('click', () => {
      stopTimer();
      stepIndex = Math.min(steps.length - 1, stepIndex + 1);
      render();
    });

    const replayBtn = el('button', 'btn btn-ghost anim-ctrl-btn', '↻ Replay');
    replayBtn.type = 'button';
    replayBtn.addEventListener('click', () => {
      avalancheActive = false;
      startAutoPlay();
    });

    controls.append(backBtn, nextBtn, replayBtn);
    head.append(left, controls);

    // Progress dots
    const dots = el('div', 'anim-dots');
    steps.forEach((_, idx) => {
      const dot = el('span', `anim-dot${idx === stepIndex ? ' is-active' : idx < stepIndex ? ' is-done' : ''}`);
      dots.append(dot);
    });

    // Caption
    const caption = el('p', 'anim-caption', step.caption);

    // Stage
    const stage = el('div', 'anim-stage');
    stage.append(step.render());

    containerEl.append(head, dots, caption, stage);

    // Interactive Avalanche Effect section for hashing schemes
    if (isHash) {
      const avBar = el('div', 'anim-avalanche-bar');
      const avBtn = el(
        'button',
        avalancheActive ? 'btn btn-secondary anim-ctrl-btn' : 'btn btn-ghost anim-ctrl-btn',
        avalancheActive ? 'Hide Avalanche Comparison' : 'Flip 1 character (Avalanche Effect)'
      );
      avBtn.type = 'button';
      avBtn.addEventListener('click', toggleAvalanche);
      avBar.append(avBtn);
      containerEl.append(avBar);

      if (avalancheActive && avalancheResult) {
        const box = el('div', 'anim-avalanche-box');
        const info = el('p', 'anim-avalanche-note', avalancheResult.label);
        const origLabel = el('span', 'anim-strip-label', 'Original digest');
        const origHex = renderHexChunks(currentData.digestHex).node;
        const flippedLabel = el('span', 'anim-strip-label', 'Flipped digest (highlighted chars changed)');
        const { node: flippedHexNode, changed } = renderHexChunks(avalancheResult.flippedHex, currentData.digestHex);
        const pct = currentData.digestHex.length
          ? Math.round((changed / currentData.digestHex.length) * 100)
          : 0;
        const summary = el(
          'div',
          'anim-avalanche-summary',
          `${changed} of ${currentData.digestHex.length} hex characters changed (${pct}%) from just a single 1-character / 1-bit flip.`
        );
        box.append(info, origLabel, origHex, flippedLabel, flippedHexNode, summary);
        containerEl.append(box);
      }
    }
  }

  function renderCaesarVideo() {
    stopVideo();
    containerEl.textContent = '';

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const head = el('div', 'anim-head');
    const left = el('div', 'anim-head-left');
    left.append(el('span', 'anim-step-counter', 'Explainer Video'));
    left.append(el('strong', 'anim-step-title', 'How the Caesar Cipher Works (Shift +4 Demo)'));

    const controls = el('div', 'anim-controls');
    const replayBtn = el('button', 'btn btn-ghost anim-ctrl-btn', '↻ Replay');
    replayBtn.type = 'button';
    controls.append(replayBtn);
    head.append(left, controls);

    const caption = el(
      'p',
      'anim-caption',
      '30-second visual walkthrough using TestFile2.txt ("This is a secret message") with Shift +4, reverse decryption, and brute-force cracking.'
    );

    const wrap = el('div', 'anim-video-wrap');
    const video = document.createElement('video');
    video.className = 'anim-video';
    video.src = CAESAR_VIDEO_SRC;
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.muted = true;
    video.setAttribute('aria-label', 'Caesar Cipher explainer video');
    activeVideo = video;

    replayBtn.addEventListener('click', () => {
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    });

    wrap.append(video);
    containerEl.append(head, caption, wrap);

    if (!reducedMotion) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    }
  }

  return {
    play(data) {
      stopTimer();
      stopVideo();
      currentData = data;
      avalancheActive = false;
      avalancheResult = null;
      if (data && data.schemeId === 'caesar') {
        steps = [];
        renderCaesarVideo();
        return;
      }
      steps = buildSteps(data);
      startAutoPlay();
    },
    clear() {
      stopTimer();
      stopVideo();
      currentData = null;
      steps = [];
      stepIndex = 0;
      avalancheActive = false;
      avalancheResult = null;
      containerEl.textContent = '';
    }
  };
}
