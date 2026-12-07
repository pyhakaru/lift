import Dexie from 'dexie';

// Everything is stored in IndexedDB inside Safari on this phone. Nothing is sent to a server.
export const db = new Dexie('lift');
db.version(1).stores({
  workouts: '++id, startedAt',
  meals: '++id, date, createdAt',
  bodyweight: '++id, &date',
  customExercises: 'id, name',
  customFoods: '++id, name, barcode',
  settings: 'key',
});

export const DEFAULT_SETTINGS = {
  kcalGoal: 2500, proteinGoal: 160, carbsGoal: 280, fatGoal: 80,
  restSeconds: 90, unit: 'kg',
};

export async function getSettings() {
  const rows = await db.settings.toArray();
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s;
}
export const setSetting = (key, value) => db.settings.put({ key, value });

// Active (unfinished) workout lives in localStorage so it survives app restarts mid-session.
const ACTIVE = 'lift.activeWorkout';
export const loadActive = () => { try { return JSON.parse(localStorage.getItem(ACTIVE)); } catch { return null; } };
export const saveActive = (w) => (w ? localStorage.setItem(ACTIVE, JSON.stringify(w)) : localStorage.removeItem(ACTIVE));

export async function exportBackup() {
  const data = {};
  for (const t of db.tables) data[t.name] = await t.toArray();
  return { app: 'lift', version: 1, exportedAt: new Date().toISOString(), data };
}

export async function importBackup(json) {
  if (json?.app !== 'lift' || !json.data) throw new Error('This file is not a Lift backup.');
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      await t.clear();
      if (json.data[t.name]?.length) await t.bulkAdd(json.data[t.name]);
    }
  });
}
