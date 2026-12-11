import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  chip,
  frameAt,
  NAMES,
  outcome,
  rowY,
  visible,
  type Answer,
  type Box,
  type DnsKesifLayout,
  type Method,
  type NameState,
  type Stage,
} from '@/lib/dnskesif.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const FOUND = '#2f6f5e';
const FAKE = '#c2571a';
const BAD = '#b23a2b';
const ASK = '#6a4fa0';

type Labels = {
  readonly queries: string;
  readonly methods: Readonly<Record<Method, string>>;
  readonly answers: Readonly<Record<'nx' | 'refused' | 'records' | 'names' | 'joker', string>>;
  readonly zone: string;
  readonly touches: string;
  readonly noTouch: string;
  readonly states: Readonly<Record<NameState, string>>;
  readonly result: string;
  readonly summary: string;
  readonly fake: string;
  readonly leak: string;
  readonly refused: string;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'sorgu', string>>;
};

// Sahnede seçilebilen parçalar: sorgular, bölge ve sonuç.
export const DNSKESIF_PARTS = ['sorgular', 'bolge', 'sonuc'] as const;

// Cevabın metni ve rengi: adres, yok, joker, red ya da sayı.
function answerText(a: Answer, labels: Labels) {
  switch (a.kind) {
    case 'ip':
      return { text: a.ip, color: FOUND };
    case 'nx':
      return { text: labels.answers.nx, color: MUTED };
    case 'joker':
      return { text: fill(labels.answers.joker, { ip: a.ip }), color: FAKE };
    case 'refused':
      return { text: labels.answers.refused, color: BAD };
    case 'records':
      return { text: fill(labels.answers.records, { n: a.n }), color: FOUND };
    case 'names':
      return { text: fill(labels.answers.names, { n: a.n }), color: FOUND };
  }
}

// Solda sorgular ve cevapları, sağda bölgenin yedi adı ve ad sunucusunun gördüğü sorgu sayısı, altta sonuç.
// Bulunan ad yeşil dolar, test bitince bulunamayanlar kesik çizilir.
export default function DnsKesifSahnesi({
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
  layout: DnsKesifLayout;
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

  // Sorgular: başlıkta yöntem; her satırda soru solda, cevap sağda.
  const Q = v.queries;
  const qx = Q[0] + v.pad;
  const queries = (
    <>
      {frame('sorgular', Q)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={qx} y={rowY(v, Q, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {on ? labels.methods[p.method] : labels.queries}
        </text>
        {o.queries.slice(0, see.asked).map((x, k) => {
          const y = rowY(v, Q, 1 + k);
          const a = k < see.answered ? answerText(x.answer, labels) : null;
          return (
            <g key={x.ask}>
              <text x={qx} y={y} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={ASK}>
                {x.ask}
              </text>
              {a && (
                <text x={Q[1] - v.pad} y={y} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={a.color} textAnchor="end">
                  {a.text}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {ring('sorgular', Q)}
    </>
  );

  // Bölge: yedi ad kartı ve ad sunucusunun gördüğü sorgu sayısı.
  const Z = v.zone;
  const zx = Z[0] + v.pad;
  const chipStyle = (s: NameState) =>
    s === 'bulundu' ? { fill: FOUND, stroke: FOUND, text: '#fff', dash: undefined } : s === 'kacti' ? { fill: '#fff', stroke: BAD, text: BAD, dash: '4 3' } : { fill: PAPER, stroke: LINE, text: MUTED, dash: undefined };
  const zone = (
    <>
      {frame('bolge', Z)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={zx} y={rowY(v, Z, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.zone}
        </text>
        <text x={zx} y={rowY(v, Z, 1)} fontSize={fs - 2} fontWeight={700} fill={on && o.touches === 0 ? FOUND : see.touches ? ASK : MUTED}>
          {on && o.touches === 0 ? labels.noTouch : fill(labels.touches, { q: see.touches })}
        </text>
        {NAMES.map((n, k) => {
          const b = chip(v, k);
          const s = see.names[n];
          const c = chipStyle(s);
          return (
            <g key={n}>
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={6} fill={c.fill} stroke={c.stroke} strokeWidth={1.5} strokeDasharray={c.dash} />
              <text x={b[0] + 6} y={(b[2] + b[3]) / 2 + (fs - 2) * 0.36} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={c.text}>
                {n}
              </text>
            </g>
          );
        })}
      </g>
      {ring('bolge', Z)}
    </>
  );

  // Sonuç: bulunan ad sayısı, sahte sonuç, sızıntı ya da red.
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
            <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={o.found.length ? FOUND : BAD}>
              {o.refused ? labels.refused : fill(labels.summary, { n: o.found.length, t: NAMES.length })}
            </text>
            {o.fake.length > 0 && (
              <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={FAKE}>
                {fill(labels.fake, { n: o.fake.length })}
              </text>
            )}
            {o.leak && (
              <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={BAD}>
                {labels.leak}
              </text>
            )}
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={o.touches ? ASK : FOUND}>
              {o.touches ? fill(labels.touches, { q: o.touches }) : labels.noTouch}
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
        {queries}
        {zone}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
