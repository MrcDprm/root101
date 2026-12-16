import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cellX,
  frameAt,
  MAX_TICKS,
  ms,
  PID,
  rowY,
  sharedBox,
  STRIPES,
  stripeBar,
  threadBox,
  visible,
  type Box,
  type ParcacikLayout,
  type Show,
  type Stage,
} from '@/lib/parcacik.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#a8a49b';
// Her iş parçacığının rengi; şeritler ve çekirdek hücreleri de bu renkle boyanır.
export const THREAD_COLOR = [
  { line: '#2f6f8f', fill: '#dbe9f0' },
  { line: '#c2571a', fill: '#fbeadf' },
  { line: '#7a4f9e', fill: '#ebe2f3' },
  { line: '#2d7a4b', fill: '#dcefe2' },
] as const;

type Labels = {
  readonly process: string;
  readonly shared: string;
  readonly sharedList: string;
  readonly stack: string;
  readonly regs: string;
  readonly image: string;
  readonly stripe: string;
  readonly cores: string;
  readonly summary: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: sürecin ortak bölümü, iş parçacıkları, resim ve çekirdekler.
export const PARCACIK_PARTS = ['ortak', 'parcaciklar', 'resim', 'cekirdekler'] as const;
// İş parçacığı kutusunda satırların yüksekliğe göre yeri.
export const THREAD_ROWS = [0.3, 0.6, 0.86] as const;

// Solda süreç: üstte iş parçacıklarının paylaştığı bölüm, altta her iş parçacığının kendi yığını ve yazmaçları. Sağda
// resmin dört şeridi işlendikçe dolar. Altta her çekirdek bir satırdır; hücre o 10 ms'de çalışan iş parçacığının rengidir.
export default function ParcacikSahnesi({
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
  layout: ParcacikLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const t = st.p.threads;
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

  // Süreç kutusu, ortak bölüm ve iş parçacıkları.
  const P = v.process;
  const S = sharedBox(v);
  const first = threadBox(v, 0);
  const last = threadBox(v, 3);
  const area: Box = [first[0], last[1], first[2], first[3]];
  const running = new Set(see.now.filter((x): x is number => x !== null));
  const threads = Array.from({ length: t }, (_, i) => {
    const b = threadBox(v, i);
    const c = THREAD_COLOR[i]!;
    const h = b[3] - b[2];
    const mid = (b[0] + b[1]) / 2;
    const on = running.has(i);
    return (
      <g key={i}>
        <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={h} rx={8} fill={on ? c.fill : '#fff'} stroke={c.line} strokeWidth={on ? 2.2 : 1.2} />
        {text(mid, b[2] + h * THREAD_ROWS[0], `T${i + 1}`, { color: c.line, weight: 800, size: fs, anchor: 'middle' })}
        {text(mid, b[2] + h * THREAD_ROWS[1], labels.stack, { anchor: 'middle' })}
        {text(mid, b[2] + h * THREAD_ROWS[2], labels.regs, { anchor: 'middle', mono: true, size: fs - 2 })}
      </g>
    );
  });
  const process = (
    <>
      <rect x={P[0]} y={P[2]} width={P[1] - P[0]} height={P[3] - P[2]} rx={10} fill="#fff" stroke="#d8d5ce" pointerEvents="none" />
      {pick('ortak', <rect x={S[0]} y={S[2]} width={S[1] - S[0]} height={S[3] - S[2]} rx={8} fill="#f6f4ef" stroke="#cfcac0" />)}
      {pick('parcaciklar', <rect x={area[0]} y={area[2]} width={area[1] - area[0]} height={area[3] - area[2]} rx={8} fill="transparent" stroke="none" />)}
      <g pointerEvents="none">
        {text(P[0] + v.pad, rowY(v, P, 0), fill(labels.process, { p: PID }), { size: fs, weight: 800 })}
        {text(S[0] + 8, rowY(v, P, 1) + 4, labels.shared, { weight: 800 })}
        {text(S[0] + 8, rowY(v, P, 2) + 2, labels.sharedList)}
        {threads}
      </g>
      {ring('ortak', S)}
      {ring('parcaciklar', area)}
    </>
  );

  // Resim: dört şerit, işlendikçe sahibi iş parçacığının rengiyle dolar.
  const I = v.image;
  const image = (
    <>
      {pick('resim', <rect x={I[0]} y={I[2]} width={I[1] - I[0]} height={I[3] - I[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none">
        {text(I[0] + v.pad, rowY(v, I, 0), labels.image, { size: fs, weight: 800 })}
        {Array.from({ length: STRIPES }, (_, i) => {
          const b = stripeBar(v, i);
          const c = THREAD_COLOR[i % t]!;
          const w = (b[1] - b[0]) * see.stripes[i]!;
          return (
            <g key={i}>
              {text(I[0] + v.pad, rowY(v, I, i + 1), fill(labels.stripe, { n: i + 1 }), { mono: true, weight: 800 })}
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={3} fill="#f6f4ef" stroke="#cfcac0" />
              {w > 0 && <rect x={b[0]} y={b[2]} width={w} height={b[3] - b[2]} rx={3} fill={c.fill} stroke={c.line} />}
            </g>
          );
        })}
      </g>
      {ring('resim', I)}
    </>
  );

  // Çekirdekler: her çekirdek bir satır, her 10 ms bir hücre.
  const C = v.cores;
  const cx = C[0] + v.pad;
  const [g0] = cellX(v, 0);
  const [, g1] = cellX(v, MAX_TICKS - 1);
  const cellH = v.lineH - 6;
  const run = see.run;
  const lanes = Array.from({ length: st.p.cores }, (_, c) => {
    const y = rowY(v, C, c + 1);
    return (
      <g key={c}>
        {text(cx, y, String(c + 1), { mono: true, weight: 800, color: MUTED })}
        <line x1={g0} y1={y + 4} x2={g1} y2={y + 4} stroke="#e4e1da" />
        {st.show === 'calisma' &&
          run.lanes.map((row, k) => {
            const x = row[c];
            if (x === null || x === undefined || k >= see.t) return null;
            const [a, b] = cellX(v, k);
            const w = (b - a) * Math.min(1, see.t - k);
            const col = THREAD_COLOR[x]!;
            return (
              <g key={k}>
                <rect x={a + 0.5} y={y - fs + 1} width={Math.max(0, w - 1)} height={cellH} fill={col.fill} stroke={col.line} strokeWidth={0.8} />
                {w >= b - a - 0.01 && text((a + b) / 2, y, `T${x + 1}`, { size: fs - 3, color: col.line, anchor: 'middle', weight: 800 })}
              </g>
            );
          })}
      </g>
    );
  });
  const axisY = rowY(v, C, 5);
  const axis = Array.from({ length: 5 }, (_, j) => {
    const x = g0 + ((g1 - g0) * j) / 4;
    const value = ms((MAX_TICKS * j) / 4);
    return (
      <g key={j}>{text(x, axisY, j === 4 ? `${value} ms` : String(value), { size: fs - 2, mono: true, color: MUTED, anchor: j === 0 ? 'start' : j === 4 ? 'end' : 'middle' })}</g>
    );
  });
  const cursorX = g0 + ((g1 - g0) * see.t) / MAX_TICKS;
  const cores = (
    <>
      {pick('cekirdekler', <rect x={C[0]} y={C[2]} width={C[1] - C[0]} height={C[3] - C[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none">
        {text(cx, rowY(v, C, 0), labels.cores, { size: fs, weight: 800 })}
        {see.done && text(C[1] - v.pad, rowY(v, C, 0), fill(labels.summary, { s: ms(run.total), h: MAX_TICKS / run.total }), { weight: 800, anchor: 'end' })}
        {lanes}
        <line x1={g0} y1={axisY - fs - 1} x2={g1} y2={axisY - fs - 1} stroke={LINE} />
        {axis}
        {st.show === 'calisma' && !see.done && <line x1={cursorX} y1={rowY(v, C, 1) - fs - 2} x2={cursorX} y2={rowY(v, C, st.p.cores) + 5} stroke={HIGHLIGHT} strokeWidth={1.5} />}
      </g>
      {ring('cekirdekler', C)}
    </>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {process}
        {image}
        {cores}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
