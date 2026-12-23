import { t } from '../i18n.js';
// Small dependency-free SVG charts.
const W = 340, H = 150, PL = 34, PB = 20, PT = 10, PR = 6;

const niceMax = (v) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / p) * p; };
const fmt = (v) => (v >= 10000 ? Math.round(v / 1000) + 'k' : v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v * 10) / 10);

export function BarChart({ data, color = 'var(--accent)', goal, labelEvery = 1 }) {
  // data: [{ label, value }]
  const max = niceMax(Math.max(goal || 0, ...data.map((d) => d.value)));
  const iw = W - PL - PR, ih = H - PT - PB, bw = iw / data.length;
  const y = (v) => PT + ih * (1 - v / max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }}>
      {[0, 0.5, 1].map((f) => (
        <g><line x1={PL} x2={W - PR} y1={y(max * f)} y2={y(max * f)} stroke="#333" stroke-dasharray="3 3" />
          <text x={PL - 4} y={y(max * f) + 3} fill="#9a9a9a" font-size="9" text-anchor="end">{fmt(max * f)}</text></g>
      ))}
      {data.map((d, i) => (
        <g>
          <rect x={PL + i * bw + bw * 0.15} y={y(d.value)} width={bw * 0.7} height={Math.max(0, ih - (y(d.value) - PT))} rx="2"
            fill={goal && d.value > goal * 1.1 ? 'var(--warn)' : color} />
          {i % labelEvery === 0 && <text x={PL + i * bw + bw / 2} y={H - 6} fill="#9a9a9a" font-size="9" text-anchor="middle">{d.label}</text>}
        </g>
      ))}
      {goal ? <line x1={PL} x2={W - PR} y1={y(goal)} y2={y(goal)} stroke="var(--good)" stroke-width="1.5" /> : null}
    </svg>
  );
}

export function LineChart({ data, color = 'var(--accent)', unit = '' }) {
  // data: [{ x: number, y: number, label }]
  if (data.length < 2) return <div class="empty small">{t('Not enough data yet.')}</div>;
  const ys = data.map((d) => d.y), min = Math.min(...ys), max = Math.max(...ys);
  const lo = min - (max - min || 1) * 0.1, hi = max + (max - min || 1) * 0.1;
  const x0 = data[0].x, x1 = data.at(-1).x;
  const iw = W - PL - PR, ih = H - PT - PB;
  const px = (x) => PL + ((x - x0) / (x1 - x0 || 1)) * iw;
  const py = (v) => PT + ih * (1 - (v - lo) / (hi - lo));
  const pts = data.map((d) => `${px(d.x)},${py(d.y)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }}>
      {[lo, (lo + hi) / 2, hi].map((v) => (
        <g><line x1={PL} x2={W - PR} y1={py(v)} y2={py(v)} stroke="#333" stroke-dasharray="3 3" />
          <text x={PL - 4} y={py(v) + 3} fill="#9a9a9a" font-size="9" text-anchor="end">{fmt(v)}</text></g>
      ))}
      <polyline points={pts} fill="none" stroke={color} stroke-width="2.5" stroke-linejoin="round" />
      {data.map((d) => <circle cx={px(d.x)} cy={py(d.y)} r="2.5" fill={color} />)}
      <text x={PL} y={H - 6} fill="#9a9a9a" font-size="9">{data[0].label}</text>
      <text x={W - PR} y={H - 6} fill="#9a9a9a" font-size="9" text-anchor="end">{data.at(-1).label}</text>
      <text x={W - PR} y={PT + 2} fill={color} font-size="10" text-anchor="end">{fmt(ys.at(-1))}{unit}</text>
    </svg>
  );
}
