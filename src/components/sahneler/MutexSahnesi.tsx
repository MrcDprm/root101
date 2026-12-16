import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import { cellW, CODE, frameAt, linesOf, rowY, THREADS, visible, type Act, type Box, type Impl, type MutexLayout, type Show, type Stage, type ThreadState } from '@/lib/mutex.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR, WAIT_CELL } from './senkron-renk.ts';
import { SECTION_COLOR } from './YarisSahnesi.tsx';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const RED = '#b3402a';
const GREEN = '#2d7a4b';
// Uyuyan iş parçacığının rengi.
const SLEEP = '#5b5f9e';
const STATE_COLOR: Record<ThreadState, string> = { hazir: MUTED, calisiyor: GREEN, donuyor: RED, uyuyor: SLEEP, bitti: MUTED };
// Dönme ve uyuma adımlarının hücre rengi.
const ACT_BACK: Partial<Record<Act, string>> = { don: WAIT_CELL.fill, uyu: '#e3e4f3', uyan: '#e3e4f3' };
const ACT_LINE: Partial<Record<Act, string>> = { don: WAIT_CELL.line, uyu: SLEEP, uyan: SLEEP };

type Labels = {
  readonly thread: string;
  readonly short: string;
  readonly states: Readonly<Record<ThreadState, string>>;
  readonly code: { readonly [K in Impl]: Readonly<Record<string, string>> };
  readonly ops: Readonly<Record<Act, string>>;
  readonly titles: Readonly<Record<Impl, string>>;
  readonly value: Readonly<Record<Impl, string>>;
  readonly inside: string;
  readonly both: string;
  readonly free: string;
  readonly sleeper: string;
  readonly noSleeper: string;
  readonly start: string;
  readonly running: string;
  readonly end: { readonly tamam: string; readonly bozuk: string };
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: iki iş parçacığı, kilit ve adım çizelgesi.
export const MUTEX_PARTS = ['ip1', 'ip2', 'kilit', 'cizelge'] as const;

// Solda ve sağda iki iş parçacığı ve kilidi alma kodları; ortada kilidin değeri, içerideki ve uyuyan iş parçacığı. Altta
// her adımda kimin ne yaptığını gösteren çizelge: dönme kırmızı, uyuma mor.
export default function MutexSahnesi({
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
  layout: MutexLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const s = see.now;
  const code = CODE[p.impl];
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
  const isCode = (key: string) => key !== 'kritik' && key !== 'kontrol' && key !== 'uyu' && key !== 'uyandir';

  // İş parçacıkları: başlık, durum ve kod satırları; son adımda çalışan satırlar vurgulanır.
  const threads = THREADS.map((t) => {
    const b = v.threads[t];
    const c = SYNC_COLOR[t]!;
    const pid = MUTEX_PARTS[t];
    const x = b[0] + v.pad;
    const act = lastActs[t];
    const lit = act ? linesOf(p.impl, act) : [];
    const back = act ? (ACT_BACK[act] ?? c.fill) : c.fill;
    const inside = s.inside.includes(t);
    return (
      <g key={t}>
        {panel(pid, b, inside ? (s.inside.length > 1 ? RED : SECTION_COLOR.line) : '#d8d5ce')}
        <g pointerEvents="none">
          {text(x, rowY(v, b, 0), fill(labels.thread, { n: t + 1 }), { size: fs, weight: 800, color: c.line })}
          {text(x, rowY(v, b, 1), labels.states[s.state[t]], { color: STATE_COLOR[s.state[t]], weight: 800 })}
          {code.map((key, i) => {
            const y = rowY(v, b, 2 + i);
            const on = lit.includes(i);
            return (
              <g key={key}>
                {on && <rect x={x - 4} y={y - fs + 1} width={b[1] - b[0] - 2 * v.pad + 8} height={fs + 4} rx={3} fill={back} />}
                {text(x, y, labels.code[p.impl][key] ?? key, { mono: isCode(key), size: fs - 2, weight: on ? 800 : 600, color: key === 'kritik' ? SECTION_COLOR.line : INK })}
              </g>
            );
          })}
        </g>
        {ring(pid, b)}
      </g>
    );
  });

  // Kilit: değeri, içerideki iş parçacığı ve mutexte uyuyan.
  const L = v.lock;
  const lx = (L[0] + L[1]) / 2;
  const two = s.inside.length > 1;
  const insideText = two ? labels.both : s.inside.length === 1 ? fill(labels.inside, { n: s.inside[0]! + 1 }) : labels.free;
  const lock = (
    <>
      {panel('kilit', L, s.lock === 1 ? SECTION_COLOR.line : '#d8d5ce')}
      <g pointerEvents="none">
        {text(lx, rowY(v, L, 0), labels.titles[p.impl], { anchor: 'middle', color: MUTED })}
        {text(lx, rowY(v, L, 1), fill(labels.value[p.impl], { v: s.lock }), { anchor: 'middle', mono: true, weight: 800, size: fs, color: s.lock === 1 ? SECTION_COLOR.line : INK })}
        {text(lx, rowY(v, L, 2), insideText, { anchor: 'middle', size: fs - 2, weight: 800, color: two ? RED : s.inside.length === 1 ? SYNC_COLOR[s.inside[0]!]!.line : MUTED })}
        {p.impl === 'mutex' &&
          text(lx, rowY(v, L, 3), s.sleeping.length > 0 ? fill(labels.sleeper, { n: s.sleeping[0]! + 1 }) : labels.noSleeper, {
            anchor: 'middle',
            size: fs - 2,
            color: s.sleeping.length > 0 ? SLEEP : MUTED,
          })}
      </g>
      {ring('kilit', L)}
    </>
  );

  // Adım çizelgesi: her sütun bir adım, her satır bir iş parçacığı.
  const C = v.chart;
  const cw = cellW(v);
  const gx = C[0] + v.pad + v.label;
  const rh = (C[3] - C[2] - 2 * v.pad) / 2;
  const cells = see.run.ticks.flatMap((tick, i) =>
    THREADS.flatMap((t) => {
      const a = tick.acts[t];
      const x = gx + i * cw;
      const y = C[2] + v.pad + t * rh;
      const c = SYNC_COLOR[t]!;
      if (i >= see.k) return [<rect key={`${i}-${t}`} x={x + 1.5} y={y + 2} width={cw - 3} height={rh - 4} rx={4} fill="none" stroke="#e4e1da" strokeDasharray="3 3" />];
      if (a === null) return [];
      const line = ACT_LINE[a] ?? c.line;
      return [
        <g key={`${i}-${t}`}>
          <rect x={x + 1.5} y={y + 2} width={cw - 3} height={rh - 4} rx={4} fill={ACT_BACK[a] ?? c.fill} stroke={a === 'don' ? line : i === see.last ? line : 'none'} strokeWidth={i === see.last ? 1.6 : 1} strokeDasharray={a === 'don' ? WAIT_CELL.dash : undefined} />
          {text(x + cw / 2, y + rh / 2 + (fs - 3) / 3, labels.ops[a], { anchor: 'middle', size: fs - 3, weight: 800, color: line, mono: true })}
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
  const bad = see.run.maxInside > 1;
  const status =
    st.show === 'hazir'
      ? labels.start
      : see.done
        ? fill(bad ? labels.end.bozuk : labels.end.tamam, { n: see.run.finish, s: see.run.spins })
        : fill(labels.running, { k: see.k, n: see.run.ticks.length });
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, rowY(v, R, 0), status, { color: see.done ? (bad ? RED : GREEN) : MUTED, weight: 800 })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {threads}
        {lock}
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
