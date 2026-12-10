import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  bandOf,
  decisionOf,
  frameAt,
  residual,
  risk,
  SCENARIOS,
  SCORES,
  shows,
  type Band,
  type Decision,
  type RiskLayout,
  type Scenario,
  type Show,
  type Stage,
} from '@/lib/risk.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
// Bantların hücre rengi ve yazı rengi.
export const BAND_COLORS: Record<Band, { readonly cell: string; readonly ink: string }> = {
  dusuk: { cell: '#cfe6d4', ink: '#2d6b42' },
  orta: { cell: '#f2e5b3', ink: '#7a6214' },
  yuksek: { cell: '#f2c99f', ink: '#8f4f12' },
  kritik: { cell: '#eaaea4', ink: '#9b2c1e' },
};
const BANDS: readonly Band[] = ['dusuk', 'orta', 'yuksek', 'kritik'];
// Senaryo noktalarının rengi.
const DOT = '#2b3440';

type Labels = {
  readonly asset: string;
  readonly threshold: string;
  readonly threats: Readonly<Record<Scenario, string>>;
  readonly vulns: Readonly<Record<Scenario, string>>;
  readonly controls: Readonly<Record<Scenario, string>>;
  readonly vuln: string;
  readonly control: string;
  readonly noControl: string;
  readonly bands: Readonly<Record<Band, string>>;
  readonly decisions: Readonly<Record<Decision, string>>;
  readonly axisL: string;
  readonly axisI: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: üç senaryo kartı, matris ve kabul eşiği.
export const RISK_PARTS = ['fidye', 'oltalama', 'sel', 'matris', 'esik'] as const;

// Solda üç senaryo kartı: tehdit, girdiği zafiyet ve önlem; sağ üstte risk puanı. Sağda 5 × 5 risk matrisi: yatay eksen
// etki, dikey eksen olasılık, hücre rengi bant. Her senaryo matriste numaralı bir noktadır; önlem açıkken nokta kalan
// risk hücresine kayar, eski yeri boş halka olarak kalır. Karar adımında kabul eşiğinin altındaki hücreler çerçevelenir.
export default function RiskSahnesi({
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
  layout: RiskLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = shows(st.show);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, x: number, y: number, w: number, h: number) =>
    sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={7} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;

  // Başlık: varlık solda, kabul eşiği sağda; eşik bir parçadır.
  const thText = fill(labels.threshold, { t: p.threshold });
  const thW = thText.length * (fs - 1) * 0.6;
  const thX = v.width - v.labelX - thW;
  const head = (
    <>
      <text x={v.labelX} y={v.headY} fontFamily={UI} fontSize={fs} fontWeight={800} fill={INK} pointerEvents="none">
        {labels.asset}
      </text>
      {pick('esik', <rect x={thX - 4} y={v.headY - fs} width={thW + 8} height={fs + 6} rx={4} fill="transparent" />)}
      <text x={v.width - v.labelX} y={v.headY} textAnchor="end" fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={st.show === 'karar' ? INK : MUTED} pointerEvents="none">
        {thText}
      </text>
      {ring('esik', thX - 4, v.headY - fs, thW + 8, fs + 6)}
    </>
  );

  // Senaryo kartları.
  const [cx0, cx1, cy0, ch, cgap] = v.cards;
  const lineH = fs + (narrow ? 4 : 7);
  const cards = SCENARIOS.map((s, n) => {
    const y = cy0 + n * (ch + cgap);
    const r0 = risk(p.ratings[s]);
    const r1 = risk(residual(s, p));
    const scored = see.scored(s);
    const moved = see.control && p.controls[s] && r1 !== r0;
    const shown = see.control ? r1 : r0;
    const band = bandOf(shown);
    const d = decisionOf(s, p);
    const scoreText = moved ? `${r0} → ${r1}` : `${shown}`;
    const scoreW = textWidth(scoreText, fs);
    const ty = y + fs + 6;
    return (
      <g key={s}>
        {pick(s, <rect x={cx0} y={y} width={cx1 - cx0} height={ch} rx={8} fill="#fff" stroke={scored ? BAND_COLORS[band].ink : '#d8d5ce'} strokeWidth={scored ? 1.4 : 1} />)}
        <g pointerEvents="none" fontFamily={UI}>
          <circle cx={cx0 + (narrow ? 11 : 14)} cy={ty - fs * 0.35} r={narrow ? 6.5 : 8} fill={DOT} />
          <text x={cx0 + (narrow ? 11 : 14)} y={ty - fs * 0.35 + (fs - 3) * 0.36} textAnchor="middle" fontSize={fs - 3} fontWeight={800} fill="#fff">
            {n + 1}
          </text>
          <text x={cx0 + (narrow ? 22 : 28)} y={ty} fontSize={fs} fontWeight={800} fill={see.threat ? INK : '#b7b3aa'}>
            {see.threat ? labels.threats[s] : '…'}
          </text>
          {scored && (
            <text x={cx1 - 8} y={ty} textAnchor="end" fontSize={fs} fontWeight={800} fill={BAND_COLORS[band].ink} fontFamily={MONO}>
              {scoreText}
            </text>
          )}
          {see.decision && (
            <g>
              <rect x={cx1 - 8 - scoreW - 8 - chipW(labels.decisions[d], fs)} y={ty - fs + 1} width={chipW(labels.decisions[d], fs)} height={fs + 3} rx={4} fill={d === 'kabul' ? '#dcefe2' : '#f6dcd6'} />
              <text x={cx1 - 8 - scoreW - 8 - chipW(labels.decisions[d], fs) / 2} y={ty} textAnchor="middle" fontSize={fs - 2} fontWeight={800} fill={d === 'kabul' ? GOOD : BAD}>
                {labels.decisions[d]}
              </text>
            </g>
          )}
          {see.vuln && (
            <text x={cx0 + 8} y={ty + lineH} fontSize={fs - 1} fontWeight={600} fill={MUTED}>
              {fill(labels.vuln, { v: labels.vulns[s] })}
            </text>
          )}
          {see.control && (
            <text x={cx0 + 8} y={ty + 2 * lineH} fontSize={fs - 1} fontWeight={700} fill={p.controls[s] ? GOOD : MUTED}>
              {p.controls[s] ? fill(labels.control, { c: labels.controls[s] }) : labels.noControl}
            </text>
          )}
        </g>
        {ring(s, cx0, y, cx1 - cx0, ch)}
      </g>
    );
  });

  // Matris: satırlar yukarıdan aşağı olasılık 5'ten 1'e, sütunlar soldan sağa etki 1'den 5'e.
  const [mx0, my0, cell] = v.matrix;
  const X = (i: number) => mx0 + (i - 1) * cell;
  const Y = (l: number) => my0 + (5 - l) * cell;
  const side = 5 * cell;
  const cells = SCORES.flatMap((l) =>
    SCORES.map((i) => {
      const b = bandOf(l * i);
      const inside = st.show === 'karar' && l * i <= p.threshold;
      return (
        <g key={`${l}-${i}`}>
          <rect x={X(i)} y={Y(l)} width={cell} height={cell} fill={BAND_COLORS[b].cell} stroke="#fff" strokeWidth={1.5} />
          {inside && <rect x={X(i) + 2.5} y={Y(l) + 2.5} width={cell - 5} height={cell - 5} fill="none" stroke={GOOD} strokeWidth={1.4} strokeDasharray="3 2" />}
          <text x={X(i) + cell - 4} y={Y(l) + fs - 2} textAnchor="end" fontFamily={MONO} fontSize={fs - 4} fill={BAND_COLORS[b].ink} opacity={0.75}>
            {l * i}
          </text>
        </g>
      );
    }),
  );
  // Noktalar: önlem adımında eski yerden kalan risk hücresine kayar.
  const dotR = cell * DOT_R;
  const sliding = st.show === 'onlem' && f.prev.show !== 'onlem' && f.prev.show !== 'karar' ? f.q : 1;
  const scored = SCENARIOS.filter((s) => see.scored(s));
  const from = (s: Scenario) => p.ratings[s];
  const to = (s: Scenario) => (see.control ? residual(s, p) : p.ratings[s]);
  const dots = SCENARIOS.map((s, n) => {
    if (!see.scored(s)) return null;
    const a = from(s);
    const b = to(s);
    const da = spread(s, scored, from);
    const db = spread(s, scored, to);
    const ax = X(a.i) + cell / 2 + da.dx * cell;
    const ay = Y(a.l) + cell / 2 + (narrow ? 2 : 3) + da.dy * cell;
    const bx = X(b.i) + cell / 2 + db.dx * cell;
    const by = Y(b.l) + cell / 2 + (narrow ? 2 : 3) + db.dy * cell;
    const x = ax + (bx - ax) * sliding;
    const y = ay + (by - ay) * sliding;
    const moved = ax !== bx || ay !== by;
    return (
      <g key={s}>
        {moved && <circle cx={ax} cy={ay} r={dotR} fill="none" stroke={DOT} strokeWidth={1.2} strokeDasharray="2 2" />}
        {moved && <line x1={ax} y1={ay} x2={x} y2={y} stroke={DOT} strokeWidth={1} opacity={0.6} />}
        <circle cx={x} cy={y} r={dotR} fill={DOT} />
        <text x={x} y={y + (fs - 4) * 0.36} textAnchor="middle" fontFamily={UI} fontSize={fs - 4} fontWeight={800} fill="#fff">
          {n + 1}
        </text>
      </g>
    );
  });
  const axisFont = fs - 2;
  const matrix = (
    <>
      {pick('matris', <rect x={mx0} y={my0} width={side} height={side} fill="transparent" />)}
      <g pointerEvents="none">
        {cells}
        {SCORES.map((k) => (
          <g key={k} fontFamily={MONO} fontSize={axisFont} fill={MUTED}>
            <text x={mx0 - 4} y={Y(k) + cell / 2 + axisFont * 0.35} textAnchor="end">
              {k}
            </text>
            <text x={X(k) + cell / 2} y={my0 + side + axisFont + 2} textAnchor="middle">
              {k}
            </text>
          </g>
        ))}
        <text
          x={mx0 - axisFont - 8}
          y={my0 + side / 2}
          textAnchor="middle"
          transform={`rotate(-90 ${mx0 - axisFont - 8} ${my0 + side / 2})`}
          fontFamily={UI}
          fontSize={axisFont}
          fontWeight={700}
          fill={MUTED}
        >
          {labels.axisL}
        </text>
        <text x={mx0 + side / 2} y={my0 + side + 2 * axisFont + 6} textAnchor="middle" fontFamily={UI} fontSize={axisFont} fontWeight={700} fill={MUTED}>
          {labels.axisI}
        </text>
        {dots}
      </g>
      {ring('matris', mx0, my0, side, side)}
    </>
  );

  // Bant anahtarı matrisin altında, iki sütun.
  const legendTop = my0 + side + 2 * axisFont + (narrow ? 16 : 22);
  const legendRow = axisFont + (narrow ? 5 : 8);
  const legend = (
    <g pointerEvents="none" fontFamily={UI} fontSize={axisFont} fontWeight={700}>
      {BANDS.map((b, k) => {
        const x = mx0 + (k % 2) * (side / 2);
        const y = legendTop + Math.floor(k / 2) * legendRow;
        return (
          <g key={b}>
            <rect x={x} y={y - axisFont + 1} width={axisFont} height={axisFont} rx={2} fill={BAND_COLORS[b].cell} stroke={BAND_COLORS[b].ink} strokeWidth={0.8} />
            <text x={x + axisFont + 4} y={y} fill={BAND_COLORS[b].ink}>
              {labels.bands[b]}
            </text>
          </g>
        );
      })}
    </g>
  );

  const accepted = SCENARIOS.filter((s) => decisionOf(s, p) === 'kabul').length;
  const foot = (
    <text x={v.labelX} y={v.footY} fontFamily={UI} fontSize={fs} fontWeight={700} fill={INK} pointerEvents="none">
      {fill(labels.foot[st.show], { t: p.threshold, k: accepted, a: SCENARIOS.length - accepted })}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {head}
        {cards}
        {matrix}
        {legend}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}

// Noktanın yarıçapı, hücre boyunun oranı olarak.
export const DOT_R = 0.19;
// Aynı hücredeki noktaların hücre ortasına göre yeri, hücre boyunun oranı olarak: tek nokta ortada, iki nokta yan yana,
// üç nokta üçgen.
const SPOTS: readonly (readonly { dx: number; dy: number }[])[] = [
  [],
  [{ dx: 0, dy: 0 }],
  [
    { dx: -0.22, dy: 0 },
    { dx: 0.22, dy: 0 },
  ],
  [
    { dx: -0.22, dy: -0.17 },
    { dx: 0.22, dy: -0.17 },
    { dx: 0, dy: 0.2 },
  ],
];
export function spread(s: Scenario, all: readonly Scenario[], at: (x: Scenario) => { l: number; i: number }) {
  const here = at(s);
  const mates = all.filter((x) => at(x).l === here.l && at(x).i === here.i);
  return SPOTS[mates.length]![mates.indexOf(s)]!;
}

const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Karar etiketinin genişliği: yazı ve iki yanda boşluk.
export const chipW = (text: string, font: number) => textWidth(text, font - 2) + 10;
