import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import { allowedOf, HOSTS, hopPoint, hostIp, linkEnds, nativeOf, portsOf, SWITCHES, waveAt, type HostId, type LinkId, type PlacedHop, type Point, type SwitchId, type VlanPlan, type VlanView } from '@/lib/vlan.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
const SWITCH_FILL = '#5c6773';
// Her VLAN'ın rengi: çizgi, açık dolgu ve yazı. VLAN 1 yalnızca native VLAN uyuşmazlığında görünür.
export const VLAN_COLOR: Readonly<Record<number, { readonly line: string; readonly fill: string; readonly text: string }>> = {
  1: { line: '#8c96a0', fill: '#e6e9ec', text: '#46505a' },
  10: { line: '#1f7a6f', fill: '#c9ece6', text: '#145a52' },
  20: { line: '#7446b0', fill: '#e4d8f3', text: '#5a3290' },
};
const colorOf = (vlan: number) => VLAN_COLOR[vlan] ?? (VLAN_COLOR[1] as (typeof VLAN_COLOR)[number]);

export const VLAN_PARTS = ['router', 'trunk-router', 'sw1', 'sw2', 'trunk', 'a', 'b', 'c', 'd'] as const;
const PACKET = { width: 40, height: 20 };

// Paketin üstündeki yazı; ekran okuyucu adı da bununla başlar.
export const packetLabel = (hop: PlacedHop, frames: VlanPlan['frames']) => (frames[hop.frame]?.some((l) => l.layer === 'arp') ? 'ARP' : 'ping');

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

// İki switch, trunk'lar, router ve bilgisayarlar; saat ilerledikçe o dalganın çerçeveleri kablolarda ilerler.
export default function VlanSahnesi({ plan, now, selection, title, layout: v }: { plan: VlanPlan; now: number; selection: Selection; title: string; layout: VlanView }) {
  const p = plan.params;
  const { wave, progress } = waveAt(now);
  const current = plan.hops.filter((h) => h.at === wave);
  const group = current[0]?.group ?? -1;
  // Bu gönderimde çerçeveyi kendisi için alanlar; dalga bitince işaretlenir ve gönderim sonuna kadar kalır.
  const got = new Set(plan.hops.filter((h) => h.group === group && h.outcome === 'accept' && (h.at < wave || (h.at === wave && progress >= 1))).map((h) => h.to));
  const selected = selection.selected;
  const [sw, sh] = v.swSize;
  const [hw, hh] = v.hostSize;
  const [rw, rh] = v.routerSize;

  const trunkLine = (link: LinkId) => {
    const { ends } = linkEnds(link, v);
    const [a, b] = ends;
    return (
      <g>
        {/* Kalın gri hat, ortasında kesik beyaz çizgi: birden çok VLAN'ı taşıyan trunk. Çevresindeki saydam alan tıklamayı kolaylaştırır. */}
        <polygon points={hitArea(a, b, 9)} fill="transparent" />
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#3c4650" strokeWidth={7} strokeLinecap="round" />
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#fff" strokeWidth={1.4} strokeDasharray="6 5" />
      </g>
    );
  };

  const trunkLabel = (link: LinkId) => {
    const { ends } = linkEnds(link, v);
    const [x, y] = mid(ends[0], ends[1]);
    const vertical = link === 'trunk-router';
    // Yazı paketin yolundan uzakta durur: dikey trunk'ta sağda, yatay trunk'ta çizginin altında.
    return (
      <text x={vertical ? x + 28 : x} y={vertical ? y + 4 : y + 26} textAnchor={vertical ? 'start' : 'middle'} fontFamily={MONO} fontSize={v.font - 1} fill={INK}>
        {`trunk ${allowedOf(p, link).join(', ')} `}
      </text>
    );
  };

  // Native VLAN yalnızca SW1 ile SW2 arasındaki trunk'ta değişir. Trunk'ın altına soldaki SW1, sağdaki SW2 ucu olarak
  // tek yazıyla yazılır; iki uç uyuşmuyorsa kırmızıdır.
  const mismatch = p.native.sw1 !== p.native.sw2;
  const trunkMid = mid(...(linkEnds('trunk', v).ends as [Point, Point]));
  const nativeLabel = (
    <text x={trunkMid[0]} y={trunkMid[1] + 42} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 2} fill={mismatch ? SIGNAL.dropped : MUTED} fontWeight={mismatch ? 650 : 400}>
      {`native ${nativeOf(p, 'sw1', 'trunk')} / ${nativeOf(p, 'sw2', 'trunk')} `}
    </text>
  );

  const hostBox = (h: HostId) => {
    const [x, y] = v.host[h];
    const vlan = p.access[h];
    const c = colorOf(vlan);
    // Seçilebilir parça yalnızca kutu ve harftir; ekran okuyucu adı görünen harfle başlar. Diğer yazılar tıklamayı kutuya bırakır.
    return (
      <g key={h}>
        <Pick id={h} selection={selection}>
          <g>
            <rect x={x - hw / 2} y={y - hh / 2} width={hw} height={hh} rx={7} fill="#fff" stroke={c.line} strokeWidth={2.5} />
            <text x={x - hw / 2 + 9} y={y - hh / 2 + 20} fontFamily={UI} fontWeight={700} fontSize={v.font + 3} fill={INK}>
              {`${h.toUpperCase()} `}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none">
          <text x={x + hw / 2 - 8} y={y - hh / 2 + 19} textAnchor="end" fontFamily={UI} fontWeight={650} fontSize={v.font - 1} fill={c.text}>
            {`VLAN ${vlan} `}
          </text>
          <text x={x} y={y + hh / 2 - 10} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 2} fill={MUTED}>
            {`${hostIp(h, vlan)} `}
          </text>
          {got.has(h) && (
            <g aria-hidden="true">
              <circle cx={x + hw / 2 - 2} cy={y - hh / 2 + 2} r={9} fill={SIGNAL.reply} stroke="#fff" strokeWidth={2} />
              <path d={`M ${x + hw / 2 - 6} ${y - hh / 2 + 2} l 3 3 l 5 -6`} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}
        </g>
      </g>
    );
  };

  const switchBox = (s: SwitchId) => {
    const [x, y] = v.sw[s];
    return (
      <g key={s}>
        <Pick id={s} selection={selection}>
          <g>
            <rect x={x - sw / 2} y={y - sh / 2} width={sw} height={sh} rx={8} fill={SWITCH_FILL} stroke={INK} strokeWidth={1.4} />
            {/* Ad, trunk portunun karşı tarafında, üst köşede durur. */}
            <text x={s === 'sw1' ? x - sw / 2 + 9 : x + sw / 2 - 9} y={y - 6} textAnchor={s === 'sw1' ? 'start' : 'end'} fontFamily={UI} fontWeight={700} fontSize={v.font + 1} fill="#fff">
              {`${s.toUpperCase()} `}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none">
          {/* Portlar: access portu VLAN'ının renginde, trunk portu koyu. */}
          {portsOf(s).map((port) => {
            const { ends, nodes } = linkEnds(port.link, v);
            const at = nodes[0] === s ? ends[0] : ends[1];
            const host = HOSTS.find((h) => h === port.peer);
            const fill = host ? colorOf(p.access[host]).line : '#1d242b';
            const labelY = port.link === 'trunk-router' ? at[1] + 16 : port.link === 'trunk' ? y - 6 : at[1] - 7;
            const labelX = port.link === 'trunk' ? at[0] + (s === 'sw1' ? -6 : 6) : at[0];
            const anchor = port.link === 'trunk' ? (s === 'sw1' ? 'end' : 'start') : 'middle';
            return (
              <g key={port.name}>
                <rect x={at[0] - 6} y={at[1] - 5} width={12} height={10} rx={2} fill={fill} stroke="#fff" strokeWidth={1.2} />
                <text x={labelX} y={labelY} textAnchor={anchor} fontFamily={MONO} fontSize={v.font - 2} fill="#e9edf1">
                  {`${port.name} `}
                </text>
              </g>
            );
          })}
        </g>
      </g>
    );
  };

  const packet = (hop: PlacedHop) => {
    const [x, y] = hopPoint(hop, progress, v);
    const c = colorOf(hop.vlan);
    const done = hop.outcome === 'blocked' ? progress >= 0.12 : progress >= 1;
    const failed = done && (hop.outcome === 'drop' || hop.outcome === 'blocked');
    const ignored = done && hop.outcome === 'ignore';
    const label = packetLabel(hop, plan.frames);
    const id = `paket-${hop.index}`;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g opacity={ignored ? 0.45 : 1}>
          <rect x={x - PACKET.width / 2} y={y - PACKET.height / 2} width={PACKET.width} height={PACKET.height} rx={5} fill={c.fill} stroke={c.line} strokeWidth={1.8} />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={v.font - 1} fill={c.text}>
            {`${label} `}
          </text>
          {/* 802.1Q etiketi: paketin sol üstünde VLAN numarası. */}
          {hop.tag !== null && (
            <g>
              <rect x={x - PACKET.width / 2 - 8} y={y - PACKET.height / 2 - 10} width={22} height={15} rx={3} fill={colorOf(hop.tag).line} stroke="#fff" strokeWidth={1.2} />
              <text x={x - PACKET.width / 2 + 3} y={y - PACKET.height / 2 + 1.5} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={v.font - 2} fill="#fff">
                {`${hop.tag} `}
              </text>
            </g>
          )}
          {failed && (
            <path
              d={`M ${x - 9} ${y - 9} L ${x + 9} ${y + 9} M ${x + 9} ${y - 9} L ${x - 9} ${y + 9}`}
              stroke={SIGNAL.dropped}
              strokeWidth={3.5}
              strokeLinecap="round"
            />
          )}
        </g>
      </Pick>
    );
  };

  const highlight = (() => {
    if (!selected) return null;
    const box = (cx: number, cy: number, w: number, h: number, r = 9) => (
      <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={r} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if (selected === 'router') return box(v.router[0], v.router[1], rw, rh);
    if ((SWITCHES as readonly string[]).includes(selected)) return box(v.sw[selected as SwitchId][0], v.sw[selected as SwitchId][1], sw, sh);
    if ((HOSTS as readonly string[]).includes(selected)) return box(v.host[selected as HostId][0], v.host[selected as HostId][1], hw, hh);
    if (selected === 'trunk' || selected === 'trunk-router') {
      const { ends } = linkEnds(selected, v);
      return <line x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} stroke={HIGHLIGHT} strokeWidth={13} strokeOpacity={0.35} strokeLinecap="round" pointerEvents="none" />;
    }
    const hop = plan.hops.find((h) => `paket-${h.index}` === selected && h.at === wave);
    if (!hop) return null;
    const [x, y] = hopPoint(hop, progress, v);
    return box(x, y, PACKET.width, PACKET.height, 7);
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {/* Access kabloları portun VLAN'ının renginde. */}
      {HOSTS.map((h) => {
        const { ends } = linkEnds(`kablo-${h}`, v);
        return <line key={`kablo-${h}`} x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} stroke={colorOf(p.access[h]).line} strokeWidth={3} />;
      })}
      <Pick id="trunk-router" selection={selection}>
        {trunkLine('trunk-router')}
      </Pick>
      <Pick id="trunk" selection={selection}>
        {trunkLine('trunk')}
      </Pick>
      {trunkLabel('trunk-router')}
      {trunkLabel('trunk')}
      {nativeLabel}

      <Pick id="router" selection={selection}>
        <g>
          <rect x={v.router[0] - rw / 2} y={v.router[1] - rh / 2} width={rw} height={rh} rx={rh / 2} fill="#eef1f4" stroke={INK} strokeWidth={1.4} />
          <text x={v.router[0]} y={v.router[1] - 3} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font} fill={INK}>
            {'Router '}
          </text>
        </g>
      </Pick>
      <text x={v.router[0]} y={v.router[1] + 12} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 2} fill={MUTED} pointerEvents="none">
        {'G0/0.10 G0/0.20 '}
      </text>
      {SWITCHES.map(switchBox)}
      {HOSTS.map(hostBox)}

      <g data-odak="">{current.map(packet)}</g>
      {highlight}
    </svg>
  );
}
