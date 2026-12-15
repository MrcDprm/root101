import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  checkRow,
  frameAt,
  outcome,
  rowY,
  TARGET_IP,
  visible,
  type Box,
  type Mode,
  type Result,
  type Safety,
  type Stage,
  type Target,
  type Verdict,
  type ZafiyetTaramaLayout,
} from '@/lib/zafiyettarama.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const GOOD = '#2f6f5e';
const BAD = '#b23a2b';
const WARN = '#c2571a';
const SCAN = '#6a4fa0';

type Said = 'var' | 'yok' | 'atlandi';
type Labels = {
  readonly server: string;
  readonly targets: Readonly<Record<Target, string>>;
  readonly modes: Readonly<Record<Mode, string>>;
  readonly safety: Readonly<Record<Safety, string>>;
  readonly status: Readonly<Record<'calisiyor' | 'coktu', string>>;
  readonly report: string;
  readonly reports: Readonly<Record<Mode, string>>;
  readonly checks: Readonly<Record<string, string>>;
  readonly said: Readonly<Record<Said, string>>;
  readonly verdicts: Readonly<Record<Verdict, string>>;
  readonly result: string;
  readonly truePos: string;
  readonly falsePos: string;
  readonly missed: string;
  readonly crashed: string;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'tarama', string>>;
};

// Sahnede seçilebilen parçalar: sunucu, rapor ve sonuç.
export const ZAFIYETTARAMA_PARTS = ['sunucu', 'rapor', 'sonuc'] as const;

// Tarayıcının bu kontrolde söylediği: bulgu var, yok ya da kontrol çalıştırılmadı.
export const saidOf = (r: Result): Said => (!r.ran ? 'atlandi' : r.flagged ? 'var' : 'yok');
const verdictColor = (v: Verdict) => (v === 'dogru' ? GOOD : v === 'yanlis-alarm' ? WARN : v === 'kacan' ? BAD : MUTED);

// Solda hedef sunucu: paketlerinin durumu, taramanın oturum açıp açmadığı, güvenli kontroller ve servisin durumu.
// Sağda tarayıcının raporu: her kontrolde tarayıcının söylediği ve tarama bitince gerçekle karşılaştırması. Altta sonuç.
export default function ZafiyetTaramaSahnesi({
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
  layout: ZafiyetTaramaLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const on = st.show === 'tarama';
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

  // Sunucu: başlık, adres, üç durum satırı, raf çizimi ve en altta servisin durumu.
  const S = v.server;
  const sx = S[0] + v.pad;
  const badgeH = narrow ? 22 : 28;
  const badge: Box = [S[0] + v.pad, S[1] - v.pad, S[3] - v.pad - badgeH, S[3] - v.pad];
  const rackTop = rowY(v, S, 4) + v.pad;
  const rackH = badge[2] - v.pad - rackTop;
  const rackW = Math.min(S[1] - S[0] - 2 * v.pad, rackH * 1.3);
  const rackX = (S[0] + S[1]) / 2 - rackW / 2;
  const down = see.crashed;
  const server = (
    <>
      {frame('sunucu', S)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={sx} y={rowY(v, S, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.server}
        </text>
        <text x={sx} y={rowY(v, S, 1)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
          {TARGET_IP}
        </text>
        <text x={sx} y={rowY(v, S, 2)} fontSize={fs - 2} fontWeight={700} fill={p.target === 'yamali' ? GOOD : BAD}>
          {labels.targets[p.target]}
        </text>
        <text x={sx} y={rowY(v, S, 3)} fontSize={fs - 2} fontWeight={700} fill={SCAN}>
          {labels.modes[p.mode]}
        </text>
        <text x={sx} y={rowY(v, S, 4)} fontSize={fs - 2} fontWeight={700} fill={p.safety === 'acik' ? GOOD : WARN}>
          {labels.safety[p.safety]}
        </text>
        {rackH > 12 &&
          [0, 1, 2].map((k) => {
            const h = rackH / 3;
            const y = rackTop + k * h;
            return (
              <g key={k}>
                <rect x={rackX} y={y + 1} width={rackW} height={h - 2} rx={3} fill={down && k === 1 ? '#f6d9d3' : '#fff'} stroke={INK} strokeWidth={1.3} />
                <circle cx={rackX + 7} cy={y + h / 2} r={2.2} fill={down && k === 1 ? BAD : GOOD} />
                <line x1={rackX + 14} y1={y + h / 2} x2={rackX + rackW - 6} y2={y + h / 2} stroke={LINE} strokeWidth={1.2} />
              </g>
            );
          })}
        <rect x={badge[0]} y={badge[2]} width={badge[1] - badge[0]} height={badgeH} rx={badgeH / 2} fill={down ? BAD : GOOD} />
        <text x={(badge[0] + badge[1]) / 2} y={badge[2] + badgeH / 2 + (fs - 1) * 0.36} fontSize={fs - 1} fontWeight={800} fill="#fff" textAnchor="middle">
          {labels.status[down ? 'coktu' : 'calisiyor']}
        </text>
      </g>
      {ring('sunucu', S)}
    </>
  );

  // Rapor: her kontrol bir satır; adı, tarayıcının söylediği ve karar.
  const P = v.report;
  const report = (
    <>
      {frame('rapor', P)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={P[0] + v.pad} y={rowY(v, P, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {on ? labels.reports[p.mode] : labels.report}
        </text>
        {o.results.map((r, k) => {
          const b = checkRow(v, k);
          const view = see.checks[r.check.id] ?? 'bekliyor';
          const said = saidOf(r);
          const color = view === 'karar' ? verdictColor(r.verdict) : view === 'bulgu' && said === 'var' ? SCAN : LINE;
          const y1 = b[2] + (b[3] - b[2]) * 0.42;
          const y2 = b[2] + (b[3] - b[2]) * 0.84;
          return (
            <g key={r.check.id}>
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={6} fill={view === 'bekliyor' ? PAPER : '#fff'} stroke={color} strokeWidth={1.5} strokeDasharray={view === 'karar' && r.verdict === 'kacan' ? '4 3' : undefined} />
              <text x={b[0] + 8} y={y1} fontSize={fs - 2} fontWeight={800} fill={INK}>
                {labels.checks[r.check.id] ?? r.check.id}
              </text>
              {view !== 'bekliyor' && (
                <text x={b[0] + 8} y={y2} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={said === 'var' ? SCAN : MUTED}>
                  {labels.said[said]}
                </text>
              )}
              {view === 'karar' && (
                <text x={b[1] - 8} y={y2} fontSize={fs - 2} fontWeight={800} fill={verdictColor(r.verdict)} textAnchor="end">
                  {labels.verdicts[r.verdict]}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {ring('rapor', P)}
    </>
  );

  const R = v.result;
  const rx = R[0] + v.pad;
  const mid = (R[0] + R[1]) / 2;
  const result = (
    <>
      {frame('sonuc', R)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.result}
        </text>
        {see.done ? (
          <>
            <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={GOOD}>
              {fill(labels.truePos, { t: o.truePos })}
            </text>
            <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={o.falsePos ? WARN : MUTED}>
              {fill(labels.falsePos, { f: o.falsePos })}
            </text>
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={o.missed ? BAD : MUTED}>
              {fill(labels.missed, { m: o.missed })}
            </text>
            {o.crashed && (
              <text x={mid} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={800} fill={BAD}>
                {labels.crashed}
              </text>
            )}
          </>
        ) : (
          <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {labels.waiting}
          </text>
        )}
      </g>
      {ring('sonuc', R)}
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
        {server}
        {report}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
