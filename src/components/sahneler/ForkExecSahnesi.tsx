import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CHILD,
  AT,
  EXIT_CODE,
  frameAt,
  PAGES,
  pageBox,
  pagePart,
  pageProgram,
  PARENT,
  rowY,
  visible,
  type Box,
  type Exec,
  type ForkLayout,
  type Owner,
  type ProcState,
  type Show,
  type Stage,
} from '@/lib/forkexec.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
// Ebeveyn mavi, çocuk mor, ortak sayfalar sarı.
export const OWNER_COLOR: Readonly<Record<Owner, { line: string; fill: string }>> = {
  ebeveyn: { line: '#2f6f8f', fill: '#dbe9f0' },
  cocuk: { line: '#7a4f9e', fill: '#ebe2f3' },
  ortak: { line: '#a86a12', fill: '#f6e3bd' },
};
const STATE_COLOR: Readonly<Record<ProcState, string>> = { calisiyor: GOOD, bekliyor: '#6b5bb3', zombi: BAD, yok: MUTED };

type Labels = {
  readonly parent: string;
  readonly child: string;
  readonly ids: string;
  readonly command: string;
  readonly forkRet: string;
  readonly waitRet: string;
  readonly states: Readonly<Record<ProcState, string>>;
  readonly state: string;
  readonly none: string;
  readonly removed: string;
  readonly memory: string;
  readonly owners: Readonly<Record<Owner, string>>;
  readonly programs: Readonly<Record<'bash' | 'kopya' | 'ls', string>>;
  readonly parts: Readonly<Record<'kod' | 'veri' | 'yigin', string>>;
  readonly result: string;
  readonly start: string;
  readonly running: string;
  readonly exited: Readonly<Record<Exec, string>>;
  readonly reaped: string;
  readonly zombie: string;
  readonly execd: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: ebeveyn, çocuk, fiziksel bellek ve sonuç.
export const FORK_PARTS = ['ebeveyn', 'cocuk', 'bellek', 'sonuc'] as const;
export const LEGEND: readonly Owner[] = ['ebeveyn', 'cocuk', 'ortak'];
export const legendWidth = (labels: { readonly owners: Readonly<Record<Owner, string>> }, fs: number) => LEGEND.reduce((a, o) => a + (fs - 2) + 4 + labels.owners[o].length * (fs - 2) * 0.6 + 10, 0) - 10;

// Üstte ebeveyn ve çocuk süreçlerin kaydı; ortada fiziksel bellekteki sayfalar, sahiplerinin rengiyle. fork'tan sonra
// sayfalar ortak ve salt okunurdur; exec çocuğa yeni sayfalar verir, yazma yalnız yazılan sayfayı kopyalar. Altta
// çocuğun çıkışı ve kaydının silinip silinmediği.
export default function ForkExecSahnesi({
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
  layout: ForkLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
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
  const text = (x: number, y: number, s: string, opts: { color?: string; weight?: number; size?: number; mono?: boolean } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI}>
      {s}
    </text>
  );

  // Süreç kartı: başlık bandı, kimlik, dönüş değeri ve durum. Çocuk yokken ya da silinince kart kesik çizgilidir.
  const card = (pid: string, b: Box, color: { line: string; fill: string }, lines: readonly [string, string, string] | null, state: ProcState, empty: string) => {
    const x = b[0] + v.pad;
    return (
      <>
        {pick(
          pid,
          <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill={lines ? '#fff' : 'transparent'} stroke={lines ? color.line : '#b9b5ad'} strokeWidth={1.3} strokeDasharray={lines ? undefined : '5 4'} />,
        )}
        <g pointerEvents="none">
          {lines ? (
            <>
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={v.pad + fs + 6} rx={10} fill={color.fill} />
              {text(x, rowY(v, b, 0), lines[0], { size: fs, weight: 800, color: color.line })}
              {text(x, rowY(v, b, 1), lines[1], { mono: true })}
              {text(x, rowY(v, b, 2), lines[2], { mono: true })}
              {text(x, rowY(v, b, 3), fill(labels.state, { s: labels.states[state] }), { color: STATE_COLOR[state], weight: 800 })}
            </>
          ) : (
            text(x, rowY(v, b, 0), empty, { size: fs, weight: 800, color: MUTED })
          )}
        </g>
        {ring(pid, b)}
      </>
    );
  };
  const parentLines = [
    `${labels.parent}: ${PARENT.program}`,
    fill(labels.ids, { p: PARENT.pid, pp: PARENT.ppid }),
    see.waitResult !== null ? fill(labels.waitRet, { r: see.waitResult, e: EXIT_CODE }) : see.forked ? fill(labels.forkRet, { r: CHILD.pid }) : labels.command,
  ] as const;
  const childLines = see.child === 'yok' ? null : ([`${labels.child}: ${see.childProgram}`, fill(labels.ids, { p: CHILD.pid, pp: CHILD.ppid }), see.childProgram === 'ls' ? labels.execd : fill(labels.forkRet, { r: 0 })] as const);

  // Fiziksel bellek: başlık ve renk açıklaması, sonra sabit yerlerde sayfalar.
  const M = v.memory;
  const mx = M[0] + v.pad;
  let lx = M[1] - v.pad - legendWidth(labels, fs);
  const legend = LEGEND.map((o) => {
    const x = lx;
    lx += fs - 2 + 4 + labels.owners[o].length * (fs - 2) * 0.6 + 10;
    return (
      <g key={o}>
        <rect x={x} y={rowY(v, M, 0) - (fs - 2)} width={fs - 2} height={fs - 2} rx={2} fill={OWNER_COLOR[o].fill} stroke={OWNER_COLOR[o].line} />
        {text(x + fs - 2 + 4, rowY(v, M, 0), labels.owners[o], { size: fs - 2 })}
      </g>
    );
  });
  const pages = PAGES.map((pg, k) => {
    const owner = see.owners[pg];
    if (!owner) return null;
    const b = pageBox(v, k);
    const c = OWNER_COLOR[owner];
    const mid = (b[0] + b[1]) / 2;
    const h = b[3] - b[2];
    return (
      <g key={pg}>
        <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={h} rx={6} fill={c.fill} stroke={c.line} strokeWidth={1.2} strokeDasharray={owner === 'ortak' ? '5 3' : undefined} />
        <text x={mid} y={b[2] + h * 0.42} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={c.line} fontFamily={MONO}>
          {labels.programs[pageProgram(pg)]}
        </text>
        <text x={mid} y={b[2] + h * 0.42 + fs + 2} textAnchor="middle" fontSize={fs - 1} fontWeight={700} fill={INK} fontFamily={UI}>
          {labels.parts[pagePart(pg)]}
        </text>
      </g>
    );
  });
  const memory = (
    <>
      {pick('bellek', <rect x={M[0]} y={M[2]} width={M[1] - M[0]} height={M[3] - M[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none">
        {text(mx, rowY(v, M, 0), labels.memory, { size: fs, weight: 800 })}
        {legend}
        {pages}
      </g>
      {ring('bellek', M)}
    </>
  );

  // Sonuç: çocuğun çıkışı, sonra kaydının silinmesi ya da zombi kalması.
  const R = v.result;
  const rx = R[0] + v.pad;
  const end = st.show === 'olay' && see.pos >= AT.reap;
  const first = !see.forked ? labels.start : see.exited ? fill(labels.exited[st.p.exec], { e: EXIT_CODE }) : labels.running;
  const second = end ? fill(see.reaped ? labels.reaped : labels.zombie, { c: CHILD.pid }) : null;
  const result = (
    <>
      {pick('sonuc', <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none">
        {text(rx, rowY(v, R, 0), first, { color: see.exited ? INK : MUTED })}
        {second && text(rx, rowY(v, R, 1), second, { color: see.reaped ? GOOD : BAD, weight: 800 })}
      </g>
      {ring('sonuc', R)}
    </>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {card('ebeveyn', v.parent, OWNER_COLOR.ebeveyn, parentLines, see.parent, '')}
        {card('cocuk', v.child, OWNER_COLOR.cocuk, childLines, see.child, see.reaped ? labels.removed : labels.none)}
        {memory}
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
