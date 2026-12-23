import { useMemo, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db.js';
import { exLabel } from '../data/exercises.js';
import { Sheet } from '../ui.jsx';
import { num } from '../lib/util.js';
import { t } from '../i18n.js';

// Two common formulas; the average is a good estimate for sets of up to about 10 reps.
const epley = (w, r) => (r === 1 ? w : w * (1 + r / 30));
const brzycki = (w, r) => (r === 1 ? w : (w * 36) / (37 - r));
const plate = (kg) => Math.round(kg / 2.5) * 2.5;
// Reps you could do at a given % of your max (inverse of Epley).
const repsAt = (pct) => Math.max(1, Math.round(30 * (100 / pct - 1)));

export function OneRepMaxSheet({ byId, onClose }) {
  const [kg, setKg] = useState('');
  const [reps, setReps] = useState('');
  const [from, setFrom] = useState('');
  const workouts = useLiveQuery(() => db.workouts.toArray(), [], []);
  // Best working set per exercise you've logged (by estimated max), to fill the calculator.
  const bests = useMemo(() => {
    const m = {};
    for (const w of workouts) for (const e of w.exercises) for (const s of e.sets) {
      if (s.type === 'warmup' || !(s.kg > 0) || !(s.reps > 0) || s.reps > 12) continue;
      const est = epley(s.kg, s.reps);
      if (!m[e.exerciseId] || est > m[e.exerciseId].est) m[e.exerciseId] = { kg: s.kg, reps: s.reps, est, date: w.startedAt };
    }
    return Object.entries(m).filter(([id]) => byId[id]?.type !== 'time').sort((a, b) => exLabel(byId[a[0]]).localeCompare(exLabel(byId[b[0]])));
  }, [workouts, byId]);

  const w = num(kg), r = Math.round(num(reps));
  const valid = w > 0 && r >= 1 && r <= 20;
  const max = valid ? (epley(w, r) + brzycki(w, Math.min(r, 36))) / 2 : 0;
  return (
    <Sheet title={t('1 rep max calculator')} onClose={onClose}>
      {bests.length > 0 && (
        <select class="field" value={from} onChange={(e) => {
          setFrom(e.target.value);
          const b = bests.find(([id]) => id === e.target.value)?.[1];
          if (b) { setKg(String(b.kg)); setReps(String(b.reps)); }
        }}>
          <option value="">{t('Fill from my best set…')}</option>
          {bests.map(([id, b]) => <option value={id}>{exLabel(byId[id])}: {b.kg} kg × {b.reps}</option>)}
        </select>
      )}
      <div class="row" style={{ marginTop: 10 }}>
        <label class="grow small muted">{t('Weight (kg)')}<input class="field" inputMode="decimal" value={kg} onInput={(e) => { setKg(e.target.value); setFrom(''); }} placeholder="100" /></label>
        <label class="grow small muted">{t('Reps')}<input class="field" inputMode="numeric" value={reps} onInput={(e) => { setReps(e.target.value); setFrom(''); }} placeholder="5" /></label>
      </div>
      {valid ? (
        <>
          <div class="reco" style={{ textAlign: 'center' }}>
            <div class="reco-kcal"><b>{Math.round(max * 10) / 10} kg</b><span>{t('estimated 1 rep max')}</span></div>
            {r > 10 && <p class="small muted" style={{ margin: '6px 0 0' }}>{t('Estimates get less accurate above 10 reps.')}</p>}
          </div>
          <h2>{t('Training weights')}</h2>
          <div class="card" style={{ padding: '4px 14px' }}>
            {[100, 95, 90, 85, 80, 75, 70, 65, 60, 50].map((pct) => (
              <div class="list-item">
                <span style={{ width: 52 }} class="muted">{pct}%</span>
                <b class="grow">{plate((max * pct) / 100)} kg</b>
                <span class="small muted">≈ {t(repsAt(pct) === 1 ? '{n} rep' : '{n} reps', { n: repsAt(pct) })}</span>
              </div>
            ))}
          </div>
          <p class="small muted">{t('Weights are rounded to the nearest 2.5 kg. Strength work is usually 80–90%, muscle building 65–80%.')}</p>
        </>
      ) : <p class="small muted" style={{ marginTop: 12 }}>{t('Enter the weight and reps from a hard set (1 to 20 reps) to estimate the most you could lift once.')}</p>}
    </Sheet>
  );
}
