import { Fragment, type ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  barRows,
  busTap,
  cablesOf,
  deliver,
  faultLink,
  faultNode,
  frameAt,
  HUB,
  linksOf,
  nodesOf,
  posOf,
  reachOf,
  TOPOS,
  type Link,
  type Stage,
  type Topo,
  type TopoLayout,
} from '@/lib/topoloji.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5b6672';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f6f5f1';
const CABLE = '#4a5866';
// Mesaj, arıza ve ulaşan bilgisayar için ayrı renkler.
const MSG = '#0e8a7d';
const FAULT = '#c2412d';
const OK = '#2f8a4a';
const BAR = '#9fc9c3';

type Labels = {
  readonly topos: Readonly<Record<Topo, string>>;
  readonly panel: string;
  readonly hub: string;
  readonly hops: string;
  readonly hop1: string;
  readonly fail: string;
  readonly reach: string;
  readonly route: string;
  readonly noise: string;
  readonly cables: string;
  readonly cable1: string;
};

// Sahnede seçilebilen parçalar: gönderen ve hedef bilgisayar, anahtar, kablolar, sonlandırıcılar ve beş biçimin çubukları.
export const TOPO_PARTS = ['kaynak', 'hedef', 'anahtar', 'kablolar', 'sonlandirici', ...TOPOS.map((t) => `topo-${t}`)] as const;

type Pt = readonly [number, number];
const lerp = (a: Pt, b: Pt, q: number): Pt => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
const ease = (q: number) => q * q * (3 - 2 * q);
const mid = (a: Pt, b: Pt): Pt => lerp(a, b, 0.5);
const poly = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');

function along(pts: readonly Pt[], u: number): { at: Pt; done: Pt[] } {
  if (pts.length === 1) return { at: pts[0] as Pt, done: [pts[0] as Pt] };
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - (pts[i] as Pt)[0], p[1] - (pts[i] as Pt)[1]));
  let rest = Math.min(1, Math.max(0, u)) * lens.reduce((s, x) => s + x, 0);
  const done: Pt[] = [pts[0] as Pt];
  for (let i = 0; i < lens.length; i++) {
    const d = lens[i] as number;
    if (rest <= d || i === lens.length - 1) {
      const at = lerp(pts[i] as Pt, pts[i + 1] as Pt, d === 0 ? 1 : Math.min(1, rest / d));
      return { at, done: [...done, at] };
    }
    rest -= d;
    done.push(pts[i + 1] as Pt);
  }
  return { at: pts[pts.length - 1] as Pt, done: [...pts] };
}

const cross = (p: Pt, r: number, color: string, w = 3) => (
  <g pointerEvents="none">
    <path d={`M ${p[0] - r} ${p[1] - r} L ${p[0] + r} ${p[1] + r} M ${p[0] + r} ${p[1] - r} L ${p[0] - r} ${p[1] + r}`} stroke="#fff" strokeWidth={w + 3} strokeLinecap="round" />
    <path d={`M ${p[0] - r} ${p[1] - r} L ${p[0] + r} ${p[1] + r} M ${p[0] + r} ${p[1] - r} L ${p[0] - r} ${p[1] + r}`} stroke={color} strokeWidth={w} strokeLinecap="round" />
  </g>
);

// Topolojiler: aynı bilgisayarlar adımdan adıma başka bir biçimde bağlanır; bilgisayarlar yeni yerlerine kayar, kablolar
// belirir. A'dan çıkan mesaj yolunu izler; arıza varsa durduğu yerde kırmızı bir çarpı kalır. Yanda beş biçimin kablo
// sayıları çubuklarla karşılaştırılır.
export default function TopolojiSahnesi({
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
  layout: TopoLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const prev = f.prev;
  const net = cur.net;
  const n = net.n;
  const q = ease(f.morph);
  const sel = selection.selected;
  const ids = nodesOf(n);
  const g = v.geom;
  const bus = g.bus;
  const center = g.center;
  const tap = (i: number) => busTap(n, i, g);
  const pos = (id: string): Pt => lerp(posOf(prev.net.topo, n, id, g), posOf(net.topo, n, id, g), q);
  const [ax, ay] = v.area;

  // Kabloların görünürlüğü: yeni biçimin kabloları belirir, eskisininkiler silinir.
  const wired = (s: Stage) => s.show !== 'bos';
  const sameTopo = prev.net.topo === net.topo && wired(prev);
  const curOpacity = !wired(cur) ? 0 : sameTopo ? 1 : q;
  const oldOpacity = sameTopo || !wired(prev) ? 0 : 1 - q;
  const hubOpacity = (net.topo === 'yildiz' ? curOpacity : 0) + (prev.net.topo === 'yildiz' && !sameTopo ? oldOpacity : 0);

  // Arıza bu adımda yeni geldiyse yerleşimle birlikte belirir.
  const faultShown = cur.show === 'gonder' || cur.show === 'ozet';
  const faultOpacity = !faultShown ? 0 : prev.net.fault === net.fault && prev.net.topo === net.topo ? 1 : q;
  const cut = faultShown ? faultLink(net) : null;
  const down = faultShown ? faultNode(net) : null;
  const cableColor = sel === 'kablolar' ? HIGHLIGHT : CABLE;

  const busCable = (opacity: number, topoNet: typeof net) => {
    const cutId = topoNet === net ? cut : null;
    const taps = ids.map((_, i) => tap(i));
    const cutX = cutId ? mid([taps[1] as number, 0], [taps[2] as number, 0])[0] : null;
    return (
      <g opacity={opacity}>
        <line x1={bus.x0} y1={bus.y} x2={bus.x1} y2={bus.y} stroke="transparent" strokeWidth={14} />
        {cutX === null ? (
          <line x1={bus.x0} y1={bus.y} x2={bus.x1} y2={bus.y} stroke={cableColor} strokeWidth={4} />
        ) : (
          <>
            <line x1={bus.x0} y1={bus.y} x2={cutX - 7} y2={bus.y} stroke={cableColor} strokeWidth={4} />
            <line x1={cutX + 7} y1={bus.y} x2={bus.x1} y2={bus.y} stroke={cableColor} strokeWidth={4} />
          </>
        )}
        {ids.map((id, i) => {
          const p = pos(id);
          return <line key={id} x1={p[0]} y1={p[1]} x2={taps[i]} y2={bus.y} stroke={cableColor} strokeWidth={1.8} />;
        })}
        {taps.map((x) => (
          <circle key={x} cx={x} cy={bus.y} r={3.4} fill={cableColor} />
        ))}
      </g>
    );
  };

  const ringArrow = (a: Pt, b: Pt, color: string, offset: number) => {
    const m = mid(a, b);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / len;
    const uy = (b[1] - a[1]) / len;
    const [cx, cy] = [m[0] - uy * offset, m[1] + ux * offset];
    return <path d={`M ${cx - ux * 5 - uy * 4} ${cy - uy * 5 + ux * 4} L ${cx + ux * 4} ${cy + uy * 4} L ${cx - ux * 5 + uy * 4} ${cy - uy * 5 - ux * 4}`} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />;
  };

  const linkLines = (topo: Topo, opacity: number, own: boolean) => {
    if (opacity <= 0) return null;
    if (topo === 'yol') return busCable(opacity, own ? net : { ...net, fault: 'yok' });
    const ls = linksOf(topo, n);
    const end = (id: string) => (id === HUB ? center : pos(id));
    const drawOne = (l: Link) => {
      const a = end(l.a);
      const b = end(l.b);
      const isCut = own && l.id === cut;
      const color = isCut ? FAULT : cableColor;
      const dash = isCut ? '6 5' : undefined;
      // Halkada bağlantılar saat yönünde sıralıdır: a'dan b'ye, son bağlantı ise son bilgisayardan A'ya.
      const forward = topo === 'halka' || topo === 'cift' ? (l.a === 'A' && l.b === ids[n - 1] ? [b, a] : [a, b]) : [a, b];
      const [s, t] = forward as [Pt, Pt];
      if (topo === 'cift') {
        const len = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1;
        const ox = (-(t[1] - s[1]) / len) * 3.2;
        const oy = ((t[0] - s[0]) / len) * 3.2;
        return (
          <g key={l.id}>
            <line x1={s[0]} y1={s[1]} x2={t[0]} y2={t[1]} stroke="transparent" strokeWidth={14} />
            <line x1={s[0] + ox} y1={s[1] + oy} x2={t[0] + ox} y2={t[1] + oy} stroke={color} strokeWidth={2.2} strokeDasharray={dash} />
            <line x1={s[0] - ox} y1={s[1] - oy} x2={t[0] - ox} y2={t[1] - oy} stroke={color} strokeWidth={2.2} strokeDasharray={dash} />
            {!isCut && ringArrow(s, t, color, -11)}
            {!isCut && ringArrow(t, s, color, -11)}
          </g>
        );
      }
      return (
        <g key={l.id}>
          <line x1={s[0]} y1={s[1]} x2={t[0]} y2={t[1]} stroke="transparent" strokeWidth={topo === 'orgu' ? 8 : 14} />
          <line x1={s[0]} y1={s[1]} x2={t[0]} y2={t[1]} stroke={color} strokeWidth={topo === 'orgu' ? 1.6 : 2.6} strokeDasharray={dash} />
          {topo === 'halka' && !isCut && ringArrow(s, t, color, -10)}
        </g>
      );
    };
    return <g opacity={opacity}>{ls.map(drawOne)}</g>;
  };

  // Mesaj: yol boyunca giden bir nokta; veri yolunda kablo boyunca iki yöne yayılan sinyal.
  const send = cur.show === 'gonder';
  const d = send ? deliver(net) : null;
  const msg = (() => {
    if (!d || f.msg <= 0) return { node: null as ReactNode, heard: new Set<string>(), arrived: false, noise: false };
    if (net.topo === 'yol') {
      const xa = tap(0);
      const span = bus.x1 - xa;
      const reachX = xa + span * f.msg;
      const cutX = cut ? (tap(1) + tap(2)) / 2 : null;
      const noise = cutX !== null && reachX >= cutX;
      const lo = Math.max(bus.x0, xa - span * f.msg);
      const hi = Math.min(bus.x1, reachX);
      const heard = new Set(ids.filter((id, i) => i > 0 && tap(i) <= hi && id !== down && !noise));
      const color = noise ? FAULT : MSG;
      return {
        node: (
          <g pointerEvents="none">
            <line x1={lo} y1={bus.y} x2={hi} y2={bus.y} stroke={color} strokeWidth={6} strokeLinecap="round" opacity={0.85} />
            {noise && cutX !== null && (
              <path
                d={`M ${bus.x0} ${bus.y} ${Array.from({ length: 36 }, (_, k) => `L ${bus.x0 + ((k + 1) * (bus.x1 - bus.x0)) / 36} ${bus.y + (k % 2 === 0 ? -6 : 6)}`).join(' ')}`}
                fill="none"
                stroke={FAULT}
                strokeWidth={1.6}
              />
            )}
          </g>
        ),
        heard,
        arrived: d.ok && heard.has(net.target),
        noise,
      };
    }
    const pts: Pt[] = d.path.map((id) => (id === HUB ? center : pos(id)));
    if (d.stop && 'link' in d.stop) {
      // Mesaj kesiğin hemen önünde durur; çarpı kablonun ortasındadır.
      const last = d.path[d.path.length - 1] as string;
      const [a, b] = d.stop.link.split('-') as [string, string];
      const other = a === last ? b : a;
      pts.push(lerp(pts[pts.length - 1] as Pt, other === HUB ? center : pos(other), 0.34));
    }
    const { at, done } = along(pts, f.msg);
    const arrived = d.ok && f.msg >= 1;
    const stopped = !d.ok && f.msg >= 1;
    return {
      node: (
        <g pointerEvents="none">
          <path d={poly(done)} fill="none" stroke={MSG} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
          <circle cx={at[0]} cy={at[1]} r={7} fill="#fff" stroke={stopped ? FAULT : MSG} strokeWidth={3} />
        </g>
      ),
      heard: new Set<string>(),
      arrived,
      noise: false,
    };
  })();

  // Bilgisayarlar: ekran ve ayak; harf ekranın içinde, seçim kutusunun dışında çizilir.
  const computer = (id: string) => {
    const [x, y] = pos(id);
    const off = id === down && faultOpacity > 0;
    const isTarget = cur.show !== 'bos' && id === net.target;
    const body = (
      <g>
        <rect x={x - 17} y={y - 14} width={34} height={23} rx={3} fill={off ? '#d9dcdf' : '#fff'} stroke={id === 'A' ? MSG : INK} strokeWidth={id === 'A' ? 2.6 : 2} />
        <path d={`M ${x - 8} ${y + 15} L ${x + 8} ${y + 15} M ${x} ${y + 9} L ${x} ${y + 15}`} stroke={INK} strokeWidth={2} />
      </g>
    );
    const picked = id === 'A' ? 'kaynak' : isTarget ? 'hedef' : null;
    return (
      <g key={id}>
        {picked ? (
          <Pick id={picked} selection={selection}>
            {body}
          </Pick>
        ) : (
          <g pointerEvents="none">{body}</g>
        )}
        <g pointerEvents="none">
          <text x={x} y={y + 2.5} textAnchor="middle" fontFamily={UI} fontWeight={800} fontSize={13} fill={off ? MUTED : INK}>
            {id}
          </text>
          {isTarget && <rect x={x - 21} y={y - 18} width={42} height={37} rx={6} fill="none" stroke={msg.arrived ? OK : MSG} strokeWidth={msg.arrived ? 2.6 : 1.4} strokeDasharray={msg.arrived ? undefined : '4 3'} />}
          {msg.heard.has(id) && id !== net.target && <circle cx={x + 17} cy={y - 14} r={4} fill={MUTED} />}
          {off && <g opacity={faultOpacity}>{cross([x, y - 2], 9, FAULT)}</g>}
          {picked && sel === picked && <rect x={x - 25} y={y - 22} width={50} height={45} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  };

  const hub = (() => {
    if (hubOpacity <= 0) return null;
    const [x, y] = center;
    const off = down === HUB && faultOpacity > 0;
    return (
      <g opacity={hubOpacity}>
        <Pick id="anahtar" selection={selection}>
          <g>
            <rect x={x - 26} y={y - 12} width={52} height={24} rx={4} fill={off ? '#d9dcdf' : '#fff'} stroke={INK} strokeWidth={2} />
            {[-15, -5, 5, 15].map((dx) => (
              <rect key={dx} x={x + dx - 3} y={y + 1} width={6} height={5} fill={INK} />
            ))}
          </g>
        </Pick>
        <g pointerEvents="none">
          <text x={x} y={y - 18} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill={MUTED} stroke={PAPER} strokeWidth={4} paintOrder="stroke">
            {labels.hub}
          </text>
          {off && <g opacity={faultOpacity}>{cross([x, y], 10, FAULT)}</g>}
          {sel === 'anahtar' && <rect x={x - 31} y={y - 17} width={62} height={34} rx={7} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  })();

  // Veri yolunun iki ucundaki sonlandırıcılar.
  const busOpacity = (net.topo === 'yol' ? curOpacity : 0) + (prev.net.topo === 'yol' && !sameTopo ? oldOpacity : 0);
  const terminators =
    busOpacity > 0 ? (
      <g opacity={busOpacity}>
        <Pick id="sonlandirici" selection={selection}>
          <g>
            {[bus.x0, bus.x1].map((x) => (
              <rect key={x} x={x - 7} y={bus.y - 9} width={14} height={18} rx={3} fill={INK} />
            ))}
          </g>
        </Pick>
        {sel === 'sonlandirici' && (
          <g pointerEvents="none">
            {[bus.x0, bus.x1].map((x) => (
              <rect key={x} x={x - 12} y={bus.y - 14} width={24} height={28} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />
            ))}
          </g>
        )}
      </g>
    ) : null;

  const cutMark = cut && faultOpacity > 0 && (
    <g opacity={faultOpacity}>
      {(() => {
        if (net.topo === 'yol') return cross([(tap(1) + tap(2)) / 2, bus.y], 8, FAULT);
        const [a, b] = cut.split('-') as [string, string];
        return cross(mid(a === HUB ? center : pos(a), b === HUB ? center : pos(b)), 8, FAULT);
      })()}
      {msg.noise && (
        <text x={(tap(1) + tap(2)) / 2} y={bus.y + 30} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={FAULT} pointerEvents="none">
          {labels.noise}
        </text>
      )}
    </g>
  );

  // Çubuklar: beş biçimin bu bilgisayar sayısındaki kablo sayısı; bugünkü biçim koyu.
  const [px, py] = v.panel;
  const max = Math.max(...TOPOS.map((t) => cablesOf(t, n)));
  const stat = (() => {
    if (cur.show === 'gonder' && d && f.msg >= 1) return `${fill(labels.route, { target: net.target })}: ${d.ok ? (d.hops === 1 ? labels.hop1 : fill(labels.hops, { hops: d.hops })) : labels.fail}`;
    if (cur.show === 'ozet') return fill(labels.reach, { reach: reachOf(net).length, m: n - 1 });
    return '';
  })();
  const bars = barRows(v).map(({ topo, x, y, w, h }) => {
    const on = wired(cur) && topo === net.topo;
    const count = cablesOf(topo, n);
    const id = `topo-${topo}`;
    const ring = sel === id && <rect x={x - 3} y={y - 1} width={w + 6} height={h} rx={7} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />;
    if (!v.stacked) {
      // Telefonda yan yana kutular: adı ve kablo sayısı.
      return (
        <g key={topo}>
          <Pick id={id} selection={selection}>
            <g>
              <rect x={x} y={y + 1} width={w} height={h - 3} rx={6} fill={on ? MSG : '#fff'} stroke={on ? MSG : BAR} strokeWidth={1.6} />
              <text x={x + w / 2} y={y + 18} textAnchor="middle" fontFamily={UI} fontWeight={800} fontSize={v.font - 1} fill={on ? '#fff' : INK}>
                {labels.topos[topo]}
              </text>
            </g>
          </Pick>
          <text x={x + w / 2} y={y + 34} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill={on ? '#fff' : MUTED} pointerEvents="none">
            {count === 1 ? labels.cable1 : fill(labels.cables, { count })}
          </text>
          {ring}
        </g>
      );
    }
    // Genişte çubuklar: uzunluk kablo sayısıyla orantılı.
    const barMax = w - 34;
    const bw = Math.max(3, (count / max) * barMax);
    return (
      <g key={topo}>
        <Pick id={id} selection={selection}>
          <g>
            <rect x={x} y={y + 2} width={w} height={h - 6} rx={5} fill="transparent" />
            <text x={x + 2} y={y + 17} fontFamily={UI} fontWeight={on ? 800 : 650} fontSize={v.font - 1} fill={on ? INK : MUTED}>
              {labels.topos[topo]}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none">
          <rect x={x} y={y + 24} width={bw} height={13} rx={3} fill={on ? MSG : BAR} />
          <text x={x + bw + 6} y={y + 35} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={on ? INK : MUTED}>
            {count}
          </text>
        </g>
        {ring}
      </g>
    );
  });

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={ax} y={ay} width={g.width} height={g.height} rx={12} fill={PAPER} />
      <g transform={`translate(${ax} ${ay})`}>
        {(curOpacity > 0 || oldOpacity > 0) && (
          <Pick id="kablolar" selection={selection}>
            <g>
              {linkLines(prev.net.topo, sameTopo ? 0 : oldOpacity, false)}
              {linkLines(net.topo, curOpacity, true)}
            </g>
          </Pick>
        )}
        {terminators}
        {cutMark}
        {msg.node}
        {hub}
        {ids.map((id) => (
          <Fragment key={id}>{computer(id)}</Fragment>
        ))}
      </g>
      <g>
        {v.stacked && (
          <>
            <text x={px} y={py + 26} fontFamily={UI} fontWeight={800} fontSize={v.font + 1} fill={INK}>
              {labels.panel}
            </text>
            <text x={px} y={py + 44 + 5 * 50 + 34} fontFamily={UI} fontWeight={700} fontSize={v.font} fill={d && !d.ok ? FAULT : INK}>
              {stat}
            </text>
          </>
        )}
        {/* Telefonda sonuç çizim alanının sol üst köşesinde yazar. */}
        {!v.stacked && (
          <text x={ax + 12} y={ay + 26} fontFamily={UI} fontWeight={700} fontSize={v.font + 1} fill={d && !d.ok ? FAULT : INK}>
            {stat}
          </text>
        )}
        {bars}
      </g>
      {/* Telefonda adımın odağı çizim alanıdır. */}
      <rect data-odak="" x={ax} y={ay} width={g.width} height={g.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
