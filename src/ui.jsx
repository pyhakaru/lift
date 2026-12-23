import { useEffect, useState } from 'preact/hooks';
import { t } from './i18n.js';

export function Sheet({ title, onClose, children, right }) {
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  // Play the slide-down animation before removing the sheet.
  const close = () => { setClosing(true); setTimeout(onClose, 220); };
  return (
    <div class={'sheet-bg' + (closing ? ' closing' : '')} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="sheet">
        <div class="grabber" />
        <div class="sheet-head">
          <button class="link" onClick={close}>{t('Close')}</button>
          <b>{title}</b>
          <div style={{ minWidth: 50, textAlign: 'right' }}>{right}</div>
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

const paths = {
  workout: 'M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11',
  food: 'M7 3v8a2 2 0 0 0 2 2v8M11 3v8M3 3v6a4 4 0 0 0 4 4M17 21V3c-2 1-3 4-3 7s1 4 3 4',
  body: 'M12 4a2 2 0 1 0 0 .01M8 8h8l-1 6h-2l-.5 7h-1l-.5-7H9z',
  stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  more: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
};
export const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={paths[name]} /></svg>
);

export function MacroLine({ label, value, goal, color, unit = 'g' }) {
  const pct = goal ? Math.min(100, (value / goal) * 100) : 0;
  return (
    <div style={{ flex: 1 }}>
      <div class="row between small"><span>{label}</span><span class="muted">{Math.round(value)}/{goal}{unit}</span></div>
      <div class="macro-bar"><div style={{ width: pct + '%', background: color }} /></div>
    </div>
  );
}

let ringId = 0;
export function Ring({ value, goal, size = 120, stroke = 11, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = goal ? Math.min(1, value / goal) : 0;
  const [shown, setShown] = useState(0);
  const [id] = useState(() => 'rg' + ringId++);
  // Start empty and fill up, so the ring animates when the screen opens.
  useEffect(() => { const t = requestAnimationFrame(() => setShown(pct)); return () => cancelAnimationFrame(t); }, [pct]);
  const over = value > goal;
  return (
    <div class="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color={over ? '#fbbf24' : '#5b8cff'} />
            <stop offset="100%" stop-color={over ? '#f87171' : '#a78bfa'} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--card2)" stroke-width={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={`url(#${id})`} stroke-width={stroke} fill="none"
          stroke-dasharray={c} stroke-dashoffset={c * (1 - shown)} stroke-linecap="round" style={{ filter: 'drop-shadow(0 0 6px rgba(139,92,246,.5))' }} />
      </svg>
      <div class="center">{children}</div>
    </div>
  );
}
