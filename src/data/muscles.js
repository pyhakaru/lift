// Muscle groups used for the heatmap and coach.
import { t } from '../i18n.js';

const NAMES = {
  chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  abs: 'Abs', obliques: 'Obliques', traps: 'Traps', lats: 'Lats', upper_back: 'Upper back',
  lower_back: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings',
  calves: 'Calves', adductors: 'Adductors', abductors: 'Abductors', neck: 'Neck',
};

// Names follow the chosen language (getters, so they update when it changes).
export const MUSCLES = Object.defineProperties({}, Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [k, { enumerable: true, get: () => t(v) }])));
