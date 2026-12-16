import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cellW,
  CHART_PAD,
  chartRowH,
  condState,
  CONDITIONS,
  frameAt,
  procSlot,
  PROCS,
  RES,
  resSlot,
  rowY,
  slotAngle,
  visible,
  waitChain,
  type Act,
  type Box,
  type Condition,
  type CondState,
  type KilitLayout,
  type Outcome,
  type Show,
  type Stage,
} from '@/lib/kilitlenme.ts';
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
const LIGHT = '#f6f4ef';
// Kaynakların rengi; süreçler iş parçacığı renklerini taşır.
const RES_COLOR = { line: '#4a4f57', fill: '#eceae5' } as const;

type LegendKey = 'al' | 'bekle' | 'is' | 'birak' | 'geri';
type Labels = {
  readonly conds: string;
  readonly names: Readonly<Record<Condition, string>>;
  readonly states: Readonly<Record<CondState, string>>;
  readonly chain: string;
  readonly noChain: string;
  readonly legend: Readonly<Record<LegendKey, string>>;
  readonly start: string;
  readonly running: string;
  readonly end: Readonly<Record<Outcome, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: kaynak atama grafiği, Coffman koşulları ve adım çizelgesi.
export const KILIT_PARTS = ['graf', 'kosullar', 'cizelge'] as const;

// Hücre görünümü; çizelgede ve açıklamada aynıdır.
const look = (a: LegendKey | 'al2', c: { line: string; fill: string }) => {
  if (a === 'is') return { back: c.line, stroke: 'none', dash: false };
  if (a === 'al' || a === 'al2') return { back: '#fff', stroke: c.line, dash: false };
  if (a === 'birak') return { back: c.fill, stroke: RED, dash: false };
  if (a === 'geri') return { back: LIGHT, stroke: '#c9c5bc', dash: true };
  return { back: WAIT_FILL, stroke: MUTED, dash: true };
};

// Solda kaynak atama grafiği: süreçler daire, kaynaklar kare. Kaynaktan sürece düz ok atama, süreçten kaynağa kesik ok
// istektir; kilitlenmede döngüdeki oklar kırmızıdır. Sağda dört Coffman koşulunun durumu ve bekleme zinciri, altta her
// sürecin adım adım ne yaptığı.
export default function KilitSahnesi({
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
  layout: KilitLayout;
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
  const chain = waitChain(s);
  const cyclic = chain.length > 1 && chain[0] === chain[chain.length - 1];
  const inCycle = new Set(cyclic ? chain : []);
  const pName = (i: number) => `P${i + 1}`;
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

  // Grafik.
  const G = v.graph;
  const cx = (G[0] + G[1]) / 2;
  const cy = (G[2] + G[3]) / 2;
  const pos = (slot: number) => [cx + v.ring * Math.cos(slotAngle(slot)), cy + v.ring * Math.sin(slotAngle(slot))] as const;
  // Ok: iki düğümün kenarından kenarına, ucunda üçgen.
  const arrow = (from: number, to: number, rFrom: number, rTo: number, color: string, dashed: boolean, key: string) => {
    const [x1, y1] = pos(from);
    const [x2, y2] = pos(to);
    const d = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / d;
    const uy = (y2 - y1) / d;
    const ax = x1 + ux * rFrom;
    const ay = y1 + uy * rFrom;
    const bx = x2 - ux * (rTo + 2);
    const by = y2 - uy * (rTo + 2);
    const h = fs * 0.6;
    const tip = `${bx},${by} ${bx - ux * h - uy * h * 0.55},${by - uy * h + ux * h * 0.55} ${bx - ux * h + uy * h * 0.55},${by - uy * h - ux * h * 0.55}`;
    return (
      <g key={key}>
        <line x1={ax} y1={ay} x2={bx - ux * h * 0.8} y2={by - uy * h * 0.8} stroke={color} strokeWidth={dashed ? 1.8 : 2.4} strokeDasharray={dashed ? '4 3' : undefined} />
        <polygon points={tip} fill={color} />
      </g>
    );
  };
  const edges = [
    ...RES.flatMap((res) => {
      const o = s.owner[res];
      if (o === null || o === undefined) return [];
      return [arrow(resSlot(res), procSlot(o), v.res * 1.2, v.proc, inCycle.has(o) ? RED : SYNC_COLOR[o]!.line, false, `a${res}`)];
    }),
    ...PROCS.flatMap((i) => {
      const w = s.wants[i];
      if (w === null || w === undefined) return [];
      return [arrow(procSlot(i), resSlot(w), v.proc, v.res * 1.2, inCycle.has(i) ? RED : MUTED, true, `w${i}`)];
    }),
  ];
  const nodes = [
    ...PROCS.map((i) => {
      const [x, y] = pos(procSlot(i));
      const c = SYNC_COLOR[i]!;
      const done = s.done[i];
      const stuck = inCycle.has(i);
      return (
        <g key={`p${i}`}>
          <circle cx={x} cy={y} r={v.proc} fill={done ? c.fill : '#fff'} stroke={stuck ? RED : c.line} strokeWidth={stuck ? 2.4 : 1.6} />
          {text(x, y + (fs - 1) / 3, pName(i), { anchor: 'middle', size: fs - 1, weight: 800, color: c.line })}
        </g>
      );
    }),
    ...RES.map((res) => {
      const [x, y] = pos(resSlot(res));
      const held = s.owner[res] !== null && s.owner[res] !== undefined;
      return (
        <g key={`r${res}`}>
          <rect x={x - v.res} y={y - v.res} width={2 * v.res} height={2 * v.res} rx={3} fill={held ? RES_COLOR.fill : '#fff'} stroke={RES_COLOR.line} strokeWidth={1.4} />
          {text(x, y + (fs - 2) / 3, `R${res + 1}`, { anchor: 'middle', size: fs - 2, weight: 800, color: RES_COLOR.line, mono: true })}
        </g>
      );
    }),
  ];
  const graph = (
    <>
      {panel('graf', G)}
      <g pointerEvents="none">
        {edges}
        {nodes}
      </g>
      {ring('graf', G)}
    </>
  );

  // Koşullar ve açıklama.
  const K = v.conds;
  const kx = K[0] + v.pad;
  const stateColor = (c: CondState) => (c === 'kirildi' ? GREEN : c === 'var' ? INK : MUTED);
  const sw = fs - 3;
  const legendRow = (k: number, keys: readonly LegendKey[]) => {
    let x = kx;
    return keys.map((key) => {
      const t = labels.legend[key];
      const x0 = x;
      x += sw + 4 + t.length * (fs - 2) * 0.6 + 12;
      const y = rowY(v, K, k);
      const l = look(key, { line: MUTED, fill: '#e4e1da' });
      return (
        <g key={key}>
          <rect x={x0} y={y - sw} width={sw} height={sw} rx={2} fill={l.back} stroke={l.stroke} strokeDasharray={l.dash ? '2 2' : undefined} />
          {text(x0 + sw + 4, y, t, { size: fs - 2, color: MUTED, weight: 600 })}
        </g>
      );
    });
  };
  const conds = (
    <>
      {panel('kosullar', K)}
      <g pointerEvents="none">
        {text(kx, rowY(v, K, 0), labels.conds, { size: fs, weight: 800 })}
        {CONDITIONS.map((c, i) => {
          const state = condState(p, c, cyclic);
          const y = rowY(v, K, i + 1);
          return (
            <g key={c}>
              {text(kx, y, labels.names[c], { weight: 600, color: state === 'kirildi' ? MUTED : INK })}
              {text(K[1] - v.pad, y, labels.states[state], { anchor: 'end', weight: 800, color: c === 'dongu' && cyclic ? RED : stateColor(state) })}
            </g>
          );
        })}
        {text(kx, rowY(v, K, 5), chain.length > 0 ? fill(labels.chain, { c: chain.map(pName).join(' > ') }) : labels.noChain, { weight: 800, color: cyclic ? RED : chain.length > 0 ? INK : MUTED })}
        {legendRow(6, ['al', 'bekle', 'is'])}
        {legendRow(7, ['birak', 'geri'])}
      </g>
      {ring('kosullar', K)}
    </>
  );

  // Çizelge: her satır bir süreç, her sütun bir adım.
  const C = v.chart;
  const cw = cellW(v);
  const rh = chartRowH(v);
  const gx = C[0] + CHART_PAD + v.label;
  const cells = r.ticks.flatMap((t, k) =>
    PROCS.flatMap((i) => {
      const a: Act | null | undefined = t.acts[i];
      if (a === null || a === undefined) return [];
      const x = gx + k * cw;
      const y = C[2] + CHART_PAD + i * rh;
      if (k >= see.k) return [<rect key={`${k}-${i}`} x={x + 1} y={y + 1} width={cw - 2} height={rh - 2} rx={2} fill="none" stroke="#e4e1da" strokeDasharray="2 2" />];
      const l = look(a, SYNC_COLOR[i]!);
      const stuck = see.done && r.outcome === 'kilitlenme' && a === 'bekle';
      return [<rect key={`${k}-${i}`} x={x + 1} y={y + 1} width={cw - 2} height={rh - 2} rx={2} fill={l.back} stroke={stuck ? RED : l.stroke} strokeWidth={1.2} strokeDasharray={l.dash ? '2 2' : undefined} />];
    }),
  );
  const chart = (
    <>
      {panel('cizelge', C)}
      <g pointerEvents="none">
        {PROCS.map((i) => (
          <g key={i}>{text(C[0] + CHART_PAD + 2, C[2] + CHART_PAD + i * rh + rh / 2 + (fs - 3) / 3, pName(i), { size: fs - 3, weight: 800, color: SYNC_COLOR[i]!.line })}</g>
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
        ? fill(labels.end[r.outcome], { n: r.ticks.length, c: r.cycle.map(pName).join(', ') })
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
        {graph}
        {conds}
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
