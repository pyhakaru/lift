// Food photo recognition, fully on the phone.
// Uses CLIP (an image model) via Transformers.js. The model files (~90 MB) are downloaded once
// from Hugging Face and cached by Safari; after that it works offline. Your photo never leaves the phone.
import { FOODS } from '../data/foods.js';

const MODEL = 'Xenova/clip-vit-base-patch32';
let classifierPromise = null;

export function loadFoodModel(onProgress) {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      return pipeline('zero-shot-image-classification', MODEL, {
        dtype: 'q8',
        progress_callback: (p) => {
          if (onProgress && p.status === 'progress' && p.total) onProgress({ file: p.file, loaded: p.loaded, total: p.total });
        },
      });
    })().catch((e) => { classifierPromise = null; throw e; });
  }
  return classifierPromise;
}

// Strip details like ", cooked" so the labels read naturally for the model.
const labelFor = (f) => f.name.split(',')[0].split('(')[0].trim().toLowerCase();

export async function recognizeFood(imageUrl, onProgress) {
  const classify = await loadFoodModel(onProgress);
  const labels = [...new Set(FOODS.map(labelFor))];
  const out = await classify(imageUrl, labels, { hypothesis_template: 'a photo of {}, a type of food.' });
  const top = out.slice(0, 4);
  return top.map((r) => ({ score: r.score, food: FOODS.find((f) => labelFor(f) === r.label) })).filter((r) => r.food);
}
