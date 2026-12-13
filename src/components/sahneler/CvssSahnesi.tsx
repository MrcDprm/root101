import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  bar,
  barLabelY,
  chip,
  exampleOf,
  EXPLOIT_METRICS,
  frameAt,
  IMPACT_METRICS,
  METRIC_VALUES,
  oneDecimal,
  rowY,
  scale,
  score,
  visible,
  vectorString,
  type Box,
  type CvssLayout,
  type Metric,
  type Severity,
  type Stage,
  type Vector,
} from '@/lib/cvss.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const GOOD = '#2f6f5e';
const BAD = '#b23a2b';
const WARN = '#c2571a';
const FILL = '#6a4fa0';

type Labels = {
  readonly record: string;
  readonly example: string;
  readonly custom: string;
  readonly examples: Readonly<Record<string, string>>;
  readonly exploit: string;
  readonly impact: string;
  readonly values: Readonly<Record<Metric, Readonly<Record<string, string>>>>;
  readonly subscore: string;
  readonly score: string;
  readonly severities: Readonly<Record<Severity, string>>;
  readonly waiting: string;
  readonly sep: string;
  readonly foot: Readonly<Record<'bos' | 'hesap', string>>;
};

// Sahnede seçilebilen parçalar: kayıt, sömürülebilirlik, etki ve puan.
export const CVSS_PARTS = ['kayit', 'somurulebilirlik', 'etki', 'puan'] as const;
// Ölçütlerin uluslararası kısaltmaları; vektör dizgisinde de bunlar geçer.
export const METRIC_CODE: Readonly<Record<Metric, string>> = { av: 'AV', ac: 'AC', pr: 'PR', ui: 'UI', s: 'S', c: 'C', i: 'I', a: 'A' };
export const chipText = (labels: { readonly values: Labels['values'] }, m: Metric, v: Vector) => `${METRIC_CODE[m]}: ${labels.values[m][v[m]]}`;
// Önem derecelerinin ölçekteki renkleri.
export const SEVERITY_COLOR: Readonly<Record<Severity, string>> = { yok: '#9aa1a8', dusuk: '#c9a227', orta: WARN, yuksek: BAD, kritik: '#7a1f16' };
const BANDS: readonly [Severity, number, number][] = [
  ['dusuk', 0, 4],
  ['orta', 4, 7],
  ['yuksek', 7, 9],
  ['kritik', 9, 10],
];
export const TICKS = [0, 4, 7, 9, 10] as const;

// Ölçüt değeri puanı ne kadar yükseltiyor: ilk değer en tehlikelisi. Kapsamda değişen kapsam daha tehlikelidir.
function danger(m: Metric, v: Vector): string {
  const values = METRIC_VALUES[m];
  const k = m === 's' ? (v.s === 'C' ? 0 : 1) : values.indexOf(v[m]);
  return k === 0 ? BAD : k === values.length - 1 && values.length > 2 ? GOOD : k === values.length - 1 ? MUTED : WARN;
}

// Üstte CVE kaydı ve vektör. Ortada sömürülebilirlik ve etki ölçütleri, altlarında alt puan çubukları. Altta temel puan
// ve 0'dan 10'a önem ölçeği.
export default function CvssSahnesi({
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
  layout: CvssLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const vec = st.v;
  const sc = score(vec);
  const see = visible(st, f.q);
  const ex = exampleOf(vec);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const num = (x: string) => x.replace('.', labels.sep);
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

  // Kayıt: başlık ve varsa CVE numarası, zafiyetin adı, vektör dizgisi.
  const K = v.record;
  const kx = K[0] + v.pad;
  const record = (
    <>
      {frame('kayit', K)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={kx} y={rowY(v, K, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.record}
        </text>
        <text x={K[1] - v.pad} y={rowY(v, K, 0)} fontFamily={ex?.cve ? MONO : UI} fontSize={fs - 1} fontWeight={700} fill={ex?.cve ? BAD : MUTED} textAnchor="end">
          {ex?.cve ?? (ex ? labels.example : labels.custom)}
        </text>
        <text x={kx} y={rowY(v, K, 1)} fontSize={fs - 1} fontWeight={700} fill={INK}>
          {ex ? labels.examples[ex.id] : labels.custom}
        </text>
        <text x={kx} y={rowY(v, K, 2)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
          {vectorString(vec)}
        </text>
      </g>
      {ring('kayit', K)}
    </>
  );

  // Ölçüt kutusu: başlık, dört ölçüt kartı, alt puan yazısı ve dolan çubuk.
  const metricBox = (id: string, box: Box, heading: string, metrics: readonly Metric[], value: number, progress: number) => {
    const b = bar(v, box);
    const w = b[1] - b[0];
    return (
      <>
        {frame(id, box)}
        <g pointerEvents="none" fontFamily={UI}>
          <text x={box[0] + v.pad} y={rowY(v, box, 0)} fontSize={fs} fontWeight={800} fill={INK}>
            {heading}
          </text>
          {metrics.map((m, k) => {
            const c = chip(v, box, k);
            const color = danger(m, vec);
            return (
              <g key={m}>
                <rect x={c[0]} y={c[2]} width={c[1] - c[0]} height={c[3] - c[2]} rx={6} fill="#fff" stroke={color} strokeWidth={1.5} />
                <text x={c[0] + 7} y={(c[2] + c[3]) / 2 + (fs - 2) * 0.36} fontSize={fs - 2} fontWeight={700} fill={color}>
                  {chipText(labels, m, vec)}
                </text>
              </g>
            );
          })}
          <text x={b[0]} y={barLabelY(v, box)} fontSize={fs - 2} fontWeight={700} fill={MUTED}>
            {labels.subscore}
          </text>
          {progress >= 1 && (
            <text x={b[1]} y={barLabelY(v, box)} fontFamily={MONO} fontSize={fs - 1} fontWeight={800} fill={FILL} textAnchor="end">
              {num(oneDecimal(value))}
            </text>
          )}
          <rect x={b[0]} y={b[2]} width={w} height={b[3] - b[2]} rx={(b[3] - b[2]) / 2} fill={PAPER} stroke={LINE} />
          {progress > 0 && value > 0 && (
            <rect x={b[0]} y={b[2]} width={(w * Math.min(10, Math.max(0, value)) * progress) / 10} height={b[3] - b[2]} rx={(b[3] - b[2]) / 2} fill={FILL} />
          )}
        </g>
        {ring(id, box)}
      </>
    );
  };

  // Puan: büyük temel puan ve önem derecesi; sağda önem ölçeği ve puanın yeri.
  const P = v.score;
  const px = P[0] + v.pad;
  const big = narrow ? 28 : 40;
  const bigY = P[3] - v.pad - (narrow ? 4 : 6);
  const scoreText = sc.base.toFixed(1);
  const sv = scale(v);
  const sw = sv[1] - sv[0];
  const at = (x: number) => sv[0] + (sw * x) / 10;
  const sevColor = SEVERITY_COLOR[sc.severity];
  const markX = at(sc.base);
  const markLabel = labels.severities[sc.severity];
  const half = (markLabel.length * (fs - 1) * 0.6) / 2;
  const labelX = Math.min(sv[1] - half, Math.max(sv[0] + half, markX));
  const scoreBox = (
    <>
      {frame('puan', P)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={px} y={rowY(v, P, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.score}
        </text>
        {see.score ? (
          // Önem derecesi puanın hemen ardından gelir; aynı yazının içinde olduğu için sayının genişliği ölçülmez.
          <text x={px} y={bigY} fontSize={big} fontWeight={800} fill={sevColor}>
            {num(scoreText)}
            <tspan dx={narrow ? 6 : 10} fontSize={fs + (narrow ? 0 : 2)}>
              {labels.severities[sc.severity]}
            </tspan>
          </text>
        ) : (
          <text x={px} y={rowY(v, P, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {labels.waiting}
          </text>
        )}
        {BANDS.map(([s, from, to]) => (
          <rect key={s} x={at(from)} y={sv[2]} width={at(to) - at(from)} height={sv[3] - sv[2]} fill={SEVERITY_COLOR[s]} opacity={see.score && sc.severity !== s ? 0.35 : 1} />
        ))}
        <rect x={sv[0]} y={sv[2]} width={sw} height={sv[3] - sv[2]} fill="none" stroke={INK} strokeWidth={1} />
        {TICKS.map((t) => (
          <g key={t}>
            <line x1={at(t)} y1={sv[3]} x2={at(t)} y2={sv[3] + 4} stroke={INK} strokeWidth={1} />
            <text x={at(t)} y={sv[3] + fs + 2} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED} textAnchor="middle">
              {t}
            </text>
          </g>
        ))}
        {see.score && (
          <>
            <path d={`M ${markX} ${sv[2] - 1} l -5 -7 h 10 Z`} fill={INK} />
            <line x1={markX} y1={sv[2]} x2={markX} y2={sv[3]} stroke={INK} strokeWidth={2} />
            <text x={labelX} y={sv[2] - 10} fontSize={fs - 1} fontWeight={800} fill={sevColor} textAnchor="middle">
              {markLabel}
            </text>
          </>
        )}
      </g>
      {ring('puan', P)}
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
        {record}
        {metricBox('somurulebilirlik', v.exploit, labels.exploit, EXPLOIT_METRICS, sc.exploitability, see.exploit)}
        {metricBox('etki', v.impact, labels.impact, IMPACT_METRICS, sc.impact, see.impact)}
        {scoreBox}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
