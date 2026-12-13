import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ACTIVE_PROBES,
  frameAt,
  hostRow,
  HOSTS,
  INITIAL_TTL,
  outcome,
  rowY,
  visible,
  type Box,
  type Family,
  type Finding,
  type IsTespitLayout,
  type Method,
  type Stage,
} from '@/lib/istespit.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const GOOD = '#2f6f5e';
const BAD = '#b23a2b';
const PROBE = '#6a4fa0';
const WARN = '#c2571a';

type HostState = 'dogru' | 'yanlis' | 'bilinmiyor';
type Labels = {
  readonly hosts: string;
  readonly methods: Readonly<Record<Method, string>>;
  readonly families: Readonly<Record<Family, string>>;
  readonly evidence: Readonly<Record<'ttl' | 'aktif' | 'pasif' | 'yok', string>>;
  readonly unknown: string;
  readonly states: Readonly<Record<HostState, string>>;
  readonly result: string;
  readonly correct: string;
  readonly wrong: string;
  readonly packets: string;
  readonly noPackets: string;
  readonly alarm: string;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'tespit', string>>;
};

// Sahnede seçilebilen parçalar: hedefler ve sonuç.
export const ISTESPIT_PARTS = ['hedefler', 'sonuc'] as const;

export const stateOf = (f: Finding): HostState => (f.guess === null ? 'bilinmiyor' : f.correct ? 'dogru' : 'yanlis');
// Hedef satırının ikinci satırı: yöntemin baktığı kanıt.
export function evidenceText(f: Finding, method: Method, labels: { readonly evidence: Labels['evidence'] }) {
  if (method === 'ttl') return fill(labels.evidence.ttl, { o: f.observed, i: INITIAL_TTL[f.guess ?? 'ag'] });
  if (method === 'aktif') return fill(labels.evidence.aktif, { k: ACTIVE_PROBES });
  return f.guess === null ? labels.evidence.yok : labels.evidence.pasif;
}
export const stateText = (f: Finding, labels: { readonly states: Labels['states']; readonly families: Labels['families'] }) => fill(labels.states[stateOf(f)], { os: labels.families[f.host.os] });

// Ağ cihazı anteni olan bir kutu, sunucu ise raf çizgili bir kutu olarak çizilir.
function Icon({ x, y, size, router }: { x: number; y: number; size: number; router: boolean }) {
  const h = size * 0.8;
  return router ? (
    <g>
      <rect x={x} y={y + size * 0.35} width={size} height={h * 0.55} rx={3} fill="#fff" stroke={INK} strokeWidth={1.4} />
      <line x1={x + size * 0.25} y1={y + size * 0.35} x2={x + size * 0.15} y2={y} stroke={INK} strokeWidth={1.4} />
      <line x1={x + size * 0.75} y1={y + size * 0.35} x2={x + size * 0.85} y2={y} stroke={INK} strokeWidth={1.4} />
      <circle cx={x + size * 0.3} cy={y + size * 0.35 + h * 0.28} r={1.6} fill={GOOD} />
    </g>
  ) : (
    <g>
      <rect x={x} y={y} width={size} height={h} rx={3} fill="#fff" stroke={INK} strokeWidth={1.4} />
      <line x1={x + 3} y1={y + h / 3} x2={x + size - 3} y2={y + h / 3} stroke={INK} strokeWidth={1} />
      <line x1={x + 3} y1={y + (2 * h) / 3} x2={x + size - 3} y2={y + (2 * h) / 3} stroke={INK} strokeWidth={1} />
    </g>
  );
}

// Üstte üç hedef: her birinin simgesi, adı ve adresi, yöntemin baktığı kanıt, tahmin ve gerçekle karşılaştırma.
// Altta sonuç: doğru ve yanlış tahmin, gönderilen paket ve saldırı tespit uyarısı.
export default function IsTespitSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
  names,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: IsTespitLayout;
  labels: Labels;
  names: Readonly<Record<string, string>>;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const on = st.show === 'tespit';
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

  const H = v.hosts;
  const hosts = (
    <>
      {frame('hedefler', H)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={H[0] + v.pad} y={rowY(v, H, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {on ? labels.methods[p.method] : labels.hosts}
        </text>
        {o.findings.map((x, k) => {
          const b = hostRow(v, k);
          const view = see.hosts[x.host.id] ?? 'bekliyor';
          const s = stateOf(x);
          const color = view !== 'tahmin' ? LINE : s === 'dogru' ? GOOD : s === 'yanlis' ? BAD : MUTED;
          const tx = b[0] + 12 + v.icon;
          const y1 = b[2] + (b[3] - b[2]) * 0.4;
          const y2 = b[2] + (b[3] - b[2]) * 0.82;
          return (
            <g key={x.host.id}>
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={6} fill={view === 'tahmin' ? '#fff' : PAPER} stroke={color} strokeWidth={1.5} strokeDasharray={view === 'tahmin' && s === 'bilinmiyor' ? '4 3' : undefined} />
              <Icon x={b[0] + 6} y={(b[2] + b[3]) / 2 - v.icon / 2} size={v.icon} router={x.host.os === 'ag'} />
              <text x={tx} y={y1} fontSize={fs - 1} fontWeight={800} fill={INK}>
                {`${names[x.host.id] ?? x.host.id} `}
                <tspan fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
                  {x.host.ip}
                </tspan>
              </text>
              {view !== 'bekliyor' && (
                <text x={tx} y={y2} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={p.method === 'pasif' ? GOOD : PROBE}>
                  {evidenceText(x, p.method, labels)}
                </text>
              )}
              {view === 'tahmin' && (
                <>
                  <text x={b[1] - 8} y={y1} fontSize={fs - 1} fontWeight={800} fill={color} textAnchor="end">
                    {x.guess ? labels.families[x.guess] : labels.unknown}
                  </text>
                  <text x={b[1] - 8} y={y2} fontSize={fs - 2} fontWeight={700} fill={color} textAnchor="end">
                    {stateText(x, labels)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </g>
      {ring('hedefler', H)}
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
            <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={o.correct === HOSTS.length ? GOOD : INK}>
              {fill(labels.correct, { n: o.correct, t: HOSTS.length })}
            </text>
            {o.wrong.length > 0 && (
              <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={BAD}>
                {fill(labels.wrong, { w: o.wrong.length })}
              </text>
            )}
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={o.packets ? PROBE : GOOD}>
              {o.packets ? fill(labels.packets, { k: o.packets }) : labels.noPackets}
            </text>
            {o.alarm && (
              <text x={mid} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={800} fill={WARN}>
                {labels.alarm}
              </text>
            )}
          </>
        ) : (
          <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {on && see.packets ? fill(labels.packets, { k: see.packets }) : labels.waiting}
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
        {hosts}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
