import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, saveActive, loadActive } from '../db.js';
import { exLabel } from '../data/exercises.js';
import { useAllExercises } from './Workout.jsx';
import { buildCoach } from '../lib/coach.js';
import { addDays, todayStr, uid, round1 } from '../lib/util.js';

export const goToTab = (tab) => window.dispatchEvent(new CustomEvent('lift:tab', { detail: tab }));

export function startWorkoutWith(exerciseIds, name) {
  if (loadActive() && !confirm('You already have a workout in progress. Replace it?')) return;
  saveActive({
    startedAt: Date.now(), name,
    exercises: exerciseIds.map((id) => ({ uid: uid(), exerciseId: id, sets: Array.from({ length: 3 }, () => ({ kg: '', reps: '', done: false })) })),
  });
  goToTab('workout');
}

export function CoachCard() {
  const { byId } = useAllExercises();
  const workouts = useLiveQuery(() => db.workouts.orderBy('startedAt').toArray(), [], null);
  const weights = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), [], []);
  const meals = useLiveQuery(() => db.meals.where('date').aboveOrEqual(addDays(todayStr(), -14)).toArray(), [], []);
  const [goals, setGoals] = useState(null);
  useEffect(() => { getSettings().then(setGoals); }, []);
  const c = useMemo(() => (workouts && goals ? buildCoach({ workouts, byId, weights, meals, goals }) : null), [workouts, byId, weights, meals, goals]);
  if (!c) return null;
  if (!c.enough) {
    return (
      <div class="card">
        <b>🧠 Coach</b>
        <p class="small muted">Log at least 3 workouts and the coach will tell you which muscles to focus on and how to train them. It works only from your own logs, on your phone.</p>
      </div>
    );
  }
  const picks = c.focus.flatMap((f) => f.picks.filter((id) => byId[id]).slice(0, 2)).slice(0, 6);
  return (
    <div class="card">
      <div class="row between"><b>🧠 Coach</b><span class="small muted">based on the last {c.spanDays} days</span></div>
      {c.focus.length === 0 && <p class="small">Every muscle group is getting enough weekly sets. Keep adding weight or reps over time.</p>}
      {c.focus.length > 0 && <>
        <h2 style={{ marginTop: 8 }}>Focus on</h2>
        {c.focus.map((f) => (
          <div style={{ borderLeft: '3px solid var(--bad)', paddingLeft: 10, margin: '10px 0' }}>
            <div class="row between"><b>{f.name}</b><span class="small muted">{round1(f.perWeek)} / {f.target}+ sets a week</span></div>
            <div class="small">{f.why} <b>{f.plan}</b>, {f.reps} reps, stopping 1–3 reps short of failure.</div>
            <div class="small muted" style={{ margin: '4px 0' }}>{f.tip}</div>
            <div class="chips" style={{ flexWrap: 'wrap' }}>
              {f.picks.filter((id) => byId[id]).map((id) => <button class="chip" onClick={() => startWorkoutWith([id], `${f.name} focus`)}>{exLabel(byId[id])}</button>)}
            </div>
          </div>
        ))}
        <button class="btn block" onClick={() => startWorkoutWith(picks, 'Focus workout')}>Start a workout with these ({picks.length} exercises)</button>
      </>}
      {c.balance.length > 0 && <><h2>Balance</h2>{c.balance.map((t) => <p class="small" style={{ margin: '6px 0' }}>⚖️ {t}</p>)}</>}
      {c.high.length > 0 && <><h2>Maybe too much</h2>{c.high.map((h) => <p class="small" style={{ margin: '6px 0' }}>⚠️ {h.name}: {round1(h.perWeek)} sets a week. More than about {h.max} rarely adds growth and slows recovery.</p>)}</>}
      {c.nutrition.length > 0 && <><h2>Nutrition</h2>{c.nutrition.map((t) => <p class="small" style={{ margin: '6px 0' }}>🍗 {t}</p>)}</>}
    </div>
  );
}
