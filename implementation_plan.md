# Implementation Plan: CipherLab (Educational Encryption & Hashing App)

## Goal
Build a simple, clean, uncluttered educational app that teaches different forms of encryption, encoding, and cryptographic hashing. Users provide either typed text or a local file, choose from grouped schemes with bite-sized explanations, inspect the resulting output, and save the generated encrypted (or encoded/hashed) file—including creating and storing a file when the input comes from the text box—plus a Decrypt / Verify mode to test round-trips.

---

## 1. Architecture & Tech Stack
- **Frontend:** Zero-install Web App using **HTML5 + CSS3 + ES Modules JavaScript** (no Node.js, npm, or build step required; crisp single-column layout).
- **Cryptography Engine:** Browser-native **Web Crypto API** (`window.crypto.subtle`) + pure JavaScript modules for classical ciphers and Base64.
  - **Why client-side?** Zero backend required, runs instantaneously, and reinforces a core security lesson: *user text and files never leave the user's device*.
- **Local Server:** Built-in PowerShell static HTTP server (`serve.ps1`, plus double-click `start.bat`) serving `http://localhost:8080` so ES modules and `crypto.subtle` run in a secure context.
- **File Saving:** Universal `Blob` + `<a download>` flow, ensuring instant, reliable file creation and download across all modern browsers and webviews.

---

## 2. User Flow & Uncluttered UI Design (Progressive 3-Step Layout)

Instead of showing every knob and cipher at once, the page uses a centered single-column flow where each step unlocks naturally:

### Step 1: Input Source (Always Visible)
A clean segmented toggle lets the user pick one input mode (switching modes or clearing input resets Steps 2–3):
1. **Text Input:** A distraction-free multiline textarea with a live character/byte counter, an "Insert sample text" link, and a "Clear" action.
2. **File Picker:** A drag-and-drop dropzone + **"Choose File"** button showing the selected file's name, human-readable size, and MIME type.

### Step 2: Choose Scheme & Learn (Reveals Once Input Is Provided)
Once the text box has content or a file is picked, the scheme selector appears, organized into **4 educational categories**:

| Category | Schemes | Key Inputs | Educational Focus |
| :--- | :--- | :--- | :--- |
| **Encoding** *(Not Encryption!)* | **Base64** | None (no key!) | Teaches why encoding ≠ encryption: anyone can decode Base64 without a secret key. Works on text and files. |
| **Classical Ciphers** *(Historical)* | **Caesar Cipher**, **Vigenère Cipher** | Shift (1–25) or keyword | Substitution/polyalphabetic ciphers; easy to break; automatically disabled with `"Text files only"` on binary files. |
| **Modern Encryption** *(Reversible)* | **AES-GCM (Symmetric)**, **RSA-OAEP / Hybrid (Asymmetric)** | Passphrase (PBKDF2) or generated 2048-bit Public/Private Key pair | Secret-key vs. public-key cryptography, random IV/nonce, authenticated encryption, and hybrid encryption (AES-256 key wrapped with RSA-OAEP). |
| **Cryptographic Hashing** *(One-Way)* | **SHA-256**, **SHA-512**, **HMAC-SHA256** | None (or secret key for HMAC) | Fixed-length fingerprints, irreversibility (no "decrypt"), and keyed message authentication. |

- **Contextual "How It Works" Card:** Selecting any scheme updates a concise, plain-English explainer card:
  - *Security Status badge* (`Modern Standard`, `None (Encoding ≠ Encryption)`, or `Broken`)
  - *Reversible?* (`Yes` vs. `No — one-way`)
  - *Visual pipeline chips* (e.g., `Passphrase + Salt → PBKDF2` → `AES-256-GCM + Random IV` → `Ciphertext + Auth Tag`)
- **Primary Action Button:** Contextual label (e.g., `"Encode as Base64"`, `"Encrypt with AES-GCM"`, `"Compute SHA-256 Hash"`).

### Step 3: Output & Save File (Reveals After Processing)
- **Result Preview:**
  - Displays the output in a clean dark monospace box with a one-click **Copy Output** button.
  - Format switcher where applicable (**Encrypted File (.enc.json)** / **Ciphertext (Base64)**, or **Hex Digest** / **Base64 Digest**).
  - Truncates display previews at `8,000` characters for large binary files while preserving the complete output for copying and saving.
  - Structural breakdown chips (e.g., `Input`, `Salt: 16 B`, `IV / Nonce: 12 B`, `Ciphertext + Tag`, `KDF: PBKDF2-SHA256 (250k)`).
- **Create & Save File:**
  - **From Text Box Input:** Packages output into a newly created file in memory (`encrypted-message.enc.json`, `message.b64.txt`, `message.caesar.txt`, `message.vigenere.txt`, `message.sha256.txt`, etc.) and saves it to disk.
  - **From File Input:** Creates `<original-filename>.enc.json` (or `.b64.txt` / `.sha256.txt` / `.sha512.txt` / `.hmac.txt`) and saves it to disk.

### Secondary Mode: Decrypt / Verify Tab
A clean top-level toggle (**Encrypt / Hash** | **Decrypt / Verify**) lets learners round-trip what they encrypted or hashed:
- **Decrypt / Decode:** Load a saved `.enc.json` file (auto-detected) or paste encrypted text/JSON, supply the passphrase, RSA Private Key PEM, or shift/keyword, and recover the original text or download the decrypted binary file (`sample.pdf`, images, etc.).
- **Verify Hashes:** Supply original text or file plus an expected hex digest (or saved `.sha256.txt` / `.sha512.txt` / `.hmac.txt` file) to get a clear **Match** or **Mismatch** result.

---

## 3. Saved File Formats
- **Modern Encrypted Envelope (`.enc.json`, `EncryptionDemo-v1`):** Human-inspectable JSON containing `format`, `scheme` (`aes-gcm` or `rsa-hybrid`), KDF metadata (`PBKDF2`, `SHA-256`, `250000` iterations, `salt`) or `wrappedKey`, `iv`, `inputType`, `filename`, `mimeType`, and `ciphertext` (Base64). Learners can open the saved file to inspect the non-secret metadata required for decryption.
- **Classical Cipher / Base64 Output (`.txt`):** Clean text output.
- **Hash Output (`.sha256.txt` / `.sha512.txt` / `.hmac.txt`):** Standard `<hex_digest>  <filename_or_label>` format.

---

## 4. Actual Project Structure
```text
EncryptionDemo/
├── HOW_TO_RUN.txt             # Plain-text startup instructions
├── implementation_plan.md     # This plan and build learnings
├── index.html                 # Main Encrypt/Hash & Decrypt/Verify UI
├── styles.css                 # Clean, calm single-column styling
├── serve.ps1                  # Zero-install PowerShell static HTTP server
├── start.bat                  # One-click Windows launcher for localhost:8080
├── tests.html                 # In-browser unit test runner
└── src/
    ├── main.js                # State, progressive 3-step UI, animations & Decrypt/Verify wiring
    ├── crypto/
    │   ├── encoding.js        # UTF-8, hex, chunked binary-safe Base64 helpers
    │   ├── classical.js       # Caesar & Vigenère encrypt/decrypt
    │   ├── symmetric.js       # AES-GCM + PBKDF2-SHA256 (250k iterations)
    │   ├── asymmetric.js      # RSA-OAEP-2048 keygen & Hybrid AES-GCM wrapper
    │   ├── hashing.js         # SHA-256, SHA-512, HMAC-SHA256 & verification
    │   └── schemes.js         # Educational metadata, badges & pipeline definitions
    ├── ui/
    │   └── animations.js      # Step-by-step Behind-the-Scenes animations (v2)
    ├── utils/
    │   └── fileSave.js        # File reader, text-file check & Blob file download
    └── tests/
        └── crypto.test.js     # Unit tests (round-trips, edge cases & RFC/NIST vectors)
```

---

## 5. Verification & Test Results
1. **In-Browser Unit Tests (`tests.html`):**
   - **7 / 7 tests passed** covering Base64 (UTF-8 + >64 KB binary chunking), Caesar, Vigenère, AES-GCM round-trip & wrong-passphrase rejection, RSA-OAEP Hybrid round-trip & wrong-key rejection, NIST SHA-256 / SHA-512 test vectors, and RFC 4231 HMAC-SHA256 test vector + verification.
2. **Real-World Binary File Fixtures (Downloaded Samples):**
   - Tested with real downloaded files: `antigravity-logo.png` (32,382 B) and `antigravity-getting-started.jpg` (130,148 B) from `antigravity.google`, plus `sample.pdf` (13,264 B).
   - Verified `sample.pdf` end-to-end round-trip: AES-GCM encryption to `sample.pdf.enc.json` (18,024 B) and decryption back to `sample.pdf` (13,264 B), alongside text AES-GCM download (`encrypted-message.enc.json`), RSA-OAEP Hybrid image encryption, hashing, and hash verification with 0 console/network errors.

---

## 6. Build Learnings & Future (v2) Ideas
- **Zero-install ES Modules + PowerShell `HttpListener`:** Because Node.js, Python, and .NET SDK were not installed on the target Windows machine, vanilla HTML/CSS/ES Modules paired with `serve.ps1` delivered zero-dependency setup while still providing the `http://localhost` secure context required by `crypto.subtle`.
- **Chunked Base64 encoding avoids stack overflow:** Calling `String.fromCharCode(...bytes)` throws `RangeError: Maximum call stack size exceeded` on real binary files like PDFs and images. Slicing `Uint8Array` into 32 KB (`0x8000`) chunks handles large binary payloads reliably.
- **Universal `Blob` + `<a download>` beats `showSaveFilePicker` for reliability:** `showSaveFilePicker` is unavailable in Firefox/Safari and fails or aborts silently in embedded/headless webviews. Using `Blob` + `<a download>` works uniformly across browsers and test automation.
- **DOM preview truncation (`8,000` chars):** Rendering full Base64/JSON ciphertexts for large images/PDFs into `<pre>` slows the browser; truncating the visual preview while keeping the full payload in memory keeps the UI responsive.
- **Classical cipher guardrails:** Disabling Caesar and Vigenère for non-text binary files prevents garbled output and reinforces the conceptual difference between alphabet substitution and byte-level cryptography.

---

## 7. Version 2 Scope (Completed)
**Version 2 consists exclusively of Step-by-Step Animations:**
- Added a **Behind the Scenes** animation card (`#animation-card`, `src/ui/animations.js`, and corresponding styles in `styles.css`) that plays automatically after encoding, encrypting, or hashing, with `← Back`, `Next →`, and `↻ Replay` controls plus `prefers-reduced-motion` support:
  - *Base64:* Raw bytes → 8-bit binary → 6-bit chunks → Base64 characters.
  - *Classical ciphers:* Alphabet strip shifting (Caesar) and repeating keyword alignment/shifts (Vigenère).
  - *Modern encryption (AES-GCM / RSA-Hybrid):* Passphrase + salt → PBKDF2-SHA256 (250k) → AES-256-GCM + IV / auth tag, and ephemeral AES key wrapped with RSA-OAEP-2048 into `.enc.json`.
  - *Hashing (SHA-256 / SHA-512 / HMAC-SHA256):* Input / secret key compression flow, fixed-length digest grid, and an interactive **Avalanche Effect** comparison showing how changing 1 character / 1 bit flips the digest.
- **v2 Browser Verification:** Verified all 8 schemes in the browser at `http://localhost:8080` with 0 console errors and 0 visual defects (after fixing an `inputSource` → `inputType` reference bug in `src/main.js` for Base64, SHA-256/512, and HMAC-SHA256). SHA-256 avalanche comparison verified `"M" → "N"` flipped 56 of 64 hex characters (88%). Unit tests (`tests.html`): **7 / 7 passed**.

---

## 8. Future Versions (TBD)
- **Audio Narration:** Add a **Listen / Pause** control on each scheme's "How It Works" card to read the explanation aloud (e.g., via the browser's built-in `speechSynthesis` Web Speech API to stay 100% local/zero-install, or pre-generated audio clips).
- **HTTP → HTTPS Step-by-Step Guide & Demo:** Use the fact that CipherLab runs locally over `http://` as a practical teaching bridge to explain TLS/HTTPS step-by-step:
  - How TLS ties together everything in the app (Certificate/Asymmetric signature verification with SHA-256 + RSA/ECDSA, key exchange, and fast symmetric AES-GCM session encryption).
  - Step-by-step walkthrough for upgrading a site from HTTP to HTTPS (generating a self-signed dev certificate for `localhost` vs. using a trusted Certificate Authority like Let's Encrypt for production, enabling TLS on a server, and verifying the padlock/certificate in the browser).
