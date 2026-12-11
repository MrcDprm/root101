import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CHECKS,
  frameAt,
  NUMBER,
  OPEN_FDS,
  outcome,
  REGISTERS,
  rowY,
  SOURCE,
  SYSCALL_OF,
  SYSCALLS,
  UID,
  visible,
  type Box,
  type CagriLayout,
  type CheckId,
  type Show,
  type Stage,
} from '@/lib/cagri.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
// Kullanıcı tarafı mavi, çekirdek tarafı koyu mor; çekirdek ve kullanıcı kipi konusundakiyle aynı.
const USER = '#3a6ea5';
const KERNEL = '#5b3a8c';
const USER_FILL = '#e6eef7';
const KERNEL_FILL = '#ece6f4';
const LIT = '#fff4d6';

type Labels = {
  readonly userCol: string;
  readonly kernelCol: string;
  readonly program: string;
  readonly ret: string;
  readonly errno: string;
  readonly regs: string;
  readonly fds: string;
  readonly fdNames: Readonly<Record<0 | 1 | 2 | 3, string>>;
  readonly missing: string;
  readonly table: string;
  readonly fn: string;
  readonly checks: Readonly<Record<CheckId, { readonly ok: string; readonly bad: string }>>;
  readonly none: string;
  readonly result: string;
  readonly resultErr: string;
  readonly syscall: string;
  readonly sysret: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: program, yazmaçlar, tanıtıcılar, sistem çağrısı tablosu ve çekirdek işlevi.
export const CAGRI_PARTS = ['program', 'yazmaclar', 'tanitici', 'tablo', 'islev'] as const;

// Solda kullanıcı alanı: program, yazmaçlar ve sürecin açık tanıtıcıları. Sağda çekirdek: sistem çağrısı tablosu ve
// çalışan çekirdek işlevi. İşlemcinin o an hangi kipte olduğunu sütun başlığındaki nokta gösterir; syscall ve sysret
// birer etiket olarak bir sütundan ötekine geçer.
export default function CagriSahnesi({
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
  layout: CagriLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const sc = SYSCALL_OF[p.call];
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const box = (id: string, b: Box) => pick(id, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke="#d8d5ce" />);
  const text = (b: Box, k: number, children: ReactNode, opts: { color?: string; weight?: number; mono?: boolean; size?: number } = {}) => (
    <text x={b[0] + v.pad} y={rowY(v, b, k)} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI}>
      {children}
    </text>
  );
  const heading = (b: Box, t: string) => text(b, 0, t, { size: fs, weight: 800 });
  // Bir satırın arkasındaki vurgu kutusu.
  const band = (b: Box, k: number, color: string, stroke?: string) => (
    <rect x={b[0] + v.pad - 4} y={rowY(v, b, k) - fs} width={b[1] - b[0] - 2 * v.pad + 8} height={fs + 6} rx={4} fill={color} stroke={stroke ?? 'none'} />
  );

  // Sütunlar ve başlıkları. İşlemcinin bulunduğu sütunun başlığında nokta vardır.
  const inKernel = see.kernel;
  const column = (b: Box, label: string, color: string, bg: string, active: boolean) => (
    <g pointerEvents="none" fontFamily={UI}>
      <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill={bg} stroke={active ? color : 'none'} strokeWidth={1.6} />
      {active && <circle cx={b[0] + 10} cy={v.headerY - fs * 0.33} r={narrow ? 3.5 : 4.5} fill={color} />}
      <text x={b[0] + 18} y={v.headerY} fontSize={fs - 2} fontWeight={800} fill={active ? color : MUTED}>
        {label}
      </text>
    </g>
  );

  // Program: çağrı satırı, dönen değer ve errno.
  const P = v.program;
  const program = (
    <>
      {box('program', P)}
      <g pointerEvents="none">
        {heading(P, fill(labels.program, { u: UID[p.user] }))}
        {see.callLit && band(P, 1, LIT)}
        {text(P, 1, SOURCE[p.call], { mono: true })}
        {see.returned && text(P, 2, fill(labels.ret, { r: o.ret }), { color: o.errno ? BAD : GOOD, weight: 800 })}
        {see.returned && o.errno && text(P, 3, fill(labels.errno, { e: o.errno }), { color: BAD, weight: 800, mono: true })}
      </g>
      {ring('program', P)}
    </>
  );

  // Yazmaçlar: rax'ta önce çağrının numarası, dönüşte sonuç.
  const R = v.regs;
  const regs = REGISTERS[p.call];
  const registers = (
    <>
      {box('yazmaclar', R)}
      <g pointerEvents="none">
        {heading(R, labels.regs)}
        {see.raxResult && band(R, 1, o.errno ? '#f6e1de' : '#e3f0e7')}
        {regs.slice(0, see.regs).map(([name, value], i) => (
          <g key={name}>{text(R, i + 1, `${name.padEnd(4)}${i === 0 && see.raxResult ? o.rax : value}`, { mono: true, color: i === 0 ? (see.raxResult ? (o.errno ? BAD : GOOD) : KERNEL) : INK })}</g>
        ))}
      </g>
      {ring('yazmaclar', R)}
    </>
  );

  // Açık tanıtıcılar: 0, 1 ve 2; açılan dosya 3'ü alır. Kapalı tanıtıcıya yazınca 9 kesik çizgiyle görünür.
  const F = v.fds;
  const fdCheck = see.checks >= 1 && CHECKS[sc][0] === 'fd';
  const chips: { n: number; name: string; state: 'acik' | 'kullanilan' | 'yeni' | 'yok' }[] = OPEN_FDS.map((n) => ({
    n,
    name: labels.fdNames[n],
    state: fdCheck && p.call === 'write' && n === 1 ? 'kullanilan' : 'acik',
  }));
  if (o.newFd !== null && see.result) chips.push({ n: o.newFd, name: labels.fdNames[3], state: 'yeni' });
  if (p.call === 'kotu' && fdCheck) chips.push({ n: 9, name: labels.missing, state: 'yok' });
  const gap = narrow ? 5 : 8;
  const chipW = (F[1] - F[0] - 2 * v.pad - 3 * gap) / 4;
  const chipH = narrow ? 26 : 34;
  const chipY = rowY(v, F, 0) + (narrow ? 6 : 8);
  const fds = (
    <>
      {box('tanitici', F)}
      <g pointerEvents="none" fontFamily={UI}>
        {heading(F, labels.fds)}
        {chips.map((c, i) => {
          const x0 = F[0] + v.pad + i * (chipW + gap);
          const color = c.state === 'yok' ? BAD : c.state === 'acik' ? MUTED : GOOD;
          return (
            <g key={c.n} data-fd={c.n}>
              <rect
                x={x0}
                y={chipY}
                width={chipW}
                height={chipH}
                rx={6}
                fill={c.state === 'acik' ? '#fff' : c.state === 'yok' ? '#f6e1de' : '#e3f0e7'}
                stroke={color}
                strokeDasharray={c.state === 'yok' ? '4 3' : undefined}
                strokeWidth={c.state === 'acik' ? 1 : 1.6}
              />
              <text x={x0 + chipW / 2} y={chipY + fs + (narrow ? 0 : 2)} textAnchor="middle" fontSize={fs} fontWeight={800} fill={c.state === 'acik' ? INK : color} fontFamily={MONO}>
                {c.n}
              </text>
              <text x={x0 + chipW / 2} y={chipY + chipH - (narrow ? 4 : 6)} textAnchor="middle" fontSize={fs - 3} fontWeight={700} fill={color}>
                {c.name}
              </text>
            </g>
          );
        })}
      </g>
      {ring('tanitici', F)}
    </>
  );

  // Sistem çağrısı tablosu: numara ve işlev. Çağrının satırı yanar.
  const T = v.table;
  const table = (
    <>
      {box('tablo', T)}
      <g pointerEvents="none">
        {heading(T, labels.table)}
        {SYSCALLS.map((name, i) => {
          const lit = see.row && name === sc;
          return (
            <g key={name}>
              {lit && band(T, i + 1, KERNEL_FILL, KERNEL)}
              {text(T, i + 1, `${String(NUMBER[name]).padEnd(4)}sys_${name}`, { mono: true, color: lit ? KERNEL : MUTED })}
            </g>
          );
        })}
      </g>
      {ring('tablo', T)}
    </>
  );

  // Çekirdek işlevi: adı, denetimler birer birer, en son rax'a konan değer.
  const N = v.fn;
  const checks = o.checks.slice(0, see.checks);
  const resultRow = 2 + Math.max(1, o.checks.length);
  const fn = (
    <>
      {box('islev', N)}
      <g pointerEvents="none">
        {heading(N, labels.fn)}
        {see.fn && text(N, 1, `sys_${sc}()`, { mono: true, color: KERNEL, weight: 800 })}
        {checks.map((c, i) => (
          <g key={c.id}>{text(N, i + 2, labels.checks[c.id][c.ok ? 'ok' : 'bad'], { color: c.ok ? GOOD : BAD })}</g>
        ))}
        {see.result && o.checks.length === 0 && text(N, 2, labels.none, { color: MUTED })}
        {see.result && text(N, resultRow, o.errno ? fill(labels.resultErr, { r: o.rax, e: o.errno }) : fill(labels.result, { r: o.rax }), { mono: true, weight: 800, color: o.errno ? BAD : GOOD })}
      </g>
      {ring('islev', N)}
    </>
  );

  // syscall ve sysret: bir sütundan ötekine giden etiket.
  const token = (t: number, from: readonly [number, number], to: readonly [number, number], label: string, color: string) => {
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t;
    const w = label.length * (fs - 1) * 0.6 + 16;
    return (
      <g pointerEvents="none" opacity={Math.min(1, t * 6, (1 - t) * 6 + 0.4)}>
        <rect x={x - w / 2} y={y - fs * 0.9} width={w} height={fs * 1.8} rx={fs * 0.9} fill="#fff" stroke={color} strokeWidth={1.8} />
        <text x={x} y={y + fs * 0.35} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={color} fontFamily={MONO}>
          {label}
        </text>
      </g>
    );
  };
  const mid = (b: Box) => [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2] as const;
  const tokens = (
    <>
      {see.go !== null && token(see.go, mid(R), mid(T), labels.syscall, KERNEL)}
      {see.back !== null && token(see.back, mid(N), mid(P), labels.sysret, USER)}
    </>
  );

  const foot = (
    <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[st.show]}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {column(v.userCol, labels.userCol, USER, USER_FILL, !inKernel)}
        {column(v.kernelCol, labels.kernelCol, KERNEL, KERNEL_FILL, inKernel)}
        {program}
        {registers}
        {fds}
        {table}
        {fn}
        {tokens}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
