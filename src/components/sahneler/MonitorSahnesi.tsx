import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CONSUMERS,
  frameAt,
  LOG_LINES,
  outcomeOf,
  rowY,
  visible,
  type Act,
  type Actor,
  type Box,
  type Check,
  type ConsumerState,
  type MonitorLayout,
  type Notify,
  type Outcome,
  type Show,
  type Stage,
} from '@/lib/monitor.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const RED = '#b3402a';
const GREEN = '#2d7a4b';
// Üretici dördüncü iş parçacığının rengini taşır; tüketiciler ilk üç rengi.
const PRODUCER = 3;

type Labels = {
  readonly consumer: string;
  readonly producer: string;
  readonly short: string;
  readonly producerName: string;
  readonly code: {
    readonly lock: string;
    readonly check: Readonly<Record<Check, string>>;
    readonly wait: string;
    readonly take: string;
    readonly unlock: string;
    readonly put: string;
    readonly notify: Readonly<Record<Notify, string>>;
  };
  readonly owner: string;
  readonly free: string;
  readonly jobs: string;
  readonly noJobs: string;
  readonly cond: string;
  readonly condEmpty: string;
  readonly entry: string;
  readonly entryEmpty: string;
  readonly events: Readonly<Record<Act, string>>;
  readonly start: string;
  readonly running: string;
  readonly end: Readonly<Record<Outcome, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: tüketici kodu, üretici kodu, monitörün durumu ve olay günlüğü.
export const MONITOR_PARTS = ['tuketici', 'uretici', 'monitor', 'gunluk'] as const;

// Üstte tüketici ve üretici kodu; her tüketicinin bulunduğu satır solda kendi renginde bir yuvarlakla işaretlidir. Dolu
// yuvarlak çalışıyor, boş yuvarlak kilit sırasında, kesik yuvarlak koşulda uyuyor demektir. Ortada monitörün durumu,
// altta son olaylar ve durum satırı.
export default function MonitorSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
  and,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: MonitorLayout;
  labels: Labels;
  and: string;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const s = see.now;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const name = (a: Actor) => (a === 'U' ? labels.producerName : fill(labels.short, { n: a + 1 }));
  const list = (xs: readonly Actor[]) => xs.map(name).join(', ');
  const color = (a: Actor) => SYNC_COLOR[a === 'U' ? PRODUCER : a]!;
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
  const panel = (pid: string, b: Box) => pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke="#d8d5ce" />);
  // Kod satırının arka planı: kilidi tutan iş parçacığının o anda bulunduğu satır kendi renginde boyanır.
  const band = (b: Box, k: number, c: string, key: string) => (
    <rect key={key} x={b[0] + 4} y={rowY(v, b, k) - fs + 1} width={b[1] - b[0] - 8} height={v.lineH - 2} rx={4} fill={c} />
  );

  // Tüketici kodu.
  const C = v.consumer;
  const cx = C[0] + v.pad;
  const codeX = cx + CONSUMERS.length * v.mark + 4;
  const consumerLines = [labels.code.lock, labels.code.check[p.check], labels.code.wait, labels.code.take, labels.code.unlock];
  const marker = (t: number, state: ConsumerState, at: number) => {
    const c = SYNC_COLOR[t]!;
    const x = cx + t * v.mark + v.mark / 2 - 1;
    const y = rowY(v, C, at + 1) - fs / 3;
    const r = v.mark / 2 - 1.5;
    const bad = state === 'hata';
    const solid = state === 'calisiyor' || bad;
    return (
      <g key={t}>
        {/* Hata işareti, turuncu iş parçacığıyla karışmasın diye koyu çerçeveli kırmızı bir ünlemdir. */}
        <circle cx={x} cy={y} r={r} fill={bad ? RED : solid ? c.line : '#fff'} stroke={bad ? INK : c.line} strokeWidth={bad ? 2.2 : 1.4} strokeDasharray={state === 'uyuyor' ? '2 2' : undefined} />
        {text(x, y + (fs - 4) / 3, bad ? '!' : `${t + 1}`, { anchor: 'middle', size: fs - 4, weight: 800, color: solid ? '#fff' : c.line })}
      </g>
    );
  };
  const markers = CONSUMERS.flatMap((t) => {
    const at = s.line[t];
    const state = s.consumers[t]!;
    return at === null || at === undefined || state === 'yok' || state === 'bitti' ? [] : [marker(t, state, at)];
  });
  const ownerLine = typeof s.owner === 'number' ? s.line[s.owner] : null;
  const consumer = (
    <>
      {panel('tuketici', C)}
      <g pointerEvents="none">
        {typeof s.owner === 'number' && ownerLine !== null && ownerLine !== undefined && band(C, ownerLine + 1, color(s.owner).fill, 'b')}
        {text(cx, rowY(v, C, 0), labels.consumer, { size: fs, weight: 800 })}
        {consumerLines.map((l, i) => (
          <g key={i}>{text(codeX, rowY(v, C, i + 1), l, { mono: true, weight: 600, color: i === 1 && see.done && !see.run.ok ? RED : INK })}</g>
        ))}
        {markers}
      </g>
      {ring('tuketici', C)}
    </>
  );

  // Üretici kodu.
  const U = v.producer;
  const ux = U[0] + v.pad;
  const producerLines = [labels.code.lock, labels.code.put, labels.code.notify[p.notify], labels.code.unlock];
  const pc = SYNC_COLOR[PRODUCER]!;
  const producer = (
    <>
      {panel('uretici', U)}
      <g pointerEvents="none">
        {s.owner === 'U' && s.producerLine !== null && band(U, s.producerLine + 1, pc.fill, 'b')}
        {text(ux, rowY(v, U, 0), labels.producer, { size: fs, weight: 800, color: pc.line })}
        {producerLines.map((l, i) => (
          <g key={i}>{text(ux + v.mark, rowY(v, U, i + 1), l, { mono: true, weight: 600 })}</g>
        ))}
      </g>
      {ring('uretici', U)}
    </>
  );

  // Monitörün durumu: iki sütunda kilit, iş kuyruğu, koşulun bekleme listesi ve kilit sırası.
  const M = v.monitor;
  const mx = M[0] + v.pad;
  const half = (M[1] - M[0]) / 2;
  const cells: [string, boolean][] = [
    [s.owner === null ? labels.free : fill(labels.owner, { a: name(s.owner) }), s.owner !== null],
    [s.jobs > 0 ? fill(labels.jobs, { j: s.jobs }) : labels.noJobs, s.jobs > 0],
    [s.waiting.length > 0 ? fill(labels.cond, { l: list(s.waiting) }) : labels.condEmpty, s.waiting.length > 0],
    [s.entry.length > 0 ? fill(labels.entry, { l: list(s.entry) }) : labels.entryEmpty, s.entry.length > 0],
  ];
  const monitor = (
    <>
      {panel('monitor', M)}
      <g pointerEvents="none">
        {cells.map(([t, on], i) => (
          <g key={i}>{text(mx + (i % 2) * half, rowY(v, M, Math.floor(i / 2)), t, { color: on ? INK : MUTED, weight: on ? 800 : 600 })}</g>
        ))}
      </g>
      {ring('monitor', M)}
    </>
  );

  // Olay günlüğü: son dört olay, en yenisi koyu; altta durum satırı.
  const L = v.log;
  const lx = L[0] + v.pad;
  const r = see.run;
  const first = Math.max(0, see.k - LOG_LINES);
  const shown = r.events.slice(first, see.k);
  const sentence = (i: number) => {
    const e = r.events[i]!;
    return fill(labels.events[e.act], { a: name(e.who), w: e.woken.map(name).join(` ${and} `) });
  };
  const outcome = outcomeOf(r);
  const status =
    st.show === 'hazir'
      ? labels.start
      : see.done
        ? fill(labels.end[outcome], { t: name(r.taker ?? 0), w: r.wasted, e: name(r.failed ?? 0) })
        : fill(labels.running, { k: see.k, n: r.events.length });
  const log = (
    <>
      {panel('gunluk', L)}
      <g pointerEvents="none">
        {shown.map((e, j) => {
          const i = first + j;
          const newest = i === see.k - 1;
          return (
            <g key={i}>
              {text(lx, rowY(v, L, j), sentence(i), { color: e.act === 'hata' ? RED : newest ? color(e.who).line : MUTED, weight: newest ? 800 : 600 })}
            </g>
          );
        })}
        {text(lx, rowY(v, L, LOG_LINES), status, { color: see.done ? (outcome === 'hata' ? RED : GREEN) : MUTED, weight: 800 })}
      </g>
      {ring('gunluk', L)}
    </>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {consumer}
        {producer}
        {monitor}
        {log}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
