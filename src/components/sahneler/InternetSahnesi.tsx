import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  baseRoute,
  barLabelWidth,
  boxWidth,
  DEVICE_OF,
  frameAt,
  IXP_BOX,
  LINKS,
  linkOn,
  MESH_NETS,
  meshLinks,
  NETS,
  pointAt,
  polylineLength,
  routeOf,
  routePoints,
  segmentWidth,
  type DeviceId,
  type InternetLayout,
  type Mode,
  type NetId,
  type Route,
  type Stage,
} from '@/lib/internet.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f3f1ec';
const LINE = '#a9a294';
// Ücretli bağlantılar pas rengi, eşleşmeler yeşil; paket mor.
export const PAID = '#b5652e';
export const PEER = '#2f855a';
const PACKET = '#6b46c1';
const CUT = '#c53030';
const TIER_FILL: Readonly<Record<NetId, string>> = {
  k1a: '#e6ecf6',
  k1b: '#e6ecf6',
  ba: '#eaf3e7',
  bb: '#eaf3e7',
  e1: '#ffffff',
  e2: '#ffffff',
  e3: '#ffffff',
  ia: '#f4e8f1',
};

type Labels = {
  readonly names: Readonly<Record<string, string>>;
  readonly ixp: string;
  readonly rows: { readonly k1: string; readonly bolgesel: string; readonly erisim: string };
  readonly modes: Readonly<Record<Mode, string>>;
  readonly mesh: string;
  readonly route: string;
  readonly base: string;
  readonly links: string;
  readonly paid: string;
  readonly peer: string;
};

// Sahnede seçilebilen parçalar: ağların üç kademesi, içerik ağı, IXP, uçtaki cihazlar ve alttaki iki yol satırı.
export const INTERNET_PARTS = ['kademe1', 'bolgesel', 'erisim', 'icerik', 'ixp', 'uclar', 'yol', 'hiyerarsi'] as const;
const GROUP_OF: Readonly<Record<NetId, (typeof INTERNET_PARTS)[number]>> = {
  k1a: 'kademe1',
  k1b: 'kademe1',
  ba: 'bolgesel',
  bb: 'bolgesel',
  e1: 'erisim',
  e2: 'erisim',
  e3: 'erisim',
  ia: 'icerik',
};
const ACCESS: readonly NetId[] = ['e1', 'e2', 'e3', 'ia'];

type Pt = readonly [number, number];
// Yolun parçaları: cihaz bağlantıları mürekkep rengi, ücretli bağlantılar pas, eşleşmeler yeşil.
function routeSegments(r: Route, v: InternetLayout): { a: Pt; b: Pt; color: string; dashed: boolean }[] {
  const pts = routePoints(r, v);
  const out: { a: Pt; b: Pt; color: string; dashed: boolean }[] = [{ a: pts[0]!, b: pts[1]!, color: INK, dashed: false }];
  let i = 1;
  for (const h of r.hops) {
    const peer = h.dir === 'peer';
    const color = peer ? PEER : PAID;
    const n = h.link.ixp ? 2 : 1;
    for (let k = 0; k < n; k++, i++) out.push({ a: pts[i]!, b: pts[i + 1]!, color, dashed: peer });
  }
  out.push({ a: pts[i]!, b: pts[i + 1]!, color: INK, dashed: false });
  return out;
}

// İnternet mimarisi: üstte 1. kademe ağlar, ortada bölgesel ağlar ve IXP, altta erişim ağları ve içerik ağı, en altta
// cihazlar. Paket evden hedefe, ağların ilişkilerine uyan yoldan gider; ücretli bağlantılar ve eşleşmeler ayrı renktedir.
export default function InternetSahnesi({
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
  layout: InternetLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const p = cur.p;
  const sel = selection.selected;
  const showRoute = cur.show === 'yol' || cur.show === 'karsilastir';
  const intro = cur.show === 'erisim' || cur.show === 'mesh';
  const route = routeOf(p.target, p.mode, p.cut) as Route;
  const base = baseRoute(p.target);
  const onRoute = new Set<NetId>(showRoute || cur.show === 'ozet' ? route.nets : []);
  const t = cur.show === 'ozet' ? 1 : f.t;
  const name = (id: string) => labels.names[id] ?? id;
  const at = (id: NetId | 'ixp') => v.at[id];
  const dim = (id: NetId) => (intro && !ACCESS.includes(id) ? 0.28 : 1);
  const mode = intro ? 'hiyerarsi' : p.mode;
  const cut = intro ? 'yok' : p.cut;

  // Ağlar arasındaki bağlantılar. Eşleşme kesikli çizilir; kopan bağlantı kırmızı ve çarpılıdır.
  const links: ReactNode[] = LINKS.map((l) => {
    const isCut = l.id === cut;
    if (!linkOn(l, mode, 'yok')) return null;
    const pts: Pt[] = l.ixp ? [at(l.a), at('ixp'), at(l.b)] : [at(l.a), at(l.b)];
    const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
    const op = intro && !(ACCESS.includes(l.a) && ACCESS.includes(l.b)) ? 0.28 : 1;
    const [ax, ay] = pts[0]!;
    const [bx, by] = pts[pts.length - 1]!;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    return (
      <g key={l.id} opacity={op}>
        <path d={d} fill="none" stroke={isCut ? CUT : LINE} strokeWidth={2} strokeDasharray={l.rel === 'p2p' || isCut ? '6 4' : undefined} opacity={isCut ? 0.7 : 1} />
        {isCut && <path d={`M ${mx - 6} ${my - 6} L ${mx + 6} ${my + 6} M ${mx + 6} ${my - 6} L ${mx - 6} ${my + 6}`} stroke={CUT} strokeWidth={3} strokeLinecap="round" />}
      </g>
    );
  });

  // Doğrudan bağlantı adımı: erişim ağlarının ve içerik ağının her ikisi arasında bir hat.
  const mesh: ReactNode[] = [];
  if (cur.show === 'mesh') {
    const op = f.prev.show === 'mesh' ? 1 : f.fade;
    for (let i = 0; i < ACCESS.length; i++)
      for (let j = i + 1; j < ACCESS.length; j++) {
        const [ax, ay] = at(ACCESS[i]!);
        const [bx, by] = at(ACCESS[j]!);
        // Aynı satırdaki ağlar yayla bağlanır; uzak ağların yayı daha yüksekten geçer ki yaylar iç içe dursun.
        const lift = v.boxH + (bx - ax) * 0.5;
        mesh.push(<path key={`${i}-${j}`} d={`M ${ax} ${ay} Q ${(ax + bx) / 2} ${ay - lift} ${bx} ${by}`} fill="none" stroke={PACKET} strokeWidth={1.6} strokeDasharray="5 4" opacity={op} />);
      }
  }

  // Cihazlar ve bağlı oldukları ağa giden kısa hat.
  const icon = (d: DeviceId, x: number, y: number): ReactNode => {
    const s = v.width > 500 ? 1 : 0.8;
    const g = (children: ReactNode) => <g transform={`translate(${x} ${y}) scale(${s})`}>{children}</g>;
    switch (d) {
      case 'ev':
        return g(
          <>
            <rect x={-12} y={2} width={24} height={14} rx={2} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <path d="M -15 18 L 15 18" stroke={INK} strokeWidth={2} strokeLinecap="round" />
          </>,
        );
      case 'kampus':
        return g(
          <>
            <path d="M -14 8 L 0 0 L 14 8 Z" fill="#fff" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
            <rect x={-12} y={8} width={24} height={10} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <path d="M -6 9 L -6 17 M 0 9 L 0 17 M 6 9 L 6 17" stroke={INK} strokeWidth={1.4} />
          </>,
        );
      case 'telefon':
        return g(
          <>
            <rect x={-6} y={0} width={12} height={19} rx={2.5} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <path d="M -2 16 L 2 16" stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
          </>,
        );
      default:
        return g(
          <>
            <rect x={-10} y={0} width={20} height={8} rx={1.5} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <rect x={-10} y={10} width={20} height={8} rx={1.5} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <circle cx={6} cy={4} r={1.3} fill={INK} />
            <circle cx={6} cy={14} r={1.3} fill={INK} />
          </>,
        );
    }
  };
  const devices = ACCESS.map((n) => ({ net: n, d: DEVICE_OF[n] as DeviceId, x: at(n)[0] }));
  const labelY = v.devY + (v.width > 500 ? 34 : 26);

  // Paketin yolu: t payına kadar çizilir; paket yolun ucundadır.
  const segments = routeSegments(route, v);
  const pts = routePoints(route, v);
  const total = polylineLength(pts);
  let drawn = t * total;
  const routeOverlay: ReactNode[] = [];
  if (showRoute || cur.show === 'ozet') {
    segments.forEach((s, i) => {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      const k = len === 0 ? 1 : Math.max(0, Math.min(1, drawn / len));
      drawn -= len;
      if (k <= 0) return;
      const x = s.a[0] + (s.b[0] - s.a[0]) * k;
      const y = s.a[1] + (s.b[1] - s.a[1]) * k;
      routeOverlay.push(<line key={i} x1={s.a[0]} y1={s.a[1]} x2={x} y2={y} stroke={s.color} strokeWidth={4.5} strokeLinecap="round" strokeDasharray={s.dashed ? '9 5' : undefined} />);
    });
  }
  // Karşılaştırma adımında yalnız hiyerarşinin yolu yolun altında geniş, soluk bir şerittir.
  const baseBand =
    cur.show === 'karsilastir' ? (
      <polyline points={routePoints(base, v).map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#cfc6b4" strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" opacity={f.prev.show === 'karsilastir' ? 1 : f.fade} />
    ) : null;
  const packet = showRoute ? pointAt(pts, t) : null;

  // Ağ kutuları: kutular Pick içinde, adlar üstte ayrı çizilir.
  const box = (n: NetId) => {
    const [x, y] = at(n);
    const w = boxWidth(name(n), v);
    return { x: x - w / 2, y: y - v.boxH / 2, w, h: v.boxH };
  };
  const groups = (['kademe1', 'bolgesel', 'erisim', 'icerik'] as const).map((g) => {
    const nets = NETS.filter((n) => GROUP_OF[n] === g);
    return (
      <Pick key={g} id={g} selection={selection}>
        <g>
          {nets.map((n) => {
            const b = box(n);
            return (
              <rect
                key={n}
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                rx={8}
                fill={TIER_FILL[n]}
                stroke={onRoute.has(n) ? PACKET : INK}
                strokeWidth={onRoute.has(n) ? 2.4 : 1.4}
                opacity={dim(n)}
              />
            );
          })}
        </g>
      </Pick>
    );
  });
  const [ix, iy] = at('ixp');
  const ixpOn = !intro && p.mode !== 'hiyerarsi';

  const highlight = (g: string): ReactNode => {
    if (sel !== g) return null;
    if (g === 'ixp') return <rect x={ix - IXP_BOX.w / 2 - 4} y={iy - IXP_BOX.h / 2 - 4} width={IXP_BOX.w + 8} height={IXP_BOX.h + 8} rx={7} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />;
    if (g === 'uclar')
      return devices.map(({ x, net }) => <rect key={net} x={x - 18} y={v.devY - 4} width={36} height={26} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />);
    return NETS.filter((n) => GROUP_OF[n] === g).map((n) => {
      const b = box(n);
      return <rect key={n} x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 8} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />;
    });
  };

  // Alt kart: bu yolun ve yalnız hiyerarşinin yolunun bağlantıları, ücretli ve eşleşme renkleriyle; altta gösterge.
  const [bx, by, bw, bh] = v.bars;
  const labelW = barLabelWidth(v);
  const segW = segmentWidth(v);
  const rowH = (bh - 30) / 2;
  const rowsOn = !intro;
  // Paketin bir bağlantının sonuna vardığı pay: bu yolun satırı paket ilerledikçe dolar.
  const hopEnds = (() => {
    const ends: number[] = [];
    let acc = Math.hypot(pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1]);
    let i = 1;
    for (const h of route.hops) {
      const n = h.link.ixp ? 2 : 1;
      for (let k = 0; k < n; k++, i++) acc += Math.hypot(pts[i + 1]![0] - pts[i]![0], pts[i + 1]![1] - pts[i]![1]);
      ends.push(total === 0 ? 1 : acc / total);
    }
    return ends;
  })();
  const row = (id: 'yol' | 'hiyerarsi', label: string, r: Route, i: number, color: string) => {
    const yy = by + 6 + i * rowH;
    const cy = yy + rowH / 2;
    const live = id === 'yol' && showRoute;
    return (
      <g key={id}>
        <Pick id={id} selection={selection}>
          <g>
            <rect x={bx} y={yy} width={labelW - 8} height={rowH - 2} fill="transparent" />
            <text x={bx + 10} y={cy + 4} fontFamily={UI} fontWeight={800} fontSize={v.font} fill={color}>
              {label}
            </text>
          </g>
        </Pick>
        {rowsOn && (
          <g pointerEvents="none">
            {r.hops.map((h, k) => {
              const x = bx + labelW + k * segW;
              const c = h.dir === 'peer' ? PEER : PAID;
              const filled = !live || t >= (hopEnds[k] ?? 1) - 1e-9;
              return (
                <g key={k}>
                  <rect x={x + 1} y={cy - 7} width={segW - 2} height={14} rx={3} fill="none" stroke={c} strokeWidth={1.2} strokeDasharray="4 3" opacity={0.6} />
                  {filled && <rect x={x + 1} y={cy - 7} width={segW - 2} height={14} rx={3} fill={c} />}
                </g>
              );
            })}
            <text x={bx + labelW + r.hops.length * segW + 6} y={cy + 4} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={INK}>
              {fill(labels.links, { n: r.hops.length })}
            </text>
          </g>
        )}
        {sel === id && <rect x={bx + 3} y={yy - 2} width={bw - 6} height={rowH} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      </g>
    );
  };
  const legendY = by + bh - 10;
  const lf = v.font - 1;
  const peerX = bx + 12 + 15 + [...labels.paid].length * lf * 0.6 + 18;

  const rowX = 12;
  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.bars[1] - 8} rx={12} fill={PAPER} />
      <g pointerEvents="none">
        {links}
        {devices.map(({ net, x }) => (
          <line key={net} x1={x} y1={at(net)[1]} x2={x} y2={v.devY} stroke={LINE} strokeWidth={1.6} />
        ))}
        {baseBand}
        {routeOverlay}
        {mesh}
      </g>
      {groups}
      <Pick id="ixp" selection={selection}>
        <rect x={ix - IXP_BOX.w / 2} y={iy - IXP_BOX.h / 2} width={IXP_BOX.w} height={IXP_BOX.h} rx={5} fill="#fff8e6" stroke={INK} strokeWidth={1.4} opacity={ixpOn ? 1 : 0.35} />
      </Pick>
      <Pick id="uclar" selection={selection}>
        <g>
          {devices.map(({ net, d, x }) => (
            <g key={net}>
              <rect x={x - 16} y={v.devY - 2} width={32} height={22} fill="transparent" />
              {icon(d, x, v.devY)}
            </g>
          ))}
        </g>
      </Pick>
      <g pointerEvents="none" fontFamily={UI}>
        {NETS.map((n) => (
          <text key={n} x={at(n)[0]} y={at(n)[1] + v.font * 0.36} textAnchor="middle" fontWeight={700} fontSize={v.font} fill={INK} opacity={dim(n)}>
            {name(n)}
          </text>
        ))}
        <text x={ix} y={iy + (v.font - 1) * 0.36} textAnchor="middle" fontWeight={800} fontSize={v.font - 1} fill={INK} opacity={ixpOn ? 1 : 0.35}>
          {labels.ixp}
        </text>
        {devices.map(({ net, d, x }) => (
          <text key={net} x={x} y={labelY} textAnchor="middle" fontWeight={650} fontSize={v.font - 1} fill={MUTED}>
            {name(d)}
          </text>
        ))}
        {v.rowLabels && (
          <>
            <text x={rowX} y={at('k1a')[1] + 4} fontSize={v.font - 1} fontWeight={650} fill={MUTED}>
              {labels.rows.k1}
            </text>
            <text x={rowX} y={at('ba')[1] + 4} fontSize={v.font - 1} fontWeight={650} fill={MUTED}>
              {labels.rows.bolgesel}
            </text>
            <text x={rowX} y={at('e1')[1] + 4} fontSize={v.font - 1} fontWeight={650} fill={MUTED}>
              {labels.rows.erisim}
            </text>
          </>
        )}
        {!intro && (
          <text x={12} y={22} fontWeight={800} fontSize={v.font + 1} fill={INK}>
            {labels.modes[p.mode]}
          </text>
        )}
        {cur.show === 'mesh' && (
          <text x={v.width - 12} y={22} textAnchor="end" fontWeight={800} fontSize={v.font + 1} fill={PACKET} opacity={f.prev.show === 'mesh' ? 1 : f.fade}>
            {fill(labels.mesh, { n: meshLinks(MESH_NETS) })}
          </text>
        )}
        {packet && <circle cx={packet[0]} cy={packet[1]} r={6} fill={PACKET} stroke="#fff" strokeWidth={2} />}
        {(['kademe1', 'bolgesel', 'erisim', 'icerik', 'ixp', 'uclar'] as const).map((g) => (
          <g key={g}>{highlight(g)}</g>
        ))}
      </g>
      <rect x={bx} y={by} width={bw} height={bh} rx={10} fill="#fff" stroke="#e3ddd1" strokeWidth={1.2} />
      {row('yol', labels.route, route, 0, PACKET)}
      {row('hiyerarsi', labels.base, base, 1, MUTED)}
      <g pointerEvents="none" fontFamily={UI} fontSize={lf} fontWeight={650}>
        <rect x={bx + 12} y={legendY - 9} width={10} height={10} rx={2} fill={PAID} />
        <text x={bx + 27} y={legendY} fill={INK}>
          {labels.paid}
        </text>
        <line x1={peerX} y1={legendY - 4} x2={peerX + 12} y2={legendY - 4} stroke={PEER} strokeWidth={4} strokeDasharray="5 3" />
        <text x={peerX + 17} y={legendY} fill={INK}>
          {labels.peer}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır; alt kart da görünmeli. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
