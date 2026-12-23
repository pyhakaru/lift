import { useMemo, useState, useEffect } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings } from '../db.js';
import { MUSCLES } from '../data/muscles.js';
import { exLabel } from '../data/exercises.js';
import { useAllExercises } from './Workout.jsx';
import { BodyMap, HeatLegend, heatColor } from './BodyMap.jsx';
import { BarChart, LineChart } from './Charts.jsx';
import { muscleSetsPerWeek, weeklyTotals, exerciseHistory } from '../lib/stats.js';
import { todayStr, addDays, round1 } from '../lib/util.js';
import { CoachCard } from './Coach.jsx';
import { t, loc } from '../i18n.js';

const DAY = 86400000;
const RANGES = [['7d', 'Last 7 days', 7], ['30d', 'Last 30 days', 30], ['90d', 'Last 3 months', 90], ['all', 'Since start', null]];
const short = (ts) => new Date(ts).toLocaleDateString(loc(), { day: 'numeric', month: 'short' });

export function StatsTab() {
  const { byId } = useAllExercises();
  const workouts = useLiveQuery(() => db.workouts.orderBy('startedAt').toArray(), [], []);
  const weights = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), [], []);
  const meals = useLiveQuery(() => db.meals.where('date').aboveOrEqual(addDays(todayStr(), -29)).toArray(), [], []);
  const [goals, setGoals] = useState(null);
  useEffect(() => { getSettings().then(setGoals); }, []);
  const [range, setRange] = useState('30d');
  const [picked, setPicked] = useState(null);
  const [exId, setExId] = useState(null);

  const from = useMemo(() => {
    const r = RANGES.find((x) => x[0] === range);
    if (r[2]) return Date.now() - r[2] * DAY;
    return workouts[0]?.startedAt ?? Date.now() - 7 * DAY;
  }, [range, workouts]);
  const perWeek = useMemo(() => muscleSetsPerWeek(workouts, byId, from), [workouts, byId, from]);
  const weekly = useMemo(() => weeklyTotals(workouts, 12), [workouts]);

  const usedExercises = useMemo(() => {
    const count = {};
    for (const w of workouts) for (const e of w.exercises) count[e.exerciseId] = (count[e.exerciseId] || 0) + 1;
    return Object.entries(count).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [workouts]);
  const currentEx = exId || usedExercises[0];
  const exHist = useMemo(() => (currentEx ? exerciseHistory(workouts, currentEx) : []), [workouts, currentEx]);

  const days = Array.from({ length: 14 }, (_, i) => addDays(todayStr(), i - 13));
  const daily = days.map((d) => {
    const items = meals.filter((m) => m.date === d);
    return { label: d.slice(8), kcal: items.reduce((a, m) => a + m.kcal, 0), protein: items.reduce((a, m) => a + m.protein, 0) };
  });

  const sorted = Object.entries(perWeek).sort((a, b) => b[1] - a[1]);
  return (
    <div class="screen">
      <div class="title">{t('Analytics')}</div>
      <CoachCard />
      <div class="card">
        <div class="row between">
          <b>{t('Muscles worked')}</b>
          <select class="field" style={{ width: 'auto' }} value={range} onChange={(e) => setRange(e.target.value)}>
            {RANGES.map(([k, l]) => <option value={k}>{t(l)}</option>)}
          </select>
        </div>
        <BodyMap values={perWeek} selected={picked} onPick={(m) => setPicked(picked === m ? null : m)} />
        {picked && <div class="small" style={{ textAlign: 'center' }}><b>{MUSCLES[picked]}</b>: {t('{n} sets per week', { n: round1(perWeek[picked]) })}</div>}
        <HeatLegend />
      </div>

      <div class="card">
        <b>{t('Sets per week by muscle')}</b>
        <div class="small muted" style={{ marginBottom: 6 }}>{t('Secondary muscles count as half a set. Around 10 to 20 hard sets a week is a common target for growth.')}</div>
        {sorted.map(([m, v]) => (
          <div class="row small" style={{ margin: '5px 0' }} onClick={() => setPicked(m)}>
            <span style={{ width: 82 }}>{MUSCLES[m]}</span>
            <div class="grow macro-bar" style={{ marginTop: 0 }}><div style={{ width: Math.min(100, (v / 20) * 100) + '%', background: heatColor(v) }} /></div>
            <span style={{ width: 34, textAlign: 'right' }}>{round1(v)}</span>
          </div>
        ))}
      </div>

      <div class="card"><b>{t('Workouts per week')}</b><BarChart data={weekly.map((w) => ({ label: short(w.week), value: w.count }))} labelEvery={3} /></div>
      <div class="card"><b>{t('Volume per week (kg)')}</b><BarChart data={weekly.map((w) => ({ label: short(w.week), value: w.volume }))} labelEvery={3} color="#8b5cf6" /></div>

      <div class="card">
        <div class="row between">
          <b>{t('Strength')}</b>
          {usedExercises.length > 0 && (
            <select class="field" style={{ width: 'auto', maxWidth: 200 }} value={currentEx} onChange={(e) => setExId(e.target.value)}>
              {usedExercises.map((id) => <option value={id}>{exLabel(byId[id])}</option>)}
            </select>
          )}
        </div>
        <div class="small muted">{t('Estimated one-rep max (kg), worked out from your best set each session.')}</div>
        {usedExercises.length ? <LineChart data={exHist.map((h) => ({ x: h.ts, y: h.e1rm, label: short(h.ts) }))} unit=" kg" color="var(--good)" /> : <div class="empty small">{t('Log some workouts first.')}</div>}
      </div>

      <div class="card"><b>{t('Body weight')}</b>
        <LineChart data={weights.map((w) => ({ x: new Date(w.date).getTime(), y: w.kg, label: short(new Date(w.date)) }))} unit=" kg" />
      </div>

      {goals && <>
        <div class="card"><b>{t('Calories, last 14 days')}</b><BarChart data={daily.map((d) => ({ label: d.label, value: d.kcal }))} goal={goals.kcalGoal} labelEvery={2} color="var(--accent)" /></div>
        <div class="card"><b>{t('Protein, last 14 days (g)')}</b><BarChart data={daily.map((d) => ({ label: d.label, value: d.protein }))} goal={goals.proteinGoal} labelEvery={2} color="var(--p)" /></div>
      </>}
    </div>
  );
}
