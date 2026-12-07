import { INK, Pick, type Selection } from '@root101/cizim';
import { fill } from '@/i18n/ui.ts';
import {
  fmt,
  frameAt,
  linkAt,
  LINKS,
  pathOf,
  subPath,
  timeTicks,
  timeXOf,
  type BantLayout,
  type BantRun,
  type Link,
} from '@/lib/bant.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// Uydu bağlantısı mor, fiber yeşil; boş çubuk ve şerit açık gri.
const COLOR: Readonly<Record<Link, string>> = { uydu: '#6b4fa8', fiber: '#2f7d5b' };
const SOFT: Readonly<Record<Link, string>> = { uydu: '#e7e1f3', fiber: '#dcefe5' };
const TRACK = '#e9edf1';
const BAND = '#f4f6f8';

export interface BantSceneLabels {
  readonly a: string;
  readonly b: string;
  // Zaman yazılarındaki ondalık ayırıcı: Türkçede virgül, İngilizcede nokta.
  readonly decimal: string;
  readonly links: Readonly<Record<Link, string>>;
  readonly linkLabel: string;
  readonly sent: string;
  readonly received: string;
  readonly chart: string;
  readonly lanes: { readonly gonderir: string; readonly alir: string };
}

// Sahnede seçilebilen parçalar: iki bilgisayar, uydu ve iki bağlantı.
export const BANT_PARTS = ['a', 'b', 'uydu', 'hat-uydu', 'hat-fiber'] as const;

const path = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

// Bant genişliği, veri hızı ve gecikme: üstte A ile B arasındaki iki yol ve yoldaki mesaj, altta zaman çizelgesi. Saat
// bir olaydan ötekine ilerler; mesajın ön ucu yayılma gecikmesi boyunca yolu kateder, arka ucu iletim bitince yola çıkar.
export default function BantSahnesi({
  run,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  run: BantRun;
  now: number;
  selection: Selection;
  title: string;
  layout: BantLayout;
  labels: BantSceneLabels;
}) {
  const f = frameAt(run, now);
  const small = v.font - 2;
  const [w, h] = v.box;
  const { top, step } = timeTicks(Math.max(run.links.uydu.total, run.links.fiber.total));
  const tx = (t: number) => timeXOf(v, top, t);
  const ms = (t: number) => `${fmt(t).replace('.', labels.decimal)} ms`;
  const state = { uydu: linkAt(run, 'uydu', f.t), fiber: linkAt(run, 'fiber', f.t) };

  const computer = (id: 'a' | 'b') => {
    const [x, y] = id === 'a' ? v.a : v.b;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g>
          <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={8} fill="#fff" stroke={INK} strokeWidth={1.6} />
          <text x={x} y={y + 6} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font + 3} fill={INK}>
            {labels[id]}
          </text>
        </g>
      </Pick>
    );
  };

  // Uydu: gövde ve iki güneş paneli.
  const satellite = (() => {
    const [x, y] = v.sat;
    return (
      <Pick id="uydu" selection={selection}>
        <g>
          <rect x={x - 30} y={y - 14} width={60} height={28} fill="transparent" />
          <rect x={x - 28} y={y - 5} width={18} height={10} fill={SOFT.uydu} stroke={COLOR.uydu} strokeWidth={1.2} />
          <rect x={x + 10} y={y - 5} width={18} height={10} fill={SOFT.uydu} stroke={COLOR.uydu} strokeWidth={1.2} />
          <line x1={x - 10} y1={y} x2={x + 10} y2={y} stroke={INK} strokeWidth={1.4} />
          <rect x={x - 7} y={y - 7} width={14} height={14} rx={2} fill="#fff" stroke={INK} strokeWidth={1.6} />
        </g>
      </Pick>
    );
  })();

  // Yollar: uydu yolu havadan geçtiği için kesikli, fiber düz ve kalın. Altta tıklamayı kolaylaştıran saydam alan var;
  // fiberde düz çizginin yüksekliği olmadığı için bu alan bir dikdörtgendir.
  const route = (link: Link) => {
    const pts = pathOf(v, link);
    const [x0, x1] = [(pts[0] as readonly [number, number])[0], (pts[pts.length - 1] as readonly [number, number])[0]];
    return (
      <Pick key={link} id={`hat-${link}`} selection={selection}>
        <g>
          {link === 'fiber' ? <rect x={x0} y={v.fiberY - 9} width={x1 - x0} height={18} fill="transparent" /> : <path d={path(pts)} fill="none" stroke="transparent" strokeWidth={18} />}
          <path d={path(pts)} fill="none" stroke={link === 'uydu' ? MUTED : INK} strokeWidth={link === 'uydu' ? 1.6 : 3} strokeDasharray={link === 'uydu' ? '6 5' : undefined} />
        </g>
      </Pick>
    );
  };

  // Yoldaki mesaj: arka uçtan ön uca kalın renkli çizgi; ön uçta bir nokta.
  const message = (link: Link) => {
    const s = state[link];
    if (s.front === null || s.tail === null || s.front <= s.tail) return null;
    const pts = subPath(pathOf(v, link), s.tail, s.front);
    const head = pts[pts.length - 1] as readonly [number, number];
    return (
      <g key={`m${link}`} pointerEvents="none">
        <path d={path(pts)} fill="none" stroke={COLOR[link]} strokeWidth={6} strokeLinecap="round" opacity={0.85} />
        <circle cx={head[0]} cy={head[1]} r={4.5} fill="#fff" stroke={COLOR[link]} strokeWidth={2} />
      </g>
    );
  };

  const linkLabel = (link: Link) => {
    const text = fill(labels.linkLabel, { name: labels.links[link], rate: run.links[link].rate });
    const x = (v.a[0] + v.b[0]) / 2;
    // Uydunun adı uydunun üstünde, yolun çizgilerinden uzakta; fiberin adı hattın altında.
    const y = link === 'uydu' ? v.sat[1] - 20 : v.fiberY + 18;
    return (
      <text key={`l${link}`} x={x} y={y} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={small} fill={COLOR[link]} pointerEvents="none">
        {text}
      </text>
    );
  };

  // A'nın altında gönderilen, B'nin altında alınan kısım; her bağlantı için bir çubuk.
  const bars = (id: 'a' | 'b') => {
    const x0 = (id === 'a' ? v.a[0] : v.b[0]) - w / 2;
    return (
      <g key={`b${id}`} pointerEvents="none">
        <text x={x0} y={v.barY} fontFamily={UI} fontWeight={650} fontSize={small - 1} fill={MUTED}>
          {id === 'a' ? labels.sent : labels.received}
        </text>
        {LINKS.map((link, i) => {
          const y = v.barY + 6 + i * 9;
          const k = id === 'a' ? state[link].sent : state[link].received;
          return (
            <g key={link}>
              <rect x={x0} y={y} width={w} height={6} rx={3} fill={TRACK} />
              {k > 0 && <rect x={x0} y={y} width={Math.max(6, w * k)} height={6} rx={3} fill={COLOR[link]} />}
            </g>
          );
        })}
      </g>
    );
  };

  // Zaman çizelgesi: gönderme şeridinde A'nın hatta verdiği süre; alma şeridinde önce yayılma beklemesi kesikli, sonra
  // B'nin aldığı süre dolu.
  const lanes = LINKS.map((link, i) => {
    const l = run.links[link];
    const ys = [v.lanes[i * 2] as number, v.lanes[i * 2 + 1] as number];
    const half = v.lane / 2;
    const sendEnd = Math.min(f.t, l.trans);
    const waitEnd = Math.min(f.t, l.prop);
    const recvEnd = Math.min(f.t, l.total);
    return (
      <g key={`z${link}`} pointerEvents="none">
        <text x={6} y={v.heads[i]} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={COLOR[link]}>
          {labels.links[link]}
        </text>
        {[labels.lanes.gonderir, labels.lanes.alir].map((name, k) => (
          <g key={name}>
            <rect x={v.left} y={(ys[k] as number) - half} width={v.right - v.left} height={v.lane} fill={BAND} />
            <text x={v.left - 6} y={(ys[k] as number) + 4} textAnchor="end" fontFamily={UI} fontSize={small - 1} fill={MUTED}>
              {name}
            </text>
          </g>
        ))}
        {sendEnd > 0 && <rect x={tx(0)} y={(ys[0] as number) - half} width={Math.max(1.5, tx(sendEnd) - tx(0))} height={v.lane} fill={COLOR[link]} />}
        {waitEnd > 0 && <line x1={tx(0)} y1={ys[1]} x2={tx(waitEnd)} y2={ys[1]} stroke={COLOR[link]} strokeWidth={1.6} strokeDasharray="4 3" />}
        {recvEnd > l.prop && <rect x={tx(l.prop)} y={(ys[1] as number) - half} width={Math.max(1.5, tx(recvEnd) - tx(l.prop))} height={v.lane} fill={COLOR[link]} />}
      </g>
    );
  });

  // Bu adımın olayı tamamlandıysa anı çizelgede yazılır.
  const callout = (() => {
    const e = f.current;
    if (!e || f.done < 1 || f.t < e.t - 1e-9) return null;
    const i = LINKS.indexOf(e.link);
    const y = (v.lanes[i * 2 + (e.kind === 'son' ? 0 : 1)] as number) - v.lane / 2 - 3;
    const x = tx(e.t);
    const right = x > (v.left + v.right) / 2;
    return (
      <text x={right ? x - 3 : x + 3} y={y} textAnchor={right ? 'end' : 'start'} fontFamily={MONO} fontWeight={650} fontSize={small - 1} fill={INK} pointerEvents="none">
        {ms(e.t)}
      </text>
    );
  })();

  const axis = (() => {
    const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step);
    return (
      <g pointerEvents="none">
        <line x1={v.left} y1={v.axisY} x2={v.right} y2={v.axisY} stroke={MUTED} strokeWidth={1} />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={tx(t)} y1={v.axisY} x2={tx(t)} y2={v.axisY + 4} stroke={MUTED} strokeWidth={1} />
            <text x={tx(t)} y={v.axisY + 16} textAnchor={t === 0 ? 'start' : t === top ? 'end' : 'middle'} fontFamily={MONO} fontSize={small - 1} fill={MUTED}>
              {t}
            </text>
          </g>
        ))}
      </g>
    );
  })();

  // Şimdiki an: dikey çizgi ve üstünde zaman.
  const cursor =
    f.t > 0 ? (
      <g pointerEvents="none">
        <line x1={tx(f.t)} y1={v.heads[0] - 8} x2={tx(f.t)} y2={v.axisY} stroke={INK} strokeWidth={1.2} />
        <text x={v.right} y={v.chartLabelY} textAnchor="end" fontFamily={MONO} fontWeight={650} fontSize={small} fill={INK}>
          {ms(f.t)}
        </text>
      </g>
    ) : null;

  // Telefonda adımın odağı: başta iki yol, olaylarda bütün sahne, sonda çizelge.
  const focus = (() => {
    const r = (a: number, b: number) => <rect data-odak="" x={0} y={a} width={v.width} height={b - a} fill="none" pointerEvents="none" />;
    if (f.stage === 'kurulum') return r(0, v.barY + 26);
    if (f.stage === 'sonuc') return r(v.chartLabelY - 14, v.axisY + 20);
    return r(0, v.axisY + 20);
  })();

  const highlight = (() => {
    const s = selection.selected;
    if (!s) return null;
    const ring = (x0: number, y0: number, x1: number, y1: number) => (
      <rect x={x0 - 4} y={y0 - 4} width={x1 - x0 + 8} height={y1 - y0 + 8} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if (s === 'a' || s === 'b') {
      const [x, y] = s === 'a' ? v.a : v.b;
      return ring(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
    }
    if (s === 'uydu') return ring(v.sat[0] - 28, v.sat[1] - 7, v.sat[0] + 28, v.sat[1] + 7);
    if (s === 'hat-uydu' || s === 'hat-fiber')
      return <path d={path(pathOf(v, s === 'hat-uydu' ? 'uydu' : 'fiber'))} fill="none" stroke={HIGHLIGHT} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" opacity={0.3} pointerEvents="none" />;
    return null;
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {highlight}
      {LINKS.map(route)}
      {satellite}
      {LINKS.map(linkLabel)}
      {LINKS.map(message)}
      {computer('a')}
      {computer('b')}
      {bars('a')}
      {bars('b')}
      <text x={6} y={v.chartLabelY} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={MUTED}>
        {labels.chart}
      </text>
      {lanes}
      {axis}
      {callout}
      {cursor}
      {focus}
    </svg>
  );
}
