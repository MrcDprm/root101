import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  along,
  FRAME,
  frameAt,
  frameOf,
  interactive,
  KINDS,
  levelOpacity,
  placeIn,
  PLACES,
  ratioOf,
  RING,
  RING_R,
  SPOT,
  routePoints,
  showText,
  viewBoxOf,
  type AgLayout,
  type AgRun,
  type Kind,
  type Target,
} from '@/lib/agturleri.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f4f6f8';
// Her ölçeğin kendi rengi; merdivende ve çizimde aynı. Yol turuncu.
export const KIND_COLOR: Readonly<Record<Kind, string>> = { pan: '#7a4fa6', lan: '#2b5d9e', man: '#2f7d5b', wan: '#a8740f' };
const ROUTE = '#d0621f';

type Labels = {
  readonly rungs: Readonly<Record<Kind, { readonly name: string; readonly full: string; readonly range: string; readonly short: string }>>;
  readonly target: string;
  readonly targets: Readonly<Record<Target, string>>;
  readonly pan: Readonly<Record<'telefon' | 'saat' | 'kulaklik' | 'bluetooth' | 'menzil', string>>;
  readonly lan: Readonly<Record<'yonlendirici' | 'dizustu' | 'yazici' | 'wifi' | 'ethernet' | 'disari' | 'pan', string>>;
  readonly man: Readonly<Record<'ev' | 'okul' | 'halka' | 'cikis', string>>;
  readonly wan: Readonly<Record<'istanbul' | 'ankara' | 'frankfurt' | 'londra' | 'sofya' | 'viyana' | 'omurga' | 'veri', string>>;
};
export type AgSceneLabels = Labels;

// Sahnede seçilebilen parçalar: dört ağ türü, hedef ve her ölçeğin cihazları.
export const AG_PARTS = ['tur-wan', 'tur-man', 'tur-lan', 'tur-pan', 'hedef', 'telefon', 'saat', 'kulaklik', 'yonlendirici', 'dizustu', 'yazici', 'sehir-halkasi', 'okul', 'omurga', 'veri-merkezi'] as const;

// Seçilince çevresine halka çizilen cihazların yerel kutusu: x0, y0, x1, y1.
const BOX: Readonly<Partial<Record<(typeof AG_PARTS)[number], readonly [Kind, readonly [number, number, number, number]]>>> = {
  telefon: ['pan', [249, 214, 275, 258]],
  saat: ['pan', [133, 241, 151, 263]],
  kulaklik: ['pan', [229, 115, 243, 129]],
  yonlendirici: ['lan', [165, 98, 235, 135]],
  dizustu: ['lan', [190, 244, 238, 280]],
  yazici: ['lan', [298, 230, 338, 262]],
  'sehir-halkasi': ['man', [RING[0] - RING_R, RING[1] - RING_R, RING[0] + RING_R, RING[1] + RING_R]],
  okul: ['man', [282, 50, 318, 84]],
  'veri-merkezi': ['wan', [134, 100, 154, 124]],
};

const poly = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
const local = (p: keyof typeof PLACES) => PLACES[p][1];

// Ağ türleri: solda ya da üstte ölçek merdiveni, yanında yakınlaşan görünüm. Kamera her adımda bir ölçeğin karesine geçer;
// dıştaki ölçek uzaklaşırken belirir, içteki ölçek küçülüp bir lekeye dönünce silinir. Yol adımlarında paket turuncu
// çizgi boyunca ilerler.
export default function AgSahnesi({
  run,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  run: AgRun;
  now: number;
  selection: Selection;
  title: string;
  layout: AgLayout;
  labels: Labels;
}) {
  const f = frameAt(run, now);
  const cam = f.camera;
  // Merdivende işaretlenen ölçek: kareye oranı 1'e en yakın olan.
  const current = KINDS.reduce((best, k) => (Math.abs(Math.log(ratioOf(k, cam))) < Math.abs(Math.log(ratioOf(best, cam))) ? k : best), 'wan' as Kind);
  const font = 13;

  const text = (x: number, y: number, s: string, opts: { anchor?: 'start' | 'middle' | 'end'; size?: number; color?: string; weight?: number } = {}) => (
    <text x={x} y={y} textAnchor={opts.anchor ?? 'middle'} fontFamily={UI} fontWeight={opts.weight ?? 650} fontSize={opts.size ?? font - 1} fill={opts.color ?? MUTED} pointerEvents="none">
      {s}
    </text>
  );

  // Kişi, telefon, saat ve kulaklık; Bluetooth bağları kesikli.
  const pan = (txt: boolean, pick: (id: string, n: ReactNode) => ReactNode) => {
    const c = KIND_COLOR.pan;
    const [tx, ty] = local('telefon');
    const [sx, sy] = local('saat');
    const [kx, ky] = local('kulaklik');
    return (
      <>
        <circle cx={200} cy={210} r={172} fill="none" stroke={c} strokeWidth={1.4} strokeDasharray="6 6" opacity={0.5} />
        <circle cx={200} cy={120} r={34} fill="#fff" stroke={INK} strokeWidth={2} />
        <path d="M 150 330 L 150 196 Q 150 166 180 166 L 220 166 Q 250 166 250 196 L 250 330" fill="#fff" stroke={INK} strokeWidth={2} />
        <path d={`M 156 190 L ${sx} ${sy - 6}`} stroke={INK} strokeWidth={2} fill="none" />
        <path d={`M 244 190 L ${tx - 6} ${ty}`} stroke={INK} strokeWidth={2} fill="none" />
        <path d={`M ${tx} ${ty} L ${kx} ${ky}`} stroke={c} strokeWidth={1.6} strokeDasharray="4 4" fill="none" />
        <path d={`M ${tx} ${ty} L ${sx} ${sy}`} stroke={c} strokeWidth={1.6} strokeDasharray="4 4" fill="none" />
        {pick(
          'telefon',
          <rect x={tx - 13} y={ty - 22} width={26} height={44} rx={5} fill="#fff" stroke={INK} strokeWidth={2} />,
        )}
        {pick('saat', <rect x={sx - 9} y={sy - 11} width={18} height={22} rx={5} fill={c} stroke={INK} strokeWidth={1.6} />)}
        {pick('kulaklik', <circle cx={kx} cy={ky} r={7} fill={c} stroke={INK} strokeWidth={1.6} />)}
        {txt && (
          <>
            {text(tx + 22, ty + 4, labels.pan.telefon, { anchor: 'start', color: INK })}
            {text(sx - 16, sy + 4, labels.pan.saat, { anchor: 'end', color: INK })}
            {text(kx + 14, ky - 10, labels.pan.kulaklik, { anchor: 'start', color: INK })}
            {text(300, 170, labels.pan.bluetooth, { color: c })}
            {text(200, 362, labels.pan.menzil, { color: c, size: font - 2 })}
          </>
        )}
      </>
    );
  };

  // Evin planı: yönlendirici, Wi-Fi halkaları, kabloyla yazıcı, dizüstü; dışarı çıkan hat.
  const lan = (txt: boolean, pick: (id: string, n: ReactNode) => ReactNode) => {
    const c = KIND_COLOR.lan;
    const [rx, ry] = local('yonlendirici');
    const [dx, dy] = local('dizustu');
    const [px, py] = local('yazici');
    const [ex, ey] = local('evCikis');
    return (
      <>
        <rect x={30} y={60} width={340} height={318} rx={10} fill="#fff" stroke={INK} strokeWidth={2.4} />
        <line x1={ex} y1={ey} x2={rx} y2={ry - 16} stroke={INK} strokeWidth={2.4} />
        {[40, 72, 104].map((r) => (
          <path key={r} d={`M ${rx - r * 0.8} ${ry + 20 + r * 0.45} Q ${rx} ${ry + 20 + r} ${rx + r * 0.8} ${ry + 20 + r * 0.45}`} fill="none" stroke={c} strokeWidth={1.4} opacity={0.6} />
        ))}
        <path d={`M ${rx + 35} ${ry} L ${local('kablo')[0]} ${local('kablo')[1]} L ${px} ${py - 16}`} fill="none" stroke={c} strokeWidth={2.2} />
        {pick(
          'yonlendirici',
          <g>
            <rect x={rx - 35} y={ry - 15} width={70} height={30} rx={6} fill="#fff" stroke={INK} strokeWidth={2} />
            <line x1={rx - 22} y1={ry - 15} x2={rx - 28} y2={ry - 30} stroke={INK} strokeWidth={2} />
            <line x1={rx + 22} y1={ry - 15} x2={rx + 28} y2={ry - 30} stroke={INK} strokeWidth={2} />
          </g>,
        )}
        {pick(
          'dizustu',
          <g>
            <rect x={dx - 20} y={dy - 18} width={40} height={26} rx={3} fill="#fff" stroke={INK} strokeWidth={2} />
            <path d={`M ${dx - 24} ${dy + 10} L ${dx + 24} ${dy + 10} L ${dx + 20} ${dy + 18} L ${dx - 20} ${dy + 18} Z`} fill="#fff" stroke={INK} strokeWidth={2} />
          </g>,
        )}
        {pick(
          'yazici',
          <g>
            <rect x={px - 20} y={py - 12} width={40} height={24} rx={4} fill="#fff" stroke={INK} strokeWidth={2} />
            <rect x={px - 12} y={py - 16} width={24} height={6} fill="#fff" stroke={INK} strokeWidth={1.4} />
          </g>,
        )}
        {txt && (
          <>
            {text(ex + 8, ey + 16, labels.lan.disari, { anchor: 'start' })}
            {text(rx, ry + 4.5, labels.lan.yonlendirici, { color: INK, size: font - 3 })}
            {text(dx, dy + 38, labels.lan.dizustu, { color: INK })}
            {text(px, py + 32, labels.lan.yazici, { color: INK })}
            {text(px - 40, ry - 8, labels.lan.ethernet, { color: c })}
            {text(rx - 96, ry + 66, labels.lan.wifi, { color: c })}
            {text(SPOT.pan[0], SPOT.pan[1] + 30, labels.lan.pan, { color: KIND_COLOR.pan, size: font - 3 })}
          </>
        )}
      </>
    );
  };

  // Şehir: fiber halka, dağıtım noktaları, evin ve okulun bağlantısı, omurgaya çıkış. Ev, içindeki LAN çiziminin kendisidir.
  const man = (txt: boolean, pick: (id: string, n: ReactNode) => ReactNode) => {
    const c = KIND_COLOR.man;
    const pops = (['pop1', 'pop2', 'pop3', 'pop4'] as const).map(local);
    // Evden halkaya giden hat, içteki ev planının çıkışından başlar.
    const evTop = placeIn('man', 'evCikis');
    const [ox, oy] = local('okul');
    const [cx, cy] = local('cikis');
    return (
      <>
        <rect x={4} y={4} width={392} height={392} rx={14} fill={PAPER} />
        <line x1={evTop[0]} y1={evTop[1]} x2={(pops[0] as readonly number[])[0]} y2={(pops[0] as readonly number[])[1]} stroke={c} strokeWidth={2} />
        <line x1={ox - 12} y1={oy + 14} x2={(pops[1] as readonly number[])[0]} y2={(pops[1] as readonly number[])[1]} stroke={c} strokeWidth={2} />
        <line x1={(pops[1] as readonly number[])[0]} y1={(pops[1] as readonly number[])[1]} x2={cx} y2={cy} stroke={KIND_COLOR.wan} strokeWidth={3} />
        {pick(
          'sehir-halkasi',
          <g>
            <circle cx={RING[0]} cy={RING[1]} r={RING_R} fill="none" stroke="transparent" strokeWidth={16} />
            <circle cx={RING[0]} cy={RING[1]} r={RING_R} fill="none" stroke={c} strokeWidth={3.2} />
          </g>,
        )}
        {pops.map(([x, y]) => (
          <rect key={`${x}`} x={x - 6} y={y - 6} width={12} height={12} rx={2} fill="#fff" stroke={c} strokeWidth={2} pointerEvents="none" />
        ))}
        {pick(
          'okul',
          <g>
            <rect x={ox - 18} y={oy - 4} width={36} height={22} fill="#fff" stroke={INK} strokeWidth={1.8} />
            <path d={`M ${ox - 20} ${oy - 4} L ${ox} ${oy - 18} L ${ox + 20} ${oy - 4} Z`} fill="#fff" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          </g>,
        )}
        {txt && (
          <>
            {text(RING[0], RING[1] + 4, labels.man.halka, { color: c })}
            {text(local('ev')[0], local('ev')[1] + 34, labels.man.ev, { color: INK })}
            {text(ox + 26, oy + 12, labels.man.okul, { anchor: 'start', color: INK })}
            {text(cx + 8, cy + 8, labels.man.cikis, { anchor: 'start', color: KIND_COLOR.wan })}
          </>
        )}
      </>
    );
  };

  // Şehirler ve omurga hatları; Frankfurt ve Ankara'da veri merkezi. İstanbul'un çemberinin içinde şehir ağı durur.
  const wan = (txt: boolean, pick: (id: string, n: ReactNode) => ReactNode) => {
    const c = KIND_COLOR.wan;
    const exit = placeIn('wan', 'cikis');
    const lines: (readonly (readonly [number, number])[])[] = [
      [exit, local('sofya'), local('viyana'), local('frankfurt'), local('londra')],
      [exit, local('ankara')],
    ];
    const cities = ['ankara', 'frankfurt', 'londra', 'sofya', 'viyana'] as const;
    const dc = (p: readonly [number, number]) => (
      <g>
        <rect x={p[0] - 10} y={p[1] - 16} width={20} height={8} rx={1.5} fill="#fff" stroke={INK} strokeWidth={1.4} />
        <rect x={p[0] - 10} y={p[1] - 8} width={20} height={8} rx={1.5} fill="#fff" stroke={INK} strokeWidth={1.4} />
      </g>
    );
    return (
      <>
        {/* Harita telefonun geniş penceresinde de kenara kadar uzansın diye karenin iki yanından taşar. */}
        <rect x={-150} y={0} width={700} height={400} fill="#fbfaf6" />
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`g${i}`} x1={-150} y1={i * 50} x2={550} y2={i * 50} stroke="#ece6d8" strokeWidth={1} />
        ))}
        {pick(
          'omurga',
          <g>
            {lines.map((pts, i) => (
              <g key={i}>
                <path d={poly(pts)} fill="none" stroke="transparent" strokeWidth={14} />
                <path d={poly(pts)} fill="none" stroke={c} strokeWidth={3} strokeLinejoin="round" />
              </g>
            ))}
          </g>,
        )}
        <circle cx={local('istanbul')[0]} cy={local('istanbul')[1]} r={24} fill="#fff" stroke={c} strokeWidth={1.6} strokeDasharray="4 3" />
        {cities.map((k) => (
          <circle key={k} cx={local(k)[0]} cy={local(k)[1]} r={5} fill="#fff" stroke={c} strokeWidth={2} pointerEvents="none" />
        ))}
        {pick('veri-merkezi', dc(local('frankfurt')))}
        <g pointerEvents="none">{dc(local('ankara'))}</g>
        {txt && (
          <>
            {text(local('istanbul')[0], local('istanbul')[1] + 40, labels.wan.istanbul, { color: INK })}
            {text(local('ankara')[0], local('ankara')[1] + 20, labels.wan.ankara, { color: INK })}
            {text(local('frankfurt')[0] - 4, local('frankfurt')[1] + 20, labels.wan.frankfurt, { anchor: 'end', color: INK })}
            {text(local('londra')[0], local('londra')[1] + 20, labels.wan.londra, { color: INK })}
            {text(local('sofya')[0] - 10, local('sofya')[1] + 16, labels.wan.sofya, { anchor: 'end', color: INK })}
            {text(local('viyana')[0] + 10, local('viyana')[1] - 8, labels.wan.viyana, { anchor: 'start', color: INK })}
            {text(250, 120, labels.wan.omurga, { color: c })}
            {text(local('frankfurt')[0], local('frankfurt')[1] - 22, labels.wan.veri, { size: font - 3 })}
          </>
        )}
      </>
    );
  };

  const DRAW: Readonly<Record<Kind, typeof pan>> = { pan, lan, man, wan };

  const ringPath = (kind: Kind) => {
    const s = selection.selected;
    const b = s ? BOX[s as keyof typeof BOX] : undefined;
    if (!b || b[0] !== kind) return null;
    const [x0, y0, x1, y1] = b[1];
    return <rect x={x0 - 5} y={y0 - 5} width={x1 - x0 + 10} height={y1 - y0 + 10} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />;
  };

  const levels = KINDS.map((kind) => {
    const r = ratioOf(kind, cam);
    const o = levelOpacity(r);
    if (o <= 0) return null;
    const fr = frameOf(kind);
    const live = interactive(r);
    const pick = (id: string, n: ReactNode) =>
      live ? (
        <Pick key={id} id={id} selection={selection}>
          <g>{n}</g>
        </Pick>
      ) : (
        <g key={id} pointerEvents="none">
          {n}
        </g>
      );
    return (
      <g key={kind} opacity={o} transform={`translate(${fr.x} ${fr.y}) scale(${fr.size / FRAME})`}>
        {DRAW[kind](showText(r), pick)}
        {live && ringPath(kind)}
      </g>
    );
  });

  // Yol: tamamlanan segmentler ve şimdiki segmentin geçilen kısmı; kalınlık ekranda sabit.
  const box = viewBoxOf(cam, v);
  const [vw, vh] = v.viewSize;
  const unit = box.width / vw;
  const route = (() => {
    const parts: ReactNode[] = [];
    let packet: readonly [number, number] | null = null;
    run.route.forEach((seg, i) => {
      const pts = routePoints(seg);
      if (f.seg === null && i >= f.done) return;
      if (f.seg !== null && i > f.seg) return;
      const upTo = f.seg === i ? f.segAt : 1;
      if (pts.length > 1) {
        const n = 40;
        const drawn = Array.from({ length: n + 1 }, (_, k) => along(pts, (k / n) * upTo));
        parts.push(<path key={i} d={poly(drawn)} fill="none" stroke={ROUTE} strokeWidth={3.2 * unit} strokeLinecap="round" strokeLinejoin="round" />);
      }
      if (f.seg === i) packet = along(pts, upTo);
    });
    const p = packet as readonly [number, number] | null;
    // Paket vardığında hedefin çevresinde bir halka kalır.
    const last = run.route[run.route.length - 1];
    const end = last && f.done === run.route.length ? (routePoints(last).at(-1) ?? null) : null;
    return (
      <g pointerEvents="none">
        {parts}
        {end && <circle cx={end[0]} cy={end[1]} r={14 * unit} fill="none" stroke={ROUTE} strokeWidth={2.2 * unit} strokeDasharray={`${4 * unit} ${3 * unit}`} />}
        {p && <circle cx={p[0]} cy={p[1]} r={6 * unit} fill="#fff" stroke={ROUTE} strokeWidth={2.4 * unit} />}
      </g>
    );
  })();

  // Ölçek merdiveni: her basamak bir ağ türü; içinde bulunulan ölçek renkli.
  const rungs = KINDS.map((kind, i) => {
    const [x, y, w, h] = v.rungs[i] as readonly [number, number, number, number];
    const on = kind === current;
    const c = KIND_COLOR[kind];
    const r = labels.rungs[kind];
    return (
      <g key={kind}>
        <Pick id={`tur-${kind}`} selection={selection}>
          <g>
            <rect x={x} y={y} width={w} height={h} rx={8} fill={on ? c : '#fff'} stroke={c} strokeWidth={1.8} />
            <text x={x + 10} y={y + (v.vertical ? 24 : 18)} fontFamily={UI} fontWeight={800} fontSize={v.font + 2} fill={on ? '#fff' : c}>
              {r.name}
            </text>
          </g>
        </Pick>
        {/* Tam ad ve menzil seçim kutusunun adında yok; ekran okuyucu adı okusun diye kutunun dışında çizilir. */}
        <g pointerEvents="none">
          {v.vertical && (
            <text x={x + 10} y={y + 42} fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill={on ? '#fff' : MUTED}>
              {r.full}
            </text>
          )}
          <text x={x + 10} y={y + (v.vertical ? 56 : 34)} fontFamily={UI} fontSize={v.font - 3} fill={on ? '#fff' : MUTED}>
            {v.vertical ? r.range : r.short}
          </text>
        </g>
      </g>
    );
  });

  const target = (() => {
    const [x, y, w, h] = v.target;
    return (
      <g>
        <Pick id="hedef" selection={selection}>
          <g>
            <rect x={x} y={y} width={w} height={h} rx={8} fill="#fff" stroke={ROUTE} strokeWidth={1.8} />
            <text x={x + 10} y={y + 18} fontFamily={UI} fontWeight={800} fontSize={v.font} fill={ROUTE}>
              {labels.target}
            </text>
          </g>
        </Pick>
        <text x={x + 10} y={y + (v.vertical ? 42 : 34)} fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill={INK} pointerEvents="none">
          {labels.targets[run.target]}
        </text>
      </g>
    );
  })();

  const ring = (() => {
    const s = selection.selected;
    if (!s) return null;
    const k = KINDS.find((kind) => s === `tur-${kind}`);
    const r = k ? v.rungs[KINDS.indexOf(k)] : s === 'hedef' ? v.target : null;
    if (!r) return null;
    const [x, y, w, h] = r;
    return <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />;
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={v.view[0]} y={v.view[1]} width={vw} height={vh} rx={12} fill={PAPER} />
      <svg x={v.view[0]} y={v.view[1]} width={vw} height={vh} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} overflow="hidden">
        {levels}
        {route}
      </svg>
      <rect x={v.view[0]} y={v.view[1]} width={vw} height={vh} rx={12} fill="none" stroke="#d5dbe1" strokeWidth={1.2} pointerEvents="none" />
      {rungs}
      {target}
      {ring}
      {/* Telefonda sahnenin tamamı odaktır; merdiven ve Hedef kutusu da görünmeli. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
