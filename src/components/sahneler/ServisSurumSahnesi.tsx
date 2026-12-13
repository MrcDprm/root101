import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  card,
  frameAt,
  outcome,
  rowY,
  SERVICES,
  visible,
  type Box,
  type Finding,
  type Line,
  type Method,
  type ServisSurumLayout,
  type Stage,
} from '@/lib/servissurum.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const GOOD = '#2f6f5e';
const BAD = '#b23a2b';
const SCREEN = '#1f2a30';
const SCREEN_TEXT = '#d9e6df';
const SENT = '#b9a6e8';
const GOT = '#8fd3b0';
const QUIET = '#e0a36b';

type CardState = 'dogru' | 'yanlis' | 'bilinmiyor';
type Labels = {
  readonly screen: string;
  readonly methods: Readonly<Record<Method, string>>;
  readonly silent: string;
  readonly inventory: string;
  readonly unknown: string;
  readonly noVersion: string;
  readonly states: Readonly<Record<CardState, string>>;
  readonly result: string;
  readonly correct: string;
  readonly wrong: string;
  readonly versions: string;
  readonly connections: string;
  readonly noConnection: string;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'tespit', string>>;
};

// Sahnede seçilebilen parçalar: tarayıcının ekranı, envanter ve sonuç.
export const SERVISSURUM_PARTS = ['ekran', 'envanter', 'sonuc'] as const;

export const stateOf = (f: Finding): CardState => (f.found === null ? 'bilinmiyor' : f.correct ? 'dogru' : 'yanlis');
// Ekran satırı: tablodaki tahmin ve giden sonda sağa, gelen cevap ve sessizlik sola bakan okla yazılır.
export function lineText(l: Line, silent: string) {
  switch (l.kind) {
    case 'tablo':
    case 'giden':
      return `${l.port} → ${l.text}`;
    case 'gelen':
      return `${l.port} ← ${l.text}`;
    case 'sessiz':
      return `${l.port} ← ${silent}`;
  }
}
const lineColor = (l: Line) => (l.kind === 'giden' ? SENT : l.kind === 'sessiz' ? QUIET : l.kind === 'gelen' ? GOT : SCREEN_TEXT);

// Solda tarayıcının ekranı: port tablosundaki tahminler ya da servislerle konuşma. Sağda envanter: her portun
// bulunan servisi ve sürümü; kart, portun son satırı ekrana gelince dolar. Altta sonuç.
export default function ServisSurumSahnesi({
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
  layout: ServisSurumLayout;
  labels: Labels;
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

  // Ekran: koyu zeminde başlık ve satırlar.
  const S = v.screen;
  const sx = S[0] + v.pad;
  const screen = (
    <>
      {pick('ekran', <rect x={S[0]} y={S[2]} width={S[1] - S[0]} height={S[3] - S[2]} rx={10} fill={SCREEN} stroke={SCREEN} />)}
      <g pointerEvents="none" fontFamily={MONO}>
        <text x={sx} y={rowY(v, S, 0)} fontFamily={UI} fontSize={fs} fontWeight={800} fill="#fff">
          {on ? labels.methods[p.method] : labels.screen}
        </text>
        {o.lines.slice(0, see.shown).map((l, k) => (
          <text key={`${l.port}-${k}`} x={sx} y={rowY(v, S, 1 + k)} fontSize={fs - 2} fontWeight={600} fill={lineColor(l)}>
            {lineText(l, labels.silent)}
          </text>
        ))}
      </g>
      {ring('ekran', S)}
    </>
  );

  // Envanter: her port için iki satırlı kart.
  const I = v.inventory;
  const inventory = (
    <>
      {pick('envanter', <rect x={I[0]} y={I[2]} width={I[1] - I[0]} height={I[3] - I[2]} rx={10} fill="#fff" stroke={LINE} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={I[0] + v.pad} y={rowY(v, I, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.inventory}
        </text>
        {o.findings.map((x, k) => {
          const b = card(v, k);
          const ready = see.decided[x.service.port] ?? false;
          const s = stateOf(x);
          const color = !ready ? LINE : s === 'dogru' ? GOOD : s === 'yanlis' ? BAD : MUTED;
          const y1 = b[2] + (b[3] - b[2]) * 0.38;
          const y2 = b[2] + (b[3] - b[2]) * 0.82;
          return (
            <g key={x.service.port}>
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={6} fill={ready ? '#fff' : PAPER} stroke={color} strokeWidth={1.5} strokeDasharray={ready && s === 'bilinmiyor' ? '4 3' : undefined} />
              <text x={b[0] + 8} y={y1} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={INK}>
                {`${x.service.port} ${ready ? (x.found ?? labels.unknown) : ''}`}
              </text>
              {ready && (
                <>
                  <text x={b[0] + 8} y={y2} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={x.version ? GOOD : MUTED}>
                    {x.version ? `${x.service.product} ${x.version}` : labels.noVersion}
                  </text>
                  <text x={b[1] - 8} y={y2} fontSize={fs - 2} fontWeight={800} fill={color} textAnchor="end">
                    {labels.states[s]}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </g>
      {ring('envanter', I)}
    </>
  );

  // Sonuç: doğru servis, yanlış tahmin, bilinen sürüm ve bağlantı.
  const R = v.result;
  const rx = R[0] + v.pad;
  const mid = (R[0] + R[1]) / 2;
  const t = SERVICES.length;
  const result = (
    <>
      {pick('sonuc', <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke={LINE} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.result}
        </text>
        {see.done ? (
          <>
            <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={o.correct === t ? GOOD : INK}>
              {fill(labels.correct, { n: o.correct, t })}
            </text>
            {o.wrong.length > 0 && (
              <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={BAD}>
                {fill(labels.wrong, { w: o.wrong.length })}
              </text>
            )}
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={o.versions ? GOOD : MUTED}>
              {fill(labels.versions, { v: o.versions, t })}
            </text>
            <text x={mid} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
              {o.connections ? fill(labels.connections, { c: o.connections }) : labels.noConnection}
            </text>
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
        {screen}
        {inventory}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
