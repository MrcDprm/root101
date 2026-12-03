import { CABLE, INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import { useId } from 'react';
import { levels, type SignalView } from '@/lib/hesap/hatkodlama.ts';
import { bitWidth, labelPosition, rowRect, SIGNAL_ROWS, signalHeight, wavePoints, type SignalLayout } from '@/lib/sinyal.ts';

const MUTED = '#55616d';
const GRID = '#cfd6dc';
const HIGHLIGHT = '#2f6fd0';
const RUN = '#fde7b0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';

// Her satırın dalga rengi; saat yalnızca karşılaştırma içindir, soluk çizilir.
const WAVE_COLOR: Readonly<Record<string, string>> = {
  saat: '#a3adb7',
  nrz: CABLE.blue,
  nrzi: CABLE.green,
  manchester: SIGNAL.request,
};

// Aynı bit dizisinin satır satır sinyalleri. Dalga, adımın geçişi boyunca soldan sağa çizilir.
export default function SinyalSahnesi({
  signal,
  layout: l,
  labels,
  selection,
  title,
}: {
  signal: SignalView;
  layout: SignalLayout;
  labels: Readonly<Record<string, string>>;
  selection: Selection;
  title: string;
}) {
  const clip = useId().replace(/:/g, '');
  const n = signal.bits.length;
  const bw = bitWidth(l, n);
  const height = signalHeight(l);
  const bitsRow = rowRect(l, 'bitler');
  // Telefonda sahne, çizilmiş satırların en sonuncusuna kaydırılır.
  const focusRow = [...SIGNAL_ROWS].reverse().find((r) => r !== 'bitler' && signal.waves[r] > 0.001) ?? 'bitler';

  return (
    <svg viewBox={`0 0 ${l.width} ${height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {/* Bit sınırları: her satırda aynı yerde, sinyaller bit bit karşılaştırılsın diye. Satır adlarının üstünden geçmesin diye satır satır çizilir. */}
      {SIGNAL_ROWS.flatMap((row) => {
        const r = rowRect(l, row);
        return Array.from({ length: n + 1 }, (_, i) => (
          <line
            key={`sinir-${row}-${i}`}
            x1={l.left + i * bw}
            y1={r.y}
            x2={l.left + i * bw}
            y2={r.y + r.height}
            stroke={GRID}
            strokeWidth={1}
            strokeDasharray={i === 0 || i === n ? undefined : '3 4'}
            aria-hidden="true"
          />
        ));
      })}

      {signal.run && (
        <rect
          x={l.left + signal.run.from * bw}
          y={rowRect(l, signal.run.row).y}
          width={(signal.run.to - signal.run.from + 1) * bw}
          height={rowRect(l, signal.run.row).height}
          fill={RUN}
          aria-hidden="true"
        />
      )}

      {SIGNAL_ROWS.map((row) => {
        const r = rowRect(l, row);
        const pos = labelPosition(l, row);
        const t = row === 'bitler' ? 1 : signal.waves[row];
        const id = `${clip}-${row}`;
        return (
          <g key={row} data-odak={row === focusRow ? '' : undefined}>
            {row !== 'bitler' && t > 0.001 && (
              <>
                <clipPath id={id}>
                  <rect x={l.left - 2} y={r.y - 4} width={(r.width + 4) * t} height={r.height + 8} />
                </clipPath>
                <polyline
                  points={wavePoints(l, row, levels(row, signal.bits))
                    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke={WAVE_COLOR[row]}
                  strokeWidth={row === 'saat' ? 2 : 3}
                  strokeLinejoin="round"
                  clipPath={`url(#${id})`}
                />
              </>
            )}
            <Pick id={`satir-${row}`} selection={selection}>
              <g>
                <rect
                  x={l.labelAbove > 0 ? r.x : 4}
                  y={l.labelAbove > 0 ? r.y - l.labelAbove : r.y}
                  width={l.labelAbove > 0 ? r.width : r.x + r.width - 4}
                  height={r.height + l.labelAbove}
                  fill="transparent"
                />
                <text x={pos.x} y={pos.y} fontFamily={UI} fontWeight={600} fontSize={l.labelFont} fill={row === 'saat' ? MUTED : INK}>
                  {labels[row] ?? row}
                </text>
              </g>
            </Pick>
            {selection.selected === `satir-${row}` && (
              <rect x={r.x - 3} y={r.y - 3} width={r.width + 6} height={r.height + 6} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2} pointerEvents="none" />
            )}
          </g>
        );
      })}
      {/* Bitler: değiştirilebilen konularda her bit, bit genişliğinde görünmez bir alanla birlikte tıklanır.
          Satır adının tıklama alanı bütün satırı kapladığı için bitler satırlardan sonra, onların üstüne çizilir. */}
      {signal.bits.split('').map((b, i) => (
        <Pick key={`bit-${i}`} id={`bit-${i}`} selection={selection}>
          <g>
            <rect x={l.left + i * bw} y={bitsRow.y} width={bw} height={bitsRow.height} fill="transparent" />
            <text
              x={l.left + (i + 0.5) * bw}
              y={bitsRow.y + bitsRow.height / 2 + l.bitFont * 0.36}
              textAnchor="middle"
              fontFamily={MONO}
              fontSize={l.bitFont}
              fontWeight={b === '1' ? 700 : 400}
              fill={INK}
              aria-hidden="true"
            >
              {b}
            </text>
            {selection.selected === `bit-${i}` && (
              <rect x={l.left + i * bw + 2} y={bitsRow.y + 2} width={bw - 4} height={bitsRow.height - 4} rx={4} fill="none" stroke={HIGHLIGHT} strokeWidth={2} pointerEvents="none" />
            )}
          </g>
        </Pick>
      ))}

    </svg>
  );
}
