import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db.js';
import { Sheet } from '../ui.jsx';
import { todayStr, prettyDate } from '../lib/util.js';
import { t } from '../i18n.js';

const POSES = [['front', 'Front pose'], ['side', 'Side pose'], ['back', 'Back pose']];

// Shrink photos so they don't fill up the phone: max 1280 px, JPEG.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
}

function useUrl(blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  return url;
}
const Img = ({ blob, style, onClick }) => { const u = useUrl(blob); return u ? <img src={u} onClick={onClick} style={{ width: '100%', borderRadius: 10, objectFit: 'cover', aspectRatio: '3/4', ...style }} /> : null; };

export function ProgressPhotos() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), [], []);
  const [pose, setPose] = useState('front');
  const [compare, setCompare] = useState(false);
  const [view, setView] = useState(null);
  const add = async (e, p) => {
    const f = e.target.files?.[0];
    if (!f) return;
    await db.photos.add({ date: todayStr(), pose: p, blob: await shrink(f), createdAt: Date.now() });
    e.target.value = '';
  };
  const ofPose = photos.filter((p) => p.pose === pose);
  const dates = [...new Set(photos.map((p) => p.date))].sort().reverse();
  return (
    <>
      <h2>{t('Progress photos')}</h2>
      <div class="card">
        <p class="small muted" style={{ marginTop: 0 }}>{t('Take them in the same spot, light and pose every 2 to 4 weeks. They are stored only on this phone.')}</p>
        <div class="row" style={{ gap: 6 }}>
          {POSES.map(([k, l]) => (
            <label class="btn ghost sm grow" style={{ textAlign: 'center' }}>+ {t(l)}
              <input type="file" accept="image/*" capture="user" style={{ display: 'none' }} onChange={(e) => add(e, k)} />
            </label>
          ))}
        </div>
        {photos.length > 0 && (
          <>
            <div class="row between" style={{ marginTop: 12 }}>
              <div class="chips">{POSES.map(([k, l]) => <button class={'chip ' + (pose === k ? 'on' : '')} onClick={() => setPose(k)}>{t(l)}</button>)}</div>
              {ofPose.length >= 2 && <button class="link" onClick={() => setCompare(true)}>{t('Compare')}</button>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 8 }}>
              {[...ofPose].reverse().map((p) => (
                <div><Img blob={p.blob} onClick={() => setView(p)} /><div class="small muted" style={{ textAlign: 'center' }}>{prettyDate(p.date)}</div></div>
              ))}
            </div>
            {ofPose.length === 0 && <div class="empty small">{t('No photos from this angle yet.')}</div>}
          </>
        )}
      </div>
      {compare && <Compare photos={ofPose} onClose={() => setCompare(false)} />}
      {view && (
        <Sheet title={prettyDate(view.date)} onClose={() => setView(null)}>
          <Img blob={view.blob} style={{ aspectRatio: 'auto' }} />
          <button class="btn danger block" onClick={async () => { if (confirm(t('Delete this photo?'))) { await db.photos.delete(view.id); setView(null); } }}>{t('Delete photo')}</button>
        </Sheet>
      )}
    </>
  );
}

function Compare({ photos, onClose }) {
  const [a, setA] = useState(photos[0].id);
  const [b, setB] = useState(photos.at(-1).id);
  const pa = photos.find((p) => p.id === a), pb = photos.find((p) => p.id === b);
  const days = Math.round((new Date(pb.date) - new Date(pa.date)) / 86400000);
  const pick = (val, set) => (
    <select class="field" value={val} onChange={(e) => set(Number(e.target.value))}>
      {photos.map((p) => <option value={p.id}>{prettyDate(p.date)}</option>)}
    </select>
  );
  return (
    <Sheet title={t('Compare')} onClose={onClose}>
      <div class="row" style={{ gap: 6 }}>
        <div class="grow">{pick(a, setA)}<div style={{ marginTop: 6 }}><Img blob={pa.blob} /></div></div>
        <div class="grow">{pick(b, setB)}<div style={{ marginTop: 6 }}><Img blob={pb.blob} /></div></div>
      </div>
      <p class="small muted" style={{ textAlign: 'center' }}>{t('{n} days apart', { n: Math.abs(days) })}</p>
    </Sheet>
  );
}
