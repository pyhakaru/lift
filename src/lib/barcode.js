// Barcode reading runs on the phone (WebAssembly). Only the barcode number is sent to
// Open Food Facts, a free public food database, to look up the product's nutrition.
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });

const FORMATS = ['EAN13', 'EAN8', 'UPCA', 'UPCE'];

export async function decodeBarcode(source) {
  const results = await readBarcodes(source, { formats: FORMATS, tryHarder: true, maxNumberOfSymbols: 1 });
  return results.find((r) => r.isValid)?.text || null;
}

export async function lookupBarcode(code) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,serving_quantity,serving_size`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const j = await res.json();
  if (j.status !== 1 || !j.product) return null;
  const p = j.product, n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : null);
  if (kcal == null) return null;
  return {
    name: [p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' – ') || `Product ${code}`,
    barcode: code,
    per100: { kcal: Math.round(kcal), protein: n.proteins_100g ?? 0, carbs: n.carbohydrates_100g ?? 0, fat: n.fat_100g ?? 0 },
    serving: Math.round(parseFloat(p.serving_quantity)) || 100,
    servingLabel: p.serving_size || '100 g',
  };
}
