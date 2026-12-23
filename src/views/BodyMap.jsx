// Simple front/back body diagram, coloured by sets per week for each muscle.
import { t } from '../i18n.js';
const W = 160;
const mx = (x) => W - x;
const E = (m, cx, cy, rx, ry, rot = 0) => [
  { m, t: 'e', cx, cy, rx, ry, rot },
  { m, t: 'e', cx: mx(cx), cy, rx, ry, rot: -rot },
];
const R = (m, x, y, w, h, r) => [{ m, t: 'r', x, y, w, h, r }];

// Dark silhouette drawn underneath the muscles.
const Silhouette = () => (
  <g fill="#0a0a0a" stroke="#0a0a0a" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="80" cy="22" r="14" />
    <rect x="72" y="32" width="16" height="16" />
    <path d="M40 60 Q80 42 120 60 L114 120 L112 150 L118 182 L42 182 L48 150 L46 120 Z" />
    {[1, -1].map((sgn) => {
      const X = (x) => (sgn === 1 ? x : W - x);
      return (
        <g>
          <polyline fill="none" stroke-width="17" points={`${X(48)},66 ${X(39)},110 ${X(31)},150`} />
          <ellipse cx={X(29)} cy="164" rx="7" ry="10" />
          <polyline fill="none" stroke-width="25" points={`${X(66)},172 ${X(65)},232 ${X(63)},292`} />
          <ellipse cx={X(61)} cy="306" rx="8" ry="11" />
        </g>
      );
    })}
  </g>
);

const FRONT = [
  ...R('neck', 73, 40, 14, 10, 3),
  ...E('traps', 66, 51, 8, 4, 20),
  ...E('shoulders', 49, 65, 12, 11, 20),
  ...E('chest', 66, 76, 14, 11),
  ...E('biceps', 40, 97, 6.5, 15, 10),
  ...E('forearms', 33, 132, 6, 17, 10),
  ...R('abs', 71, 90, 18, 58, 6),
  ...E('obliques', 62, 114, 5.5, 17),
  ...E('abductors', 56, 165, 5, 13, 8),
  ...E('adductors', 75, 175, 4.5, 16, -4),
  ...E('quads', 65, 196, 10.5, 30, 4),
  ...E('calves', 63, 262, 6.5, 24, 2),
];
const BACK = [
  ...R('neck', 74, 38, 12, 8, 3),
  { m: 'traps', t: 'p', d: 'M80 44 L100 54 L88 70 L80 100 L72 70 L60 54 Z' },
  ...E('shoulders', 49, 65, 12, 11, 20),
  ...E('upper_back', 68, 78, 10, 10),
  ...E('lats', 64, 106, 9, 20, -10),
  ...E('triceps', 40, 97, 6.5, 15, 10),
  ...E('forearms', 33, 132, 6, 17, 10),
  ...R('lower_back', 72, 118, 16, 34, 6),
  ...E('glutes', 69, 166, 12, 14),
  ...E('hamstrings', 67, 210, 10, 26, 3),
  ...E('adductors', 77, 188, 3.5, 12, -4),
  ...E('calves', 64, 264, 8, 24, 2),
];

const shape = (s, fill, onPick) => {
  const common = { fill, stroke: '#000', 'stroke-width': 2.2, onClick: () => onPick?.(s.m), style: { cursor: 'pointer' } };
  if (s.t === 'e') return <ellipse {...common} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} transform={`rotate(${s.rot} ${s.cx} ${s.cy})`} />;
  if (s.t === 'r') return <rect {...common} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} />;
  return <path {...common} d={s.d} />;
};

// 0 sets → grey, then light pink → strong red at 10+ sets/week.
export function heatColor(v) {
  if (!v || v < 0.25) return '#5b5b5b';
  const t = Math.min(1, v / 10);
  const a = [252, 214, 208], b = [239, 68, 68];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
}

export function BodyMap({ values, selected, onPick }) {
  const fig = (shapes, label) => (
    <svg viewBox="0 0 160 330" style={{ width: '50%', maxWidth: 220 }}>
      <Silhouette />
      {shapes.map((s) => shape(s, s.m === selected ? 'var(--accent)' : heatColor(values[s.m]), onPick))}
      {label === 'front' && [70, 85, 100, 115, 130].map((y) => <line x1="71" x2="89" y1={y + 15} y2={y + 15} stroke="#000" stroke-width="1.5" />)}
      {label === 'front' && <line x1="80" x2="80" y1="92" y2="146" stroke="#000" stroke-width="1.5" />}
    </svg>
  );
  return <div class="row" style={{ justifyContent: 'center', gap: 4 }}>{fig(FRONT, 'front')}{fig(BACK, 'back')}</div>;
}

export function HeatLegend() {
  return (
    <div style={{ marginTop: 8 }}>
      <div class="row between small muted"><span>0</span><span>≥10</span></div>
      <div class="row" style={{ gap: 8 }}>
        <span style={{ width: 14, height: 14, borderRadius: 7, background: '#5b5b5b', flexShrink: 0 }} />
        <div style={{ flex: 1, height: 10, borderRadius: 5, background: `linear-gradient(90deg, ${heatColor(0.3)}, ${heatColor(10)})` }} />
      </div>
      <div class="small muted" style={{ marginTop: 4 }}>{t('Sets per week')}</div>
    </div>
  );
}
