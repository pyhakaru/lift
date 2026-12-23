import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, saveActive, loadActive } from '../db.js';
import { exLabel } from '../data/exercises.js';
import { useAllExercises } from './Workout.jsx';
import { buildCoach } from '../lib/coach.js';
import { addDays, todayStr, uid, round1 } from '../lib/util.js';
import { t } from '../i18n.js';

export const goToTab = (tab) => window.dispatchEvent(new CustomEvent('lift:tab', { detail: tab }));

export function startWorkoutWith(exerciseIds, name) {
  if (loadActive() && !confirm(t('You already have a workout in progress. Replace it?'))) return;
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
        <b>🧠 {t('Coach')}</b>
        <p class="small muted">{t('Log at least 3 workouts and the coach will tell you which muscles to focus on and how to train them. It works only from your own logs, on your phone.')}</p>
      </div>
    );
  }
  const picks = c.focus.flatMap((f) => f.picks.filter((id) => byId[id]).slice(0, 2)).slice(0, 6);
  return (
    <div class="card">
      <div class="row between"><b>🧠 {t('Coach')}</b><span class="small muted">{t('based on the last {n} days', { n: c.spanDays })}</span></div>
      {c.focus.length === 0 && <p class="small">{t('Every muscle group is getting enough weekly sets. Keep adding weight or reps over time.')}</p>}
      {c.focus.length > 0 && <>
        <h2 style={{ marginTop: 8 }}>{t('Focus on')}</h2>
        {c.focus.map((f) => (
          <div style={{ borderLeft: '3px solid var(--bad)', paddingLeft: 10, margin: '10px 0' }}>
            <div class="row between"><b>{f.name}</b><span class="small muted">{t('{a} / {b}+ sets a week', { a: round1(f.perWeek), b: f.target })}</span></div>
            <div class="small">{f.why} <b>{f.plan}</b>, {t('{r} reps, stopping 1–3 reps short of failure.', { r: f.reps })}</div>
            <div class="small muted" style={{ margin: '4px 0' }}>{t(f.tip)}</div>
            <div class="chips" style={{ flexWrap: 'wrap' }}>
              {f.picks.filter((id) => byId[id]).map((id) => <button class="chip" onClick={() => startWorkoutWith([id], t('{m} focus', { m: f.name }))}>{exLabel(byId[id])}</button>)}
            </div>
          </div>
        ))}
        <button class="btn block" onClick={() => startWorkoutWith(picks, t('Focus workout'))}>{t('Start a workout with these ({n} exercises)', { n: picks.length })}</button>
      </>}
      {c.balance.length > 0 && <><h2>{t('Balance')}</h2>{c.balance.map((t) => <p class="small" style={{ margin: '6px 0' }}>⚖️ {t}</p>)}</>}
      {c.high.length > 0 && <><h2>{t('Maybe too much')}</h2>{c.high.map((h) => <p class="small" style={{ margin: '6px 0' }}>⚠️ {t('{m}: {n} sets a week. More than about {max} rarely adds growth and slows recovery.', { m: h.name, n: round1(h.perWeek), max: h.max })}</p>)}</>}
      {c.nutrition.length > 0 && <><h2>{t('Nutrition')}</h2>{c.nutrition.map((t) => <p class="small" style={{ margin: '6px 0' }}>🍗 {t}</p>)}</>}
    </div>
  );
}
