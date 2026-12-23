// Language support: English (en) and Estonian (et).
// Strings are written in English in the code and looked up in the Estonian dictionary.
import { ET } from './data/et.js';
import { FOOD_ET, SERVING_ET } from './data/foods-et.js';

const KEY = 'lift.lang';
export let lang = localStorage.getItem(KEY) || ((navigator.language || '').toLowerCase().startsWith('et') ? 'et' : 'en');
document.documentElement.lang = lang;

export function setLang(l) {
  lang = l;
  localStorage.setItem(KEY, l);
  document.documentElement.lang = l;
  window.dispatchEvent(new CustomEvent('lift:lang', { detail: l }));
}

// t('{n} sets', { n: 3 })
// A few keys need context to translate well; these are their English texts.
const EN = { 'Front pose': 'Front', 'Side pose': 'Side', 'Back pose': 'Back' };
export function t(text, vars) {
  let s = lang === 'et' ? (ET[text] ?? EN[text] ?? text) : (EN[text] ?? text);
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

// Locale for dates and numbers.
export const loc = () => (lang === 'et' ? 'et-EE' : 'en-GB');

// Food names: built-in foods have Estonian names; your own foods keep the name you gave them.
export const foodName = (name) => (lang === 'et' ? FOOD_ET[name] || name : name);
export const foodSearchText = (name) => name + ' ' + (FOOD_ET[name] || '');

// Serving labels like "2 slices" -> "2 viilu". Numbers and units (g, ml) stay as they are.
export const servingName = (label) => (lang === 'et' && label ? label.replace(/[A-Za-z]+/g, (w) => SERVING_ET[w.toLowerCase()] || w) : label);
