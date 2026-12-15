import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ADDRESS,
  addressY,
  ANSWER_IP,
  frameAt,
  link,
  nameY,
  NODES,
  outcome,
  RECORD,
  rowY,
  SERVERS,
  visible,
  type Box,
  type DnsCozumLayout,
  type MsgKind,
  type Node,
  type Stage,
} from '@/lib/dnscozum.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const GOOD = '#2f6f5e';
const BAD = '#b23a2b';
const REFER = '#c2571a';
const ASK = '#6a4fa0';
export const KIND_COLOR: Readonly<Record<MsgKind, string>> = { sorgu: ASK, yonlendirme: REFER, cevap: GOOD, yok: BAD };

type Labels = {
  readonly nodes: Readonly<Record<Node, string>>;
  readonly idle: string;
  readonly cache: string;
  readonly empty: string;
  readonly ttl: string;
  readonly expired: string;
  readonly result: string;
  readonly waiting: string;
  readonly messages: string;
  readonly time: string;
  readonly outside: string;
  readonly noOutside: string;
  readonly foot: Readonly<Record<'hazir' | 'sorgu', string>>;
};

// Sahnede seçilebilen parçalar: beş cihaz, önbellek ve sonuç.
export const DNSCOZUM_PARTS = [...NODES, 'onbellek', 'sonuc'] as const;

// Üstte ağ: istemci çözümleyiciye, çözümleyici üç sunucuya bağlı. Gönderilen mesaj çizgi boyunca giden bir nokta,
// durum satırında da numarası, yönü ve içeriği yazar. Bu çözümlemede sorulmayan sunucu soluk kalır.
// Altta solda çözümleyicinin önbelleği, sağda sonuç.
export default function DnsCozumSahnesi({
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
  layout: DnsCozumLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const o = outcome(st.p);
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

  // Ağ: önce çizgiler, sonra cihazlar, en üstte giden mesaj.
  const N = v.net;
  const contacted = (n: Node) => !on || o.msgs.some((m) => m.from === n || m.to === n);
  const msg = see.current >= 0 ? o.msgs[see.current] : undefined;
  const status = msg ? `${see.current + 1} ${labels.nodes[msg.from]} → ${labels.nodes[msg.to]}: ${msg.label}` : fill(labels.idle, { ad: o.name });
  const pairs: [Node, Node][] = [['istemci', 'cozumleyici'], ...SERVERS.map((s): [Node, Node] => ['cozumleyici', s])];
  const net = (
    <>
      <rect x={N[0]} y={N[2]} width={N[1] - N[0]} height={N[3] - N[2]} rx={10} fill="#fff" stroke={LINE} />
      <g pointerEvents="none">
        <text x={N[0] + v.pad} y={rowY(v, N, 0)} fontFamily={MONO} fontSize={fs - 1} fontWeight={700} fill={msg ? KIND_COLOR[msg.kind] : MUTED}>
          {status}
        </text>
        {pairs.map(([a, b]) => {
          const [x1, y1, x2, y2] = link(v, a, b);
          const used = see.used.has(a) && see.used.has(b);
          return <line key={b} x1={x1} y1={y1} x2={x2} y2={y2} stroke={used ? INK : LINE} strokeWidth={used ? 2 : 1.5} strokeDasharray={used ? undefined : '5 4'} />;
        })}
      </g>
      {NODES.map((n) => {
        const b = v.nodes[n];
        const cx = (b[0] + b[1]) / 2;
        return (
          <g key={n} opacity={contacted(n) ? 1 : 0.4}>
            {pick(n, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={8} fill={n === 'cozumleyici' ? PAPER : '#fff'} stroke={INK} strokeWidth={1.5} />)}
            <g pointerEvents="none" textAnchor="middle">
              <text x={cx} y={nameY(b)} fontFamily={UI} fontSize={fs} fontWeight={800} fill={INK}>
                {labels.nodes[n]}
              </text>
              <text x={cx} y={addressY(v, b)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
                {ADDRESS[n]}
              </text>
            </g>
            {ring(n, b)}
          </g>
        );
      })}
      {msg && see.travel < 1 && (() => {
        const [x1, y1, x2, y2] = link(v, msg.from, msg.to);
        const forward = v.nodes[msg.from][0] < v.nodes[msg.to][0];
        const t = forward ? see.travel : 1 - see.travel;
        return <circle cx={x1 + (x2 - x1) * t} cy={y1 + (y2 - y1) * t} r={narrow ? 4.5 : 6} fill={KIND_COLOR[msg.kind]} stroke="#fff" strokeWidth={1.5} pointerEvents="none" />;
      })()}
    </>
  );

  // Önbellek: kayıt solda, kalan TTL ya da süresinin dolduğu sağda; yeni gelen kayıt yeşil.
  const C = v.cache;
  const cx = C[0] + v.pad;
  const cache = (
    <>
      {frame('onbellek', C)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={cx} y={rowY(v, C, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.cache}
        </text>
        {see.rows.every((r) => r === null) && (
          <text x={cx} y={rowY(v, C, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {labels.empty}
          </text>
        )}
        {see.rows.map((r, k) => {
          if (!r) return null;
          const y = rowY(v, C, 1 + k);
          const color = r.state === 'yeni' ? GOOD : r.state === 'doldu' ? MUTED : INK;
          return (
            <g key={r.key} fontFamily={MONO} fontSize={fs - 2} fontWeight={700}>
              <text x={cx} y={y} fill={color} textDecoration={r.state === 'doldu' ? 'line-through' : undefined}>
                {RECORD[r.key].text}
              </text>
              <text x={C[1] - v.pad} y={y} fill={r.state === 'doldu' ? BAD : color} textAnchor="end">
                {r.state === 'doldu' ? labels.expired : fill(labels.ttl, { s: r.left })}
              </text>
            </g>
          );
        })}
      </g>
      {ring('onbellek', C)}
    </>
  );

  // Sonuç: cevap, mesaj sayısı, süre ve dışarıya giden sorgu.
  const R = v.result;
  const rx = R[0] + v.pad;
  const result = (
    <>
      {frame('sonuc', R)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.result}
        </text>
        {see.done ? (
          <>
            <text x={rx} y={rowY(v, R, 1)} fontFamily={MONO} fontSize={fs - 1} fontWeight={800} fill={o.found ? GOOD : BAD}>
              {o.found ? ANSWER_IP : 'NXDOMAIN'}
            </text>
            <text x={rx} y={rowY(v, R, 2)} fontSize={fs - 1} fontWeight={700} fill={INK}>
              {fill(labels.messages, { m: o.msgs.length })}
            </text>
            <text x={rx} y={rowY(v, R, 3)} fontSize={fs - 1} fontWeight={700} fill={INK}>
              {fill(labels.time, { ms: o.ms })}
            </text>
            <text x={rx} y={rowY(v, R, 4)} fontSize={fs - 1} fontWeight={700} fill={o.outside ? ASK : GOOD}>
              {o.outside ? fill(labels.outside, { d: o.outside }) : labels.noOutside}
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
        {net}
        {cache}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
