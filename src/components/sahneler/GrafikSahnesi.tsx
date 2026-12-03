import { CABLE, INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import {
  axisTitleRect,
  chartHeight,
  eventLabel,
  legendLayout,
  SWATCH,
  xOf,
  xTicks,
  yMax,
  yOf,
  yStep,
  type ChartLayout,
} from '@/lib/grafik.ts';
import type { ChartView } from '@/lib/hesap/tikaniklik.ts';

const MUTED = '#55616d';
const GRID = '#dfe5ea';
const SLOW = '#e3eef9';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';

export const LEGEND_IDS = ['cwnd', 'esik', 'yavas'] as const;

// cwnd'nin tur tur değişimi. Çizgi adımın geçişi boyunca ilerler; ssthresh kesikli çizgidir,
// yavaş başlangıç turları açık mavi zeminle, kayıplar üstte etiketle işaretlenir.
export default function GrafikSahnesi({
  chart,
  layout: l,
  labels,
  selection,
  title,
}: {
  chart: ChartView;
  layout: ChartLayout;
  labels: Readonly<Record<string, string>>;
  selection: Selection;
  title: string;
}) {
  const { rounds, shown } = chart;
  const max = yMax(rounds);
  const step = yStep(max);
  const legend = legendLayout(
    l,
    LEGEND_IDS.map((id) => ({ id, text: labels[id] ?? id })),
  );
  const height = chartHeight(legend);
  const whole = Math.floor(shown);
  const frac = shown - whole;
  const point = (i: number): [number, number] => [xOf(l, i + 1), yOf(l, rounds[i]?.cwnd ?? 0, max)];

  // Görünen turlar ve kesirli kısım için bir sonraki tura doğru ara nokta.
  const pts: [number, number][] = rounds.slice(0, whole).map((_, i) => point(i));
  if (frac > 0.001 && whole < rounds.length) {
    const [x0, y0] = point(whole - 1);
    const [x1, y1] = point(whole);
    pts.push([x0 + (x1 - x0) * frac, y0 + (y1 - y0) * frac]);
  }
  const reach = whole + frac;

  // ssthresh, her tur kendi değerinde yatay; değiştiği yerde dikey.
  const thresh: [number, number][] = [];
  rounds.forEach((r, i) => {
    if (i + 1 > reach) return;
    const x0 = xOf(l, r.round);
    const x1 = xOf(l, Math.min(r.round + 1, reach, rounds.length));
    const y = yOf(l, r.ssthresh, max);
    thresh.push([x0, y], [x1, y]);
  });

  const selected = selection.selected;
  // Turun tıklama alanı: grafiğin yüksekliği boyunca, iki tur arası genişlikte dikey bir şerit. Telefonda turlar
  // arası 16 birim kadardır; nokta çevresindeki daire parmakla tutturulamayacak kadar küçük kalırdı.
  const gap = xOf(l, 2) - xOf(l, 1);
  const ring = (x: number, y: number, w: number, h: number) => (
    <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={5} fill="none" stroke={HIGHLIGHT} strokeWidth={2} pointerEvents="none" />
  );

  return (
    <svg viewBox={`0 0 ${l.width} ${height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {rounds.map((r) =>
        r.phase === 'yavas' && !r.event && r.round < reach && r.round < rounds.length ? (
          <rect
            key={`yavas-${r.round}`}
            x={xOf(l, r.round)}
            y={l.top}
            width={xOf(l, Math.min(r.round + 1, reach)) - xOf(l, r.round)}
            height={l.bottom - l.top}
            fill={SLOW}
            aria-hidden="true"
          />
        ) : null,
      )}

      {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((v) => (
        <g key={`y-${v}`} aria-hidden="true">
          <line x1={l.left} y1={yOf(l, v, max)} x2={l.right} y2={yOf(l, v, max)} stroke={GRID} strokeWidth={1} />
          <text x={l.left - 6} y={yOf(l, v, max) + l.tickFont * 0.35} textAnchor="end" fontFamily={MONO} fontSize={l.tickFont} fill={MUTED}>
            {v}
          </text>
        </g>
      ))}
      {xTicks(l).map((r) => (
        <text key={`x-${r}`} x={xOf(l, r)} y={l.bottom + 16} textAnchor="middle" fontFamily={MONO} fontSize={l.tickFont} fill={MUTED} aria-hidden="true">
          {r}
        </text>
      ))}
      <line x1={l.left} y1={l.bottom} x2={l.right} y2={l.bottom} stroke={INK} strokeWidth={1.4} />
      <line x1={l.left} y1={l.top} x2={l.left} y2={l.bottom} stroke={INK} strokeWidth={1.4} />
      <text
        x={axisTitleRect(l, labels.tur ?? '').x}
        y={l.bottom + 24 + l.labelFont}
        fontFamily={UI}
        fontSize={l.labelFont}
        fill={MUTED}
        aria-hidden="true"
      >
        {labels.tur}
      </text>

      {thresh.length > 1 && (
        <polyline points={thresh.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} fill="none" stroke={SIGNAL.dropped} strokeWidth={2} strokeDasharray="6 4" />
      )}
      {pts.length > 1 && (
        <polyline points={pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} fill="none" stroke={CABLE.blue} strokeWidth={3} strokeLinejoin="round" />
      )}
      {/* Tur noktaları: değiştirilebilen turlarda nokta, turun görünmez dikey şeridiyle birlikte tıklanır. */}
      {rounds.slice(0, whole).map((r, i) => {
        const [x, y] = point(i);
        const id = `nokta-${r.round}`;
        return (
          <Pick key={id} id={id} selection={selection}>
            <g>
              <rect x={x - gap / 2} y={l.top} width={gap} height={l.bottom - l.top} fill="transparent" />
              <circle className="nokta" cx={x} cy={y} r={3.5} fill="#fff" stroke={CABLE.blue} strokeWidth={2} />
              {selected === id && <circle cx={x} cy={y} r={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2} pointerEvents="none" />}
            </g>
          </Pick>
        );
      })}

      {rounds
        .filter((r) => r.event && r.round + 1 <= reach + 0.001)
        .map((r) => {
          const rect = eventLabel(l, r.round, labels[r.event ?? ''] ?? '');
          const x = (xOf(l, r.round) + xOf(l, r.round + 1)) / 2;
          const id = `olay-${r.round}`;
          return (
            <Pick key={id} id={id} selection={selection}>
              <g>
                {/* İnce kesikli çizgi zor tutturulur; çevresindeki görünmez geniş alan da tıklanır. */}
                <line x1={x} y1={rect.y + rect.height} x2={x} y2={l.bottom} stroke="transparent" strokeWidth={14} />
                <line x1={x} y1={rect.y + rect.height} x2={x} y2={l.bottom} stroke={INK} strokeWidth={1} strokeDasharray="2 3" />
                <rect x={rect.x} y={rect.y} width={rect.width} height={rect.height} rx={rect.height / 2} fill="#fff" stroke={INK} strokeWidth={1.2} />
                <text x={rect.x + rect.width / 2} y={rect.y + rect.height / 2 + l.labelFont * 0.35} textAnchor="middle" fontFamily={UI} fontSize={l.labelFont} fill={INK}>
                  {labels[r.event ?? '']}
                </text>
                {selected === id && ring(rect.x, rect.y, rect.width, rect.height)}
              </g>
            </Pick>
          );
        })}

      {legend.map((item) => {
        const { x, y, height: h } = item.rect;
        const mid = y + h / 2;
        const id = `lejant-${item.id}`;
        return (
          <Pick key={id} id={id} selection={selection}>
            <g>
              <rect x={x} y={y} width={item.rect.width} height={h} fill="transparent" />
              {item.id === 'yavas' ? (
                <rect x={x} y={y + 2} width={SWATCH} height={h - 4} fill={SLOW} stroke={INK} strokeWidth={0.8} />
              ) : (
                <line
                  x1={x}
                  y1={mid}
                  x2={x + SWATCH}
                  y2={mid}
                  stroke={item.id === 'cwnd' ? CABLE.blue : SIGNAL.dropped}
                  strokeWidth={item.id === 'cwnd' ? 3 : 2}
                  strokeDasharray={item.id === 'esik' ? '6 4' : undefined}
                />
              )}
              <text x={x + SWATCH + 6} y={mid + l.labelFont * 0.35} fontFamily={UI} fontSize={l.labelFont} fill={INK}>
                {labels[item.id]}
              </text>
              {selected === id && ring(x, y, item.rect.width, h)}
            </g>
          </Pick>
        );
      })}
    </svg>
  );
}
