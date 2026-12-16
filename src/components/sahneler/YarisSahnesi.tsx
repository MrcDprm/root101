import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cellW,
  codeRow,
  frameAt,
  program,
  REG_ROW,
  rowY,
  START,
  THREADS,
  visible,
  type Act,
  type Box,
  type Op,
  type Show,
  type Stage,
  type ThreadState,
  type YarisLayout,
} from '@/lib/yaris.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR, WAIT_CELL } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
// Kayıp artışın ve girişte beklemenin rengi.
const RED = '#b3402a';
const GREEN = '#2d7a4b';
// Kritik bölgenin rengi; iş parçacığı kutusundaki çubukta ve bellekte aynıdır.
export const SECTION_COLOR = { line: '#8a6d1f', fill: '#fbf3dc' } as const;
const STATE_COLOR: Record<ThreadState, string> = { hazir: MUTED, calisiyor: GREEN, bekliyor: RED, bitti: MUTED };

type Labels = {
  readonly thread: string;
  readonly short: string;
  readonly states: Readonly<Record<ThreadState, string>>;
  readonly code: Readonly<Record<Op, string>>;
  readonly ops: Readonly<Record<Act, string>>;
  readonly reg: string;
  readonly empty: string;
  readonly memory: string;
  readonly value: string;
  readonly inside: string;
  readonly free: string;
  readonly start: string;
  readonly running: string;
  readonly end: { readonly dogru: string; readonly kayip: string };
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: iki iş parçacığı, paylaşılan bellek ve adım çizelgesi.
export const YARIS_PARTS = ['ip1', 'ip2', 'bellek', 'cizelge'] as const;

// Solda ve sağda iki iş parçacığı: kodları, sıradaki komutu gösteren ok ve yazmaçları. Ortada paylaşılan sayaç ve
// kritik bölgede kimin olduğu. Altta her adımda hangi iş parçacığının hangi komutu çalıştırdığını gösteren çizelge.
export default function YarisSahnesi({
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
  layout: YarisLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const s = see.now;
  const prog = program(p.guard);
  const guarded = p.guard === 'kritik';
  const lastActs = see.last === null ? [null, null] : see.run.ticks[see.last]!.acts;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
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
  const panel = (pid: string, b: Box, stroke = '#d8d5ce') =>
    pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={stroke} />);

  // İş parçacıkları: başlık, durum, kod satırları, sıradaki komutun oku ve yazmaç.
  const threads = THREADS.map((t) => {
    const b = v.threads[t];
    const c = SYNC_COLOR[t]!;
    const pid = YARIS_PARTS[t];
    const x = b[0] + v.pad;
    const codeX = x + fs;
    const act = lastActs[t];
    const next = s.pc[t] < prog.length ? prog[s.pc[t]]! : null;
    const rows = prog.map((op) => {
      const y = rowY(v, b, codeRow(op));
      const ran = act === op || (act === 'bekle' && op === 'gir');
      return (
        <g key={op}>
          {ran && <rect x={codeX - 4} y={y - fs + 1} width={b[1] - codeX - v.pad + 8} height={fs + 4} rx={3} fill={act === 'bekle' ? WAIT_CELL.fill : c.fill} />}
          {text(codeX, y, labels.code[op], { mono: op !== 'gir' && op !== 'cik', weight: ran ? 800 : 600, size: fs - 2, color: op === 'gir' || op === 'cik' ? SECTION_COLOR.line : INK })}
        </g>
      );
    });
    // Kritik bölgedeki üç komutun yanında çubuk.
    const top = rowY(v, b, codeRow('load')) - fs + 1;
    const bottom = rowY(v, b, codeRow('store')) + 4;
    return (
      <g key={t}>
        {panel(pid, b, s.inside === t ? SECTION_COLOR.line : '#d8d5ce')}
        <g pointerEvents="none">
          {text(x, rowY(v, b, 0), fill(labels.thread, { n: t + 1 }), { size: fs, weight: 800, color: c.line })}
          {text(x, rowY(v, b, 1), labels.states[s.state[t]], { color: STATE_COLOR[s.state[t]], weight: 800 })}
          {guarded && <rect x={codeX - 9} y={top} width={3} height={bottom - top} rx={1.5} fill={SECTION_COLOR.line} />}
          {rows}
          {next && st.show === 'calisma' && <path d={`M${x - 2},${rowY(v, b, codeRow(next)) - fs / 2 - 3} l6,4 l-6,4 z`} fill={c.line} />}
          {text(x, rowY(v, b, REG_ROW), s.reg[t] === null ? labels.empty : fill(labels.reg, { r: s.reg[t]! }), { mono: true, weight: 800, color: c.line })}
        </g>
        {ring(pid, b)}
      </g>
    );
  });

  // Paylaşılan bellek: sayaç ve kritik bölgede kimin olduğu. Son adımda okuyan ya da yazan iş parçacığına ok çizilir.
  const M = v.memory;
  const mx = (M[0] + M[1]) / 2;
  const lost = see.done && see.run.lost > 0;
  const arrows = THREADS.flatMap((t) => {
    const act = lastActs[t];
    if (act !== 'load' && act !== 'store') return [];
    const c = SYNC_COLOR[t]!.line;
    // Ok iş parçacığının yazmaç satırıyla bellekteki sayaç arasında, iki kutunun arasındaki boşluktan geçer.
    const regY = rowY(v, v.threads[t], REG_ROW) - fs / 3;
    const memY = rowY(v, M, 1) - fs / 3;
    const tx = t === 0 ? v.threads[0][1] + 1 : v.threads[1][0] - 1;
    const mxEdge = t === 0 ? M[0] - 1 : M[1] + 1;
    // LOAD bellekten iş parçacığına, STORE iş parçacığından belleğe gider.
    const [x1, y1, x2, y2] = act === 'load' ? [mxEdge, memY, tx, regY] : [tx, regY, mxEdge, memY];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    return [
      <g key={t}>
        <line x1={x1} y1={y1} x2={x2 - ux * 6} y2={y2 - uy * 6} stroke={c} strokeWidth={2} />
        <path d={`M${x2},${y2} L${x2 - ux * 8 - uy * 4},${y2 - uy * 8 + ux * 4} L${x2 - ux * 8 + uy * 4},${y2 - uy * 8 - ux * 4} z`} fill={c} />
      </g>,
    ];
  });
  const memory = (
    <>
      {panel('bellek', M, guarded ? SECTION_COLOR.line : '#d8d5ce')}
      <g pointerEvents="none">
        {text(mx, rowY(v, M, 0), labels.memory, { anchor: 'middle', color: MUTED })}
        {text(mx, rowY(v, M, 1), fill(labels.value, { m: s.mem }), { anchor: 'middle', mono: true, weight: 800, size: fs, color: lost ? RED : INK })}
        {guarded && text(mx, rowY(v, M, 2) + v.lineH / 2, s.inside === null ? labels.free : fill(labels.inside, { n: s.inside + 1 }), { anchor: 'middle', size: fs - 2, color: s.inside === null ? MUTED : SYNC_COLOR[s.inside]!.line })}
        {arrows}
      </g>
      {ring('bellek', M)}
    </>
  );

  // Adım çizelgesi: her sütun bir adım, her satır bir iş parçacığı. Tamamlanan adımlar dolar.
  const C = v.chart;
  const cw = cellW(v);
  const gx = C[0] + v.pad + v.label;
  const rh = (C[3] - C[2] - 2 * v.pad) / 2;
  const cells = see.run.ticks.flatMap((tick, i) =>
    THREADS.flatMap((t) => {
      const a = tick.acts[t];
      const done = i < see.k;
      const x = gx + i * cw;
      const y = C[2] + v.pad + t * rh;
      const c = SYNC_COLOR[t]!;
      if (!done) return [<rect key={`${i}-${t}`} x={x + 1.5} y={y + 2} width={cw - 3} height={rh - 4} rx={4} fill="none" stroke="#e4e1da" strokeDasharray="3 3" />];
      if (a === null) return [];
      const wait = a === 'bekle';
      return [
        <g key={`${i}-${t}`}>
          <rect x={x + 1.5} y={y + 2} width={cw - 3} height={rh - 4} rx={4} fill={wait ? WAIT_CELL.fill : c.fill} stroke={wait ? WAIT_CELL.line : i === see.last ? c.line : 'none'} strokeWidth={i === see.last ? 1.6 : 1} strokeDasharray={wait ? WAIT_CELL.dash : undefined} />
          {text(x + cw / 2, y + rh / 2 + (fs - 3) / 3, labels.ops[a], { anchor: 'middle', size: fs - 3, weight: 800, color: wait ? WAIT_CELL.line : c.line, mono: true })}
        </g>,
      ];
    }),
  );
  const chart = (
    <>
      {panel('cizelge', C)}
      <g pointerEvents="none">
        {THREADS.map((t) => (
          <g key={t}>{text(C[0] + v.pad, C[2] + v.pad + t * rh + rh / 2 + (fs - 2) / 3, fill(labels.short, { n: t + 1 }), { size: fs - 2, weight: 800, color: SYNC_COLOR[t]!.line })}</g>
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
        ? fill(see.run.lost > 0 ? labels.end.kayip : labels.end.dogru, { e: START + 2, f: see.run.final })
        : fill(labels.running, { k: see.k, n: see.run.ticks.length });
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, rowY(v, R, 0), status, { color: see.done ? (see.run.lost > 0 ? RED : GREEN) : MUTED, weight: 800 })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {threads}
        {memory}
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
