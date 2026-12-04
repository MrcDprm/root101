import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import { cellBoxes, headerHeight, type HeaderCell, type HeaderLayout } from '@/lib/baslik.ts';
import type { BarView } from '@/lib/hesap/parcalama.ts';

const MUTED = '#55616d';
const CHANGED = '#fde7b0';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';

const BAR_FILL: Record<string, string> = {
  whole: '#e6ebef',
  planned: '#ffffff',
  current: SIGNAL.request,
  done: '#b8c2cb',
  joined: SIGNAL.reply,
};

// Veri çubuğunun alanı: başlığın altında açıklama, çubuk ve bayt numaraları.
export const BAR_AREA = 96;
const BAR_HEIGHT = 30;
// Kısa parça da içine numarası yazılabilecek genişlikte kalır.
const MIN_SEGMENT = 24;

export function barSegments(bar: BarView, x0: number, width: number) {
  const free = width - MIN_SEGMENT * bar.parts.length;
  let x = x0;
  return bar.parts.map((p) => {
    const w = MIN_SEGMENT + (free * (p.to - p.from)) / bar.total;
    const seg = { ...p, x, width: w };
    x += w;
    return seg;
  });
}

// Bir protokol başlığının alanları, satır başına 32 ya da 16 bit. Bu adımda değişen alanlar sarıdır.
export default function BaslikYapisi({
  cells,
  changed,
  bar,
  layout: l,
  selection,
  title,
  dataLabel,
  changedLabel,
}: {
  cells: readonly HeaderCell[];
  changed: readonly string[];
  bar: BarView | null;
  layout: HeaderLayout;
  selection: Selection;
  title: string;
  dataLabel: string;
  changedLabel: string;
}) {
  const boxes = cellBoxes(cells, l);
  const byId = new Map(cells.map((c) => [c.id, c]));
  const bottom = headerHeight(cells, l);
  const rows = Math.round((bottom - l.top) / l.rowHeight);
  const right = l.left + l.perRow * l.bitWidth;
  const height = bottom + (bar ? BAR_AREA : 30);
  const ruler = [0, 8, 16, 24].filter((b) => b < l.perRow).concat(l.perRow - 1);
  const legendY = bottom + 20;
  const barY = bottom + 46;

  return (
    <svg viewBox={`0 0 ${l.width} ${height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {ruler.map((b) => (
        <text
          key={`bit-${b}`}
          x={l.left + (b + 0.5) * l.bitWidth}
          y={l.top - 9}
          textAnchor="middle"
          fontFamily={MONO}
          fontSize={10.5}
          fill={MUTED}
          aria-hidden="true"
        >
          {b}
        </text>
      ))}
      {Array.from({ length: rows }, (_, r) => (
        <text
          key={`bayt-${r}`}
          x={l.left - 8}
          y={l.top + (r + 0.5) * l.rowHeight + 4}
          textAnchor="end"
          fontFamily={MONO}
          fontSize={10.5}
          fill={MUTED}
          aria-hidden="true"
        >
          {(r * l.perRow) / 8}
        </text>
      ))}

      {cells.map((c) => (
        <Pick key={c.id} id={c.id} selection={selection}>
          <g data-odak={c.id === changed[0] ? '' : undefined}>
            {boxes
              .filter((b) => b.id === c.id)
              .map((b, i) => (
                <g key={i}>
                  <rect
                    x={b.rect.x}
                    y={b.rect.y}
                    width={b.rect.width}
                    height={b.rect.height}
                    fill={changed.includes(c.id) ? CHANGED : '#fff'}
                    stroke={INK}
                    strokeWidth={1.4}
                  />
                  {b.showValue && (
                    <text textAnchor="middle">
                      {b.showName && (
                        <tspan x={b.rect.x + b.rect.width / 2} y={b.nameY} fontFamily={UI} fontSize={l.nameFont} fill={MUTED}>
                          {byId.get(b.id)?.name}
                        </tspan>
                      )}{' '}
                      {b.showValue && (
                        <tspan x={b.rect.x + b.rect.width / 2} y={b.valueY} fontFamily={MONO} fontSize={l.valueFont} fill={INK}>
                          {byId.get(b.id)?.value}
                        </tspan>
                      )}
                    </text>
                  )}
                </g>
              ))}
          </g>
        </Pick>
      ))}
      {/* Bölünmüş alanın yalnızca adı yazan parçası görsel bir tekrardır; tıklanabilir grubun dışında çizilir ki ekran okuyucu adı bir kez okusun. */}
      {boxes
        .filter((b) => b.showName && !b.showValue)
        .map((b, i) => (
          <text
            key={`tekrar-${i}`}
            x={b.rect.x + b.rect.width / 2}
            y={b.nameY}
            textAnchor="middle"
            fontFamily={UI}
            fontSize={l.nameFont}
            fill={MUTED}
            aria-hidden="true"
            pointerEvents="none"
          >
            {byId.get(b.id)?.name}
          </text>
        ))}
      {selection.selected &&
        boxes
          .filter((b) => b.id === selection.selected)
          .map((b, i) => (
            <rect
              key={`secim-${i}`}
              x={b.rect.x + 2}
              y={b.rect.y + 2}
              width={b.rect.width - 4}
              height={b.rect.height - 4}
              fill="none"
              stroke={HIGHLIGHT}
              strokeWidth={2.5}
              pointerEvents="none"
            />
          ))}

      {changed.length > 0 && (
        <g aria-hidden="true">
          <rect x={l.left} y={legendY - 10} width={14} height={12} fill={CHANGED} stroke={INK} strokeWidth={1} />
          <text x={l.left + 20} y={legendY} fontFamily={UI} fontSize={11.5} fill={MUTED}>
            {changedLabel}
          </text>
        </g>
      )}

      {bar && (
        <g data-odak={changed.length === 0 ? '' : undefined}>
          <text x={l.left} y={barY - 8} fontFamily={UI} fontSize={11.5} fill={MUTED}>
            {dataLabel}
          </text>
          {/* Çubuğun parçaları: değiştirilebilen konularda parçaya tıklanır, seçilen parçanın çevresi çizilir. */}
          {barSegments(bar, l.left, right - l.left).map((s) => (
            <Pick key={s.id ?? (s.label || 'butun')} id={`cubuk-${s.id ?? ''}`} selection={selection}>
              <g>
                <rect
                  x={s.x}
                  y={barY}
                  width={s.width}
                  height={BAR_HEIGHT}
                  fill={BAR_FILL[s.state]}
                  stroke={INK}
                  strokeWidth={1.2}
                  strokeDasharray={s.state === 'planned' ? '4 3' : undefined}
                />
                {s.label && (
                  <text x={s.x + s.width / 2} y={barY + BAR_HEIGHT / 2 + 4.5} textAnchor="middle" fontFamily={MONO} fontSize={12} fill={INK}>
                    {s.label}
                  </text>
                )}
                {selection.selected === `cubuk-${s.id}` && (
                  <rect x={s.x + 2} y={barY + 2} width={s.width - 4} height={BAR_HEIGHT - 4} fill="none" stroke={HIGHLIGHT} strokeWidth={2.5} pointerEvents="none" />
                )}
              </g>
            </Pick>
          ))}
          <text x={l.left} y={barY + BAR_HEIGHT + 15} fontFamily={MONO} fontSize={10.5} fill={MUTED} aria-hidden="true">
            0
          </text>
          <text x={right} y={barY + BAR_HEIGHT + 15} textAnchor="end" fontFamily={MONO} fontSize={10.5} fill={MUTED} aria-hidden="true">
            {bar.total - 1}
          </text>
        </g>
      )}
    </svg>
  );
}
