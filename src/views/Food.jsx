import { useEffect, useRef, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings } from '../db.js';
import { FOODS, macrosFor } from '../data/foods.js';
import { Sheet, MacroLine, Ring } from '../ui.jsx';
import { todayStr, addDays, prettyDate, num, round1 } from '../lib/util.js';
import { t, foodName, foodSearchText, servingName } from '../i18n.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const guessMeal = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snacks'; };
const sum = (items) => items.reduce((t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

export function FoodTab() {
  const [date, setDate] = useState(todayStr());
  const [goals, setGoals] = useState(null);
  const [adding, setAdding] = useState(null); // meal name
  const [editing, setEditing] = useState(null);
  const meals = useLiveQuery(() => db.meals.where('date').equals(date).sortBy('createdAt'), [date], []);
  useEffect(() => { getSettings().then(setGoals); }, []);
  if (!goals) return null;
  const tot = sum(meals);
  const left = goals.kcalGoal - tot.kcal;
  return (
    <div class="screen">
      <div class="title">
        <button class="link" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <span>{prettyDate(date)}</span>
        <button class="link" disabled={date >= todayStr()} onClick={() => setDate(addDays(date, 1))}>›</button>
      </div>
      <div class="card row" style={{ gap: 16 }}>
        <Ring value={tot.kcal} goal={goals.kcalGoal}><b>{Math.abs(Math.round(left))}</b><span class="small muted">{left >= 0 ? t('kcal left') : t('kcal over')}</span></Ring>
        <div class="grow" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <MacroLine label={t('Protein')} value={tot.protein} goal={goals.proteinGoal} color="var(--p)" />
          <MacroLine label={t('Carbs')} value={tot.carbs} goal={goals.carbsGoal} color="var(--c)" />
          <MacroLine label={t('Fat')} value={tot.fat} goal={goals.fatGoal} color="var(--f)" />
        </div>
      </div>
      {MEALS.map((meal) => {
        const items = meals.filter((m) => m.meal === meal);
        const tot2 = sum(items);
        return (
          <div class="card">
            <div class="row between"><b>{t(meal)}</b><span class="small muted">{Math.round(tot2.kcal)} kcal</span></div>
            {items.map((m) => (
              <div class="list-item" onClick={() => setEditing(m)}>
                <div class="grow"><div>{foodName(m.name)}</div><div class="small muted">{m.grams} g · {t('P')} {round1(m.protein)} · {t('C')} {round1(m.carbs)} · {t('F')} {round1(m.fat)}</div></div>
                <span>{Math.round(m.kcal)}</span>
              </div>
            ))}
            <div class="row between">
              <button class="link" onClick={() => setAdding(meal)}>{t('+ Add food')}</button>
              {!items.length && <CopyMeal date={date} meal={meal} />}
            </div>
          </div>
        );
      })}
      {adding && <AddFood date={date} meal={adding} onClose={() => setAdding(null)} />}
      {editing && <EditEntry entry={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AddFood({ date, meal: initialMeal, onClose }) {
  const [mode, setMode] = useState('search');
  const [meal, setMeal] = useState(initialMeal || guessMeal());
  const [picked, setPicked] = useState(null); // { name, per100, serving, servingLabel, source }
  const [toast, setToast] = useState('');
  if (picked) {
    return <Portion food={picked} onBack={() => setPicked(null)} onClose={onClose} onSave={async (grams) => {
      await db.meals.add({ date, meal, createdAt: Date.now(), name: picked.name, grams, per100: picked.per100, source: picked.source, ...macrosFor(picked.per100, grams) });
      onClose();
    }} />;
  }
  return (
    <Sheet title={t('Add food')} onClose={onClose}>
      <div class="chips" style={{ marginBottom: 10 }}>{MEALS.map((m) => <button class={'chip ' + (meal === m ? 'on' : '')} onClick={() => setMeal(m)}>{t(m)}</button>)}</div>
      <div class="chips" style={{ marginBottom: 12 }}>
        {[['search', '🔍 ' + t('Search')], ['barcode', '▥ ' + t('Barcode')], ['quick', '✏️ ' + t('Quick add')]].map(([k, l]) => (
          <button class={'chip ' + (mode === k ? 'on' : '')} onClick={() => setMode(k)}>{l}</button>
        ))}
      </div>
      {mode === 'search' && <FoodSearch onPick={setPicked} onQuickLog={async (f) => {
        await db.meals.add({ date, meal, createdAt: Date.now(), name: f.name, grams: f.serving, per100: f.per100, source: f.source, ...macrosFor(f.per100, f.serving) });
        setToast(t('Logged {name}', { name: foodName(f.name) }));
        setTimeout(() => setToast(''), 1500);
      }} />}
      {toast && <div class="toast">✓ {toast}</div>}
      {mode === 'barcode' && <BarcodeScan onPick={setPicked} />}
      {mode === 'quick' && <QuickAdd onPick={setPicked} />}
    </Sheet>
  );
}

// Ranks matches: name starts with the query > a word starts with it > contains it. Every word must match.
// Ignore accents so 'saslokk' finds 'Šašlõkk'.
const fold = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function searchFoods(all, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = [];
  for (const f of all) {
    const n = fold(f.source === 'table' ? foodSearchText(f.name) : f.name);
    const shown = fold(foodName(f.name));
    const hits = words.filter((w) => n.includes(w)).length;
    if (!hits) continue;
    let score = hits === words.length ? 10 : hits; // full matches first, partial matches after
    if (shown.startsWith(words[0])) score += 3;
    for (const w of words) if (new RegExp('(^|[^a-z])' + w.replace(/[^a-z0-9]/g, '')).test(n)) score += 1;
    score += (f.uses || 0) * 0.5;
    scored.push([score, f]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => x[1]);
}

function FoodSearch({ onPick, onQuickLog }) {
  const [q, setQ] = useState('');
  const custom = useLiveQuery(() => db.customFoods.toArray(), [], []);
  // Your own history: how often you log each food, and the amount you used last time.
  const history = useLiveQuery(async () => {
    const rows = await db.meals.orderBy('createdAt').reverse().limit(500).toArray();
    const map = new Map();
    for (const r of rows) {
      if (!r.per100) continue;
      const h = map.get(r.name);
      if (h) h.uses++;
      else map.set(r.name, { name: r.name, per100: r.per100, serving: r.grams, servingLabel: t('{g} g last time', { g: r.grams }), source: r.source, uses: 1, last: r.createdAt });
    }
    return [...map.values()];
  }, [], []);
  const ql = q.trim();
  const byName = new Map(history.map((h) => [h.name, h]));
  const all = [
    ...history,
    ...custom.filter((f) => !byName.has(f.name)).map((f) => ({ ...f, source: 'custom' })),
    ...FOODS.filter((f) => !byName.has(f.name)).map((f) => ({ ...f, source: 'table' })),
  ];
  const results = ql ? searchFoods(all, ql) : [];
  const recent = [...history].sort((a, b) => b.last - a.last).slice(0, 8);
  const frequent = [...history].filter((h) => h.uses >= 2).sort((a, b) => b.uses - a.uses).slice(0, 8);
  const row = (f) => {
    const m = macrosFor(f.per100, f.serving || 100);
    return (
      <div class="list-item">
        <div class="grow" onClick={() => onPick(f)}>
          <div>{foodName(f.name)}</div>
          <div class="small muted">{f.serving} g · {m.kcal} kcal · {t('P')} {m.protein} {t('C')} {m.carbs} {t('F')} {m.fat}{f.uses > 1 ? ' · ' + t('logged {n}×', { n: f.uses }) : ''}</div>
        </div>
        <button class="btn sm" aria-label={t('Log')} onClick={() => onQuickLog(f)}>+</button>
      </div>
    );
  };
  return (
    <>
      <input class="field" placeholder={t('Search foods (e.g. chicken rice)')} value={q} autoFocus onInput={(e) => setQ(e.target.value)} />
      <p class="small muted" style={{ margin: '6px 0 0' }}>{t('Tap + to log the usual amount in one tap, or tap the name to change the amount.')}</p>
      {ql ? (results.length ? results.map(row) : <div class="empty">{t('No match. Try Quick add or scan the barcode.')}</div>) : (
        <>
          {frequent.length > 0 && <><h2>{t('Your usual foods')}</h2>{frequent.map(row)}</>}
          {recent.length > 0 && <><h2>{t('Recent')}</h2>{recent.map(row)}</>}
          {!history.length && <><h2>{t('Common foods')}</h2>{all.slice(0, 40).map(row)}</>}
        </>
      )}
    </>
  );
}

function Portion({ food, onBack, onClose, onSave }) {
  const [grams, setGrams] = useState(String(food.serving || 100));
  const g = num(grams);
  const m = macrosFor(food.per100, g);
  const sl = servingName(food.servingLabel);
  const one = /^1 /.test(sl || '') ? sl.slice(2) : sl; // "1 slice" -> "slice", so the chips read "½ slice" and "2 × slice"
  const quick = food.serving ? [[`½ ${one}`, food.serving / 2], [sl, food.serving], [`2 × ${one}`, food.serving * 2], ['100 g', 100]] : [['100 g', 100]];
  return (
    <Sheet title={t('Portion')} onClose={onClose} right={<button class="link" onClick={onBack}>{t('Back')}</button>}>
      <h2 style={{ marginTop: 0 }}>{foodName(food.name)}</h2>
      {food.note && <div class="small muted" style={{ marginBottom: 8 }}>{food.note}</div>}
      <div class="row">
        <input class="field" inputMode="decimal" value={grams} onInput={(e) => setGrams(e.target.value)} />
        <span>{t('grams')}</span>
      </div>
      <div class="chips" style={{ margin: '10px 0' }}>{quick.map(([l, v]) => <button class="chip" onClick={() => setGrams(String(Math.round(v)))}>{l}</button>)}</div>
      <input type="range" min="0" max={Math.max(600, (food.serving || 100) * 3)} step="5" value={g} style={{ width: '100%' }} onInput={(e) => setGrams(e.target.value)} />
      <div class="card row" style={{ justifyContent: 'space-around', marginTop: 12 }}>
        <div class="stat"><b>{m.kcal}</b><span>kcal</span></div>
        <div class="stat"><b style={{ color: 'var(--p)' }}>{m.protein}</b><span>{t('protein')}</span></div>
        <div class="stat"><b style={{ color: 'var(--c)' }}>{m.carbs}</b><span>{t('carbs')}</span></div>
        <div class="stat"><b style={{ color: 'var(--f)' }}>{m.fat}</b><span>{t('fat')}</span></div>
      </div>
      <button class="btn block" disabled={g <= 0} onClick={() => onSave(g)}>{t('Log it')}</button>
    </Sheet>
  );
}

function EditEntry({ entry, onClose }) {
  const [grams, setGrams] = useState(String(entry.grams));
  const save = async () => {
    const g = num(grams);
    const patch = entry.per100 ? { grams: g, ...macrosFor(entry.per100, g) } : { grams: g };
    await db.meals.update(entry.id, patch);
    onClose();
  };
  return (
    <Sheet title={t('Edit entry')} onClose={onClose} right={<button class="link" onClick={save}>{t('Save')}</button>}>
      <h2 style={{ marginTop: 0 }}>{foodName(entry.name)}</h2>
      <div class="row"><input class="field" inputMode="decimal" value={grams} onInput={(e) => setGrams(e.target.value)} disabled={!entry.per100} /><span>{t('grams')}</span></div>
      <p class="muted small">{entry.kcal} kcal · {t('P')} {entry.protein} · {t('C')} {entry.carbs} · {t('F')} {entry.fat}</p>
      <button class="btn danger block" onClick={async () => { await db.meals.delete(entry.id); onClose(); }}>{t('Delete entry')}</button>
    </Sheet>
  );
}

function QuickAdd({ onPick }) {
  const [f, setF] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '', save: true });
  const u = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = async () => {
    const per100 = { kcal: num(f.kcal), protein: num(f.protein), carbs: num(f.carbs), fat: num(f.fat) };
    const food = { name: f.name.trim() || t('Quick add'), per100, serving: 100, servingLabel: '1 portion' };
    if (f.save && f.name.trim()) await db.customFoods.add(food);
    onPick({ ...food, source: 'quick' });
  };
  return (
    <>
      <p class="small muted">{t("Enter values per 100 g (from the label), then pick the amount on the next screen. Or enter a whole portion's numbers and log 100 g.")}</p>
      <input class="field" placeholder={t('Name')} value={f.name} onInput={u('name')} />
      <div class="row" style={{ marginTop: 8 }}>
        <input class="field" inputMode="decimal" placeholder="kcal" value={f.kcal} onInput={u('kcal')} />
        <input class="field" inputMode="decimal" placeholder={t('Protein g')} value={f.protein} onInput={u('protein')} />
      </div>
      <div class="row" style={{ marginTop: 8 }}>
        <input class="field" inputMode="decimal" placeholder={t('Carbs g')} value={f.carbs} onInput={u('carbs')} />
        <input class="field" inputMode="decimal" placeholder={t('Fat g')} value={f.fat} onInput={u('fat')} />
      </div>
      <label class="row small" style={{ margin: '10px 0' }}><input type="checkbox" checked={f.save} onChange={(e) => setF({ ...f, save: e.target.checked })} /> {t('Save to my foods')}</label>
      <button class="btn block" disabled={!f.kcal} onClick={go}>{t('Next')}</button>
    </>
  );
}

function BarcodeScan({ onPick }) {
  const videoRef = useRef(null);
  const [status, setStatus] = useState(t('Starting camera…'));
  const [manual, setManual] = useState('');
  const [notFound, setNotFound] = useState(null);
  const busy = useRef(false);

  const handleCode = async (code) => {
    if (busy.current) return;
    busy.current = true;
    setStatus(t('Found {code}. Looking it up…', { code }));
    try {
      const saved = await db.customFoods.where('barcode').equals(code).first();
      if (saved) return onPick({ ...saved, source: 'barcode' });
      const { lookupBarcode } = await import('../lib/barcode.js');
      const food = await lookupBarcode(code);
      if (food) { await db.customFoods.add(food); return onPick({ ...food, source: 'barcode' }); }
      setNotFound(code); setStatus(t('Not in the database.'));
    } catch {
      setStatus(t('Lookup failed. Are you online?'));
    } finally { busy.current = false; }
  };

  useEffect(() => {
    let stream, timer, stopped = false;
    (async () => {
      try {
        const { decodeBarcode } = await import('../lib/barcode.js');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const v = videoRef.current;
        v.srcObject = stream; await v.play();
        setStatus(t('Point the camera at the barcode'));
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
        const tick = async () => {
          if (stopped) return;
          if (v.videoWidth && !busy.current) {
            canvas.width = v.videoWidth; canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const code = await decodeBarcode(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => null);
            if (code) { handleCode(code); return; }
          }
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch (e) {
        setStatus(t('Camera not available. Type the number under the barcode instead.'));
      }
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  if (notFound) return <QuickAddBarcode code={notFound} onPick={onPick} />;
  return (
    <>
      <video ref={videoRef} class="scanner" playsInline muted />
      <p class="small muted">{status}</p>
      <div class="row">
        <input class="field" inputMode="numeric" placeholder={t('Or type the barcode number')} value={manual} onInput={(e) => setManual(e.target.value.replace(/\D/g, ''))} />
        <button class="btn" disabled={manual.length < 8} onClick={() => handleCode(manual)}>{t('Look up')}</button>
      </div>
      <p class="small muted">{t('Nutrition comes from Open Food Facts, a free public database. Only the barcode number is sent. Scanned products are saved to your foods, so they work offline next time.')}</p>
    </>
  );
}

function QuickAddBarcode({ code, onPick }) {
  const [f, setF] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '', serving: '' });
  const u = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = async () => {
    const food = { name: f.name.trim() || t('Product {code}', { code }), barcode: code, per100: { kcal: num(f.kcal), protein: num(f.protein), carbs: num(f.carbs), fat: num(f.fat) }, serving: num(f.serving) || 100, servingLabel: num(f.serving) ? `${num(f.serving)} g serving` : '100 g' };
    await db.customFoods.add(food);
    onPick({ ...food, source: 'barcode' });
  };
  return (
    <>
      <p>{t("Barcode {code} isn't in the database. Enter it from the label once, and the app will remember it.", { code })}</p>
      <input class="field" placeholder={t('Product name')} value={f.name} onInput={u('name')} />
      <p class="small muted">{t('Per 100 g:')}</p>
      <div class="row"><input class="field" inputMode="decimal" placeholder="kcal" value={f.kcal} onInput={u('kcal')} /><input class="field" inputMode="decimal" placeholder={t('Protein')} value={f.protein} onInput={u('protein')} /></div>
      <div class="row" style={{ marginTop: 8 }}><input class="field" inputMode="decimal" placeholder={t('Carbs')} value={f.carbs} onInput={u('carbs')} /><input class="field" inputMode="decimal" placeholder={t('Fat')} value={f.fat} onInput={u('fat')} /></div>
      <input class="field" style={{ marginTop: 8 }} inputMode="decimal" placeholder={t('Serving size in g (optional)')} value={f.serving} onInput={u('serving')} />
      <button class="btn block" style={{ marginTop: 10 }} disabled={!f.kcal} onClick={go}>{t('Save and continue')}</button>
    </>
  );
}

// One tap to repeat what you ate for this meal on the previous day you logged it.
function CopyMeal({ date, meal }) {
  const prev = useLiveQuery(async () => {
    const rows = (await db.meals.where('date').between(addDays(date, -14), date).toArray()).filter((r) => r.meal === meal);
    const day = rows.reduce((d, r) => (r.date > d ? r.date : d), '');
    return day ? rows.filter((r) => r.date === day).sort((a, b) => a.createdAt - b.createdAt) : [];
  }, [date, meal], []);
  if (!prev.length) return null;
  const copy = async () => {
    const now = Date.now();
    await db.meals.bulkAdd(prev.map(({ id, ...r }, i) => ({ ...r, date, createdAt: now + i })));
  };
  const label = prev[0].date === addDays(date, -1) ? t("Repeat yesterday's") : t('Repeat {date}', { date: prettyDate(prev[0].date) });
  return <button class="link small" onClick={copy}>{label} ({prev.length})</button>;
}
