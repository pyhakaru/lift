// Rule-based coach. Runs entirely on the phone using your logged workouts, food and body weight.
import { MUSCLES } from '../data/muscles.js';
import { muscleSetsPerWeek } from './stats.js';
import { t } from '../i18n.js';

const DAY = 86400000;

// Weekly set targets (hard sets, secondary muscles count half). Based on common hypertrophy guidance:
// roughly 10-20 sets per muscle per week for big muscles, less for small ones that get lots of indirect work.
export const TARGETS = {
  chest: [10, 20], lats: [10, 20], upper_back: [10, 20], shoulders: [8, 20], quads: [10, 20],
  hamstrings: [8, 16], glutes: [8, 16], biceps: [6, 14], triceps: [6, 14], calves: [6, 14],
  abs: [6, 14], obliques: [3, 10], lower_back: [3, 10], traps: [4, 12], forearms: [3, 10],
  adductors: [3, 10], abductors: [2, 8],
};

// How to train each muscle: rep range, tips, and the exercises to suggest first (ids from the library).
export const GUIDE = {
  chest: { reps: '6–12', tip: 'Press with shoulder blades pulled back and down. Add a fly for a deep stretch.', picks: ['bench_press', 'incline_db_bench', 'cable_fly', 'dips'] },
  lats: { reps: '8–12', tip: 'Pull with your elbows down toward your hips, and let the arms stretch fully at the top.', picks: ['pull_up', 'lat_pulldown', 'straight_arm_pulldown', 'db_row'] },
  upper_back: { reps: '8–15', tip: 'Row toward your lower ribs and squeeze the shoulder blades together for a second.', picks: ['seated_cable_row', 'barbell_row', 'tbar_row', 'face_pull'] },
  shoulders: { reps: '10–20', tip: 'Presses hit the front delts. Side and rear delts need their own raises, done light and controlled.', picks: ['lateral_raise', 'cable_lateral_raise', 'reverse_pec_deck', 'db_shoulder_press'] },
  quads: { reps: '6–15', tip: 'Go deep with knees travelling forward over the toes. Leg extensions isolate them well.', picks: ['squat', 'hack_squat', 'leg_press', 'leg_extension'] },
  hamstrings: { reps: '6–12', tip: 'Combine a hip hinge (Romanian deadlift) with a leg curl. They train different parts.', picks: ['rdl', 'lying_leg_curl', 'seated_leg_curl', 'db_rdl'] },
  glutes: { reps: '8–15', tip: 'Hip thrusts and deep split squats load the glutes most. Pause at the top of thrusts.', picks: ['hip_thrust', 'bulgarian_split_squat', 'rdl', 'glute_bridge'] },
  biceps: { reps: '8–15', tip: 'Keep elbows still and lower slowly. Incline curls give a good stretch.', picks: ['incline_curl', 'barbell_curl', 'hammer_curl', 'cable_curl'] },
  triceps: { reps: '8–15', tip: 'Overhead extensions train the long head, which pushdowns miss.', picks: ['overhead_tricep', 'tricep_pushdown', 'skull_crusher', 'close_grip_bench'] },
  calves: { reps: '10–20', tip: 'Pause 2 seconds at the bottom stretch, and go through the full range. Train them often.', picks: ['standing_calf_raise', 'seated_calf_raise'] },
  abs: { reps: '8–15', tip: 'Treat abs like any muscle: add load or harder variations as you progress.', picks: ['cable_crunch', 'hanging_leg_raise', 'ab_wheel', 'crunch'] },
  obliques: { reps: '10–15', tip: 'Do the reps on each side. Rotation and anti-rotation work both count.', picks: ['woodchopper', 'side_plank', 'russian_twist'] },
  lower_back: { reps: '10–15', tip: 'Usually covered by deadlifts and rows. Back extensions add direct work safely.', picks: ['back_extension', 'rdl'] },
  traps: { reps: '10–15', tip: 'Shrugs for upper traps. Face pulls and rows cover the middle.', picks: ['shrug', 'face_pull', 'farmers_walk'] },
  forearms: { reps: '12–20', tip: 'Heavy pulling helps grip. Add wrist curls or carries if they lag.', picks: ['wrist_curl', 'farmers_walk', 'hammer_curl'] },
  adductors: { reps: '10–15', tip: 'Deep squats work them, and the adduction machine isolates them.', picks: ['hip_adduction', 'goblet_squat'] },
  abductors: { reps: '12–20', tip: 'The abduction machine or banded walks are enough.', picks: ['hip_abduction'] },
};

const MINOR = new Set(['abductors', 'adductors', 'forearms', 'obliques', 'lower_back', 'traps']);
const sum = (o, keys) => keys.reduce((a, k) => a + (o[k] || 0), 0);

export function buildCoach({ workouts, byId, weights, meals, goals, now = Date.now() }) {
  const done = workouts.filter((w) => w.startedAt <= now);
  const first = done[0]?.startedAt;
  const spanDays = first ? Math.min(28, Math.max(7, (now - first) / DAY)) : 0;
  const from = now - spanDays * DAY;
  const recent = done.filter((w) => w.startedAt >= from);
  const out = { enough: recent.length >= 3, spanDays: Math.round(spanDays), workoutsPerWeek: recent.length / Math.max(1, spanDays / 7), focus: [], high: [], balance: [], nutrition: [] };
  if (!out.enough) return out;

  const perWeek = muscleSetsPerWeek(done, byId, from, now);
  // How many separate sessions hit each muscle directly (primary).
  const sessions = Object.fromEntries(Object.keys(MUSCLES).map((k) => [k, 0]));
  for (const w of recent) {
    const hit = new Set();
    for (const e of w.exercises) for (const m of byId[e.exerciseId]?.primary || []) hit.add(m);
    hit.forEach((m) => sessions[m]++);
  }
  const weeks = Math.max(1, spanDays / 7);

  for (const [m, [lo, hi]] of Object.entries(TARGETS)) {
    const v = perWeek[m];
    if (v < lo) {
      const add = Math.max(2, Math.ceil(lo - v));
      // Small muscles that get lots of indirect work matter less than the big ones.
      const weight = MINOR.has(m) ? 0.5 : 1;
      out.focus.push({ muscle: m, name: MUSCLES[m], perWeek: v, target: lo, add, freq: sessions[m] / weeks, gap: ((lo - v) / lo) * weight });
    } else if (v > hi * 1.25) {
      out.high.push({ muscle: m, name: MUSCLES[m], perWeek: v, max: hi });
    }
  }
  out.focus.sort((a, b) => b.gap - a.gap);
  out.focus = out.focus.slice(0, 4).map((f) => {
    const g = GUIDE[f.muscle];
    const perSession = f.add > 4 ? 2 : 1;
    const days = Math.ceil(f.add / Math.max(2, Math.ceil(f.add / perSession)));
    return {
      ...f, ...g,
      plan: f.add <= 3 ? t('Add {n} sets a week', { n: f.add }) : t('Add {n} sets a week, split over {d} sessions', { n: f.add, d: Math.max(2, days) }),
      why: f.perWeek < 0.5 ? t("You haven't trained {m} directly in the last {n} days.", { m: f.name.toLowerCase(), n: out.spanDays }) : t('{n} sets a week right now, aim for at least {target}.', { n: round(f.perWeek), target: f.target }),
    };
  });

  // Balance checks
  const push = sum(perWeek, ['chest']) + perWeek.shoulders * 0.5;
  const pull = sum(perWeek, ['lats', 'upper_back']);
  if (push > 4 && pull < push * 0.8) out.balance.push(t('You do more pushing ({a} sets) than pulling ({b} sets) a week. Matching them helps your posture and shoulder health. Add rows or pulldowns.', { a: round(push), b: round(pull) }));
  if (perWeek.quads > 6 && perWeek.hamstrings < perWeek.quads * 0.6) out.balance.push(t('Hamstrings get much less work than quads ({a} vs {b} sets). Add Romanian deadlifts or leg curls.', { a: round(perWeek.hamstrings), b: round(perWeek.quads) }));
  const upper = sum(perWeek, ['chest', 'shoulders', 'lats', 'upper_back', 'biceps', 'triceps']);
  const lower = sum(perWeek, ['quads', 'hamstrings', 'glutes', 'calves']);
  if (upper > 20 && lower < upper * 0.4) out.balance.push(t('Your legs get about {p}% of the work your upper body gets. Add a leg day, or leg exercises to existing days.', { p: Math.round((lower / upper) * 100) }));
  if (out.workoutsPerWeek < 2) out.balance.push(t('You average {n} workouts a week. Training each muscle twice a week usually works better than once.', { n: round(out.workoutsPerWeek) }));

  // Nutrition (last 7 logged days)
  const lastWeight = weights.at(-1)?.kg;
  const days = [...new Set(meals.map((m) => m.date))].sort().slice(-7);
  if (days.length >= 3) {
    const avgP = days.reduce((a, d) => a + meals.filter((m) => m.date === d).reduce((s, m) => s + m.protein, 0), 0) / days.length;
    const avgK = days.reduce((a, d) => a + meals.filter((m) => m.date === d).reduce((s, m) => s + m.kcal, 0), 0) / days.length;
    if (lastWeight) {
      const target = Math.round(lastWeight * 1.6);
      if (avgP < target) out.nutrition.push(t('You average {p} g of protein a day. For muscle growth, aim for at least {target} g (1.6 g per kg of your {w} kg).', { p: Math.round(avgP), target, w: lastWeight }));
      else out.nutrition.push(t('Protein looks good: {p} g a day on average, above the {target} g target.', { p: Math.round(avgP), target }));
    } else if (avgP < goals.proteinGoal * 0.9) {
      out.nutrition.push(t('You average {p} g of protein a day, below your {goal} g goal. Log your weight to get a target based on it.', { p: Math.round(avgP), goal: goals.proteinGoal }));
    }
    const w = weights.filter((x) => x.date >= days[0]);
    if (w.length >= 2) {
      const change = w.at(-1).kg - w[0].kg;
      const weeksW = Math.max(1, (new Date(w.at(-1).date) - new Date(w[0].date)) / (7 * DAY));
      const rate = change / weeksW;
      if (rate < -1) out.nutrition.push(t("You're losing about {r} kg a week, which is fast enough to cost muscle. Around {k} kcal a day would slow it down.", { r: round(-rate), k: Math.round(avgK + 250) }));
    }
  }
  return out;
}

const round = (v) => Math.round(v * 10) / 10;
