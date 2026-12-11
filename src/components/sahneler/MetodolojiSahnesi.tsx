import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  FINDINGS,
  frameAt,
  outcome,
  PHASES,
  phaseY,
  rowY,
  testY,
  visible,
  WSTG,
  type Box,
  type Finding,
  type MetodolojiLayout,
  type Phase,
  type PhaseState,
  type Reason,
  type Severity,
  type Stage,
  type Status,
} from '@/lib/metodoloji.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const RUN = '#c2571a';
const DONE = '#2d6a8f';
const MISS = '#b23a2b';
const SEVERITY_COLORS: Readonly<Record<Severity, string>> = { dusuk: '#5d7a3a', orta: '#a1661c', yuksek: '#b4441f', kritik: '#8e1f2c' };

type Labels = {
  readonly ptes: string;
  readonly phases: Readonly<Record<Phase, string>>;
  readonly wstg: string;
  readonly free: string;
  readonly findings: Readonly<Record<Finding, string>>;
  readonly statuses: Readonly<Record<Status, string>>;
  readonly reasons: Readonly<Record<Reason, string>>;
  readonly severities: Readonly<Record<Severity, string>>;
  readonly report: string;
  readonly summary: string;
  readonly none: string;
  readonly noReport: string;
  readonly noTest: string;
  readonly empty: string;
  readonly foot: Readonly<Record<'bos' | 'test', string>>;
};

// Sahnede seçilebilen parçalar: PTES aşamaları, WSTG testleri ve rapor.
export const METODOLOJI_PARTS = ['ptes', 'wstg', 'rapor'] as const;

// Solda PTES'in yedi aşaması, sağda beş WSTG testi ve bulguları, altta müşteriye giden rapor. Aşamalar sırayla yanar;
// atlanan aşama kesik çizilir ve onun işi olan bulgular kaçtı diye yazılır.
export default function MetodolojiSahnesi({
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
  layout: MetodolojiLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const on = st.show === 'test';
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
  const frame = (id: string, b: Box) => pick(id, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={LINE} />);

  // PTES: numaralı daire ve aşamanın adı. Biten aşama dolu, süren turuncu, atlanan kesik çizgili ve üstü çizili.
  const P = v.phases;
  const px = P[0] + v.pad;
  const r = fs * 0.62;
  const circle = (s: PhaseState) =>
    s === 'bitti' ? { fill: DONE, stroke: DONE, text: '#fff' } : s === 'suruyor' ? { fill: RUN, stroke: RUN, text: '#fff' } : { fill: '#fff', stroke: s === 'atlandi' ? MISS : '#a8a49b', text: s === 'atlandi' ? MISS : MUTED };
  const phases = (
    <>
      {frame('ptes', P)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={px} y={rowY(v, P, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.ptes}
        </text>
        {PHASES.map((ph, k) => {
          const s = see.phases[k]!;
          const c = circle(s);
          const y = phaseY(v, k);
          const cy = y - fs * 0.35;
          return (
            <g key={ph}>
              {k > 0 && <line x1={px + r} y1={phaseY(v, k - 1) - fs * 0.35 + r} x2={px + r} y2={cy - r} stroke={see.phases[k - 1] === 'bitti' && s !== 'bekliyor' ? DONE : LINE} strokeWidth={1.5} />}
              <circle cx={px + r} cy={cy} r={r} fill={c.fill} stroke={c.stroke} strokeWidth={1.5} strokeDasharray={s === 'atlandi' ? '3 2' : undefined} />
              <text x={px + r} y={cy + (fs - 3) * 0.36} fontSize={fs - 3} fontWeight={800} fill={c.text} textAnchor="middle">
                {k + 1}
              </text>
              <text
                x={px + 2 * r + 6}
                y={y}
                fontSize={fs - 1}
                fontWeight={s === 'suruyor' ? 800 : 700}
                fill={s === 'atlandi' ? MISS : s === 'bekliyor' || s === 'durdu' ? MUTED : INK}
                textDecoration={s === 'atlandi' ? 'line-through' : undefined}
              >
                {labels.phases[ph]}
              </text>
            </g>
          );
        })}
      </g>
      {ring('ptes', P)}
    </>
  );

  // WSTG: testin kimliği ve bulgunun adı; altında durumu ve ağırlığı ya da kaçma nedeni.
  const T = v.tests;
  const tx = T[0] + v.pad;
  const idW = 7.6 * (fs - 1) * 0.6 + 6;
  const line2 = (x: Finding) => {
    const s = see.status[x];
    if (!s) return null;
    const reason = o.reason[x];
    const sev = see.severity[x];
    if (s === 'kacti' && reason) return { text: `${labels.statuses.kacti}, ${labels.reasons[reason]}`, color: MISS };
    if (s === 'yapilmadi' || s === 'kacti') return { text: labels.statuses[s], color: MUTED };
    return { text: sev ? `${labels.statuses[s]}, ${labels.severities[sev]}` : labels.statuses[s], color: sev ? SEVERITY_COLORS[sev] : INK };
  };
  const tests = (
    <>
      {frame('wstg', T)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={tx} y={rowY(v, T, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {on && p.checklist === 'serbest' ? labels.free : labels.wstg}
        </text>
        {FINDINGS.map((x, k) => {
          const y = testY(v, k);
          const l2 = line2(x);
          const missed = see.status[x] === 'kacti';
          return (
            <g key={x}>
              <text x={tx} y={y} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={MUTED}>
                {WSTG[x]}
              </text>
              <text x={tx + idW} y={y} fontSize={fs - 1} fontWeight={800} fill={missed ? MUTED : INK}>
                {labels.findings[x]}
              </text>
              {l2 && (
                <text x={tx + idW} y={y + fs + 1} fontSize={fs - 2} fontWeight={700} fill={l2.color}>
                  {l2.text}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {ring('wstg', T)}
    </>
  );

  // Rapor: bulgu sayısı ve en ağır bulgu; rapor atlandıysa ya da test başlamadıysa bu yazılır.
  const R = v.report;
  const rx = R[0] + v.pad;
  const summary = !see.report
    ? on && !o.started && f.q >= 1
      ? { text: labels.noTest, color: MISS }
      : { text: labels.empty, color: MUTED }
    : p.skip === 'rapor'
      ? { text: labels.noReport, color: MISS }
      : o.worst
        ? { text: fill(labels.summary, { n: o.reported, w: labels.severities[o.worst] }), color: SEVERITY_COLORS[o.worst] }
        : { text: labels.none, color: MISS };
  const report = (
    <>
      {frame('rapor', R)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.report}
        </text>
        <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={summary.color}>
          {summary.text}
        </text>
      </g>
      {ring('rapor', R)}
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
        {phases}
        {tests}
        {report}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
