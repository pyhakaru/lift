# Lift – personal gym & food tracker (web app)

Everything is stored on the phone (IndexedDB). No account, no server.

- `npm install` then `npm run dev` to work on it, `npm run build` to produce `dist/` (static files to host anywhere, e.g. GitHub Pages).
- Food photo recognition: CLIP via Transformers.js, runs in the browser; model downloaded once from Hugging Face and cached.
- Barcodes: zxing-wasm on device, nutrition from Open Food Facts (only the barcode number is sent).
