import { CABLE, INK, Pick, SIGNAL, type Rect, type Selection } from '@root101/cizim';
import {
  bitsRect,
  blockLabel,
  layerBox,
  placeBlocks,
  pduNameRect,
  rowHeight,
  rowY,
  SIDES,
  STACK,
  stackHeight,
  type Side,
  type StackSpec,
  type StackView,
} from '@/lib/yigin.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';

// Başlık bloklarının renkleri: her katmanın başlığı kendi renginde, taşınan veri beyaz.
const BLOCK_FILL: Readonly<Record<string, string>> = {
  uygulama: '#ffffff',
  tasima: '#d6e6f8',
  ag: '#d7f0de',
  bag: '#ece2f6',
};

// Gönderen ve alıcının katmanları, aralarındaki kablo ve katmanlar arasında gezen veri birimi.
export default function YiginSahnesi({
  spec,
  view,
  viewBox,
  layerNames,
  sideLabels,
  pduName,
  selection,
  title,
}: {
  spec: StackSpec;
  view: StackView;
  viewBox?: Rect | undefined;
  layerNames: Readonly<Record<string, string>>;
  sideLabels: Readonly<Record<Side, { readonly name: string; readonly ip: string }>>;
  pduName: string;
  selection: Selection;
  title: string;
}) {
  const box = viewBox ?? { x: 0, y: 0, width: STACK.width, height: stackHeight(spec) };
  const blocks = view.pdu && !view.pdu.bits ? placeBlocks(spec, view) : [];
  const bits = view.pdu?.bits ? bitsRect(spec, view) : null;
  const nameRect = pduNameRect(blocks, bits, pduName);
  const wireY = rowY(spec, spec.layers.length - 1) + rowHeight(spec) / 2;
  const selectedRect = ((): Rect | null => {
    const id = selection.selected;
    if (!id) return null;
    const block = blocks.find((b) => `blok-${b.id}` === id);
    if (block) return block.rect;
    for (const side of SIDES) {
      const i = spec.layers.findIndex((l) => `${side}-${l}` === id);
      if (i >= 0) return layerBox(spec, side, i);
    }
    return null;
  })();

  return (
    <svg
      viewBox={`${box.x.toFixed(1)} ${box.y} ${box.width} ${box.height}`}
      role="group"
      aria-label={title}
      style={{ display: 'block', width: '100%', height: 'auto' }}
    >
      {SIDES.map((side) => (
        <text key={`taraf-${side}`} x={side === 'gonderen' ? STACK.half / 2 : STACK.width - STACK.half / 2} y={28} textAnchor="middle" fill={INK}>
          <tspan fontFamily={UI} fontWeight={650} fontSize={14}>
            {sideLabels[side].name}
          </tspan>{' '}
          <tspan fontFamily={MONO} fontSize={12} fill={MUTED}>
            {sideLabels[side].ip}
          </tspan>
        </text>
      ))}

      <line
        x1={STACK.boxX + STACK.boxWidth}
        y1={wireY}
        x2={STACK.width - STACK.boxX - STACK.boxWidth}
        y2={wireY}
        stroke={CABLE.blue}
        strokeWidth={5}
        strokeLinecap="round"
      />

      {SIDES.map((side) =>
        spec.layers.map((layer, i) => {
          const r = layerBox(spec, side, i);
          const on = view.active?.side === side && view.active.layer === layer;
          return (
            <Pick key={`${side}-${layer}`} id={`${side}-${layer}`} selection={selection}>
              <g>
                <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={6} fill={on ? INK : '#fff'} stroke={INK} strokeWidth={1.5} />
                <text x={r.x + r.width / 2} y={r.y + r.height / 2 + 5} textAnchor="middle" fontFamily={UI} fontWeight={600} fontSize={13.5} fill={on ? '#fff' : INK}>
                  {layerNames[layer] ?? layer}
                </text>
              </g>
            </Pick>
          );
        }),
      )}

      {nameRect && (
        <text
          data-odak="" x={nameRect.x} y={nameRect.y + nameRect.height - 1} fontFamily={UI} fontSize={STACK.labelFont} fill={MUTED}>
          {pduName}
        </text>
      )}

      {blocks.map((b) => {
        const block = spec.blocks.find((x) => x.id === b.id);
        const state = view.blocks.find((x) => x.id === b.id);
        if (!block || !state) return null;
        const marked = state.state === 'new' || state.state === 'read';
        const r = b.rect;
        return (
          <Pick key={b.id} id={`blok-${b.id}`} selection={selection}>
            <g opacity={state.opacity}>
              <rect
                x={r.x}
                y={r.y}
                width={r.width}
                height={r.height}
                fill={BLOCK_FILL[block.layer] ?? '#fff'}
                stroke={marked ? SIGNAL.request : INK}
                strokeWidth={marked ? 3 : 1.4}
              />
              <text textAnchor="middle">
                <tspan x={r.x + r.width / 2} y={r.y + 17} fontFamily={UI} fontWeight={650} fontSize={STACK.nameFont} fill={INK}>
                  {block.name}
                </tspan>{' '}
                <tspan x={r.x + r.width / 2} y={r.y + r.height - 8} fontFamily={MONO} fontSize={STACK.bytesFont} fill={MUTED}>
                  {blockLabel(block)}
                </tspan>
              </text>
            </g>
          </Pick>
        );
      })}

      {bits && (
        <g>
          <rect x={bits.x} y={bits.y} width={bits.width} height={bits.height} rx={4} fill={INK} />
          <text x={bits.x + bits.width / 2} y={bits.y + bits.height / 2 + 4.5} textAnchor="middle" fontFamily={MONO} fontSize={12} fill="#fff">
            {spec.bits}
          </text>
        </g>
      )}

      {selectedRect && (
        <rect
          x={selectedRect.x - 3}
          y={selectedRect.y - 3}
          width={selectedRect.width + 6}
          height={selectedRect.height + 6}
          rx={7}
          fill="none"
          stroke={HIGHLIGHT}
          strokeWidth={2}
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
