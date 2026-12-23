import { useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db.js';
import { todayStr, prettyDate, num, round1 } from '../lib/util.js';
import { ProgressPhotos } from './Photos.jsx';
import { t } from '../i18n.js';

export function BodyTab() {
  const entries = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), [], []);
  const [kg, setKg] = useState('');
  const [date, setDate] = useState(todayStr());
  const save = async () => {
    const v = num(kg);
    if (!v) return;
    const existing = await db.bodyweight.where('date').equals(date).first();
    if (existing) await db.bodyweight.update(existing.id, { kg: v }); else await db.bodyweight.add({ date, kg: v });
    setKg('');
  };
  const last = entries.at(-1);
  const weekAgo = entries.filter((e) => e.date <= shift(last?.date, -7)).at(-1);
  return (
    <div class="screen">
      <div class="title">{t('Body')}</div>
      <div class="card">
        <div class="row">
          <input class="field" inputMode="decimal" placeholder={last ? `${last.kg} kg` : t('Weight in kg')} value={kg} onInput={(e) => setKg(e.target.value)} />
          <input class="field" type="date" value={date} max={todayStr()} onInput={(e) => setDate(e.target.value)} style={{ maxWidth: 160 }} />
        </div>
        <button class="btn block" style={{ marginTop: 10 }} disabled={!num(kg)} onClick={save}>{t('Log weight')}</button>
      </div>
      {last && (
        <div class="card row" style={{ justifyContent: 'space-around' }}>
          <div class="stat"><b>{last.kg} kg</b><span>{t('Current')}</span></div>
          <div class="stat"><b>{weekAgo ? signed(last.kg - weekAgo.kg) : '–'}</b><span>{t('vs a week ago')}</span></div>
          <div class="stat"><b>{signed(last.kg - entries[0].kg)}</b><span>{t('Since start')}</span></div>
        </div>
      )}
      {entries.length > 1 && <div class="card"><Spark points={entries.slice(-60)} /></div>}
      <ProgressPhotos />
      <h2>{t('Weight history')}</h2>
      {entries.length === 0 && <div class="empty">{t('Log your weight above. Weighing in the morning, before eating, gives the most consistent numbers.')}</div>}
      <div class="card" style={{ padding: '0 14px' }}>
        {[...entries].reverse().map((e) => (
          <div class="list-item">
            <span class="grow">{prettyDate(e.date)}</span><b>{e.kg} kg</b>
            <button class="link" style={{ color: 'var(--muted)' }} onClick={() => db.bodyweight.delete(e.id)}>✕</button>
          </div>
        ))}
      </div>
    </div>
  );
}

const signed = (v) => (v > 0 ? '+' : '') + round1(v) + ' kg';
const shift = (d, n) => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return todayStr(x); };

function Spark({ points }) {
  const W = 320, H = 120, pad = 8;
  const vals = points.map((p) => p.kg), min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const xy = points.map((p, i) => [pad + (i / (points.length - 1)) * (W - 2 * pad), pad + (1 - (p.kg - min) / span) * (H - 2 * pad)]);
  return (
    <svg class="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      <text x="4" y="12" fill="var(--muted)" font-size="10">{max} kg</text>
      <text x="4" y={H - 2} fill="var(--muted)" font-size="10">{min} kg</text>
    </svg>
  );
}
