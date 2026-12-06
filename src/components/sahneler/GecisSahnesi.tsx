import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import {
  boxOf,
  carries,
  hopPoint,
  hopPosition,
  linkPoints,
  LINKS,
  NODES,
  packetParts,
  packetWidth,
  PACKET_H,
  PATH,
  stackOf,
  statusAt,
  waveAt,
  LINK_MTU,
  type Carry,
  type GecisPlan,
  type GecisView,
  type LinkId,
  type NodeId,
  type PartKey,
  type PlacedHop,
  type Point,
} from '@/lib/gecis.ts';
import type { FrameSpec } from '@/lib/cerceve.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// IPv4 kehribar, IPv6 mavi; tünelde paket kehribar bir kabın içinde mavi durur.
const V4 = { fill: '#fff1cf', line: '#a8740f', text: '#6e4b06' };
const V6 = { fill: '#dfeaf8', line: '#2b5d9e', text: '#1d406e' };
const OTHER = { fill: '#eef1f4', line: '#7b8794', text: '#33404d' };
const TUNNEL = '#c08a1a';

export interface GecisSceneLabels {
  readonly names: Readonly<Record<NodeId, string>>;
  readonly dual: string;
  readonly v4: string;
  readonly v6: string;
  readonly broken: string;
  readonly nat64: string;
  readonly dns64: string;
  readonly legendBoth: string;
  readonly legendV4: string;
  readonly legendV6: string;
  readonly legendTunnel: string;
  readonly tunnel: string;
  readonly strip: string;
  readonly stripOver: string;
  readonly stripEmpty: string;
  readonly data: string;
  readonly quote: string;
}

export const GECIS_PARTS = [...NODES, ...LINKS] as const;

const pointAt = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

// Çizginin iki yanına r kadar açılan dörtgen; ince çizgi tek başına tıklanacak kadar büyük değildir.
const hitArea = (p: Point, q: Point, r: number) => {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const [nx, ny] = [((q[1] - p[1]) / len) * r, ((p[0] - q[0]) / len) * r];
  return [
    [p[0] + nx, p[1] + ny],
    [q[0] + nx, q[1] + ny],
    [q[0] - nx, q[1] - ny],
    [p[0] - nx, p[1] - ny],
  ]
    .map((x) => x.join(','))
    .join(' ');
};

// Bağlantının çizgisi: iki sürümü taşıyan düz siyah, yalnız IPv4 kesik kehribar, yalnız IPv6 noktalı mavi.
const LINE_STYLE = {
  both: { stroke: INK, dash: undefined },
  v4: { stroke: V4.line, dash: '9 5' },
  v6: { stroke: V6.line, dash: '2 5' },
} as const;

const partStyle = (k: PartKey) => (k === 'ipv4' ? V4 : k === 'ipv6' ? V6 : OTHER);

// Paketin bulunduğu bağlantıdaki kabı.
export const carryAt = (hop: PlacedHop, progress: number): Carry => (hop.legs[hopPosition(hop, progress).leg] as { carry: Carry }).carry;

// Yol üstünde istemci, dört router ve sunucu, yanda DNS sunucusu. Saat ilerledikçe paket bağlantıdan bağlantıya
// geçer; her bağlantıda o bağlantıdaki kabıyla çizilir. Altta gösterilen paketin katmanları ve bayt sayısı durur.
export default function GecisSahnesi({
  plan,
  now,
  selection,
  title,
  layout: v,
  labels,
  shown,
}: {
  plan: GecisPlan;
  now: number;
  selection: Selection;
  title: string;
  layout: GecisView;
  labels: GecisSceneLabels;
  // Şeritte gösterilen paketin çerçevesi; sığmayan paket gösteriliyorsa over doğrudur.
  shown: { frame: FrameSpec; over: boolean } | null;
}) {
  const run = plan.run;
  const p = run.params;
  const { wave, progress } = waveAt(now);
  const current = plan.hops.filter((h) => h.at === wave);
  const arrived = progress >= 1;
  const selected = selection.selected;
  const status = statusAt(run, now);
  const widest = Math.max(0, ...current.map((h) => packetWidth(h.label, v.font)));

  const linkLine = (link: LinkId) => {
    const [a, b] = linkPoints(link, v);
    const c = carries(p, link);
    const style = c.v4 && c.v6 ? LINE_STYLE.both : c.v4 ? LINE_STYLE.v4 : c.v6 ? LINE_STYLE.v6 : null;
    return (
      <Pick key={link} id={link} selection={selection}>
        <g>
          <polygon points={hitArea(a, b, 10)} fill="transparent" />
          {style ? (
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={style.stroke} strokeWidth={3} strokeDasharray={style.dash} strokeLinecap={style.dash === '2 5' ? 'round' : 'butt'} />
          ) : (
            // Ortak sürüm yok: bağlantı ortasından kopuk çizilir.
            <g>
              <line x1={a[0]} y1={a[1]} x2={pointAt(a, b, 0.4)[0]} y2={pointAt(a, b, 0.4)[1]} stroke={SIGNAL.dropped} strokeWidth={3} strokeDasharray="5 4" />
              <line x1={b[0]} y1={b[1]} x2={pointAt(b, a, 0.4)[0]} y2={pointAt(b, a, 0.4)[1]} stroke={SIGNAL.dropped} strokeWidth={3} strokeDasharray="5 4" />
            </g>
          )}
        </g>
      </Pick>
    );
  };

  // Tünel, uçları arasındaki yolun üstünde geniş, yarı saydam bir boru gibi durur.
  const tube = (() => {
    const t = run.tunnel;
    if (!t) return null;
    const nodes = PATH.slice(PATH.indexOf(t.entry), PATH.indexOf(t.exit) + 1);
    const d = nodes.map((n, i) => `${i === 0 ? 'M' : 'L'} ${v.node[n][0]} ${v.node[n][1]}`).join(' ');
    const [m0, m1] = [v.node.r2, v.node.r3];
    const mid = pointAt(m0, m1, 0.5);
    return (
      <g pointerEvents="none" aria-hidden="true">
        <path d={d} fill="none" stroke={TUNNEL} strokeOpacity={0.18} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
        <text x={mid[0]} y={mid[1] - 22} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill="#7a560c">
          {labels.tunnel}
        </text>
      </g>
    );
  })();

  const statusOf = (n: NodeId): { text: string; color: string } => {
    if (n === 'sunucu' && p.server === 'broken') return { text: labels.broken, color: SIGNAL.dropped };
    const s = stackOf(p, n);
    return { text: s === 'dual' ? labels.dual : s === 'v4' ? labels.v4 : labels.v6, color: s === 'v4' ? V4.text : s === 'v6' ? V6.text : INK };
  };
  // Yalnız IPv6 ağında R1 NAT64, DNS sunucusu DNS64 olarak çalışır; kutunun üstünde küçük bir etiket durur.
  const roleOf = (n: NodeId) => (p.client === 'v6' && n === 'r1' ? labels.nat64 : p.client === 'v6' && n === 'dns' ? labels.dns64 : null);

  const badge = (x: number, y: number, ok: boolean, key: string) => (
    <g key={key} aria-hidden="true" pointerEvents="none">
      <circle cx={x} cy={y} r={10} fill={ok ? SIGNAL.reply : SIGNAL.dropped} stroke="#fff" strokeWidth={2} />
      {ok ? (
        <path d={`M ${x - 5} ${y} l 3.5 3.5 l 6 -7`} fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d={`M ${x - 4} ${y - 4} l 8 8 m 0 -8 l -8 8`} stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
      )}
    </g>
  );

  // Bu dalgada paketin atıldığı düğümler; paket vardıktan sonra işaretlenir.
  const dropped = new Set(current.filter((h) => h.end === 'drop' && arrived).map((h) => (h.legs.at(-1) as { to: NodeId }).to));

  const nodeBox = (n: NodeId) => {
    const [x, y] = v.node[n];
    const [bw, bh] = boxOf(v, n);
    const s = statusOf(n);
    const role = roleOf(n);
    return (
      <g key={n}>
        <Pick id={n} selection={selection}>
          <g>
            <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={10} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={x} y={y - 3} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font + 1} fill={INK}>
              {`${labels.names[n]} `}
            </text>
          </g>
        </Pick>
        <text x={x} y={y + bh / 2 - 9} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 3} fill={s.color} pointerEvents="none">
          {`${s.text} `}
        </text>
        {role && (
          <g pointerEvents="none" aria-hidden="true">
            <rect x={x - 26} y={y - bh / 2 - 9} width={52} height={16} rx={8} fill={V6.fill} stroke={V6.line} strokeWidth={1.2} />
            <text x={x} y={y - bh / 2 + 3} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={v.font - 4} fill={V6.text}>
              {role}
            </text>
          </g>
        )}
        {dropped.has(n) && badge(x + bw / 2 - 3, y - bh / 2 + 3, false, `dusme-${n}`)}
        {n === 'istemci' && status !== 'waiting' && badge(x + bw / 2 - 3, y - bh / 2 + 3, status === 'connected', 'sonuc')}
      </g>
    );
  };

  const packet = (hop: PlacedHop) => {
    const [x, y] = hopPoint(hop, progress, v, widest);
    const carry = carryAt(hop, progress);
    const w = packetWidth(hop.label, v.font);
    const id = `paket-${hop.index}`;
    const lostHere = hop.end === 'lost' && arrived;
    const c = carry === 'v4' ? V4 : V6;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g opacity={lostHere ? 0.55 : 1}>
          {carry === '6in4' && <rect x={x - w / 2 - 5} y={y - PACKET_H / 2 - 4} width={w + 10} height={PACKET_H + 8} rx={7} fill={V4.fill} stroke={V4.line} strokeWidth={1.8} />}
          <rect x={x - w / 2} y={y - PACKET_H / 2} width={w} height={PACKET_H} rx={5} fill={c.fill} stroke={c.line} strokeWidth={1.8} />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={v.font - 2} fill={c.text}>
            {`${hop.label} `}
          </text>
          {lostHere && badge(x + w / 2 + 4, y - PACKET_H / 2, false, `kayip-${hop.index}`)}
        </g>
      </Pick>
    );
  };

  // Çizgi türlerinin açıklaması, U'nun içinde üstte.
  const legend = (() => {
    const [x, y0] = v.legend;
    const rows = [
      { key: 'iki', text: labels.legendBoth, node: <line x1={x} y1={0} x2={x + 24} y2={0} stroke={INK} strokeWidth={3} /> },
      { key: 'v4', text: labels.legendV4, node: <line x1={x} y1={0} x2={x + 24} y2={0} stroke={V4.line} strokeWidth={3} strokeDasharray="9 5" /> },
      { key: 'v6', text: labels.legendV6, node: <line x1={x} y1={0} x2={x + 24} y2={0} stroke={V6.line} strokeWidth={3} strokeDasharray="2 5" strokeLinecap="round" /> },
      { key: 'tunel', text: labels.legendTunnel, node: <line x1={x + 4} y1={0} x2={x + 20} y2={0} stroke={TUNNEL} strokeOpacity={0.3} strokeWidth={12} strokeLinecap="round" /> },
    ];
    return (
      <g pointerEvents="none" aria-hidden="true">
        {rows.map((r, i) => (
          <g key={r.key} transform={`translate(0 ${y0 + 8 + i * 16})`}>
            {r.node}
            <text x={x + 32} y={4} fontFamily={UI} fontSize={v.font - 3} fill={INK}>
              {r.text}
            </text>
          </g>
        ))}
      </g>
    );
  })();

  // Paketin katmanları soldan sağa, her biri bayt sayısıyla; IPv4 kehribar, IPv6 mavi.
  const strip = (() => {
    const top = v.stripTop;
    const base = (
      <line x1={12} y1={top - 12} x2={v.width - 12} y2={top - 12} stroke={INK} strokeOpacity={0.2} />
    );
    if (!shown) {
      return (
        <g pointerEvents="none">
          {base}
          <text x={12} y={top + 6} fontFamily={UI} fontSize={v.font - 1} fill={MUTED}>
            {labels.stripEmpty}
          </text>
        </g>
      );
    }
    const parts = packetParts(shown.frame);
    const total = parts.reduce((s, x) => s + x.bytes, 0);
    const over = total > LINK_MTU;
    const font = v.font - 2;
    const name = (k: PartKey) => (k === 'data' ? labels.data : k === 'quote' ? labels.quote : k === 'icmpv6' ? 'ICMPv6' : k.toUpperCase().replace('V', 'v'));
    const texts = parts.map((part) => `${name(part.key)} ${part.bytes}`);
    const widths = texts.map((t) => t.length * font * 0.6 + 16);
    // Her kutunun solu, kendinden önceki kutuların genişliği ve 4 piksellik aralıkların toplamıdır.
    const lefts = widths.map((_, i) => widths.slice(0, i).reduce((s, w) => s + w + 4, 12));
    const boxes = parts.map((part, i) => {
      const text = texts[i] as string;
      const w = widths[i] as number;
      const x = lefts[i] as number;
      const s = partStyle(part.key);
      const node = (
        <g key={`${part.key}-${i}`}>
          <rect x={x} y={top + 14} width={w} height={26} rx={4} fill={s.fill} stroke={s.line} strokeWidth={1.4} strokeDasharray={part.key === 'data' || part.key === 'quote' ? '4 3' : undefined} />
          <text x={x + w / 2} y={top + 31} textAnchor="middle" fontFamily={MONO} fontSize={font} fill={s.text}>
            {text}
          </text>
        </g>
      );
      return node;
    });
    return (
      <g pointerEvents="none">
        {base}
        <text x={12} y={top + 4} fontFamily={UI} fontWeight={650} fontSize={v.font - 1} fill={over ? SIGNAL.dropped : INK}>
          {fill(shown.over ? labels.stripOver : labels.strip, { n: total, mtu: LINK_MTU })}
        </text>
        {boxes}
      </g>
    );
  })();

  const highlight = (() => {
    if (!selected) return null;
    const box = (cx: number, cy: number, w: number, h: number, r = 12) => (
      <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={r} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if ((NODES as readonly string[]).includes(selected)) {
      const n = selected as NodeId;
      const [bw, bh] = boxOf(v, n);
      return box(v.node[n][0], v.node[n][1], bw, bh);
    }
    if ((LINKS as readonly string[]).includes(selected)) {
      const [a, b] = linkPoints(selected as LinkId, v);
      return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={HIGHLIGHT} strokeWidth={14} strokeOpacity={0.3} strokeLinecap="round" pointerEvents="none" />;
    }
    const hop = current.find((h) => `paket-${h.index}` === selected);
    if (!hop) return null;
    const [x, y] = hopPoint(hop, progress, v, widest);
    const w = packetWidth(hop.label, v.font) + (carryAt(hop, progress) === '6in4' ? 10 : 0);
    return box(x, y, w, PACKET_H + (carryAt(hop, progress) === '6in4' ? 8 : 0), 8);
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {tube}
      {LINKS.map(linkLine)}
      {NODES.map(nodeBox)}
      {legend}
      {strip}
      <g data-odak="">{current.map(packet)}</g>
      {highlight}
    </svg>
  );
}

