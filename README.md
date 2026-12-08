# Lift – personal gym & food tracker (web app)

Everything is stored on the phone (IndexedDB). No account, no server.

- `npm install` then `npm run dev` to work on it, `npm run build` to produce `dist/` (static files to host anywhere, e.g. GitHub Pages).
- Add food by search (ranked by what you log most), one-tap re-log, repeat a meal from the previous day, barcode scan, or quick add.
- Barcodes: zxing-wasm on device, nutrition from Open Food Facts (only the barcode number is sent).
