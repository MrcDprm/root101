import { useId, type ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  barRect,
  frameAt,
  REG_ROW,
  REGS,
  rowY,
  SEGMENTS,
  spaceChanges,
  tasks,
  visible,
  type BaglamLayout,
  type Box,
  type Cause,
  type Mode,
  type Show,
  type Stage,
  type TaskState,
  type Task,
} from '@/lib/baglam.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
// Çekirdek turuncu; görevler kendi renginde.
export const KERNEL = '#c2571a';
const KERNEL_FILL = '#fbeadf';
const COPY_FILL = '#dce8fa';
const TASK_COLOR = ['#2f6f8f', '#7a4f9e'] as const;
const TASK_FILL = ['#dbe9f0', '#ebe2f3'] as const;
const STATE_COLOR: Readonly<Record<TaskState, string>> = { calisiyor: GOOD, hazir: '#a86a12', bekliyor: '#6b5bb3' };

type Labels = {
  readonly pcb: string;
  readonly pid: string;
  readonly pidTid: string;
  readonly states: Readonly<Record<TaskState, string>>;
  readonly state: string;
  readonly cpu: string;
  readonly modes: Readonly<Record<Mode, string>>;
  readonly running: string;
  readonly kernel: string;
  readonly triggers: Readonly<Record<Cause, string>>;
  readonly bar: string;
  readonly kernelSeg: string;
  readonly after: Readonly<Record<'hazir' | 'bekliyor', string>>;
  readonly space: Readonly<Record<'degisti' | 'ayni', string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: iki PCB, işlemci ve zaman çubuğu.
export const BAGLAM_PARTS = ['pcb1', 'islemci', 'pcb2', 'zaman'] as const;

export const idLine = (labels: { readonly pid: string; readonly pidTid: string }, t: Task, thread: boolean) => (thread ? fill(labels.pidTid, { p: t.pid, t: t.tid }) : fill(labels.pid, { p: t.pid }));

// Solda çalışan görevin PCB'si, ortada işlemci ve yazmaçları, sağda sıradaki görevin PCB'si. Kaydetmede yazmaçlar
// soldaki PCB'ye, yüklemede sağdaki PCB'den işlemciye birer birer geçer. Altta zaman çubuğu: ilk görev, çekirdeğin
// geçişte harcadığı süre ve ikinci görev.
export default function BaglamSahnesi({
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
  layout: BaglamLayout;
  labels: Labels;
}) {
  const id = useId().replace(/:/g, '');
  const f = frameAt(stages, now);
  const st = f.stage;
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const thread = st.p.target === 'parcacik';
  const [a, b] = tasks(st.p.target);
  const pick = (pid: string, children: ReactNode) => (
    <Pick id={pid} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (pid: string, x: Box) =>
    sel === pid ? (
      <rect x={x[0] - 3} y={x[2] - 3} width={x[1] - x[0] + 6} height={x[3] - x[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const text = (x: number, y: number, s: string, opts: { color?: string; weight?: number; size?: number; mono?: boolean } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI}>
      {s}
    </text>
  );
  // Kopyalanan satırın zemini.
  const rowBg = (x: Box, k: number) => <rect x={x[0] + v.pad - 4} y={rowY(v, x, k) - fs} width={x[1] - x[0] - 2 * v.pad + 8} height={fs + 6} rx={4} fill={COPY_FILL} stroke={HIGHLIGHT} />;

  // PCB kutusu: başlık, kimlik, durum ve yazmaçlar. İlk görevin PCB'si kaydetmeden önce boş görünür.
  const pcb = (pid: string, x: Box, t: Task, k: 0 | 1, state: TaskState, shown: number, copying: boolean) => {
    const px = x[0] + v.pad;
    return (
      <>
        {pick(pid, <rect x={x[0]} y={x[2]} width={x[1] - x[0]} height={x[3] - x[2]} rx={10} fill="#fff" stroke={TASK_COLOR[k]} strokeWidth={1.3} />)}
        <g pointerEvents="none">
          {/* Seçilen görevin başlık bandı mavi yanar. */}
          <rect x={x[0]} y={x[2]} width={x[1] - x[0]} height={v.pad + fs + 6} rx={10} fill={k === 1 && see.chosen && !see.loaded ? COPY_FILL : TASK_FILL[k]} stroke={k === 1 && see.chosen && !see.loaded ? HIGHLIGHT : 'none'} />
          {text(px, rowY(v, x, 0), fill(labels.pcb, { n: t.name }), { size: fs, weight: 800, color: TASK_COLOR[k] })}
          {text(px, rowY(v, x, 1), idLine(labels, t, thread), { mono: true })}
          {text(px, rowY(v, x, 2), fill(labels.state, { s: labels.states[state] }), { color: STATE_COLOR[state], weight: 800 })}
          {REGS.map((r, i) => {
            const row = REG_ROW + i;
            const on = copying && see.copying === i;
            return (
              <g key={r}>
                {on && rowBg(x, row)}
                {text(px, rowY(v, x, row), r, { color: i < shown ? INK : MUTED, mono: true })}
                {i < shown && text(px + (fs - 1) * 0.6 * 4, rowY(v, x, row), t.regs[r], { mono: true, color: on ? HIGHLIGHT : INK })}
              </g>
            );
          })}
        </g>
        {ring(pid, x)}
      </>
    );
  };

  // İşlemci: kip, çalışan ya da tetikleyen olay, yazmaçlar.
  const C = v.cpu;
  const cx = C[0] + v.pad;
  const inKernel = see.mode === 'cekirdek';
  const second = see.pos >= 0.35 && see.pos < 1.2 ? labels.triggers[st.p.cause] : see.running ? fill(labels.running, { n: see.running }) : labels.kernel;
  const cpu = (
    <>
      {pick('islemci', <rect x={C[0]} y={C[2]} width={C[1] - C[0]} height={C[3] - C[2]} rx={10} fill={inKernel ? KERNEL_FILL : '#fff'} stroke={inKernel ? KERNEL : '#d8d5ce'} strokeWidth={1.3} />)}
      <g pointerEvents="none">
        {text(cx, rowY(v, C, 0), labels.cpu, { size: fs, weight: 800 })}
        {text(cx, rowY(v, C, 1), labels.modes[see.mode], { color: inKernel ? KERNEL : INK, weight: 800 })}
        {text(cx, rowY(v, C, 2), second, { color: see.running === b.name ? TASK_COLOR[1] : see.running === a.name ? TASK_COLOR[0] : KERNEL })}
        {REGS.map((r, i) => {
          const row = REG_ROW + i;
          const on = see.copying === i;
          const fromSecond = i < see.loaded;
          return (
            <g key={r}>
              {on && rowBg(C, row)}
              {text(cx, rowY(v, C, row), r, { mono: true })}
              {text(cx + (fs - 1) * 0.6 * 4, rowY(v, C, row), see.regs[r], { mono: true, color: on ? HIGHLIGHT : fromSecond ? TASK_COLOR[1] : TASK_COLOR[0] })}
            </g>
          );
        })}
      </g>
      {ring('islemci', C)}
    </>
  );

  // Kopyalama oku: kaydetmede işlemciden soldaki PCB'ye, yüklemede sağdaki PCB'den işlemciye.
  const arrow =
    see.copying !== null && see.copying >= 0
      ? (() => {
          const y = rowY(v, C, REG_ROW + see.copying) - fs * 0.35;
          const [x1, x2] = see.direction === 'kaydet' ? [C[0], v.pcb1[1]] : [v.pcb2[0], C[1]];
          return <line x1={x1} y1={y} x2={x2 + (see.direction === 'kaydet' ? 2 : -2)} y2={y} stroke={HIGHLIGHT} strokeWidth={2} markerEnd={`url(#${id}-ok)`} pointerEvents="none" />;
        })()
      : null;

  // Zaman çubuğu ve geçişten sonraki iki not.
  const B = v.bar;
  const bx = B[0] + v.pad;
  const R = barRect(v);
  const W = R[1] - R[0];
  const segX = [R[0], R[0] + W * SEGMENTS[0], R[0] + W * (SEGMENTS[0] + SEGMENTS[1]), R[1]];
  const seg = (k: number, part: number, color: string, bg: string, label: string) => {
    const x0 = segX[k]!;
    const w = (segX[k + 1]! - x0) * part;
    if (w <= 0) return null;
    return (
      <g key={k}>
        <rect x={x0} y={R[2]} width={w} height={R[3] - R[2]} fill={bg} stroke={color} />
        {part > 0.6 && (
          <text x={x0 + (segX[k + 1]! - x0) / 2} y={(R[2] + R[3]) / 2 + (fs - 1) * 0.36} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={color} fontFamily={UI}>
            {label}
          </text>
        )}
      </g>
    );
  };
  const after = see.first === 'calisiyor' ? null : fill(labels.after[see.first], { a: a.name });
  const space = see.space ? fill(labels.space[spaceChanges(st.p.target) ? 'degisti' : 'ayni'], { b: b.name }) : null;
  const bar = (
    <>
      {pick('zaman', <rect x={B[0]} y={B[2]} width={B[1] - B[0]} height={B[3] - B[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none">
        {text(bx, rowY(v, B, 0), labels.bar, { size: fs, weight: 800 })}
        {seg(0, 1, TASK_COLOR[0], TASK_FILL[0], a.name)}
        {seg(1, see.kernelBar, KERNEL, KERNEL_FILL, labels.kernelSeg)}
        {seg(2, see.secondBar, TASK_COLOR[1], TASK_FILL[1], b.name)}
        {after && text(bx, rowY(v, B, 2) + 4, after, { color: STATE_COLOR[see.first] })}
        {space && text(bx, rowY(v, B, 3) + 4, space, { color: spaceChanges(st.p.target) ? KERNEL : GOOD })}
      </g>
      {ring('zaman', B)}
    </>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <defs>
        <marker id={`${id}-ok`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={narrow ? 5 : 6} markerHeight={narrow ? 5 : 6} orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={HIGHLIGHT} />
        </marker>
      </defs>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {pcb('pcb1', v.pcb1, a, 0, see.first, see.saved, see.direction === 'kaydet')}
        {cpu}
        {pcb('pcb2', v.pcb2, b, 1, see.second, REGS.length, see.direction === 'yukle')}
        {arrow}
        {bar}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
