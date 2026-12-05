import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import type { ReactNode } from 'react';
import {
  ASES,
  ASN,
  brokenAt,
  hopPoint,
  linkEnds,
  linkOf,
  linkPoints,
  LINKS,
  lookup,
  OWNER,
  pingReached,
  PROVIDER,
  tablesAt,
  waveAt,
  type AsId,
  type BgpPlan,
  type BgpView,
  type LinkId,
  type PlacedHop,
  type Point,
  type Route,
  type Table,
} from '@/lib/bgp.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// Önek sahibine giden seçilmiş yol yeşil, ele geçiren AS'e giden yol kırmızı.
const ROUTE_OK = '#1f7a4a';
const ROUTE_BAD = SIGNAL.dropped;
const OWNER_RING = '#c08a1a';
const PACKET = { height: 20 };
const STYLES = {
  update: { fill: '#fff1cf', line: '#a8740f', text: '#6e4b06' },
  withdraw: { fill: '#f6e1df', line: '#a33b32', text: '#7a231c' },
  data: { fill: '#dfeaf8', line: '#2b5d9e', text: '#1d406e' },
} as const;

export const BGP_PARTS = [...ASES, ...LINKS] as const;

export interface BgpSceneLabels {
  readonly table: string;
  readonly prefix: string;
  readonly next: string;
  readonly path: string;
  readonly lp: string;
  readonly own: string;
  readonly none: string;
  readonly empty: string;
  readonly legendTransit: string;
  readonly legendPeer: string;
  readonly legendRoute: string;
}

// Paketin üstündeki yazı; ekran okuyucu adı da bununla başlar.
export const packetLabel = (hop: PlacedHop) => (hop.kind === 'update' ? 'UPDATE' : hop.kind === 'withdraw' ? 'WITHDRAW' : 'ICMP');
const packetWidth = (hop: PlacedHop, font: number) => packetLabel(hop).length * (font - 2) * 0.62 + 14;

export const asName = (a: AsId) => `AS${ASN[a]}`;
// Yolun çıktığı AS: AS_PATH'in son numarası. Kendi yolu olan AS'in kökeni kendisidir.
const originOf = (route: Route, me: AsId) => (route.from === null ? ASN[me] : route.path.at(-1));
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

// Altı AS, aralarındaki bağlantılar ve altta seçili AS'in BGP tablosu. Saat ilerledikçe UPDATE mesajları bağlantılarda
// ilerler; her AS'in seçtiği yol, bağlantının üstünde komşuya bakan bir okla görünür.
export default function BgpSahnesi({
  plan,
  now,
  selection,
  title,
  layout: v,
  labels,
  tableAs,
}: {
  plan: BgpPlan;
  now: number;
  selection: Selection;
  title: string;
  layout: BgpView;
  labels: BgpSceneLabels;
  tableAs: AsId;
}) {
  const { wave, progress } = waveAt(now);
  const current = plan.hops.filter((h) => h.at === wave);
  const tables = tablesAt(plan, now);
  const broken = brokenAt(plan, now);
  const reached = pingReached(plan, now);
  const lastData = plan.waves.length - 1;
  const pingDone = plan.waves[lastData]?.kind === 'data' && (wave > lastData || (wave === lastData && progress >= 1));
  const end = plan.route.at(-1) as AsId;
  const selected = selection.selected;
  const [bw, bh] = v.box;
  const tableFont = v.font - 2;

  // Her AS'in paket gönderirken kullandığı yol: en uzun önek eşleşmesinin en iyi yolu.
  const chosen = ASES.flatMap((a) => {
    const hit = lookup(tables[a]);
    if (!hit || hit.route.from === null) return [];
    return [{ from: a, to: hit.route.from, bad: originOf(hit.route, a) !== ASN[OWNER] }];
  });

  const linkLine = (link: LinkId) => {
    const [a, b] = linkPoints(link, v);
    const peer = PROVIDER[link] === null;
    const down = broken === link;
    const used = chosen.find((c) => linkOf(c.from, c.to) === link);
    return (
      <Pick key={link} id={link} selection={selection}>
        <g>
          {/* Çevresindeki saydam alan tıklamayı kolaylaştırır. Eşler arası bağlantı kesik, kopan bağlantı kırmızı ve ortası açık. */}
          <polygon points={hitArea(a, b, 10)} fill="transparent" />
          {down ? (
            <g>
              <line x1={a[0]} y1={a[1]} x2={pointAt(a, b, 0.4)[0]} y2={pointAt(a, b, 0.4)[1]} stroke={SIGNAL.dropped} strokeWidth={3} strokeDasharray="5 4" />
              <line x1={b[0]} y1={b[1]} x2={pointAt(b, a, 0.4)[0]} y2={pointAt(b, a, 0.4)[1]} stroke={SIGNAL.dropped} strokeWidth={3} strokeDasharray="5 4" />
            </g>
          ) : (
            <g>
              {used && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={used.bad ? ROUTE_BAD : ROUTE_OK} strokeWidth={10} strokeOpacity={0.22} strokeLinecap="round" />}
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={peer ? 2.5 : 3} strokeDasharray={peer ? '8 6' : undefined} />
            </g>
          )}
        </g>
      </Pick>
    );
  };

  // Seçilen yolun oku bağlantının ortasında durur ve sonraki AS'e bakar.
  const arrow = (c: { from: AsId; to: AsId; bad: boolean }) => {
    const link = linkOf(c.from, c.to) as LinkId;
    const [p, q] = linkPoints(link, v);
    const [s, t] = linkEnds(link)[0] === c.from ? [p, q] : [q, p];
    const m = pointAt(s, t, 0.5);
    const len = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1;
    const [dx, dy] = [(t[0] - s[0]) / len, (t[1] - s[1]) / len];
    const k = 7;
    const d = `M ${m[0] - dx * k - dy * k} ${m[1] - dy * k + dx * k} L ${m[0] + dx * k * 0.6} ${m[1] + dy * k * 0.6} L ${m[0] - dx * k + dy * k} ${m[1] - dy * k - dx * k}`;
    return <path key={`ok-${c.from}`} d={d} fill="none" stroke={c.bad ? ROUTE_BAD : ROUTE_OK} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />;
  };

  const status = (a: AsId) => {
    const hit = lookup(tables[a]);
    if (!hit) return { text: labels.none, color: MUTED };
    if (hit.route.from === null) return { text: `${labels.own}${hit.prefix.endsWith('/25') ? ' /25' : ''}`, color: a === OWNER ? '#8a5f0c' : ROUTE_BAD };
    const narrow = hit.prefix.endsWith('/25') ? ' /25' : '';
    return { text: `→ ${ASN[hit.route.from]}, LP ${hit.route.lp}${narrow}`, color: originOf(hit.route, a) !== ASN[OWNER] ? ROUTE_BAD : INK };
  };

  const asBox = (a: AsId) => {
    const [x, y] = v.node[a];
    const s = status(a);
    const own = tables[a].some((e) => e.routes[0]?.from === null);
    const ring = a === OWNER ? OWNER_RING : own ? ROUTE_BAD : INK;
    // Seçilebilir parça yalnızca kutu ve addır; ekran okuyucu adı görünen adla başlar. Diğer yazılar tıklamayı kutuya bırakır.
    return (
      <g key={a}>
        <Pick id={a} selection={selection}>
          <g>
            <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={12} fill="#fff" stroke={ring} strokeWidth={own ? 3 : 1.6} />
            <text x={x} y={y - 4} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font + 1} fill={INK}>
              {`${asName(a)} `}
            </text>
          </g>
        </Pick>
        <text x={x} y={y + bh / 2 - 9} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 2} fill={s.color} pointerEvents="none">
          {`${s.text} `}
        </text>
        {pingDone && a === end && (
          <g aria-hidden="true" pointerEvents="none">
            <circle cx={x + bw / 2 - 3} cy={y - bh / 2 + 3} r={10} fill={a === OWNER ? SIGNAL.reply : SIGNAL.dropped} stroke="#fff" strokeWidth={2} />
            {a === OWNER ? (
              <path d={`M ${x + bw / 2 - 8} ${y - bh / 2 + 3} l 3.5 3.5 l 6 -7`} fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <path d={`M ${x + bw / 2 - 7} ${y - bh / 2 - 1} l 8 8 m 0 -8 l -8 8`} stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
            )}
          </g>
        )}
        {!pingDone && reached.at(-1) === a && reached.length > 0 && (
          <circle cx={x - bw / 2 + 3} cy={y - bh / 2 + 3} r={6} fill={STYLES.data.line} stroke="#fff" strokeWidth={2} aria-hidden="true" pointerEvents="none" />
        )}
      </g>
    );
  };

  const packet = (hop: PlacedHop) => {
    const [x, y] = hopPoint(hop, progress, v);
    const c = STYLES[hop.kind];
    const w = packetWidth(hop, v.font);
    const id = `paket-${hop.index}`;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g>
          <rect x={x - w / 2} y={y - PACKET.height / 2} width={w} height={PACKET.height} rx={5} fill={c.fill} stroke={c.line} strokeWidth={1.8} />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={v.font - 2} fill={c.text}>
            {`${packetLabel(hop)} `}
          </text>
        </g>
      </Pick>
    );
  };

  // Bağlantı türlerinin ve okun açıklaması sol altta, önek sahibinin solunda.
  const legend = (() => {
    const x = 12;
    const y0 = v.node.as1[1] - 14;
    const rows = [
      { key: 'transit', text: labels.legendTransit, node: <line x1={x} y1={0} x2={x + 26} y2={0} stroke={INK} strokeWidth={3} /> },
      { key: 'peer', text: labels.legendPeer, node: <line x1={x} y1={0} x2={x + 26} y2={0} stroke={INK} strokeWidth={2.5} strokeDasharray="8 6" /> },
      { key: 'route', text: labels.legendRoute, node: <path d={`M ${x + 9} -6 L ${x + 16} 0 L ${x + 9} 6`} fill="none" stroke={ROUTE_OK} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" /> },
    ];
    return (
      <g pointerEvents="none" aria-hidden="true">
        {rows.map((r, i) => (
          <g key={r.key} transform={`translate(0 ${y0 + i * 18})`}>
            {r.node}
            <text x={x + 34} y={4} fontFamily={UI} fontSize={v.font - 3} fill={INK}>
              {r.text}
            </text>
          </g>
        ))}
      </g>
    );
  })();

  // Seçili AS'in tablosu: her önek bir başlık satırı, altında yolları; en iyi yol > ile işaretli ve kalın.
  const table = (() => {
    const t: Table = tables[tableAs];
    const { mark, nb, lp, path } = v.cols;
    const top = v.tableTop;
    // Satırın taban çizgisi: 0 başlık, 1 sütun adları, sonrası yollar.
    const row = (i: number) => top + (i + 0.85) * v.rowHeight;
    const lines: { key: string; y: number; node: ReactNode }[] = [];
    let i = 2;
    for (const e of t) {
      lines.push({
        key: e.prefix,
        y: row(i++),
        node: (
          <text x={mark} fontFamily={MONO} fontWeight={700} fontSize={tableFont} fill={INK}>
            {`${e.prefix} `}
          </text>
        ),
      });
      e.routes.forEach((r, k) => {
        const best = k === 0;
        const bad = originOf(r, tableAs) !== ASN[OWNER];
        const color = bad ? ROUTE_BAD : INK;
        lines.push({
          key: `${e.prefix}-${r.from ?? 'kendi'}`,
          y: row(i++),
          node: (
            <g fontFamily={MONO} fontSize={tableFont} fill={color} fontWeight={best ? 700 : 400}>
              <text x={mark}>{best ? '>' : ''}</text>
              <text x={nb}>{`${r.from ? asName(r.from) : labels.own} `}</text>
              <text x={lp}>{r.from ? `${r.lp} ` : ''}</text>
              <text x={path}>{`${r.path.join(' ')} `}</text>
            </g>
          ),
        });
      });
    }
    return (
      <g pointerEvents="none">
        <line x1={mark} y1={top} x2={v.width - mark} y2={top} stroke={INK} strokeOpacity={0.2} />
        <text x={mark} y={row(0)} fontFamily={UI} fontWeight={700} fontSize={v.font} fill={INK}>
          {`${labels.table.replace('{as}', asName(tableAs))} `}
        </text>
        {t.length === 0 ? (
          <text x={mark} y={row(1)} fontFamily={UI} fontSize={tableFont} fill={MUTED}>
            {labels.empty}
          </text>
        ) : (
          <>
            <g fontFamily={UI} fontSize={tableFont - 1} fill={MUTED}>
              <text x={nb} y={row(1)}>
                {labels.next}
              </text>
              <text x={lp} y={row(1)}>
                {labels.lp}
              </text>
              <text x={path} y={row(1)}>
                {labels.path}
              </text>
            </g>
            {lines.map((l) => (
              <g key={l.key} transform={`translate(0 ${l.y})`}>
                {l.node}
              </g>
            ))}
          </>
        )}
      </g>
    );
  })();

  const highlight = (() => {
    if (!selected) return null;
    const box = (cx: number, cy: number, w: number, h: number, r = 13) => (
      <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={r} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if ((ASES as readonly string[]).includes(selected)) return box(v.node[selected as AsId][0], v.node[selected as AsId][1], bw, bh);
    if ((LINKS as readonly string[]).includes(selected)) {
      const [a, b] = linkPoints(selected as LinkId, v);
      return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={HIGHLIGHT} strokeWidth={14} strokeOpacity={0.3} strokeLinecap="round" pointerEvents="none" />;
    }
    const hop = current.find((h) => `paket-${h.index}` === selected);
    if (!hop) return null;
    const [x, y] = hopPoint(hop, progress, v);
    return box(x, y, packetWidth(hop, v.font), PACKET.height, 7);
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {LINKS.map(linkLine)}
      <g pointerEvents="none" aria-hidden="true">
        {chosen.filter((c) => linkOf(c.from, c.to) !== broken).map(arrow)}
      </g>
      {ASES.map(asBox)}
      {legend}
      {table}
      <g data-odak="">{current.map(packet)}</g>
      {highlight}
    </svg>
  );
}
