import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import { cellW, frameAt, MAX_SLOTS, rowY, THREADS, visible, type Act, type Box, type Outcome, type SemaforLayout, type Show, type Stage } from '@/lib/semafor.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const RED = '#b3402a';
const GREEN = '#2d7a4b';
// Semaforun rengi; sayaçta ve signal hücrelerinde aynıdır.
export const SEM_COLOR = { line: '#5b5f9e', fill: '#e3e4f3' } as const;
// Kuyrukta beklemenin hücre rengi.
const WAIT_FILL = '#f3efe6';

type Labels = {
  readonly sem: string;
  readonly value: string;
  readonly queue: string;
  readonly empty: string;
  readonly short: string;
  readonly pool: string;
  readonly free: string;
  readonly ops: Readonly<Record<Act, string>>;
  readonly start: string;
  readonly running: string;
  readonly end: Readonly<Record<Outcome, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: semafor, bağlantı havuzu ve adım çizelgesi.
export const SEMAFOR_PARTS = ['semafor', 'havuz', 'cizelge'] as const;

// Solda semaforun değeri ve bekleme kuyruğu, sağda bağlantı havuzu ve bağlantıları kullanan iş parçacıkları. Altta dört
// iş parçacığının her adımda ne yaptığını gösteren çizelge. Havuzdan fazla kullanıcı olursa fazlası kırmızı yuvada durur.
export default function SemaforSahnesi({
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
  layout: SemaforLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const s = see.now;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const name = (t: number) => fill(labels.short, { n: t + 1 });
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

  // Semafor: değer ve kuyruk.
  const S = v.sem;
  const sx = S[0] + v.pad;
  const off = s.value !== p.size && see.done;
  const sem = (
    <>
      {panel('semafor', S, SEM_COLOR.line)}
      <g pointerEvents="none">
        {text(sx, rowY(v, S, 0), labels.sem, { size: fs, weight: 800, color: SEM_COLOR.line })}
        {text(sx, rowY(v, S, 1) + 4, fill(labels.value, { v: s.value }), { mono: true, weight: 800, size: fs + 3, color: off ? RED : INK })}
        {text(sx, rowY(v, S, 2) + 8, s.queue.length > 0 ? fill(labels.queue, { q: s.queue.map(name).join(', ') }) : labels.empty, { size: fs - 2, color: s.queue.length > 0 ? INK : MUTED })}
      </g>
      {ring('semafor', S)}
    </>
  );

  // Havuz: her yuva bir bağlantı; havuzdan fazla kullanıcı kırmızı ve kesik çizgili yuvadadır.
  const Pb = v.pool;
  const px = Pb[0] + v.pad;
  const slotW = (Pb[1] - Pb[0] - 2 * v.pad - (MAX_SLOTS - 1) * 6) / MAX_SLOTS;
  const slotTop = rowY(v, Pb, 0) + 8;
  const slotH = Pb[3] - v.pad - slotTop;
  const slots = s.slots.map((who, i) => {
    const x = px + i * (slotW + 6);
    const extra = i >= p.size;
    const c = who === null ? null : SYNC_COLOR[who]!;
    return (
      <g key={i}>
        <rect x={x} y={slotTop} width={slotW} height={slotH} rx={6} fill={c ? c.fill : '#f6f4ef'} stroke={extra ? RED : c ? c.line : '#d8d5ce'} strokeWidth={extra ? 2 : 1.2} strokeDasharray={extra ? '4 3' : undefined} />
        {text(x + slotW / 2, slotTop + slotH / 2 + fs / 3, who === null ? labels.free : name(who), { anchor: 'middle', weight: 800, color: c ? c.line : MUTED })}
      </g>
    );
  });
  const pool = (
    <>
      {panel('havuz', Pb)}
      <g pointerEvents="none">
        {text(px, rowY(v, Pb, 0), fill(labels.pool, { k: p.size }), { size: fs, weight: 800 })}
        {slots}
      </g>
      {ring('havuz', Pb)}
    </>
  );

  // Adım çizelgesi: her sütun bir adım, her satır bir iş parçacığı.
  const C = v.chart;
  const cw = cellW(v);
  const gx = C[0] + v.pad + v.label;
  const rh = (C[3] - C[2] - 2 * v.pad) / THREADS.length;
  const cells = see.run.ticks.flatMap((tick, i) =>
    THREADS.flatMap((t) => {
      const a = tick.acts[t];
      const x = gx + i * cw;
      const y = C[2] + v.pad + t * rh;
      const c = SYNC_COLOR[t]!;
      if (i >= see.k) return a === null ? [] : [<rect key={`${i}-${t}`} x={x + 1.5} y={y + 1.5} width={cw - 3} height={rh - 3} rx={3} fill="none" stroke="#e4e1da" strokeDasharray="3 3" />];
      if (a === null) return [];
      const bad = a === 'cik' || a === 'ver2';
      const back = a === 'sira' || a === 'bekle' ? WAIT_FILL : a === 'ver' || bad ? SEM_COLOR.fill : c.fill;
      const line = bad ? RED : a === 'ver' ? SEM_COLOR.line : a === 'bekle' ? MUTED : c.line;
      return [
        <g key={`${i}-${t}`}>
          <rect x={x + 1.5} y={y + 1.5} width={cw - 3} height={rh - 3} rx={3} fill={back} stroke={i === see.last || bad ? line : 'none'} strokeWidth={1.4} />
          {labels.ops[a] && text(x + cw / 2, y + rh / 2 + (fs - 3) / 3, labels.ops[a], { anchor: 'middle', size: fs - 3, weight: 800, color: line, mono: true })}
        </g>,
      ];
    }),
  );
  const chart = (
    <>
      {panel('cizelge', C)}
      <g pointerEvents="none">
        {THREADS.map((t) => (
          <g key={t}>{text(C[0] + v.pad, C[2] + v.pad + t * rh + rh / 2 + (fs - 2) / 3, name(t), { size: fs - 2, weight: 800, color: SYNC_COLOR[t]!.line })}</g>
        ))}
        {cells}
      </g>
      {ring('cizelge', C)}
    </>
  );

  // Sonuç satırı.
  const R = v.result;
  const r = see.run;
  const good = r.outcome === 'tamam';
  const status =
    st.show === 'hazir'
      ? labels.start
      : see.done
        ? fill(labels.end[r.outcome], { n: r.ticks.length, s: r.final, w: r.stuck.length, m: r.maxUsers, k: p.size })
        : fill(labels.running, { k: see.k, n: r.ticks.length });
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, rowY(v, R, 0), status, { color: see.done ? (good ? GREEN : RED) : MUTED, weight: 800 })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {sem}
        {pool}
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
