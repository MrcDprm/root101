import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cellW,
  CHART_PAD,
  chartRowH,
  forkAngle,
  frameAt,
  longestWait,
  PHILOSOPHERS,
  RULES,
  rowY,
  SEATS,
  seatAngle,
  visible,
  type Act,
  type Box,
  type FilozofLayout,
  type Outcome,
  type Show,
  type Stage,
  type Strategy,
} from '@/lib/filozof.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const RED = '#b3402a';
const GREEN = '#2d7a4b';
const WAIT_FILL = '#f3efe6';
const THINK_FILL = '#f6f4ef';
// Beş filozofun renkleri: iş parçacığı renkleri ve bir hardal.
export const PHIL_COLOR = [...SYNC_COLOR, { line: '#8a6d1f', fill: '#f3ecd6' }] as const;

type Legend = { readonly think: string; readonly take: string; readonly wait: string; readonly eat: string };
type Labels = {
  readonly short: string;
  readonly titles: Readonly<Record<Strategy, string>>;
  readonly rules: Readonly<Record<string, string>>;
  readonly seats: string;
  readonly legend: Legend;
  readonly start: string;
  readonly running: string;
  readonly end: Readonly<Record<Outcome, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: masa, kural kutusu ve adım çizelgesi.
export const FILOZOF_PARTS = ['masa', 'kural', 'cizelge'] as const;

// Solda yuvarlak masa: beş filozof ve aralarındaki beş çatal. Tutulan çatal tutan filozofa doğru kayar ve onun rengini
// alır. Sağda seçilen yöntemin kuralı ve renklerin açıklaması, altta her filozofun adım adım ne yaptığı.
export default function FilozofSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: FilozofLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const s = see.now;
  const r = see.run;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const stuck = see.done && r.outcome === 'kilitlenme';
  const name = (i: number) => fill(labels.short, { n: i + 1 });
  const pick = (pid: string, children: ReactNode) => (
    <Pick id={pid} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (pid: string, b: Box) =>
    sel === pid ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const text = (x: number, y: number, t: string, opts: { color?: string; weight?: number; size?: number; mono?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI} textAnchor={opts.anchor}>
      {t}
    </text>
  );
  const panel = (pid: string, b: Box, stroke = '#d8d5ce') => pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={stroke} />);

  // Masa.
  const T = v.table;
  const cx = (T[0] + T[1]) / 2;
  const cy = (T[2] + T[3]) / 2;
  const at = (angle: number, radius: number) => [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)] as const;
  const forks = s.forks.map((holder, fi) => {
    let a = forkAngle(fi);
    // Tutulan çatal tutanın tarafına kayar.
    if (holder !== null) {
      let d = seatAngle(holder) - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      a += d * 0.55;
    }
    const [x1, y1] = at(a, v.fork - v.forkLen / 2);
    const [x2, y2] = at(a, v.fork + v.forkLen / 2);
    const [nx, ny] = at(forkAngle(fi), v.fork - v.forkLen / 2 - fs * 0.7);
    const c = holder === null ? MUTED : PHIL_COLOR[holder]!.line;
    return (
      <g key={fi}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={holder === null ? 2.5 : 3.5} strokeLinecap="round" />
        {text(nx, ny + (fs - 4) / 3, `${fi + 1}`, { anchor: 'middle', size: fs - 4, weight: 700, color: MUTED, mono: true })}
      </g>
    );
  });
  const seats = PHILOSOPHERS.map((i) => {
    const [x, y] = at(seatAngle(i), v.ring);
    const c = PHIL_COLOR[i]!;
    const stt = s.states[i]!;
    const eating = stt === 'yiyor';
    const hungry = stt === 'ac';
    const fillC = eating ? c.line : stt === 'bitti' ? c.fill : hungry ? '#fff' : THINK_FILL;
    const stroke = stuck ? RED : stt === 'dusunuyor' ? '#c9c5bc' : c.line;
    return (
      <g key={i}>
        <circle cx={x} cy={y} r={v.seat} fill={fillC} stroke={stroke} strokeWidth={hungry || stuck ? 2 : 1.4} strokeDasharray={hungry && !stuck ? '3 2' : undefined} />
        {text(x, y + (fs - 1) / 3, name(i), { anchor: 'middle', size: fs - 1, weight: 800, color: eating ? '#fff' : c.line })}
      </g>
    );
  });
  const table = (
    <>
      {panel('masa', T)}
      <g pointerEvents="none">
        <circle cx={cx} cy={cy} r={v.board} fill="#f6f1e7" stroke="#d8cdb8" />
        {forks}
        {seats}
      </g>
      {ring('masa', T)}
    </>
  );

  // Kural ve açıklama.
  const K = v.rule;
  const kx = K[0] + v.pad;
  const rules = RULES[p.strategy];
  const sw = fs - 3;
  const legendRow = (k: number, items: [keyof Legend, string, string, boolean][]) => {
    let x = kx;
    return items.map(([key, back, stroke, dashed]) => {
      const t = labels.legend[key];
      const x0 = x;
      x += sw + 4 + t.length * (fs - 2) * 0.6 + 12;
      const y = rowY(v, K, k);
      return (
        <g key={key}>
          <rect x={x0} y={y - sw} width={sw} height={sw} rx={2} fill={back} stroke={stroke} strokeDasharray={dashed ? '2 2' : undefined} />
          {text(x0 + sw + 4, y, t, { size: fs - 2, color: MUTED, weight: 600 })}
        </g>
      );
    });
  };
  const rule = (
    <>
      {panel('kural', K)}
      <g pointerEvents="none">
        {text(kx, rowY(v, K, 0), labels.titles[p.strategy], { size: fs, weight: 800 })}
        {rules.map((l, i) => (
          <g key={i}>{text(kx, rowY(v, K, i + 1), labels.rules[l] ?? l, { mono: true, weight: 600 })}</g>
        ))}
        {legendRow(6, [
          ['think', THINK_FILL, '#c9c5bc', false],
          ['take', '#fff', MUTED, false],
        ])}
        {legendRow(7, [
          ['wait', WAIT_FILL, MUTED, true],
          ['eat', MUTED, MUTED, false],
        ])}
        {p.strategy === 'garson' && text(kx, rowY(v, K, 8), fill(labels.seats, { k: s.seated, s: SEATS }), { weight: 800 })}
      </g>
      {ring('kural', K)}
    </>
  );

  // Çizelge: her satır bir filozof, her sütun bir adım.
  const C = v.chart;
  const cw = cellW(v);
  const rh = chartRowH(v);
  const gx = C[0] + CHART_PAD + v.label;
  const cellOf = (a: Act, i: number) => {
    const c = PHIL_COLOR[i]!;
    if (a === 'ye') return { back: c.line, stroke: 'none', dash: false };
    if (a === 'al' || a === 'al2') return { back: '#fff', stroke: c.line, dash: false };
    if (a === 'dusun') return { back: THINK_FILL, stroke: 'none', dash: false };
    return { back: WAIT_FILL, stroke: stuck ? RED : MUTED, dash: true };
  };
  const cells = r.ticks.flatMap((t, k) =>
    PHILOSOPHERS.flatMap((i) => {
      const a = t.acts[i];
      if (a === null || a === undefined) return [];
      const x = gx + k * cw;
      const y = C[2] + CHART_PAD + i * rh;
      if (k >= see.k) return [<rect key={`${k}-${i}`} x={x + 1} y={y + 1} width={cw - 2} height={rh - 2} rx={2} fill="none" stroke="#e4e1da" strokeDasharray="2 2" />];
      const st2 = cellOf(a, i);
      return [<rect key={`${k}-${i}`} x={x + 1} y={y + 1} width={cw - 2} height={rh - 2} rx={2} fill={st2.back} stroke={k === see.last && a !== 'ye' ? PHIL_COLOR[i]!.line : st2.stroke} strokeWidth={1.2} strokeDasharray={st2.dash ? '2 2' : undefined} />];
    }),
  );
  const chart = (
    <>
      {panel('cizelge', C)}
      <g pointerEvents="none">
        {PHILOSOPHERS.map((i) => (
          <g key={i}>{text(C[0] + CHART_PAD + 2, C[2] + CHART_PAD + i * rh + rh / 2 + (fs - 3) / 3, name(i), { size: fs - 3, weight: 800, color: PHIL_COLOR[i]!.line })}</g>
        ))}
        {cells}
      </g>
      {ring('cizelge', C)}
    </>
  );

  // Sonuç satırı.
  const R = v.result;
  const status =
    st.show === 'hazir'
      ? labels.start
      : see.done
        ? fill(labels.end[r.outcome], { n: r.ticks.length, w: longestWait(r).w })
        : fill(labels.running, { k: see.k, n: r.ticks.length });
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={8} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, (R[2] + R[3]) / 2 + (fs - 1) / 3, status, { color: see.done ? (r.outcome === 'tamam' ? GREEN : RED) : MUTED, weight: 800 })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {table}
        {rule}
        {chart}
        {result}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
