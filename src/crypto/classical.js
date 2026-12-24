function shiftChar(code, offset) {
  if (code >= 65 && code <= 90) {
    return String.fromCharCode(((code - 65 + offset + 26) % 26) + 65);
  }
  if (code >= 97 && code <= 122) {
    return String.fromCharCode(((code - 97 + offset + 26) % 26) + 97);
  }
  return null;
}

export function caesarEncrypt(text, shift) {
  const s = Number(shift);
  if (!Number.isFinite(s)) {
    throw new Error('Caesar shift must be a number.');
  }
  const normalized = ((Math.trunc(s) % 26) + 26) % 26;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const shifted = shiftChar(text.charCodeAt(i), normalized);
    out += shifted !== null ? shifted : text[i];
  }
  return out;
}

export function caesarDecrypt(text, shift) {
  const s = Number(shift);
  if (!Number.isFinite(s)) {
    throw new Error('Caesar shift must be a number.');
  }
  return caesarEncrypt(text, -Math.trunc(s));
}

function normalizeKeyword(keyword) {
  const letters = String(keyword || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  if (!letters) {
    throw new Error('Keyword must contain at least one letter (A–Z).');
  }
  return letters;
}

function vigenereTransform(text, keyword, decrypt) {
  const key = normalizeKeyword(keyword);
  let out = '';
  let keyIndex = 0;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    if (!isLetter) {
      out += text[i];
      continue;
    }
    const shift = key.charCodeAt(keyIndex % key.length) - 65;
    out += shiftChar(code, decrypt ? -shift : shift);
    keyIndex++;
  }

  return out;
}

export function vigenereEncrypt(text, keyword) {
  return vigenereTransform(text, keyword, false);
}

export function vigenereDecrypt(text, keyword) {
  return vigenereTransform(text, keyword, true);
}
