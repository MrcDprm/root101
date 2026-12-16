import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cellW,
  CONSUMER_CODE,
  consumerLine,
  frameAt,
  ITEMS,
  PRODUCER_CODE,
  producerLine,
  rowY,
  visible,
  type Act,
  type Box,
  type Outcome,
  type Show,
  type Stage,
  type UreticiLayout,
} from '@/lib/uretici.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const RED = '#b3402a';
const GREEN = '#2d7a4b';
// Üretici ve tüketicinin renkleri; kodda, tamponda ve çizelgede aynıdır.
const PRODUCER = SYNC_COLOR[1]!;
const CONSUMER = SYNC_COLOR[0]!;
// Beklemenin hücre rengi.
const WAIT_FILL = '#f3efe6';

type Labels = {
  readonly producer: string;
  readonly consumer: string;
  readonly buffer: string;
  readonly code: Readonly<Record<string, string>>;
  readonly empty: string;
  readonly full: string;
  readonly mutex: string;
  readonly legend: { readonly work: string; readonly move: string; readonly wait: string };
  readonly start: string;
  readonly running: string;
  readonly waits: string;
  readonly end: Readonly<Record<Outcome, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: üretici, tampon, tüketici ve adım çizelgesi.
export const URETICI_PARTS = ['uretici', 'tampon', 'tuketici', 'cizelge'] as const;

// Solda üretici, sağda tüketici kodu; o adımda çalışan satır kendi renginde boyanır. Ortada tampon yuvaları ve üç semafor.
// Altta her adımda iki tarafın ne yaptığını gösteren çizelge: hücredeki rakam öğenin numarasıdır.
export default function UreticiSahnesi({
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
  layout: UreticiLayout;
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
  const lastTick = see.last >= 0 ? r.ticks[see.last] : undefined;
  const stuck = see.done && r.outcome === 'kilitlenme';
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
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI} textAnchor={opts.anchor} xmlSpace="preserve">
      {t}
    </text>
  );
  const panel = (pid: string, b: Box, stroke = '#d8d5ce') => pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={stroke} />);

  // Kod kutusu: başlık ve altı satır; o adımda çalışan satır boyanır, bekleyen satır kırmızı çerçevelidir.
  const code = (pid: string, b: Box, name: string, lines: readonly string[], at: number | null, waiting: boolean, c: { line: string; fill: string }) => (
    <>
      {panel(pid, b, stuck && waiting ? RED : undefined)}
      <g pointerEvents="none">
        {at !== null && (
          <rect x={b[0] + 4} y={rowY(v, b, at + 1) - fs + 1} width={b[1] - b[0] - 8} height={v.lineH - 2} rx={4} fill={waiting ? WAIT_FILL : c.fill} stroke={waiting ? (stuck ? RED : MUTED) : 'none'} strokeDasharray="3 2" />
        )}
        {text(b[0] + v.pad, rowY(v, b, 0), name, { size: fs, weight: 800, color: c.line })}
        {lines.map((l, i) => (
          <g key={i}>{text(b[0] + v.pad, rowY(v, b, i + 1), labels.code[l] ?? l, { mono: true, weight: 600 })}</g>
        ))}
      </g>
      {ring(pid, b)}
    </>
  );
  const pAct = lastTick?.producer ?? null;
  const cAct = lastTick?.consumer ?? null;
  const producer = code('uretici', v.producer, labels.producer, PRODUCER_CODE(p.order), producerLine(pAct, p.order), pAct === 'bos', PRODUCER);
  const consumer = code('tuketici', v.consumer, labels.consumer, CONSUMER_CODE, consumerLine(cAct), cAct === 'dolu' || cAct === 'kilit', CONSUMER);

  // Tampon: yuvalar ve üç semafor.
  const B = v.buffer;
  const bx = B[0] + v.pad;
  const gap = 6;
  const slotW = (B[1] - B[0] - 2 * v.pad - gap) / 2;
  const slotTop = rowY(v, B, 0) + 6;
  const slotH = 2 * v.lineH;
  const slots = s.slots.map((item, i) => {
    const x = bx + i * (slotW + gap) + (p.size === 1 ? (slotW + gap) / 2 : 0);
    return (
      <g key={i}>
        <rect x={x} y={slotTop} width={slotW} height={slotH} rx={6} fill={item === null ? '#f6f4ef' : PRODUCER.fill} stroke={item === null ? '#d8d5ce' : PRODUCER.line} strokeWidth={1.2} />
        {item !== null && text(x + slotW / 2, slotTop + slotH / 2 + (fs + 2) / 3, `${item}`, { anchor: 'middle', size: fs + 2, weight: 800, mono: true, color: PRODUCER.line })}
      </g>
    );
  });
  const counter = (k: number, t: string, warn: boolean) => <g key={k}>{text(bx, rowY(v, B, k), t, { mono: true, weight: 700, color: warn ? RED : INK })}</g>;
  const buffer = (
    <>
      {panel('tampon', B)}
      <g pointerEvents="none">
        {text(bx, rowY(v, B, 0), fill(labels.buffer, { k: p.size }), { size: fs, weight: 800 })}
        {slots}
        {counter(4, fill(labels.empty, { v: s.empty }), s.empty === 0 && pAct === 'bos')}
        {counter(5, fill(labels.full, { v: s.full }), false)}
        {counter(6, fill(labels.mutex, { v: s.mutexHeld ? 0 : 1 }), s.mutexHeld)}
      </g>
      {ring('tampon', B)}
    </>
  );

  // Çizelge: üstte üretici, altta tüketici satırı; her sütun bir adım.
  const C = v.chart;
  const cw = cellW(v);
  const gx = C[0] + v.pad + v.label;
  const rowTop = (row: number) => C[2] + v.pad + row * v.rowH;
  const kind = (a: Act): 'work' | 'move' | 'wait' => (a === 'uret' || a === 'isle' ? 'work' : a === 'koy' || a === 'al' ? 'move' : 'wait');
  const cell = (x: number, y: number, a: Act | null, item: number | null, c: { line: string; fill: string }, key: string, last: boolean) => {
    if (a === null) return null;
    const k = kind(a);
    const bad = a === 'kilit' || (stuck && a === 'bos');
    return (
      <g key={key}>
        <rect
          x={x + 1}
          y={y + 1}
          width={cw - 2}
          height={v.rowH - 4}
          rx={2}
          fill={k === 'wait' ? WAIT_FILL : k === 'move' ? c.line : c.fill}
          stroke={bad ? RED : k === 'wait' ? MUTED : last ? c.line : 'none'}
          strokeWidth={bad || last ? 1.4 : 0.8}
          strokeDasharray={k === 'wait' ? '2 2' : undefined}
        />
        {k !== 'wait' && item !== null && text(x + cw / 2, y + (v.rowH - 2) / 2 + (fs - 3) / 3, `${item}`, { anchor: 'middle', size: fs - 3, weight: 800, mono: true, color: k === 'move' ? '#fff' : c.line })}
      </g>
    );
  };
  const ghosts = r.ticks.flatMap((t, i) =>
    i < see.k
      ? []
      : [t.producer, t.consumer].flatMap((a, row) =>
          a === null ? [] : [<rect key={`g${i}-${row}`} x={gx + i * cw + 1} y={rowTop(row) + 1} width={cw - 2} height={v.rowH - 4} rx={2} fill="none" stroke="#e4e1da" strokeDasharray="2 2" />],
        ),
  );
  const cells = r.ticks.slice(0, see.k).flatMap((t, i) => [
    cell(gx + i * cw, rowTop(0), t.producer, t.made, PRODUCER, `p${i}`, i === see.last),
    cell(gx + i * cw, rowTop(1), t.consumer, t.used, CONSUMER, `c${i}`, i === see.last),
  ]);
  // Açıklama: üç kutucuk ve adları.
  const legendY = rowTop(2) + (v.rowH - 4) / 2;
  const sw = fs - 3;
  const legendItems: ['work' | 'move' | 'wait', string][] = [
    ['work', labels.legend.work],
    ['move', labels.legend.move],
    ['wait', labels.legend.wait],
  ];
  let lx = gx;
  const legend = legendItems.map(([k, t]) => {
    const x = lx;
    lx += sw + 4 + t.length * (fs - 2) * 0.6 + 14;
    return (
      <g key={k}>
        <rect x={x} y={legendY - sw / 2 - 2} width={sw} height={sw} rx={2} fill={k === 'wait' ? WAIT_FILL : k === 'move' ? MUTED : '#e4e1da'} stroke={k === 'wait' ? MUTED : 'none'} strokeDasharray="2 2" />
        {text(x + sw + 4, legendY + (fs - 2) / 3, t, { size: fs - 2, color: MUTED, weight: 600 })}
      </g>
    );
  });
  const chart = (
    <>
      {panel('cizelge', C)}
      <g pointerEvents="none">
        {text(C[0] + v.pad, rowTop(0) + (v.rowH - 2) / 2 + (fs - 2) / 3, labels.producer, { size: fs - 2, weight: 800, color: PRODUCER.line })}
        {text(C[0] + v.pad, rowTop(1) + (v.rowH - 2) / 2 + (fs - 2) / 3, labels.consumer, { size: fs - 2, weight: 800, color: CONSUMER.line })}
        {ghosts}
        {cells}
        {legend}
      </g>
      {ring('cizelge', C)}
    </>
  );

  // Sonuç: durum satırı ve bekleme sayıları.
  const R = v.result;
  const sofar = r.ticks.slice(0, see.k);
  const pw = sofar.filter((t) => t.producer === 'bos').length;
  const cwt = sofar.filter((t) => t.consumer === 'dolu' || t.consumer === 'kilit').length;
  const status =
    st.show === 'hazir'
      ? fill(labels.start, { i: ITEMS })
      : see.done
        ? fill(labels.end[r.outcome], { d: r.done, n: r.ticks.length })
        : fill(labels.running, { k: see.k, n: r.ticks.length });
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, rowY(v, R, 0), status, { color: see.done ? (r.outcome === 'tamam' ? GREEN : RED) : MUTED, weight: 800 })}
      {st.show === 'calisma' && text(R[0] + v.pad, rowY(v, R, 1), fill(labels.waits, { pw, cw: cwt }), { color: MUTED, weight: 600 })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {producer}
        {buffer}
        {consumer}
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
