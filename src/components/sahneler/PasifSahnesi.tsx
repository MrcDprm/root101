import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  arrow,
  frameAt,
  LOG_SHOWN,
  outcome,
  rowY,
  TARGET_IP,
  TESTER_IP,
  visible,
  type Box,
  type Item,
  type PasifLayout,
  type Source,
  type Stage,
} from '@/lib/pasif.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const PASSIVE = '#2f7a6a';
const ACTIVE = '#c2571a';
const ALARM = '#b23a2b';

type Passive = 'ct' | 'rdap' | 'ilan' | 'arama' | 'arsiv';
type Labels = {
  readonly tester: string;
  readonly kinds: Readonly<Record<'pasif' | 'aktif', string>>;
  readonly third: string;
  readonly noThird: string;
  readonly sources: Readonly<Record<Source, string>>;
  readonly hosts: Readonly<Record<Passive, string>>;
  readonly target: string;
  readonly log: string;
  readonly noLog: string;
  readonly count: string;
  readonly alarm: string;
  readonly logLines: Readonly<Record<'ziyaret' | 'tarama', readonly string[]>>;
  readonly notebook: string;
  readonly items: Readonly<Record<Item, string>>;
  readonly hiddenNotes: Readonly<Record<'ct' | 'rdap' | 'ilan' | 'arama', string>>;
  readonly empty: string;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'sorgu', string>>;
};

// Sahnede seçilebilen parçalar: test eden, üçüncü taraf kaynak, hedef ve keşif defteri.
export const PASIF_PARTS = ['test-eden', 'kaynak', 'hedef', 'defter'] as const;

// Solda test eden; sağ üstte üçüncü taraf kaynak, sağ ortada hedef ve erişim kaydı, altta keşif defteri. Pasif istek
// kaynağa gider ve hedefin kaydı boş kalır; aktif istek hedefe gider ve kayda satır düşer.
export default function PasifSahnesi({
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
  layout: PasifLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const on = st.show === 'sorgu';
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const color = o.active ? ACTIVE : PASSIVE;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;

  // Test eden: adresi ve isteğin türü.
  const T = v.tester;
  const tx = T[0] + v.pad;
  const tester = (
    <>
      {pick('test-eden', <rect x={T[0]} y={T[2]} width={T[1] - T[0]} height={T[3] - T[2]} rx={10} fill="#fff" stroke={LINE} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={tx} y={rowY(v, T, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.tester}
        </text>
        <text x={tx} y={rowY(v, T, 1)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
          {TESTER_IP}
        </text>
        <text x={tx} y={rowY(v, T, 2)} fontSize={fs - 1} fontWeight={800} fill={color}>
          {labels.kinds[o.active ? 'aktif' : 'pasif']}
        </text>
      </g>
      {ring('test-eden', T)}
    </>
  );

  // Oklar: ikisi de silik çizilir, kullanılan ok isteğin rengindedir. Paket gidip döner.
  const toSource = arrow(v, false);
  const toTarget = arrow(v, true);
  const used = o.active ? toTarget : toSource;
  const dot = (() => {
    if (see.packet === null) return null;
    const t = see.packet <= 1 ? see.packet : 2 - see.packet;
    return { x: used.x1 + (used.x2 - used.x1) * t, y: used.y1 + (used.y2 - used.y1) * t };
  })();
  const arrows = (
    <g pointerEvents="none">
      {[toSource, toTarget].map((a, k) => {
        const mine = on && a === used;
        return <line key={k} x1={a.x1 + 4} y1={a.y1} x2={a.x2 - 4} y2={a.y2} stroke={mine ? color : LINE} strokeWidth={mine ? 2 : 1.5} strokeDasharray={mine ? undefined : '4 4'} />;
      })}
      {dot && <circle cx={dot.x} cy={dot.y} r={fs * 0.4} fill={color} />}
    </g>
  );

  // Üçüncü taraf: pasif kaynağın adı ve adresi. Aktif keşifte arada üçüncü taraf yoktur.
  const S = v.source;
  const sx = S[0] + v.pad;
  const passiveSource = o.active ? null : (p.source as Passive);
  const source = (
    <>
      {pick('kaynak', <rect x={S[0]} y={S[2]} width={S[1] - S[0]} height={S[3] - S[2]} rx={10} fill="#fff" stroke={on && passiveSource ? PASSIVE : LINE} strokeWidth={on && passiveSource ? 2 : 1} strokeDasharray={passiveSource ? undefined : '5 4'} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={sx} y={rowY(v, S, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {passiveSource ? labels.third : labels.noThird}
        </text>
        {passiveSource && (
          <>
            <text x={sx} y={rowY(v, S, 1)} fontSize={fs - 1} fontWeight={800} fill={PASSIVE}>
              {labels.sources[passiveSource]}
            </text>
            <text x={sx} y={rowY(v, S, 2)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
              {labels.hosts[passiveSource]}
            </text>
          </>
        )}
      </g>
      {ring('kaynak', S)}
    </>
  );

  // Hedef: erişim kaydı. Pasif keşifte boş kalır; aktif keşifte satırlar düşer, port taramada uyarı gelir.
  const G = v.target;
  const gx = G[0] + v.pad;
  const lines = o.active ? labels.logLines[p.source as 'ziyaret' | 'tarama'] : [];
  const target = (
    <>
      {pick('hedef', <rect x={G[0]} y={G[2]} width={G[1] - G[0]} height={G[3] - G[2]} rx={10} fill="#fff" stroke={see.alarm ? ALARM : on && o.active ? ACTIVE : LINE} strokeWidth={see.alarm || (on && o.active) ? 2 : 1} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={gx} y={rowY(v, G, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.target}
        </text>
        <text x={G[1] - v.pad} y={rowY(v, G, 0)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED} textAnchor="end">
          {TARGET_IP}
        </text>
        <text x={gx} y={rowY(v, G, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
          {labels.log}
        </text>
        {see.count > 0 && (
          <text x={G[1] - v.pad} y={rowY(v, G, 1)} fontSize={fs - 1} fontWeight={800} fill={ACTIVE} textAnchor="end">
            {fill(labels.count, { n: see.count })}
          </text>
        )}
        {see.logs === 0 ? (
          <text x={gx} y={rowY(v, G, 2)} fontSize={fs - 2} fontWeight={700} fill={on && f.q >= 1 ? PASSIVE : MUTED}>
            {labels.noLog}
          </text>
        ) : (
          lines.slice(0, Math.min(see.logs, see.alarm ? LOG_SHOWN - 1 : LOG_SHOWN)).map((l, k) => (
            <text key={k} x={gx} y={rowY(v, G, 2 + k)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={INK}>
              {`${TESTER_IP} ${l}`}
            </text>
          ))
        )}
        {see.alarm && (
          <text x={gx} y={rowY(v, G, 2 + LOG_SHOWN - 1)} fontSize={fs - 1} fontWeight={800} fill={ALARM}>
            {labels.alarm}
          </text>
        )}
      </g>
      {ring('hedef', G)}
    </>
  );

  // Keşif defteri: kaynağın verdiği bilgiler sırayla yazılır; önlemin gizlediği varsa en altta notu durur.
  const N = v.notebook;
  const nx = N[0] + v.pad;
  const shown = o.items.slice(0, see.items);
  const note = see.done && o.hidden.length ? labels.hiddenNotes[p.source as keyof Labels['hiddenNotes']] : null;
  const notebook = (
    <>
      {pick('defter', <rect x={N[0]} y={N[2]} width={N[1] - N[0]} height={N[3] - N[2]} rx={10} fill="#fff" stroke={LINE} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={nx} y={rowY(v, N, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.notebook}
        </text>
        {shown.map((x, k) => (
          <text key={x} x={nx} y={rowY(v, N, 1 + k)} fontSize={fs - 1} fontWeight={700} fill={INK}>
            {labels.items[x]}
          </text>
        ))}
        {on && shown.length === 0 && (
          <text x={nx} y={rowY(v, N, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {see.done ? labels.empty : labels.waiting}
          </text>
        )}
        {note && (
          <text x={nx} y={rowY(v, N, 1 + Math.max(1, shown.length))} fontSize={fs - 2} fontWeight={700} fill={ALARM}>
            {note}
          </text>
        )}
      </g>
      {ring('defter', N)}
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
        {arrows}
        {tester}
        {source}
        {target}
        {notebook}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
