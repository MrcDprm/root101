import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ASSET_OF,
  ASSETS,
  assetBox,
  BUDGET,
  FINDINGS,
  frameAt,
  hourX,
  outcome,
  rowY,
  visible,
  type Asset,
  type Box,
  type BoxType,
  type Finding,
  type Kind,
  type SizmaLayout,
  type Stage,
  type Status,
} from '@/lib/sizma.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f2f1ee';
const RUN = '#c2571a';
const LINE = '#d8d5ce';
export const ASSET_COLORS: Readonly<Record<Asset, string>> = { web: '#2f6f8f', vpn: '#6b4fa0', portal: '#9a5b1e' };
const BLOCK_COLORS = { kesif: '#8a8f96', tarama: '#4a7a5c' } as const;
const STATUS_COLORS: Readonly<Record<Status, string>> = {
  kanitlandi: '#b23a2b',
  olasi: '#a1661c',
  yanlis: '#c2571a',
  elendi: '#2d7a4b',
  bulunamadi: MUTED,
};

type Labels = {
  readonly time: string;
  readonly hours: string;
  readonly days: readonly string[];
  readonly blocks: Readonly<Record<'kesif' | 'tarama', string>>;
  readonly kinds: Readonly<Record<Kind, string>>;
  readonly boxes: Readonly<Record<BoxType, string>>;
  readonly assets: Readonly<Record<Asset, string>>;
  readonly findings: Readonly<Record<Finding, string>>;
  readonly statuses: Readonly<Record<Status, string>>;
  readonly waiting: string;
  readonly report: string;
  readonly rows: Readonly<Record<'proven' | 'possible' | 'false' | 'notFound', string>>;
  readonly empty: string;
  readonly foot: Readonly<Record<'bos' | Kind, string>>;
};

// Sahnede seçilebilen parçalar: süre çubuğu, üç varlık ve rapor.
export const SIZMA_PARTS = ['sure', 'web', 'vpn', 'portal', 'rapor'] as const;

// Üstte 32 saatlik süre çubuğu: keşif ya da tarama, sonra denenen bulgular. Ortada üç varlık ve içlerindeki bulgular;
// her bulgunun sonucu kendi saatinde yazılır. Altta test bitince rapor.
export default function SizmaSahnesi({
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
  layout: SizmaLayout;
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

  // Süre çubuğu: başlıkta testin türü, sağda harcanan saat; çubukta bloklar ve saatin imleci, altında günler.
  const T = v.timeBox;
  const B = v.bar;
  const headText = on ? `${labels.kinds[p.kind]}, ${labels.boxes[p.box]}` : labels.time;
  const blockColor = (id: string) => (id === 'kesif' || id === 'tarama' ? BLOCK_COLORS[id] : ASSET_COLORS[ASSET_OF[id as Finding]]);
  const time = (
    <>
      {pick('sure', <rect x={T[0]} y={T[2]} width={T[1] - T[0]} height={T[3] - T[2]} rx={10} fill="#fff" stroke={LINE} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={T[0] + v.pad} y={rowY(v, T, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {headText}
        </text>
        <text x={T[1] - v.pad} y={rowY(v, T, 0)} fontSize={fs - 1} fontWeight={700} fill={MUTED} textAnchor="end">
          {fill(labels.hours, { h: Math.round(see.hour), b: BUDGET })}
        </text>
        <rect x={B[0]} y={B[2]} width={B[1] - B[0]} height={B[3] - B[2]} rx={4} fill={PAPER} stroke={LINE} />
        {o.blocks.map((b) => {
          if (!on || see.hour <= b.start) return null;
          const x0 = hourX(v, b.start);
          const x1 = hourX(v, Math.min(b.end, see.hour));
          const label = b.id === 'kesif' || b.id === 'tarama' ? labels.blocks[b.id] : null;
          const fits = label !== null && x1 - x0 > label.length * (fs - 2) * 0.6 + 8;
          return (
            <g key={b.id}>
              <rect x={x0} y={B[2]} width={Math.max(0, x1 - x0 - 1)} height={B[3] - B[2]} rx={3} fill={blockColor(b.id)} />
              {fits && (
                <text x={x0 + 4} y={(B[2] + B[3]) / 2 + (fs - 2) * 0.36} fontSize={fs - 2} fontWeight={800} fill="#fff">
                  {label}
                </text>
              )}
            </g>
          );
        })}
        {[1, 2, 3].map((d) => (
          <line key={d} x1={hourX(v, d * 8)} y1={B[2] - 3} x2={hourX(v, d * 8)} y2={B[3] + 3} stroke="#a8a49b" strokeDasharray="2 2" />
        ))}
        {labels.days.map((d, k) => (
          <text key={d} x={(hourX(v, k * 8) + hourX(v, k * 8 + 8)) / 2} y={B[3] + fs} fontSize={fs - 2} fontWeight={700} fill={MUTED} textAnchor="middle">
            {d}
          </text>
        ))}
        {on && !see.done && <line x1={hourX(v, see.hour)} y1={B[2] - 5} x2={hourX(v, see.hour)} y2={B[3] + 5} stroke={INK} strokeWidth={2} />}
      </g>
      {ring('sure', T)}
    </>
  );

  // Varlıklar: başlığında rengi ve adı; altında bulgular, her biri adı ve sonucu ile. Kara kutuda portala hesap yoktur,
  // kutusu kesik çizilir. Üzerinde çalışılan bulgu turuncudur.
  const assets = ASSETS.map((a, k) => {
    const b = assetBox(v, k);
    const x = b[0] + v.pad;
    const own = FINDINGS.filter((x2) => ASSET_OF[x2] === a);
    const locked = a === 'portal' && p.box === 'kara';
    const busy = own.some((x2) => see.current === x2);
    return (
      <g key={a}>
        {pick(a, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={busy ? RUN : LINE} strokeWidth={busy ? 2 : 1} strokeDasharray={locked ? '5 4' : undefined} />)}
        <g pointerEvents="none" fontFamily={UI}>
          <rect x={x} y={rowY(v, b, 0) - fs * 0.8} width={fs * 0.7} height={fs * 0.7} rx={2} fill={ASSET_COLORS[a]} />
          <text x={x + fs} y={rowY(v, b, 0)} fontSize={fs} fontWeight={800} fill={INK}>
            {labels.assets[a]}
          </text>
          {own.map((x2, i) => {
            const s = see.status[x2];
            const current = see.current === x2;
            return (
              <g key={x2}>
                <text x={x} y={rowY(v, b, 1 + 2 * i)} fontSize={fs - 1} fontWeight={800} fill={current ? RUN : s ? INK : MUTED} textDecoration={s === 'yanlis' ? 'line-through' : undefined}>
                  {labels.findings[x2]}
                </text>
                <text x={x} y={rowY(v, b, 1 + 2 * i) + fs + 1} fontSize={fs - 2} fontWeight={700} fill={s ? STATUS_COLORS[s] : MUTED}>
                  {s ? labels.statuses[s] : on ? labels.waiting : ''}
                </text>
              </g>
            );
          })}
        </g>
        {ring(a, b)}
      </g>
    );
  });

  // Rapor: test bitince dört sayı; yanlış alarm sayısı yalnız taramada sıfırdan büyüktür.
  const R = v.report;
  const rx = R[0] + v.pad;
  const mid = (R[0] + R[1]) / 2;
  const report = (
    <>
      {pick('rapor', <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke={LINE} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.report}
        </text>
        {see.report ? (
          <>
            <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={STATUS_COLORS.kanitlandi}>
              {fill(labels.rows.proven, { n: o.proven })}
            </text>
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={STATUS_COLORS.olasi}>
              {fill(labels.rows.possible, { n: o.possible })}
            </text>
            <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={o.falseInReport > 0 ? STATUS_COLORS.yanlis : MUTED}>
              {fill(labels.rows.false, { n: o.falseInReport })}
            </text>
            <text x={mid} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={o.notFound > 0 ? INK : MUTED}>
              {fill(labels.rows.notFound, { n: o.notFound })}
            </text>
          </>
        ) : (
          <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {labels.empty}
          </text>
        )}
      </g>
      {ring('rapor', R)}
    </>
  );

  const foot = (
    <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {on ? labels.foot[p.kind] : labels.foot.bos}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {time}
        {assets}
        {report}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
