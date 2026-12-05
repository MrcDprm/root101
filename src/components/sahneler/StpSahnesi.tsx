import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import {
  badgePoint,
  beliefsAt,
  cableEnds,
  COST,
  HOSTS,
  hopPoint,
  linkEnds,
  LINKS,
  PORTS,
  rolesVisible,
  speedName,
  SWITCHES,
  waveAt,
  type CableId,
  type HostId,
  type LinkId,
  type PlacedHop,
  type Point,
  type Role,
  type StpPlan,
  type StpView,
  type SwitchId,
} from '@/lib/stp.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
const SWITCH_FILL = '#3f4a56';
const ROOT_RING = '#c08a1a';
// Port rollerinin renkleri: root port yeşil, designated mavi, bloklu kırmızı.
export const ROLE_COLOR: Readonly<Record<Exclude<Role, 'disabled'>, string>> = { root: '#1f7a4a', designated: '#2b5d9e', blocked: SIGNAL.dropped };
const PACKET = { height: 20 };
const BPDU_STYLE = { fill: '#fff1cf', line: '#a8740f', text: '#6e4b06' };
const ARP_STYLE = { fill: '#dfeaf8', line: '#2b5d9e', text: '#1d406e' };

export const STP_PARTS = ['s1', 's2', 's3', 's4', ...LINKS, 'a', 'b'] as const;

export interface StpSceneLabels {
  readonly cost: string;
  readonly root: string;
  readonly legendRoot: string;
  readonly legendDesg: string;
  readonly legendBlocked: string;
  readonly stpOff: string;
}

// Paketin üstündeki yazı; ekran okuyucu adı da bununla başlar.
export const packetLabel = (hop: PlacedHop) => (hop.kind === 'bpdu' ? 'BPDU' : hop.copies > 1 ? `ARP ×${hop.copies}` : 'ARP');
const packetWidth = (hop: PlacedHop) => (hop.kind === 'bpdu' ? 46 : hop.copies > 1 ? 62 : 40);

const mid = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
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

// Kablonun hız yazısının yeri. Yatay kablolarda üstte ya da altta. Çapraz kablo sağ üstten sol alta iner ve paketleri
// iki ucuna yakın durur; bu yüzden soldaki dikey kablonun yazısı üst yarıda, sağdakinin yazısı alt yarıda, çaprazınki
// kablonun ortasında zeminli bir kutudadır. Paket çizginin iki yanına 23 piksel taşar; yazı ondan uzakta durur.
function labelSpot(link: LinkId, at: Point): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } {
  if (link === 's1-s2') return { x: at[0], y: at[1] - 30, anchor: 'middle' };
  if (link === 's3-s4') return { x: at[0], y: at[1] + 20, anchor: 'middle' };
  if (link === 's1-s3') return { x: at[0] + 28, y: at[1] - 30, anchor: 'start' };
  if (link === 's2-s4') return { x: at[0] - 28, y: at[1] + 12, anchor: 'end' };
  return { x: at[0], y: at[1] - 3, anchor: 'middle' };
}

// Dört switch, kablolar ve iki bilgisayar. Saat ilerledikçe BPDU'lar ve yayın kablolarda ilerler; ağaç kurulunca
// her switch portunun rolü kablonun ucunda işaretlenir.
export default function StpSahnesi({ plan, now, selection, title, layout: v, labels }: { plan: StpPlan; now: number; selection: Selection; title: string; layout: StpView; labels: StpSceneLabels }) {
  const p = plan.params;
  const { wave, progress } = waveAt(now);
  const current = plan.hops.filter((h) => h.at === wave);
  const beliefs = beliefsAt(plan, now);
  const showRoles = rolesVisible(plan, now);
  const roleOf = (s: SwitchId, link: CableId): Role => plan.tree.roles[s][PORTS[s].find((x) => x.link === link)?.n ?? 0] ?? 'disabled';
  // Yayını alan bilgisayarlar; dalga bitince işaretlenir. Fırtınada A kendi yayınının kopyalarını da alır, ama onay
  // işareti yalnızca yayının gittiği bilgisayarlar içindir.
  const got = new Set(plan.hops.filter((h) => h.kind === 'arp' && h.outcome === 'accept' && h.to !== 'a' && (h.at < wave || (h.at === wave && progress >= 1))).map((h) => h.to));
  const selected = selection.selected;
  const [sw, sh] = v.swSize;
  const [hw, hh] = v.hostSize;

  const linkLine = (link: LinkId) => {
    const [a, b] = cableEnds(link, v);
    const broken = p.broken === link;
    const blocked = showRoles && linkEnds(link).some((s) => roleOf(s, link) === 'blocked');
    const [mx, my] = mid(a, b);
    return (
      <Pick key={link} id={link} selection={selection}>
        <g>
          {/* Çevresindeki saydam alan tıklamayı kolaylaştırır. Bloklu kablo soluk ve kesik, kopuk kablo kırmızı ve ortası açık. */}
          <polygon points={hitArea(a, b, 10)} fill="transparent" />
          {broken ? (
            <g>
              <line x1={a[0]} y1={a[1]} x2={a[0] + (mx - a[0]) * 0.82} y2={a[1] + (my - a[1]) * 0.82} stroke={SIGNAL.dropped} strokeWidth={3} strokeDasharray="5 4" />
              <line x1={b[0]} y1={b[1]} x2={b[0] + (mx - b[0]) * 0.82} y2={b[1] + (my - b[1]) * 0.82} stroke={SIGNAL.dropped} strokeWidth={3} strokeDasharray="5 4" />
            </g>
          ) : (
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={4} strokeOpacity={blocked ? 0.3 : 1} strokeDasharray={blocked ? '7 6' : undefined} />
          )}
        </g>
      </Pick>
    );
  };

  const linkLabel = (link: LinkId) => {
    const [a, b] = cableEnds(link, v);
    const at = labelSpot(link, mid(a, b));
    const speed = p.speed[link];
    const boxed = link === 's2-s3';
    const w = v.font * 5.4;
    return (
      <g key={`yazi-${link}`} pointerEvents="none">
        {boxed && <rect x={at.x - w / 2} y={at.y - v.font - 1} width={w} height={v.font * 2 + 6} rx={4} fill="var(--page)" />}
        <text x={at.x} y={at.y} textAnchor={at.anchor} fontFamily={MONO} fontSize={v.font - 2} fill={p.broken === link ? SIGNAL.dropped : MUTED}>
          <tspan x={at.x}>{`${speedName(speed)} `}</tspan>
          <tspan x={at.x} dy={v.font}>
            {`${labels.cost} ${COST[speed]} `}
          </tspan>
        </text>
      </g>
    );
  };

  const badge = (s: SwitchId, link: CableId) => {
    const role = roleOf(s, link);
    if (role === 'disabled') return null;
    const [x, y] = badgePoint(link, s, v);
    const color = ROLE_COLOR[role];
    return (
      <g key={`${s}-${link}`}>
        <circle cx={x} cy={y} r={9} fill={color} stroke="#fff" strokeWidth={1.6} />
        {role === 'blocked' ? (
          <path d={`M ${x - 4} ${y - 4} L ${x + 4} ${y + 4} M ${x + 4} ${y - 4} L ${x - 4} ${y + 4}`} stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
        ) : (
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={11} fill="#fff">
            {role === 'root' ? 'R' : 'D'}
          </text>
        )}
      </g>
    );
  };

  const switchBox = (s: SwitchId) => {
    const [x, y] = v.sw[s];
    const b = beliefs[s];
    const isRoot = showRoles && s === plan.tree.root;
    // Seçilebilir parça yalnızca kutu ve addır; ekran okuyucu adı görünen adla başlar. Diğer yazılar tıklamayı kutuya bırakır.
    return (
      <g key={s}>
        <Pick id={s} selection={selection}>
          <g>
            <rect x={x - sw / 2} y={y - sh / 2} width={sw} height={sh} rx={8} fill={SWITCH_FILL} stroke={isRoot ? ROOT_RING : INK} strokeWidth={isRoot ? 3.5 : 1.4} />
            <text x={x - sw / 2 + 10} y={y - sh / 2 + 21} fontFamily={UI} fontWeight={700} fontSize={v.font + 2} fill="#fff">
              {`${s.toUpperCase()} `}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none">
          <text x={x + sw / 2 - 9} y={y - sh / 2 + 20} textAnchor="end" fontFamily={MONO} fontSize={v.font - 2} fill="#c9d2db">
            {`${p.priority[s]} `}
          </text>
          {p.stp && (
            <text x={x - sw / 2 + 10} y={y + sh / 2 - 11} fontFamily={MONO} fontSize={v.font - 2} fill={b.root === s ? '#f3d58c' : '#e9edf1'}>
              {`${labels.root} ${b.root.toUpperCase()}, ${labels.cost} ${b.cost} `}
            </text>
          )}
        </g>
      </g>
    );
  };

  const hostBox = (h: HostId) => {
    const [x, y] = v.host[h];
    return (
      <g key={h}>
        <Pick id={h} selection={selection}>
          <g>
            <rect x={x - hw / 2} y={y - hh / 2} width={hw} height={hh} rx={7} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={x} y={y + 5} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font + 3} fill={INK}>
              {`${h.toUpperCase()} `}
            </text>
          </g>
        </Pick>
        {got.has(h) && (
          <g aria-hidden="true" pointerEvents="none">
            <circle cx={x + hw / 2 - 2} cy={y - hh / 2 + 2} r={9} fill={SIGNAL.reply} stroke="#fff" strokeWidth={2} />
            <path d={`M ${x + hw / 2 - 6} ${y - hh / 2 + 2} l 3 3 l 5 -6`} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
      </g>
    );
  };

  const packet = (hop: PlacedHop) => {
    const [x, y] = hopPoint(hop, progress, v);
    const c = hop.kind === 'bpdu' ? BPDU_STYLE : ARP_STYLE;
    const failed = progress >= 1 && hop.outcome === 'drop';
    const w = packetWidth(hop);
    const id = `paket-${hop.index}`;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g>
          <rect x={x - w / 2} y={y - PACKET.height / 2} width={w} height={PACKET.height} rx={5} fill={c.fill} stroke={c.line} strokeWidth={1.8} />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={v.font - 2} fill={c.text}>
            {`${packetLabel(hop)} `}
          </text>
          {failed && <path d={`M ${x - 9} ${y - 9} L ${x + 9} ${y + 9} M ${x + 9} ${y - 9} L ${x - 9} ${y + 9}`} stroke={SIGNAL.dropped} strokeWidth={3.5} strokeLinecap="round" />}
        </g>
      </Pick>
    );
  };

  // Rollerin açıklaması altta, iki bilgisayarın arasında.
  const legend = (() => {
    const x = v.width / 2 - 48;
    const y0 = v.host.a[1] - 22;
    if (!p.stp)
      return (
        <text x={v.width / 2} y={v.host.a[1] + 4} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font} fill={SIGNAL.dropped} pointerEvents="none">
          {`${labels.stpOff} `}
        </text>
      );
    if (!showRoles) return null;
    const rows: [Exclude<Role, 'disabled'>, string][] = [
      ['root', labels.legendRoot],
      ['designated', labels.legendDesg],
      ['blocked', labels.legendBlocked],
    ];
    return (
      <g pointerEvents="none" aria-hidden="true">
        {rows.map(([role, text], i) => (
          <g key={role}>
            <circle cx={x} cy={y0 + i * 20} r={7} fill={ROLE_COLOR[role]} />
            <text x={x} y={y0 + i * 20 + 3.5} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={9} fill="#fff">
              {role === 'root' ? 'R' : role === 'designated' ? 'D' : '×'}
            </text>
            <text x={x + 13} y={y0 + i * 20 + 4} fontFamily={UI} fontSize={v.font - 2} fill={INK}>
              {text}
            </text>
          </g>
        ))}
      </g>
    );
  })();

  const highlight = (() => {
    if (!selected) return null;
    const box = (cx: number, cy: number, w: number, h: number, r = 9) => (
      <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={r} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if ((SWITCHES as readonly string[]).includes(selected)) return box(v.sw[selected as SwitchId][0], v.sw[selected as SwitchId][1], sw, sh);
    if ((HOSTS as readonly string[]).includes(selected)) return box(v.host[selected as HostId][0], v.host[selected as HostId][1], hw, hh);
    if ((LINKS as readonly string[]).includes(selected)) {
      const [a, b] = cableEnds(selected as LinkId, v);
      return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={HIGHLIGHT} strokeWidth={14} strokeOpacity={0.3} strokeLinecap="round" pointerEvents="none" />;
    }
    const hop = current.find((h) => `paket-${h.index}` === selected);
    if (!hop) return null;
    const [x, y] = hopPoint(hop, progress, v);
    return box(x, y, packetWidth(hop), PACKET.height, 7);
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {HOSTS.map((h) => {
        const [a, b] = cableEnds(`kablo-${h}`, v);
        return <line key={`kablo-${h}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={2.5} />;
      })}
      {LINKS.map(linkLine)}
      {LINKS.map(linkLabel)}
      {SWITCHES.map(switchBox)}
      {HOSTS.map(hostBox)}
      {showRoles && (
        <g pointerEvents="none" aria-hidden="true">
          {SWITCHES.flatMap((s) => PORTS[s].filter((x) => x.link !== 'kablo-a' && x.link !== 'kablo-b').map((x) => badge(s, x.link)))}
        </g>
      )}
      {legend}
      <g data-odak="">{current.map(packet)}</g>
      {highlight}
    </svg>
  );
}
