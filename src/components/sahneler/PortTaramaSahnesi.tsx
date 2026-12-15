import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  chip,
  DB_PORT,
  frameAt,
  otherY,
  outcome,
  portsOf,
  protoOf,
  rowY,
  SCANNER_IP,
  TARGET_IP,
  visible,
  type Answer,
  type Box,
  type Firewall,
  type PortTaramaLayout,
  type PortView,
  type Proto,
  type Scan,
  type Stage,
} from '@/lib/porttarama.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const OPEN = '#2f6f5e';
const FILTER = '#c2571a';
const BAD = '#b23a2b';
const ASK = '#6a4fa0';
const BRICK = '#a4552f';

type Labels = {
  readonly scanner: string;
  readonly target: string;
  readonly scans: Readonly<Record<Scan, string>>;
  readonly ask: Readonly<Record<Proto, string>>;
  readonly answers: Readonly<Record<Answer, string>>;
  readonly firewalls: Readonly<Record<Firewall, string>>;
  readonly states: Readonly<Record<PortView, string>>;
  readonly other: Readonly<Record<Proto, string>>;
  readonly result: string;
  readonly open: string;
  readonly filtered: string;
  readonly openFiltered: string;
  readonly leak: string;
  readonly waits: string;
  readonly noWait: string;
  readonly connections: string;
  readonly half: string;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'tarama', string>>;
};

// Sahnede seçilebilen parçalar: tarayıcı, duvar, hedef ve sonuç.
export const PORTTARAMA_PARTS = ['tarayici', 'duvar', 'hedef', 'sonuc'] as const;

const answerColor = (a: Answer) => (a === 'synack' || a === 'baglandi' || a === 'udp' ? OPEN : a === 'yok' || a === 'yasak' ? FILTER : MUTED);
// Port satırının görünüşü: açık yeşil dolu, kapalı gri, filtreli turuncu, açık|filtreli turuncu kesik.
function chipStyle(s: PortView) {
  switch (s) {
    case 'acik':
      return { fill: OPEN, stroke: OPEN, text: '#fff', dash: undefined };
    case 'kapali':
      return { fill: '#e4e2dd', stroke: MUTED, text: INK, dash: undefined };
    case 'filtreli':
      return { fill: '#fbeadf', stroke: FILTER, text: FILTER, dash: undefined };
    case 'acik-filtreli':
      return { fill: '#fff', stroke: FILTER, text: FILTER, dash: '4 3' };
    case 'bekliyor':
      return { fill: '#fff', stroke: ASK, text: ASK, dash: '2 3' };
    default:
      return { fill: PAPER, stroke: LINE, text: MUTED, dash: undefined };
  }
}

// Solda tarayıcının sondaları ve gelen cevaplar, ortada güvenlik duvarı, sağda hedefin portları, altta sonuç.
// Duvar varsa izinsiz portlara giden sonda duvarda kalır; portun durumu cevaptan çıkarılır.
export default function PortTaramaSahnesi({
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
  layout: PortTaramaLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const on = st.show === 'tarama';
  const proto = protoOf(p.scan);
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

  // Tarayıcı: başlıkta tarama türü; her satırda sonda solda, cevap sağda.
  const P = v.probes;
  const px = P[0] + v.pad;
  const probes = (
    <>
      {frame('tarayici', P)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={px} y={rowY(v, P, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {fill(labels.scanner, { ip: SCANNER_IP })}
        </text>
        <text x={px} y={rowY(v, P, 1)} fontSize={fs - 1} fontWeight={700} fill={ASK}>
          {labels.scans[p.scan]}
        </text>
        {o.probes.slice(0, see.sent).map((x, k) => {
          const y = rowY(v, P, 2 + k);
          const state = see.ports[x.port.port];
          const shown = state !== 'bilinmiyor' && state !== 'bekliyor';
          return (
            <g key={x.port.port}>
              <text x={px} y={y} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={ASK}>
                {fill(labels.ask[proto], { p: x.port.port })}
              </text>
              {shown && (
                <text x={P[1] - v.pad} y={y} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={answerColor(x.answer)} textAnchor="end">
                  {labels.answers[x.answer]}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {ring('tarayici', P)}
    </>
  );

  // Duvar: tuğla sırası; yoksa kesik bir boşluk çizgisi.
  const W = v.wall;
  const brickH = narrow ? 10 : 14;
  const bricks = Math.floor((W[3] - W[2]) / brickH);
  const wall = (
    <>
      {pick('duvar', <rect x={W[0]} y={W[2]} width={W[1] - W[0]} height={W[3] - W[2]} rx={3} fill={PAPER} stroke="none" />)}
      <g pointerEvents="none">
        {p.fw === 'yok' ? (
          <line x1={(W[0] + W[1]) / 2} y1={W[2] + 4} x2={(W[0] + W[1]) / 2} y2={W[3] - 4} stroke={LINE} strokeWidth={2} strokeDasharray="3 5" />
        ) : (
          Array.from({ length: bricks }, (_, k) => (
            <rect
              key={k}
              x={W[0] + (k % 2 ? 0 : 2)}
              y={W[2] + k * brickH + 1}
              width={W[1] - W[0] - 2}
              height={brickH - 2}
              rx={2}
              fill={p.fw === 'dusur' ? BRICK : '#d98a4f'}
              stroke="#fff"
              strokeWidth={1}
            />
          ))
        )}
      </g>
      {ring('duvar', W)}
    </>
  );

  // Hedef: başlık, duvarın ayarı, taranan protokolün port satırları ve taranmayanın notu.
  const T = v.target;
  const tx = T[0] + v.pad;
  const ports = portsOf(proto);
  const target = (
    <>
      {frame('hedef', T)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={tx} y={rowY(v, T, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {fill(labels.target, { ip: TARGET_IP })}
        </text>
        <text x={tx} y={rowY(v, T, 1)} fontSize={fs - 2} fontWeight={700} fill={p.fw === 'yok' ? MUTED : BRICK}>
          {labels.firewalls[p.fw]}
        </text>
        {ports.map((port, k) => {
          const b = chip(v, k);
          const s: PortView = see.ports[port.port] ?? 'bilinmiyor';
          const c = chipStyle(s);
          const mid = (b[2] + b[3]) / 2 + (fs - 2) * 0.36;
          const blocked = p.fw !== 'yok' && !port.allowed;
          return (
            <g key={port.port}>
              <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={6} fill={c.fill} stroke={c.stroke} strokeWidth={1.5} strokeDasharray={c.dash} />
              {blocked && <rect x={b[0]} y={b[2]} width={4} height={b[3] - b[2]} rx={2} fill={BRICK} />}
              <text x={b[0] + 8} y={mid} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={c.text}>
                {`${port.port} ${port.service}`}
              </text>
              <text x={b[1] - 6} y={mid} fontSize={fs - 2} fontWeight={800} fill={c.text} textAnchor="end">
                {labels.states[s]}
              </text>
            </g>
          );
        })}
        <text x={tx} y={otherY(v)} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
          {labels.other[proto === 'tcp' ? 'udp' : 'tcp']}
        </text>
      </g>
      {ring('hedef', T)}
    </>
  );

  // Sonuç: port sayıları, sızıntı ya da filtreli portlar, zaman aşımı ve bağlantı.
  const R = v.result;
  const rx = R[0] + v.pad;
  const mid = (R[0] + R[1]) / 2;
  const c = o.count;
  const side = o.leak
    ? { text: fill(labels.leak, { p: DB_PORT }), color: BAD }
    : c.filtreli || c['acik-filtreli']
      ? {
          text: [c.filtreli ? fill(labels.filtered, { f: c.filtreli }) : '', c['acik-filtreli'] ? fill(labels.openFiltered, { o: c['acik-filtreli'] }) : ''].filter(Boolean).join(' · '),
          color: FILTER,
        }
      : null;
  const conn = p.scan === 'connect' ? fill(labels.connections, { c: o.connections }) : p.scan === 'syn' ? labels.half : null;
  const result = (
    <>
      {frame('sonuc', R)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.result}
        </text>
        {see.done ? (
          <>
            <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={OPEN}>
              {fill(labels.open, { a: c.acik, k: c.kapali })}
            </text>
            {side && (
              <text x={mid} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={800} fill={side.color}>
                {side.text}
              </text>
            )}
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={o.waits ? FILTER : OPEN}>
              {o.waits ? fill(labels.waits, { w: o.waits }) : labels.noWait}
            </text>
            {conn && (
              <text x={mid} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={p.scan === 'connect' ? ASK : OPEN}>
                {conn}
              </text>
            )}
          </>
        ) : (
          <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {on && see.waits ? fill(labels.waits, { w: see.waits }) : labels.waiting}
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
        {probes}
        {wall}
        {target}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
