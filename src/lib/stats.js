import { EX_BY_ID } from '../data/exercises.js';
import { MUSCLES } from '../data/muscles.js';
import { num } from './util.js';

const DAY = 86400000;

// Sets per week for each muscle. A primary muscle gets 1 set, a secondary muscle half a set.
export function muscleSetsPerWeek(workouts, byId, fromTs, toTs = Date.now()) {
  const totals = Object.fromEntries(Object.keys(MUSCLES).map((k) => [k, 0]));
  const inRange = workouts.filter((w) => w.startedAt >= fromTs && w.startedAt <= toTs);
  for (const w of inRange) for (const e of w.exercises) {
    const ex = byId[e.exerciseId] || EX_BY_ID[e.exerciseId];
    if (!ex) continue;
    const n = e.sets.filter((s) => s.done !== false && s.type !== 'warmup').length;
    for (const m of ex.primary) totals[m] += n;
    for (const m of ex.secondary || []) totals[m] += n / 2;
  }
  const weeks = Math.max(1, (toTs - fromTs) / (7 * DAY));
  return Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v / weeks]));
}

export const e1rm = (kg, reps) => (reps <= 0 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30)); // Epley

export function weekKey(ts) {
  const d = new Date(ts); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d.getTime();
}

export function weeklyTotals(workouts, weeks = 12) {
  const now = weekKey(Date.now());
  const buckets = Array.from({ length: weeks }, (_, i) => ({ week: now - (weeks - 1 - i) * 7 * DAY, count: 0, volume: 0, sets: 0 }));
  for (const w of workouts) {
    const b = buckets.find((x) => x.week === weekKey(w.startedAt));
    if (!b) continue;
    b.count++;
    for (const e of w.exercises) for (const s of e.sets) { if (s.type === 'warmup') continue; b.sets++; b.volume += num(s.kg) * num(s.reps); }
  }
  return buckets;
}

export function exerciseHistory(workouts, exerciseId) {
  const out = [];
  for (const w of workouts) {
    const e = w.exercises.find((x) => x.exerciseId === exerciseId);
    const sets = (e?.sets || []).filter((s) => s.type !== 'warmup');
    if (!sets.length) continue;
    const best = Math.max(...sets.map((s) => e1rm(num(s.kg), num(s.reps))));
    const top = Math.max(...sets.map((s) => num(s.kg)));
    out.push({ ts: w.startedAt, e1rm: Math.round(best * 10) / 10, top });
  }
  return out.sort((a, b) => a.ts - b.ts);
}
