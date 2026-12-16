import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  dataBar,
  frameAt,
  kib,
  kibRunning,
  PIPE_KIB,
  pipeBar,
  READER,
  resultKey,
  rowY,
  transfer,
  visible,
  WRITER,
  type Box,
  type IpcLayout,
  type Method,
  type ProcState,
  type Stage,
} from '@/lib/ipc.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const STATE_COLOR: Record<ProcState, string> = { hazir: MUTED, calisiyor: '#2d7a4b', bekliyor: '#b26a00', bitti: MUTED };
// Yazıcı, okuyucu ve çekirdeğin renkleri; veri çubukları da bunlarla boyanır.
export const COLORS = {
  writer: { line: '#2f6f8f', fill: '#dbe9f0' },
  reader: { line: '#7a4f9e', fill: '#ebe2f3' },
  kernel: { line: '#8a6d1f', fill: '#f5ecd2' },
  fresh: { line: '#2d7a4b', fill: '#dcefe2' },
  stale: { line: '#b3402a', fill: '#f7dcd5' },
} as const;

type Labels = {
  readonly writer: string;
  readonly reader: string;
  readonly kernel: string;
  readonly state: string;
  readonly states: Readonly<Record<ProcState, string>>;
  readonly calls: Readonly<Record<Method, { readonly writer: string; readonly reader: string }>>;
  readonly pipe: string;
  readonly pipeFill: string;
  readonly sem: string;
  readonly semValue: string;
  readonly noLock: string;
  readonly noWait: string;
  readonly data: string;
  readonly sent: Readonly<Record<Method, string>>;
  readonly got: string;
  readonly fresh: string;
  readonly stale: string;
  readonly copies: string;
  readonly blocks: string;
  readonly start: string;
  readonly running: string;
  readonly end: Readonly<Record<string, string>>;
  readonly foot: Readonly<Record<'hazir' | Method, string>>;
};

// Sahnede seçilebilen parçalar: yazıcı, çekirdek, okuyucu ve veri.
export const IPC_PARTS = ['yazici', 'cekirdek', 'okuyucu', 'veri'] as const;

// Üstte iki süreç ve aralarında çekirdek. Boruda çekirdeğin arabelleği dolup boşalır; paylaşılan bellekte semaforun
// değeri görünür. Ortada yazılan ve okuyucunun aldığı veri iki çubuktur; okunanın eski kısmı kırmızıdır.
export default function IpcSahnesi({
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
  layout: IpcLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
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
  const text = (x: number, y: number, s: string, opts: { color?: string; weight?: number; size?: number; mono?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI} textAnchor={opts.anchor}>
      {s}
    </text>
  );
  const bar = (b: Box, parts: readonly { w: number; c: { line: string; fill: string } }[]) => {
    let x = b[0];
    const W = b[1] - b[0];
    return (
      <>
        <rect x={b[0]} y={b[2]} width={W} height={b[3] - b[2]} rx={3} fill="#f6f4ef" stroke="#cfcac0" />
        {parts.map((q, i) => {
          const w = Math.max(0, Math.min(1, q.w)) * W;
          const r = w > 0.2 ? <rect key={i} x={x} y={b[2]} width={w} height={b[3] - b[2]} rx={3} fill={q.c.fill} stroke={q.c.line} /> : null;
          x += w;
          return r;
        })}
      </>
    );
  };

  // Süreç kartı: başlık, durum ve çağırdığı fonksiyonlar.
  const card = (pid: string, b: Box, head: string, state: ProcState, call: string, c: { line: string; fill: string }) => (
    <>
      {pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={c.line} strokeWidth={state === 'calisiyor' ? 2.2 : 1.2} />)}
      <g pointerEvents="none">
        <path d={`M${b[0] + 1},${b[2] + 10} a9,9 0 0 1 9,-9 h${b[1] - b[0] - 20} a9,9 0 0 1 9,9 v${v.pad + fs - 2} h-${b[1] - b[0] - 2} z`} fill={c.fill} />
        {text(b[0] + v.pad, rowY(v, b, 0), head, { size: fs, weight: 800, color: c.line })}
        {text(b[0] + v.pad, rowY(v, b, 1) + 4, fill(labels.state, { s: labels.states[state] }), { color: STATE_COLOR[state] })}
        {text(b[0] + v.pad, rowY(v, b, 2) + 4, call, { mono: true, weight: 600, size: fs - 2 })}
      </g>
      {ring(pid, b)}
    </>
  );
  const calls = labels.calls[p.method];

  // Çekirdek: boruda arabellek, paylaşılan bellekte semafor.
  const K = v.kernel;
  const kx = K[0] + v.pad;
  const kernelBody =
    p.method === 'boru' ? (
      <>
        {text(kx, rowY(v, K, 1), labels.pipe)}
        {bar(pipeBar(v), [{ w: see.buffer / PIPE_KIB, c: COLORS.kernel }])}
        {text(kx, rowY(v, K, 3), fill(labels.pipeFill, { x: Math.round(see.buffer) }), { mono: true, size: fs - 2, weight: 600 })}
      </>
    ) : p.method === 'paylasilan' ? (
      <>
        {text(kx, rowY(v, K, 1), labels.sem)}
        {text(kx, rowY(v, K, 2) + 2, fill(labels.semValue, { v: see.semaphore }), { size: fs, weight: 800, color: see.semaphore ? COLORS.fresh.line : MUTED })}
      </>
    ) : (
      <>
        {text(kx, rowY(v, K, 1), labels.noLock)}
        {text(kx, rowY(v, K, 2) + 2, labels.noWait, { color: COLORS.stale.line })}
      </>
    );
  const kernel = (
    <>
      {pick('cekirdek', <rect x={K[0]} y={K[2]} width={K[1] - K[0]} height={K[3] - K[2]} rx={10} fill="#fffdf6" stroke={COLORS.kernel.line} strokeDasharray="5 4" />)}
      <g pointerEvents="none">
        {text(kx, rowY(v, K, 0), labels.kernel, { size: fs, weight: 800, color: COLORS.kernel.line })}
        {kernelBody}
      </g>
      {ring('cekirdek', K)}
    </>
  );

  // Veri: yazılan ve okuyucunun aldığı.
  const D = v.data;
  const dx = D[0] + v.pad;
  const size = p.size;
  const legendX = dx + v.label;
  const data = (
    <>
      {pick('veri', <rect x={D[0]} y={D[2]} width={D[1] - D[0]} height={D[3] - D[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none">
        {text(dx, rowY(v, D, 0), fill(labels.data, { s: kib(size) }), { size: fs, weight: 800 })}
        {text(dx, rowY(v, D, 1), labels.sent[p.method])}
        {bar(dataBar(v, 1), [{ w: see.written / size, c: COLORS.writer }])}
        {text(dx, rowY(v, D, 2), labels.got)}
        {bar(dataBar(v, 2), [
          { w: (see.read - see.stale) / size, c: COLORS.fresh },
          { w: see.stale / size, c: COLORS.stale },
        ])}
        {([
          [COLORS.fresh, labels.fresh],
          [COLORS.stale, labels.stale],
        ] as const).map(([c, s], i) => {
          const x = legendX + i * (v.label - 10);
          const y = rowY(v, D, 3);
          return (
            <g key={s}>
              <rect x={x} y={y - fs + 3} width={fs - 2} height={fs - 2} rx={2} fill={c.fill} stroke={c.line} />
              {text(x + fs + 2, y, s, { weight: 600 })}
            </g>
          );
        })}
      </g>
      {ring('veri', D)}
    </>
  );

  // Sonuç: kopya ve bekleme sayısı, aktarım bitince ne olduğu.
  const R = v.result;
  const tr = transfer(p);
  const endText = fill(labels.end[resultKey(p)] ?? '', { r: tr.reads, n: kib(tr.fresh), o: kib(tr.stale) });
  const status = st.show === 'hazir' ? labels.start : see.done ? endText : labels.running;
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, rowY(v, R, 0), `${fill(labels.copies, { c: see.done || st.show === 'hazir' ? kib(Math.round(see.copies)) : kibRunning(see.copies) })}; ${fill(labels.blocks, { b: see.blocks })}`)}
      {text(R[0] + v.pad, rowY(v, R, 1), status, { color: see.done ? (tr.stale > 0 ? COLORS.stale.line : COLORS.fresh.line) : MUTED })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {card('yazici', v.writer, fill(labels.writer, { p: WRITER }), see.writer, fill(calls.writer, { s: kib(size) }), COLORS.writer)}
        {kernel}
        {card('okuyucu', v.reader, fill(labels.reader, { p: READER }), see.reader, calls.reader, COLORS.reader)}
        {data}
        {result}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show === 'hazir' ? 'hazir' : p.method]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
