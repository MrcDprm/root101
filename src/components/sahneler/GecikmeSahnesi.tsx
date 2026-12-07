import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  aheadOf,
  CURVE_MAX,
  curvePoints,
  DELAYS,
  delaysOf,
  frameAt,
  LEGEND_COLUMNS,
  legendColumn,
  meanQueue,
  msText,
  PROC_MS,
  QUEUE_SLOTS,
  sendStart,
  startOf,
  textWidth,
  totalOf,
  transOf,
  wireAt,
  type Delay,
  type GecikmeLayout,
  type Stage,
} from '@/lib/gecikme.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f3f1ec';
const FREE = '#dcd6c9';
const OTHER = '#9aa1a8';
// Bizim paketimiz turuncu; dört gecikmenin her birinin kendi rengi var.
const OURS = '#d9822b';
export const DELAY_COLOR: Readonly<Record<Delay, string>> = { isleme: '#8a6d1f', kuyruk: '#b5452e', iletim: '#2b6cb0', yayilma: '#2f855a' };
const DONE = '#2f8a4a';

type Labels = {
  readonly nodes: { readonly y1: string; readonly y2: string };
  readonly queue: string;
  readonly link: string;
  readonly checking: string;
  readonly clock: string;
  readonly done: string;
  readonly delays: Readonly<Record<Delay, string>>;
  readonly total: string;
  readonly axisX: string;
  readonly axisY: string;
  readonly marker: string;
};

// Sahnede seçilebilen parçalar: iki yönlendirici, kuyruk, hat, dört gecikmenin açıklaması ve yoğunluk grafiği.
export const GECIKME_PARTS = ['y1', 'kuyruk', 'hat', 'y2', ...DELAYS.map((d) => `gecikme-${d}`), 'yogunluk'] as const;

const isDelay = (s: string): s is Delay => (DELAYS as readonly string[]).includes(s);

// Gecikme türleri: paket soldan Y1'e girer, incelenir, kuyrukta sırasını bekler, bitleri hatta basılır ve hat boyunca
// Y2'ye ilerler. Hattaki paketin boyu gerçek ölçektedir: iletim süresince ilk bitin aldığı yol. Altta toplam gecikme
// dört renkli parçaya bölünür; yoğunluk adımında ortalama kuyruk gecikmesinin eğrisi çizilir.
export default function GecikmeSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
  decimal,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: GecikmeLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const p = cur.p;
  const T = f.t;
  const sel = selection.selected;
  const num = (x: number | string) => String(x).replace('.', decimal);
  const ms = (x: number) => num(msText(x));
  const ds = delaysOf(p);
  const total = totalOf(p);
  const n = aheadOf(p.load);
  const trans = transOf(p.rate);
  const isChart = (s: Stage) => s.show === 'yogunluk';
  const chartOpacity = isChart(cur) ? (isChart(f.prev) ? 1 : f.fade) : isChart(f.prev) ? 1 - f.fade : 0;
  const { y, node } = v;
  const [q0, q1] = v.queue;
  const [l0, l1] = v.link;
  const sw = (q1 - q0) / QUEUE_SLOTS;

  // Kuyruk: baş sağdadır. İletilen paketin kalanı baştaki yuvada küçülür, bekleyenler arkasına dizilir.
  const queueCells: ReactNode[] = [];
  const wire: ReactNode[] = [];
  let slot = 0;
  const cell = (k: number, width: number) => {
    const x = q1 - (slot + 1) * sw + 1.5;
    queueCells.push(<rect key={`q${k}`} x={x + (sw - 3) * (1 - width)} y={y - 8} width={(sw - 3) * width} height={16} rx={2} fill={k === n ? OURS : OTHER} />);
    slot++;
  };
  for (let k = 0; k <= n; k++) {
    // Bizim paketimiz işlenmeden kuyruğa girmez.
    if (k === n && T < PROC_MS) continue;
    const s = sendStart(p, k);
    if (T < s) cell(k, 1);
    else if (T < s + trans) cell(k, 1 - (T - s) / trans);
    if (T >= s) {
      const w = wireAt(p, T - s);
      if (w.rear < 1) {
        const len = l1 - l0;
        // Art arda basılan paketler hatta bitişik durur; aralarındaki ince boşluk onları ayırt ettirir.
        const gap = w.rear > 0 ? 1 : 0;
        wire.push(
          <rect key={`w${k}`} x={l0 + w.rear * len + gap} y={y - 5} width={Math.max(1.5, (w.front - w.rear) * len - gap)} height={10} rx={1.5} fill={k === n ? OURS : OTHER} />,
        );
      }
    }
  }
  // Kuyruk yuvaları soldan sağa dolar; bekleyenler sağa yaslı durduğu için sıra baştan okunur.
  queueCells.reverse();

  // İşleme adımında Y1'in çevresinde dolan halka; paket işlenirken Y1'in içinde durur, bitince kuyruğa geçer.
  const processing = cur.show === 'isleme';
  const inRouter = T >= 0 && T < PROC_MS;
  const procShare = Math.min(1, Math.max(0, T / PROC_MS));
  const router = (x: number) => (
    <g transform={`translate(${x} ${y}) scale(${node / 22})`}>
      <circle r={16} fill="#fff" stroke={INK} strokeWidth={2} />
      <path d="M -8 -3 L 8 -3 M 4 -7 L 8 -3 L 4 1 M 8 4 L -8 4 M -4 0 L -8 4 L -4 8" fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
  const r = (node / 22) * 16;
  const ring = 2 * Math.PI * (r + 5);

  // Grafik tam görünürken ağ gizlenir; görünmeyen parçalar tıklanamaz, sekmeyle de ulaşılamaz.
  const network = (
    <g opacity={1 - chartOpacity} visibility={chartOpacity >= 1 ? 'hidden' : undefined}>
      {/* Paketin geldiği hat: soldan Y1'e. */}
      <line x1={0} y1={y} x2={v.y1 - r} y2={y} stroke={FREE} strokeWidth={6} />
      {T < 0 && <rect pointerEvents="none" x={v.y1 - r - 24} y={y - 8} width={20} height={16} rx={2} fill={OURS} />}
      <Pick id="hat" selection={selection}>
        <rect x={l0} y={y - 7} width={l1 - l0} height={14} rx={4} fill={FREE} />
      </Pick>
      {/* Paketler tıklamayı hatta bırakır. */}
      <g pointerEvents="none">{wire}</g>
      <Pick id="kuyruk" selection={selection}>
        <rect x={q0 - 2} y={y - 12} width={q1 - q0 + 4} height={24} rx={4} fill="#fff" stroke={INK} strokeWidth={1.4} />
      </Pick>
      <g pointerEvents="none">
        {Array.from({ length: QUEUE_SLOTS - 1 }, (_, i) => (
          <line key={i} x1={q0 + (i + 1) * sw} y1={y - 10} x2={q0 + (i + 1) * sw} y2={y + 10} stroke="#ece7dc" strokeWidth={1} />
        ))}
        {queueCells}
      </g>
      <Pick id="y1" selection={selection}>
        {router(v.y1)}
      </Pick>
      <Pick id="y2" selection={selection}>
        {router(v.y2)}
      </Pick>
      <g pointerEvents="none" fontFamily={UI}>
        {inRouter && <rect x={v.y1 - 10} y={y - 7} width={20} height={14} rx={2} fill={OURS} opacity={0.9} />}
        {processing && T >= 0 && (
          <>
            <circle
              cx={v.y1}
              cy={y}
              r={r + 5}
              fill="none"
              stroke={DELAY_COLOR.isleme}
              strokeWidth={3}
              strokeDasharray={`${ring * procShare} ${ring}`}
              transform={`rotate(-90 ${v.y1} ${y})`}
            />
            <text x={v.y1} y={y + node + 18} textAnchor="middle" fontSize={v.font - 2} fontWeight={700} fill={DELAY_COLOR.isleme}>
              {labels.checking}
            </text>
          </>
        )}
        <text x={v.y1} y={y - node - 10} textAnchor="middle" fontWeight={800} fontSize={v.font} fill={INK}>
          {labels.nodes.y1}
        </text>
        <text x={v.y2} y={y - node - 10} textAnchor="middle" fontWeight={800} fontSize={v.font} fill={INK}>
          {labels.nodes.y2}
        </text>
        <text x={(q0 + q1) / 2} y={y - 20} textAnchor="middle" fontWeight={650} fontSize={v.font - 2} fill={MUTED}>
          {labels.queue}
        </text>
        <text x={(l0 + l1) / 2} y={y + 26} textAnchor="middle" fontWeight={650} fontSize={v.font - 2} fill={MUTED}>
          {fill(labels.link, { km: p.km, rate: p.rate >= 1000 ? `${p.rate / 1000} Gbit/s` : `${p.rate} Mbit/s` })}
        </text>
        {T >= total && <circle cx={v.y2} cy={y} r={r + 6} fill="none" stroke={DONE} strokeWidth={2.4} strokeDasharray="4 3" />}
        {sel === 'y1' && <rect x={v.y1 - node} y={y - node} width={node * 2} height={node * 2} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        {sel === 'y2' && <rect x={v.y2 - node} y={y - node} width={node * 2} height={node * 2} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        {sel === 'kuyruk' && <rect x={q0 - 6} y={y - 16} width={q1 - q0 + 12} height={32} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        {sel === 'hat' && <rect x={l0 - 4} y={y - 11} width={l1 - l0 + 8} height={22} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
      </g>
    </g>
  );

  // Yoğunluk grafiği: ortalama kuyruk gecikmesi, iletim süresinin katı olarak; yoğunluk 1'e yaklaştıkça sınırsız büyür.
  const chart = (() => {
    if (chartOpacity <= 0) return null;
    const [cx, cy, cw, ch] = v.chart;
    const ymax = CURVE_MAX / (1 - CURVE_MAX);
    const X = (x: number) => cx + x * cw;
    const Y = (k: number) => cy + ch - (Math.min(k, ymax) / ymax) * ch;
    const rho = p.load / 100;
    const k = rho / (1 - rho);
    return (
      <g opacity={chartOpacity}>
        <Pick id="yogunluk" selection={selection}>
          <rect x={cx} y={cy} width={cw} height={ch} fill="#fff" stroke={FREE} strokeWidth={1.2} />
        </Pick>
        <g pointerEvents="none" fontFamily={UI}>
          {[0, 5, 10, 15].map((t) => (
            <g key={t}>
              <line x1={cx} y1={Y(t)} x2={cx + cw} y2={Y(t)} stroke="#eee8dc" strokeWidth={1} />
              <text x={cx - 6} y={Y(t) + 4} textAnchor="end" fontSize={v.font - 3} fill={MUTED}>
                {t}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((x) => (
            <text key={x} x={X(x)} y={cy + ch + 14} textAnchor="middle" fontSize={v.font - 3} fill={MUTED}>
              {num(x)}
            </text>
          ))}
          <line x1={X(1)} y1={cy} x2={X(1)} y2={cy + ch} stroke={DELAY_COLOR.kuyruk} strokeWidth={1.2} strokeDasharray="5 4" />
          <path
            d={curvePoints()
              .map(([x, kk], i) => `${i === 0 ? 'M' : 'L'} ${X(x).toFixed(1)} ${Y(kk).toFixed(1)}`)
              .join(' ')}
            fill="none"
            stroke={DELAY_COLOR.kuyruk}
            strokeWidth={2.6}
          />
          <circle cx={X(rho)} cy={Y(k)} r={5} fill="#fff" stroke={DELAY_COLOR.kuyruk} strokeWidth={2.6} />
          <text x={X(rho) - 9} y={Y(k) - 4} textAnchor="end" fontSize={v.font - 1} fontWeight={800} fill={DELAY_COLOR.kuyruk}>
            {fill(labels.marker, { load: p.load, mean: ms(meanQueue(p.load, p.rate)) })}
          </text>
          <text x={cx + cw} y={cy + ch + 28} textAnchor="end" fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
            {labels.axisX}
          </text>
          <text x={cx} y={cy - 8} fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
            {labels.axisY}
          </text>
          {sel === 'yogunluk' && <rect x={cx - 4} y={cy - 4} width={cw + 8} height={ch + 8} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  })();

  // Toplam çubuğu: dört gecikme sırayla, süreleriyle orantılı; çok kısa olan gecikme de görünsün diye en az 3 birim.
  const [bx, by, bw, bh] = v.bars;
  const x0 = bx + 12;
  const width = bw - 24;
  const shown = DELAYS.map((d) => Math.max(3, (ds[d] / total) * width));
  const scale = width / shown.reduce((s, w) => s + w, 0);
  // Her parçanın başladığı x: öncekilerin genişliklerinin toplamı.
  const starts = shown.map((_, i) => x0 + shown.slice(0, i).reduce((s, w) => s + w * scale, 0));
  const segments = DELAYS.map((d, i) => {
    const w = (shown[i] as number) * scale;
    const x = starts[i] as number;
    const a = startOf(p, d);
    const share = ds[d] === 0 ? (T >= a ? 1 : 0) : Math.min(1, Math.max(0, (T - a) / ds[d]));
    return (
      <g key={d}>
        <rect x={x} y={by + 24} width={w} height={14} fill="none" stroke={DELAY_COLOR[d]} strokeWidth={1} strokeDasharray="3 2" opacity={0.6} />
        <rect x={x} y={by + 24} width={w * share} height={14} fill={DELAY_COLOR[d]} />
      </g>
    );
  });
  const columns = LEGEND_COLUMNS;
  const colW = legendColumn(v);
  const legend = DELAYS.map((d, i) => {
    const lx = x0 + (i % columns) * colW;
    const ly = by + 58 + Math.floor(i / columns) * 20;
    const id = `gecikme-${d}`;
    return (
      <g key={d}>
        <rect x={lx} y={ly - 9} width={10} height={10} rx={2} fill={DELAY_COLOR[d]} pointerEvents="none" />
        <Pick id={id} selection={selection}>
          <text x={lx + 15} y={ly} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={DELAY_COLOR[d]}>
            {labels.delays[d]}
          </text>
        </Pick>
        <text x={lx + 15 + textWidth(labels.delays[d], v.font - 1) + 6} y={ly} fontFamily={UI} fontWeight={650} fontSize={v.font - 1} fill={INK} pointerEvents="none">
          {ms(ds[d])}
        </text>
        {sel === id && <rect x={lx - 4} y={ly - 14} width={colW - 4} height={19} rx={5} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      </g>
    );
  });

  const current = isDelay(cur.show) ? cur.show : null;
  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.bars[1] - 8} rx={12} fill={PAPER} />
      {network}
      {chart}
      <g pointerEvents="none" fontFamily={UI}>
        {current && (
          <text x={12} y={22} fontWeight={800} fontSize={v.font} fill={DELAY_COLOR[current]}>
            {labels.delays[current]}
          </text>
        )}
        {current && (
          <text x={v.width - 12} y={22} textAnchor="end" fontWeight={700} fontSize={v.font} fill={T >= total ? DONE : INK}>
            {T >= total ? `${ms(total)}, ${labels.done}` : fill(labels.clock, { t: ms(T) })}
          </text>
        )}
      </g>
      <rect x={bx} y={by} width={bw} height={bh} rx={10} fill="#fff" stroke="#e3ddd1" strokeWidth={1.2} />
      {segments}
      {T >= total && (
        <text x={bx + bw - 12} y={by + 17} textAnchor="end" fontFamily={UI} fontWeight={800} fontSize={v.font - 1} fill={INK} pointerEvents="none">
          {fill(labels.total, { t: ms(total) })}
        </text>
      )}
      {legend}
      {/* Telefonda sahnenin tamamı odaktır; toplam çubuğu da görünmeli. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
