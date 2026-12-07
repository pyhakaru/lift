import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, loadActive, saveActive, getSettings } from '../db.js';
import { EXERCISES, exLabel } from '../data/exercises.js';
import { MUSCLES } from '../data/muscles.js';
import { Sheet } from '../ui.jsx';
import { fmtDuration, fmtTimer, num, uid, round1 } from '../lib/util.js';

export function useAllExercises() {
  const custom = useLiveQuery(() => db.customExercises.toArray(), [], []);
  return useMemo(() => {
    const all = [...EXERCISES, ...custom];
    return { list: all.sort((a, b) => exLabel(a).localeCompare(exLabel(b))), byId: Object.fromEntries(all.map((e) => [e.id, e])) };
  }, [custom]);
}

export const workoutVolume = (w) => w.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done).reduce((a, s) => a + num(s.kg) * num(s.reps), 0), 0);
export const workoutSets = (w) => w.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);

export function WorkoutTab() {
  const [active, setActive] = useState(loadActive);
  const update = (w) => { setActive(w); saveActive(w); };
  return active ? <ActiveWorkout w={active} update={update} /> : <WorkoutHome onStart={update} />;
}

function WorkoutHome({ onStart }) {
  const { byId } = useAllExercises();
  const history = useLiveQuery(() => db.workouts.orderBy('startedAt').reverse().limit(50).toArray(), [], []);
  const [open, setOpen] = useState(null);
  const start = (from) => onStart({
    startedAt: Date.now(),
    name: from?.name || defaultName(),
    exercises: (from?.exercises || []).map((e) => ({ uid: uid(), exerciseId: e.exerciseId, sets: e.sets.map(() => ({ kg: '', reps: '', done: false })) })),
  });
  return (
    <div class="screen">
      <div class="title">Workout</div>
      <button class="btn block" onClick={() => start()}>+ Start empty workout</button>
      <h2>History</h2>
      {history.length === 0 && <div class="empty">No workouts yet. Start one above, and it will show up here.</div>}
      {history.map((w) => (
        <div class="card" onClick={() => setOpen(w)}>
          <div class="row between"><b>{w.name}</b><span class="muted small">{new Date(w.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>
          <div class="row small muted" style={{ gap: 16, margin: '4px 0 8px' }}>
            <span>⏱ {fmtDuration(w.endedAt - w.startedAt)}</span><span>🏋️ {Math.round(workoutVolume(w))} kg</span><span>{workoutSets(w)} sets</span>
          </div>
          {w.exercises.slice(0, 4).map((e) => <div class="small">{e.sets.filter((s) => s.done).length} × {exLabel(byId[e.exerciseId])}</div>)}
          {w.exercises.length > 4 && <div class="small muted">+{w.exercises.length - 4} more</div>}
        </div>
      ))}
      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <div class="muted small">{new Date(open.startedAt).toLocaleString()} · {fmtDuration(open.endedAt - open.startedAt)}</div>
          {open.exercises.map((e) => {
            const ex = byId[e.exerciseId];
            return (
              <div class="card" style={{ marginTop: 10 }}>
                <b>{exLabel(ex)}</b>
                {e.sets.filter((s) => s.done).map((s, i) => <div class="small">Set {i + 1}: {fmtSet(ex, s)}</div>)}
              </div>
            );
          })}
          <button class="btn block" onClick={() => { start(open); setOpen(null); }}>Repeat this workout</button>
          <button class="btn danger block" style={{ marginTop: 8 }} onClick={async () => { if (confirm('Delete this workout?')) { await db.workouts.delete(open.id); setOpen(null); } }}>Delete workout</button>
        </Sheet>
      )}
    </div>
  );
}

const defaultName = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Morning workout' : h < 17 ? 'Afternoon workout' : 'Evening workout';
};

export const fmtSet = (ex, s) => {
  if (ex?.type === 'time') return `${num(s.reps)} s`;
  if (ex?.type === 'bodyweight') return num(s.kg) ? `+${num(s.kg)} kg × ${num(s.reps)}` : `${num(s.reps)} reps`;
  return `${num(s.kg)} kg × ${num(s.reps)}`;
};

function ActiveWorkout({ w, update }) {
  const { list, byId } = useAllExercises();
  const [picker, setPicker] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState(null); // { end, total }
  const [restDefault, setRestDefault] = useState(90);
  const [prev, setPrev] = useState({});

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { getSettings().then((s) => setRestDefault(s.restSeconds)); }, []);
  // Previous performance for each exercise, shown in the PREVIOUS column like Hevy.
  useEffect(() => {
    (async () => {
      const recent = await db.workouts.orderBy('startedAt').reverse().limit(100).toArray();
      const map = {};
      for (const ww of recent) for (const e of ww.exercises) if (!map[e.exerciseId]) map[e.exerciseId] = e.sets.filter((s) => s.done);
      setPrev(map);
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
    const cleaned = { ...w, endedAt: Date.now(), exercises: w.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => s.done).map((s) => ({ kg: num(s.kg), reps: num(s.reps), done: true })) })).filter((e) => e.sets.length) };
    if (!cleaned.exercises.length) {
      if (confirm('No completed sets. Discard this workout?')) update(null);
      return;
    }
    if (!confirm('Finish and save this workout?')) return;
    await db.workouts.add(cleaned);
    update(null);
  };

  const restLeft = rest ? Math.max(0, Math.ceil((rest.end - now) / 1000)) : 0;
  const volume = workoutVolume(w);

  return (
    <div class="screen">
      <div class="title">
        <input class="field" style={{ fontSize: 20, fontWeight: 700, background: 'transparent', padding: 0 }} value={w.name} onInput={(e) => set((c) => { c.name = e.target.value; })} />
        <button class="btn good sm" onClick={finish}>Finish</button>
      </div>
      <div class="row card" style={{ justifyContent: 'space-around' }}>
        <div class="stat"><b>{fmtDuration(now - w.startedAt)}</b><span>Duration</span></div>
        <div class="stat"><b>{Math.round(volume)} kg</b><span>Volume</span></div>
        <div class="stat"><b>{workoutSets(w)}</b><span>Sets</span></div>
      </div>

      {w.exercises.map((e, ei) => {
        const ex = byId[e.exerciseId];
        const p = prev[e.exerciseId] || [];
        const isTime = ex?.type === 'time', isBw = ex?.type === 'bodyweight';
        return (
          <div class="card">
            <div class="row between">
              <b style={{ color: 'var(--accent)' }}>{exLabel(ex)}</b>
              <button class="link" style={{ color: 'var(--bad)' }} onClick={() => set((c) => { c.exercises.splice(ei, 1); })}>Remove</button>
            </div>
            <div class="set-grid head"><span>Set</span><span>Previous</span><span style={{ textAlign: 'center' }}>{isTime ? '' : isBw ? '+kg' : 'kg'}</span><span style={{ textAlign: 'center' }}>{isTime ? 'sec' : 'reps'}</span><span /></div>
            {e.sets.map((s, si) => {
              const ps = p[si];
              return (
                <div class={'set-grid ' + (s.done ? 'done-row' : '')} style={{ marginBottom: 6 }}>
                  <span class="set-num" onClick={() => e.sets.length > 1 && set((c) => { c.exercises[ei].sets.splice(si, 1); })}>{si + 1}</span>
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
            })}
            <button class="btn ghost block sm" onClick={() => set((c) => { const last = c.exercises[ei].sets.at(-1); c.exercises[ei].sets.push({ kg: last?.kg || '', reps: last?.reps || '', done: false }); })}>+ Add set</button>
          </div>
        );
      })}

      <button class="btn block" onClick={() => setPicker(true)}>+ Add exercise</button>
      <button class="btn danger block" style={{ marginTop: 8 }} onClick={() => confirm('Discard this workout? Nothing will be saved.') && update(null)}>Discard workout</button>

      {rest && (
        <div class="timer-bar">
          <span>Rest</span>
          <b class="grow" style={{ fontSize: 20 }}>{fmtTimer(restLeft)}</b>
          <button class="btn ghost sm" onClick={() => setRest({ ...rest, end: rest.end - 15000 })}>−15</button>
          <button class="btn ghost sm" onClick={() => setRest({ ...rest, end: rest.end + 15000 })}>+15</button>
          <button class="btn ghost sm" onClick={() => setRest(null)}>Skip</button>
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
  const shown = list.filter((e) => (!muscle || e.primary.includes(muscle)) && exLabel(e).toLowerCase().includes(q.toLowerCase()));
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  if (creating) return <CustomExercise onClose={() => setCreating(false)} onSaved={(id) => { setCreating(false); setSel((s) => [...s, id]); }} />;
  return (
    <Sheet title="Add exercise" onClose={onClose} right={<button class="link" disabled={!sel.length} onClick={() => onPick(sel)}>Add{sel.length ? ` (${sel.length})` : ''}</button>}>
      <input class="field" placeholder="Search exercise" value={q} onInput={(e) => setQ(e.target.value)} />
      <div class="chips" style={{ margin: '10px 0' }}>
        <button class={'chip ' + (!muscle ? 'on' : '')} onClick={() => setMuscle(null)}>All</button>
        {Object.entries(MUSCLES).map(([k, v]) => <button class={'chip ' + (muscle === k ? 'on' : '')} onClick={() => setMuscle(k)}>{v}</button>)}
      </div>
      <button class="link" onClick={() => setCreating(true)}>+ Create custom exercise</button>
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
    <Sheet title="Custom exercise" onClose={onClose} right={<button class="link" disabled={!name.trim() || !primary.length} onClick={save}>Save</button>}>
      <input class="field" placeholder="Exercise name" value={name} onInput={(e) => setName(e.target.value)} />
      <div class="row" style={{ marginTop: 10 }}>
        <select class="field" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          {['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Plate', 'Other'].map((x) => <option>{x}</option>)}
        </select>
        <select class="field" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="weight">Weight × reps</option><option value="bodyweight">Bodyweight reps</option><option value="time">Duration</option>
        </select>
      </div>
      <h2>Primary muscles</h2>
      <div class="chips" style={{ flexWrap: 'wrap' }}>{Object.entries(MUSCLES).map(([k, v]) => <button class={'chip ' + (primary.includes(k) ? 'on' : '')} onClick={() => tog(primary, setPrimary, k)}>{v}</button>)}</div>
      <h2>Secondary muscles</h2>
      <div class="chips" style={{ flexWrap: 'wrap' }}>{Object.entries(MUSCLES).map(([k, v]) => <button class={'chip ' + (secondary.includes(k) ? 'on' : '')} onClick={() => tog(secondary, setSecondary, k)}>{v}</button>)}</div>
    </Sheet>
  );
}

export { round1 };
