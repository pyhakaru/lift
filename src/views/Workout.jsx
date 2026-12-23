import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, loadActive, saveActive, getSettings } from '../db.js';
import { EXERCISES, exLabel } from '../data/exercises.js';
import { MUSCLES } from '../data/muscles.js';
import { Sheet } from '../ui.jsx';
import { OneRepMaxSheet } from './OneRepMax.jsx';
import { fmtDuration, fmtTimer, num, uid, round1 } from '../lib/util.js';
import { t, loc } from '../i18n.js';

export function useAllExercises() {
  const custom = useLiveQuery(() => db.customExercises.toArray(), [], []);
  return useMemo(() => {
    const all = [...EXERCISES, ...custom];
    return { list: all.sort((a, b) => exLabel(a).localeCompare(exLabel(b))), byId: Object.fromEntries(all.map((e) => [e.id, e])) };
  }, [custom]);
}

// Set types. Warm-up sets are logged but left out of volume, set counts, records and the coach.
export const SET_TYPES = {
  normal: { get label() { return t('Normal set'); }, short: null, color: null },
  warmup: { get label() { return t('Warm-up'); }, get short() { return t('W'); }, color: 'var(--warn)' },
  drop: { get label() { return t('Drop set'); }, get short() { return t('D'); }, color: 'var(--accent2)' },
  failure: { get label() { return t('To failure'); }, get short() { return t('F'); }, color: 'var(--bad)' },
};
export const isWorking = (s) => s.type !== 'warmup';
// Labels like Hevy: warm-ups show W, drop sets D, failure sets F, normal sets are numbered.
export const setLabels = (sets) => { let n = 0; return sets.map((s) => { const t = s.type || 'normal'; if (t === 'normal' || t === 'failure') n++; return SET_TYPES[t].short || String(n); }); };
export const workoutVolume = (w) => w.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done && isWorking(s)).reduce((a, s) => a + num(s.kg) * num(s.reps), 0), 0);
export const workoutSets = (w) => w.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done && isWorking(s)).length, 0);

export function WorkoutTab() {
  const [active, setActive] = useState(loadActive);
  const update = (w) => { setActive(w); saveActive(w); };
  return active ? <ActiveWorkout w={active} update={update} /> : <WorkoutHome onStart={update} />;
}

function WorkoutHome({ onStart }) {
  const { byId } = useAllExercises();
  const history = useLiveQuery(() => db.workouts.orderBy('startedAt').reverse().limit(50).toArray(), [], []);
  const [open, setOpen] = useState(null);
  const [calc, setCalc] = useState(false);
  const start = (from) => onStart({
    startedAt: Date.now(),
    name: from?.name || defaultName(),
    exercises: (from?.exercises || []).map((e) => ({ uid: uid(), exerciseId: e.exerciseId, note: '', sets: e.sets.map((s) => ({ kg: '', reps: '', done: false, type: s.type || 'normal' })) })),
  });
  return (
    <div class="screen">
      <div class="title">{t('Workout')}</div>
      <button class="btn block" onClick={() => start()}>{t('+ Start empty workout')}</button>
      <button class="btn ghost block" style={{ marginTop: 8 }} onClick={() => setCalc(true)}>🧮 {t('1 rep max calculator')}</button>
      {calc && <OneRepMaxSheet byId={byId} onClose={() => setCalc(false)} />}
      <h2>{t('History')}</h2>
      {history.length === 0 && <div class="empty">{t('No workouts yet. Start one above, and it will show up here.')}</div>}
      {history.map((w) => (
        <div class="card" onClick={() => setOpen(w)}>
          <div class="row between"><b>{w.name}</b><span class="muted small">{new Date(w.startedAt).toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>
          <div class="row small muted" style={{ gap: 16, margin: '4px 0 8px' }}>
            <span>⏱ {fmtDuration(w.endedAt - w.startedAt)}</span><span>🏋️ {Math.round(workoutVolume(w))} kg</span><span>{t('{n} sets', { n: workoutSets(w) })}</span>
          </div>
          {w.exercises.slice(0, 4).map((e) => <div class="small">{e.sets.filter((s) => s.done && isWorking(s)).length} × {exLabel(byId[e.exerciseId])}{e.note ? ' 📝' : ''}</div>)}
          {w.exercises.length > 4 && <div class="small muted">{t('+{n} more', { n: w.exercises.length - 4 })}</div>}
        </div>
      ))}
      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <div class="muted small">{new Date(open.startedAt).toLocaleString(loc())} · {fmtDuration(open.endedAt - open.startedAt)}</div>
          {open.note && <div class="note-view" style={{ marginTop: 10 }}>📝 {open.note}</div>}
          {open.exercises.map((e) => {
            const ex = byId[e.exerciseId];
            return (
              <div class="card" style={{ marginTop: 10 }}>
                <b>{exLabel(ex)}</b>
                {(() => { const done = e.sets.filter((s) => s.done); const labels = setLabels(done); return done.map((s, i) => (
                  <div class="small row" style={{ gap: 8 }}><SetTag type={s.type} label={labels[i]} /><span>{fmtSet(ex, s)}</span>{s.type && s.type !== 'normal' && <span class="muted">{SET_TYPES[s.type].label}</span>}</div>
                )); })()}
                {e.note && <div class="note-view">📝 {e.note}</div>}
              </div>
            );
          })}
          <button class="btn block" onClick={() => { start(open); setOpen(null); }}>{t('Repeat this workout')}</button>
          <button class="btn danger block" style={{ marginTop: 8 }} onClick={async () => { if (confirm(t('Delete this workout?'))) { await db.workouts.delete(open.id); setOpen(null); } }}>{t('Delete workout')}</button>
        </Sheet>
      )}
    </div>
  );
}

const defaultName = () => {
  const h = new Date().getHours();
  return t(h < 12 ? 'Morning workout' : h < 17 ? 'Afternoon workout' : 'Evening workout');
};

export const fmtSet = (ex, s) => {
  if (ex?.type === 'time') return `${num(s.reps)} s`;
  if (ex?.type === 'bodyweight') return num(s.kg) ? `+${num(s.kg)} kg × ${num(s.reps)}` : t('{n} reps', { n: num(s.reps) });
  return `${num(s.kg)} kg × ${num(s.reps)}`;
};

function ActiveWorkout({ w, update }) {
  const { list, byId } = useAllExercises();
  const [picker, setPicker] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState(null); // { end, total }
  const [restDefault, setRestDefault] = useState(90);
  const [prev, setPrev] = useState({});
  const [prevNotes, setPrevNotes] = useState({});
  const [setMenu, setSetMenu] = useState(null); // { ei, si }

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { getSettings().then((s) => setRestDefault(s.restSeconds)); }, []);
  // Previous performance for each exercise, shown in the PREVIOUS column like Hevy.
  useEffect(() => {
    (async () => {
      const recent = await db.workouts.orderBy('startedAt').reverse().limit(100).toArray();
      const map = {};
      const notes = {};
      for (const ww of recent) for (const e of ww.exercises) {
        if (!map[e.exerciseId]) map[e.exerciseId] = e.sets.filter((s) => s.done);
        if (e.note && !notes[e.exerciseId]) notes[e.exerciseId] = { text: e.note, date: ww.startedAt };
      }
      setPrev(map); setPrevNotes(notes);
    })();
  }, []);
  useEffect(() => {
    if (rest && now >= rest.end) {
      setRest(null);
      navigator.vibrate?.(400);
    }
  }, [now, rest]);

  const set = (fn) => { const copy = structuredClone(w); fn(copy); update(copy); };
  const addExercises = (ids) => set((c) => {
    for (const id of ids) {
      const p = prev[id];
      const n = p?.length || 3;
      c.exercises.push({ uid: uid(), exerciseId: id, sets: Array.from({ length: n }, () => ({ kg: '', reps: '', done: false })) });
    }
  });

  const finish = async () => {
    const cleaned = { ...w, note: (w.note || '').trim(), endedAt: Date.now(), exercises: w.exercises.map((e) => ({ exerciseId: e.exerciseId, note: (e.note || '').trim(), sets: e.sets.filter((s) => s.done).map((s) => ({ kg: num(s.kg), reps: num(s.reps), done: true, type: s.type || 'normal' })) })).filter((e) => e.sets.length) };
    if (!cleaned.exercises.length) {
      if (confirm(t('No completed sets. Discard this workout?'))) update(null);
      return;
    }
    if (!confirm(t('Finish and save this workout?'))) return;
    await db.workouts.add(cleaned);
    update(null);
  };

  const restLeft = rest ? Math.max(0, Math.ceil((rest.end - now) / 1000)) : 0;
  const volume = workoutVolume(w);

  return (
    <div class="screen">
      <div class="title">
        <input class="field" style={{ fontSize: 20, fontWeight: 700, background: 'transparent', padding: 0 }} value={w.name} onInput={(e) => set((c) => { c.name = e.target.value; })} />
        <button class="btn good sm" onClick={finish}>{t('Finish')}</button>
      </div>
      <div class="row card" style={{ justifyContent: 'space-around' }}>
        <div class="stat"><b>{fmtDuration(now - w.startedAt)}</b><span>{t('Duration')}</span></div>
        <div class="stat"><b>{Math.round(volume)} kg</b><span>{t('Volume')}</span></div>
        <div class="stat"><b>{workoutSets(w)}</b><span>{t('Sets')}</span></div>
      </div>

      {w.exercises.map((e, ei) => {
        const ex = byId[e.exerciseId];
        const p = prev[e.exerciseId] || [];
        const isTime = ex?.type === 'time', isBw = ex?.type === 'bodyweight';
        return (
          <div class="card">
            <div class="row between">
              <b style={{ color: 'var(--accent)' }}>{exLabel(ex)}</b>
              <button class="link" style={{ color: 'var(--bad)' }} onClick={() => set((c) => { c.exercises.splice(ei, 1); })}>{t('Remove')}</button>
            </div>
            {prevNotes[e.exerciseId] && <div class="note-view small">{t('Last note ({date})', { date: new Date(prevNotes[e.exerciseId].date).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) })}: {prevNotes[e.exerciseId].text}</div>}
            <textarea class="note-input" rows={e.note ? 2 : 1} placeholder={t('Add notes (seat height, grip, how it felt…)')} value={e.note || ''}
              onInput={(ev) => set((c) => { c.exercises[ei].note = ev.target.value; })} />
            <div class="set-grid head"><span>{t('Set')}</span><span>{t('Previous')}</span><span style={{ textAlign: 'center' }}>{isTime ? '' : isBw ? '+kg' : 'kg'}</span><span style={{ textAlign: 'center' }}>{isTime ? t('sec') : t('reps')}</span><span /></div>
            {(() => { const labels = setLabels(e.sets); return e.sets.map((s, si) => {
              const ps = p[si];
              return (
                <div class={'set-grid ' + (s.done ? 'done-row' : '')} style={{ marginBottom: 6 }}>
                  <button class="set-num" onClick={() => setSetMenu({ ei, si })} aria-label={t('Set type')}><SetTag type={s.type} label={labels[si]} /></button>
                  <span class="small muted" onClick={() => ps && set((c) => { Object.assign(c.exercises[ei].sets[si], { kg: String(ps.kg || ''), reps: String(ps.reps || '') }); })}>{ps ? fmtSet(ex, ps) : '–'}</span>
                  {isTime ? <span /> : <input inputMode="decimal" placeholder={ps ? String(ps.kg || '') : ''} value={s.kg} onInput={(ev) => set((c) => { c.exercises[ei].sets[si].kg = ev.target.value; })} />}
                  <input inputMode="numeric" placeholder={ps ? String(ps.reps || '') : ''} value={s.reps} onInput={(ev) => set((c) => { c.exercises[ei].sets[si].reps = ev.target.value; })} />
                  <button class={'check ' + (s.done ? 'on' : '')} onClick={() => {
                    set((c) => {
                      const t = c.exercises[ei].sets[si];
                      // Empty fields fall back to last time's numbers, like tapping "previous".
                      if (!t.done) { if (t.kg === '' && ps) t.kg = String(ps.kg || ''); if (t.reps === '' && ps) t.reps = String(ps.reps || ''); }
                      t.done = !t.done;
                    });
                    if (!s.done && restDefault > 0) setRest({ end: Date.now() + restDefault * 1000, total: restDefault });
                  }}>✓</button>
                </div>
              );
            }); })()}
            {ei === 0 && !e.sets.some((x) => x.done) && <div class="small muted" style={{ margin: '2px 0 8px' }}>{t('Tap a set number to mark it as warm-up, drop set or failure.')}</div>}
            <button class="btn ghost block sm" onClick={() => set((c) => { const last = c.exercises[ei].sets.at(-1); c.exercises[ei].sets.push({ kg: last?.kg || '', reps: last?.reps || '', done: false }); })}>{t('+ Add set')}</button>
          </div>
        );
      })}

      <button class="btn block" onClick={() => setPicker(true)}>{t('+ Add exercise')}</button>
      {w.exercises.length > 0 && (
        <textarea class="note-input card" style={{ marginTop: 12 }} rows={2} placeholder={t('Workout notes (energy, sleep, anything to remember)')} value={w.note || ''}
          onInput={(ev) => set((c) => { c.note = ev.target.value; })} />
      )}
      <button class="btn danger block" style={{ marginTop: 8 }} onClick={() => confirm(t('Discard this workout? Nothing will be saved.')) && update(null)}>{t('Discard workout')}</button>
      {setMenu && (
        <Sheet title={t('Set {n}', { n: setMenu.si + 1 })} onClose={() => setSetMenu(null)}>
          {Object.entries(SET_TYPES).map(([k, st]) => {
            const cur = w.exercises[setMenu.ei]?.sets[setMenu.si]?.type || 'normal';
            return (
              <button class={'option row ' + (cur === k ? 'on' : '')} style={{ flexDirection: 'row' }} onClick={() => { set((c) => { c.exercises[setMenu.ei].sets[setMenu.si].type = k; }); setSetMenu(null); }}>
                <SetTag type={k} label={st.short || '1'} /><span><b>{st.label}</b><br /><span class="small muted">{t(SET_HELP[k])}</span></span>
              </button>
            );
          })}
          <button class="btn danger block" disabled={w.exercises[setMenu.ei]?.sets.length <= 1} onClick={() => { set((c) => { c.exercises[setMenu.ei].sets.splice(setMenu.si, 1); }); setSetMenu(null); }}>{t('Delete set')}</button>
        </Sheet>
      )}

      {rest && (
        <div class="timer-bar">
          <span>{t('Rest')}</span>
          <b class="grow" style={{ fontSize: 20 }}>{fmtTimer(restLeft)}</b>
          <button class="btn ghost sm" onClick={() => setRest({ ...rest, end: rest.end - 15000 })}>−15</button>
          <button class="btn ghost sm" onClick={() => setRest({ ...rest, end: rest.end + 15000 })}>+15</button>
          <button class="btn ghost sm" onClick={() => setRest(null)}>{t('Skip')}</button>
        </div>
      )}
      {picker && <ExercisePicker list={list} onClose={() => setPicker(false)} onPick={(ids) => { addExercises(ids); setPicker(false); }} />}
    </div>
  );
}

function ExercisePicker({ list, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState(null);
  const [sel, setSel] = useState([]);
  const [creating, setCreating] = useState(false);
  const shown = list.filter((e) => (!muscle || e.primary.includes(muscle)) && (exLabel(e) + ' ' + e.primary.map((m) => MUSCLES[m]).join(' ')).toLowerCase().includes(q.toLowerCase()));
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  if (creating) return <CustomExercise onClose={() => setCreating(false)} onSaved={(id) => { setCreating(false); setSel((s) => [...s, id]); }} />;
  return (
    <Sheet title={t('Add exercise')} onClose={onClose} right={<button class="link" disabled={!sel.length} onClick={() => onPick(sel)}>{t('Add')}{sel.length ? ` (${sel.length})` : ''}</button>}>
      <input class="field" placeholder={t('Search exercise')} value={q} onInput={(e) => setQ(e.target.value)} />
      <div class="chips" style={{ margin: '10px 0' }}>
        <button class={'chip ' + (!muscle ? 'on' : '')} onClick={() => setMuscle(null)}>{t('All')}</button>
        {Object.entries(MUSCLES).map(([k, v]) => <button class={'chip ' + (muscle === k ? 'on' : '')} onClick={() => setMuscle(k)}>{v}</button>)}
      </div>
      <button class="link" onClick={() => setCreating(true)}>{t('+ Create custom exercise')}</button>
      {shown.map((e) => (
        <div class="list-item" onClick={() => toggle(e.id)}>
          <div class="grow">
            <div>{exLabel(e)}</div>
            <div class="small muted">{e.primary.map((m) => MUSCLES[m]).join(', ')}</div>
          </div>
          <span style={{ color: sel.includes(e.id) ? 'var(--accent)' : 'var(--line)', fontSize: 22 }}>{sel.includes(e.id) ? '●' : '○'}</span>
        </div>
      ))}
    </Sheet>
  );
}

function CustomExercise({ onClose, onSaved }) {
  const [name, setName] = useState('');
  const [equipment, setEquipment] = useState('Barbell');
  const [type, setType] = useState('weight');
  const [primary, setPrimary] = useState([]);
  const [secondary, setSecondary] = useState([]);
  const tog = (arr, setArr, k) => setArr(arr.includes(k) ? arr.filter((x) => x !== k) : [...arr, k]);
  const save = async () => {
    const id = 'c_' + uid();
    await db.customExercises.put({ id, name: name.trim(), equipment, type, primary, secondary, custom: true });
    onSaved(id);
  };
  return (
    <Sheet title={t('Custom exercise')} onClose={onClose} right={<button class="link" disabled={!name.trim() || !primary.length} onClick={save}>{t('Save')}</button>}>
      <input class="field" placeholder={t('Exercise name')} value={name} onInput={(e) => setName(e.target.value)} />
      <div class="row" style={{ marginTop: 10 }}>
        <select class="field" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          {['Barbell', 'Dumbbell', 'Machine', 'Smith Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Plate', 'Other'].map((x) => <option value={x}>{t(x)}</option>)}
        </select>
        <select class="field" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="weight">{t('Weight × reps')}</option><option value="bodyweight">{t('Bodyweight reps')}</option><option value="time">{t('Duration')}</option>
        </select>
      </div>
      <h2>{t('Primary muscles')}</h2>
      <div class="chips" style={{ flexWrap: 'wrap' }}>{Object.entries(MUSCLES).map(([k, v]) => <button class={'chip ' + (primary.includes(k) ? 'on' : '')} onClick={() => tog(primary, setPrimary, k)}>{v}</button>)}</div>
      <h2>{t('Secondary muscles')}</h2>
      <div class="chips" style={{ flexWrap: 'wrap' }}>{Object.entries(MUSCLES).map(([k, v]) => <button class={'chip ' + (secondary.includes(k) ? 'on' : '')} onClick={() => tog(secondary, setSecondary, k)}>{v}</button>)}</div>
    </Sheet>
  );
}

export { round1 };

const SET_HELP = {
  normal: 'A regular working set.',
  warmup: 'Lighter set before your working sets. Not counted in volume, records or the coach.',
  drop: 'Straight after a set, lower the weight and keep going.',
  failure: 'You went until you could not do another rep.',
};

export function SetTag({ type, label }) {
  const t = SET_TYPES[type || 'normal'];
  return <span class="set-tag" style={t.color ? { color: t.color, background: 'color-mix(in srgb, ' + t.color + ' 18%, transparent)' } : null}>{label}</span>;
}
