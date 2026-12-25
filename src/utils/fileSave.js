export async function readFileAsBytes(file) {
  const buffer = await file.arrayBuffer();
  return new Uint8Array(buffer);
}

export function isTextFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('text/')) return true;
  return /\.(txt|md|csv|json|xml|html|css|js|ts|log|yaml|yml|pem)$/i.test(file.name);
}

export async function saveGeneratedFile({ content, filename, mimeType = 'text/plain;charset=utf-8' }) {
  const blob = content instanceof Blob
    ? content
    : new Blob([content], { type: mimeType });

  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: filename });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { filename: handle.name || filename, method: 'picker', cancelled: false };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { filename, method: 'picker', cancelled: true };
      }
      // If picker is blocked or unavailable (e.g. embedded webview), fall back to download.
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, method: 'download', cancelled: false };
}
