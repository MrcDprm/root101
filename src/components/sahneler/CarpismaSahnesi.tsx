import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import { bands, clipTime, collisions, positionOf, ticks, toView, viewHeightOf, type CsmaRun, type CsmaView, type Point, type Station } from '@/lib/csma.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// A mavi, B turuncu; jam aynı rengin koyusu, kablodaki çakışma kırmızı tarama.
const COLOR: Readonly<Record<Station, { readonly data: string; readonly jam: string }>> = {
  a: { data: '#9cc3ee', jam: '#3d7fd1' },
  b: { data: '#f5cf8a', jam: '#d98d1c' },
};
const STATION_BOX = { width: 30, height: 24 };

export const CSMA_PARTS = ['istasyon-a', 'istasyon-c', 'istasyon-b', 'kablo'] as const;

// Ortak kablo ve altında uzay-zaman şeması. Saat now anına kadar olan sinyaller çizilir.
export default function CarpismaSahnesi({
  run,
  now,
  selection,
  title,
  unit,
  layout: v,
  format,
}: {
  run: CsmaRun;
  now: number;
  selection: Selection;
  title: string;
  unit: string;
  layout: CsmaView;
  // Şimdiki anın yazısı tablodakiyle aynı biçimde yazılır.
  format: (n: number) => string;
}) {
  const { length } = run.params;
  const view = (p: Point) => toView(p, length, run.end, v);
  const path = (poly: readonly Point[]) => poly.map((p) => view(p).join(',')).join(' ');
  const x = (s: Station | 'c') => view([positionOf(s, length), 0])[0];
  const y = (t: number) => view([0, t])[1];
  const shown = Math.min(now, run.end);
  const selected = selection.selected;

  return (
    <svg viewBox={`0 0 ${v.width} ${viewHeightOf(v)}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {/* Çakışma bölgesi kırmızı taralıdır; altındaki iki sinyalin rengi de görünür kalır. */}
      <defs>
        <pattern id="carpisma-tarama" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={6} stroke={SIGNAL.dropped} strokeWidth={2.4} />
        </pattern>
      </defs>
      {/* Zaman ekseni: soldaki çentikler bit süresi cinsinden. */}
      <text x={6} y={v.top - 10} fontFamily={UI} fontSize={v.tickFont} fill={MUTED}>
        {unit}
      </text>
      {ticks(run.end, v).map((t) => (
        <g key={t}>
          <line x1={v.left - 4} x2={v.right} y1={y(t)} y2={y(t)} stroke="#e3e7ec" strokeWidth={1} />
          <text x={v.left - 8} y={y(t) + 4} textAnchor="end" fontFamily={MONO} fontSize={v.tickFont} fill={MUTED}>
            {t}
          </text>
        </g>
      ))}
      {(['a', 'c', 'b'] as const).map((s) => (
        <line key={`cizgi-${s}`} x1={x(s)} x2={x(s)} y1={v.top} y2={v.top + v.height} stroke={MUTED} strokeWidth={1} strokeDasharray="3 4" />
      ))}

      {run.transmissions.map((tx, i) => {
        const b = bands(tx, length, run.tau);
        const data = clipTime(b.data, shown);
        const jam = b.jam ? clipTime(b.jam, shown) : [];
        return (
          <g key={`gonderim-${i}`}>
            {data.length > 2 && <polygon points={path(data)} fill={COLOR[tx.station].data} opacity={0.85} />}
            {jam.length > 2 && <polygon points={path(jam)} fill={COLOR[tx.station].jam} opacity={0.9} />}
          </g>
        );
      })}
      {collisions(run).map((poly, i) => {
        const part = clipTime(poly, shown);
        return part.length > 2 ? <polygon key={`carpisma-${i}`} className="carpisma" points={path(part)} fill="url(#carpisma-tarama)" stroke={SIGNAL.dropped} strokeWidth={1.5} /> : null;
      })}
      {/* Çakışmanın duyulduğu an: gönderenin çizgisinde kırmızı nokta. */}
      {run.transmissions.map((tx, i) =>
        tx.detect !== null && tx.detect <= shown ? <circle key={`duyar-${i}`} cx={x(tx.station)} cy={y(tx.detect)} r={4.5} fill={SIGNAL.dropped} stroke="#fff" strokeWidth={1.5} /> : null,
      )}
      {/* Geri çekilme: istasyonun çizgisinde bekleme süresi kalın kesik çizgiyle, yanında k. */}
      {run.backoffs.map((b, i) => {
        if (b.k === 0 || b.from > shown) return null;
        const until = Math.min(b.ready, shown);
        const left = b.station === 'a';
        const lx = x(b.station) + (left ? 7 : -7);
        return (
          <g key={`bekle-${i}`}>
            <line x1={x(b.station)} x2={x(b.station)} y1={y(b.from)} y2={y(until)} stroke={INK} strokeWidth={3} strokeDasharray="2 3" />
            {/* Etiket, çizilen bekleme çizgisinin ortasında durur; çizgi henüz kısaysa görünmez. */}
            {y(until) - y(b.from) > 18 && (
              <text x={lx} y={(y(b.from) + y(until)) / 2 + 4} textAnchor={left ? 'start' : 'end'} fontFamily={MONO} fontSize={v.tickFont} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">
                {`k=${b.k}`}
              </text>
            )}
          </g>
        );
      })}

      {/* Şimdiki an; telefonda sahne bu çizgiye kaydırılır. Yazısı C'nin çizgisinin yanındadır, k etiketleri uçlardadır. */}
      <g data-odak="">
        <line x1={v.left - 4} x2={v.right} y1={y(shown)} y2={y(shown)} stroke={INK} strokeWidth={1.5} />
        <text x={x('c') + 6} y={y(shown) - 5} fontFamily={MONO} fontSize={v.tickFont} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">
          {`t = ${format(Math.round(shown * 10) / 10)}`}
        </text>
      </g>

      {/* Ortak kablo ve istasyonlar. */}
      <Pick id="kablo" selection={selection}>
        <g>
          <rect x={x('a')} y={v.cableY - 7} width={x('b') - x('a')} height={14} fill="transparent" />
          <line x1={x('a')} x2={x('b')} y1={v.cableY} y2={v.cableY} stroke={INK} strokeWidth={4} strokeLinecap="round" />
        </g>
      </Pick>
      {(['a', 'c', 'b'] as const).map((s) => (
        <Pick key={s} id={`istasyon-${s}`} selection={selection}>
          <g>
            <rect
              x={x(s) - STATION_BOX.width / 2}
              y={v.cableY - STATION_BOX.height - 6}
              width={STATION_BOX.width}
              height={STATION_BOX.height}
              rx={5}
              fill={s === 'c' ? '#fff' : COLOR[s].data}
              stroke={INK}
              strokeWidth={1.4}
            />
            <line x1={x(s)} x2={x(s)} y1={v.cableY - 6} y2={v.cableY} stroke={INK} strokeWidth={1.4} />
            <text x={x(s)} y={v.cableY - 13} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.labelFont + 1} fill={INK}>
              {`${s.toUpperCase()} `}
            </text>
          </g>
        </Pick>
      ))}
      <text x={(x('a') + x('c')) / 2} y={v.cableY + 18} textAnchor="middle" fontFamily={MONO} fontSize={v.tickFont} fill={MUTED}>
        {`${length / 2} m`}
      </text>
      <text x={(x('c') + x('b')) / 2} y={v.cableY + 18} textAnchor="middle" fontFamily={MONO} fontSize={v.tickFont} fill={MUTED}>
        {`${length / 2} m`}
      </text>

      {selected &&
        (() => {
          if (selected === 'kablo') return <rect x={x('a') - 6} y={v.cableY - 9} width={x('b') - x('a') + 12} height={18} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2} pointerEvents="none" />;
          const s = selected.replace('istasyon-', '') as Station | 'c';
          return (
            <rect
              x={x(s) - STATION_BOX.width / 2 - 3}
              y={v.cableY - STATION_BOX.height - 9}
              width={STATION_BOX.width + 6}
              height={STATION_BOX.height + 6}
              rx={7}
              fill="none"
              stroke={HIGHLIGHT}
              strokeWidth={2}
              pointerEvents="none"
            />
          );
        })()}
    </svg>
  );
}
