import { INK, IsoProvider, Laptop, Pick, Router, Server, SIGNAL, type Rect, type Selection } from '@root101/cizim';
import {
  DRAWN,
  headerLines,
  headerRect,
  iconProjection,
  labelRect,
  LOST_AT,
  LOST_MARK,
  laneX,
  messageEnds,
  stateRect,
  timeY,
  waitRect,
  type SequenceLayout,
  type SequenceSpec,
  type SequenceView,
} from '@/lib/sira.ts';

const HIGHLIGHT = '#2f6fd0';
const LIFELINE = '#a3adb7';
const ESTABLISHED = '#2f8f57';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// Seçili parçanın çevresindeki çerçeve; tıklamayı engellemez.
function Ring({ r }: { r: Rect }) {
  return (
    <rect
      x={r.x - 3}
      y={r.y - 3}
      width={r.width + 6}
      height={r.height + 6}
      rx={6}
      fill="none"
      stroke={HIGHLIGHT}
      strokeWidth={2}
      pointerEvents="none"
    />
  );
}

// İki cihaz arasındaki mesajların zaman sırasıyla çizildiği şema.
export default function SiraSemasi({
  spec,
  layout: l,
  view,
  names,
  title,
  selection,
}: {
  spec: SequenceSpec;
  layout: SequenceLayout;
  view: SequenceView;
  names: Readonly<Record<string, string>>;
  title: string;
  selection: Selection;
}) {
  const half = l.font * 0.35;
  // Telefonda sahne bu oka kaydırılır: çizilmiş okların en sonuncusu.
  const latest = view.messages.filter((m) => m.t > DRAWN).reduce<string | null>((best, m) => {
    const b = view.messages.find((x) => x.id === best);
    return !b || m.start >= b.start ? m.id : best;
  }, null);
  const lines = headerLines(l);
  const sel = selection.selected;
  const selectedRect = ((): Rect | null => {
    if (!sel) return null;
    const lane = spec.lanes.find((x) => x.id === sel);
    if (lane) return headerRect(spec, l, lane, names[lane.id] ?? lane.id);
    const m = view.messages.find((x) => x.id === sel && x.t > DRAWN);
    if (m) return labelRect(spec, l, m);
    const s = view.states.find((x) => x.id === sel && x.opacity > 0);
    return s ? stateRect(spec, l, s) : null;
  })();

  return (
    <svg
      viewBox={`0 0 ${l.width} ${l.height}`}
      role="group"
      aria-label={title}
      style={{ display: 'block', width: '100%', height: 'auto' }}
    >
      {spec.lanes.map((lane) => {
        const x = laneX(spec, l, lane.id);
        const box = headerRect(spec, l, lane, names[lane.id] ?? lane.id);
        return (
          <Pick key={lane.id} id={lane.id} selection={selection}>
            <g>
              <rect x={box.x} y={box.y} width={box.width} height={box.height} fill="transparent" />
              <IsoProvider projection={iconProjection(l, x, lane.device)}>
                {lane.device === 'laptop' ? <Laptop x={0} y={0} /> : lane.device === 'router' ? <Router x={0} y={0} /> : <Server x={0} y={0} />}
              </IsoProvider>
              {/* Ad ve adres tek yazıdır: ekran okuyucu ikisini arada boşlukla okur. */}
              <text textAnchor="middle" fill={INK}>
                <tspan x={x} y={lines.name} fontFamily={UI} fontWeight={650} fontSize={l.nameFont}>
                  {names[lane.id] ?? lane.id}
                </tspan>{' '}
                <tspan x={x} y={lines.address} fontFamily={MONO} fontSize={l.font} fill="#55616d">
                  {lane.address}
                </tspan>
              </text>
            </g>
          </Pick>
        );
      })}

      {spec.lanes.map((lane) => {
        const x = laneX(spec, l, lane.id);
        return <line key={`cizgi-${lane.id}`} x1={x} y1={l.lifelineTop} x2={x} y2={timeY(l, spec.end)} stroke={LIFELINE} strokeWidth={2} />;
      })}

      {view.waits
        .filter((w) => w.t > DRAWN)
        .map((w) => {
          const x = laneX(spec, l, w.lane);
          const y1 = timeY(l, w.start);
          const y2 = y1 + (timeY(l, w.end) - y1) * w.t;
          const r = waitRect(spec, l, w);
          return (
            <g key={w.id}>
              <line x1={x} y1={y1} x2={x} y2={y2} stroke={INK} strokeWidth={2.4} strokeDasharray="5 4" />
              <g opacity={clamp01((w.t - 0.3) / 0.3)}>
                <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={4} fill="#fff" stroke={INK} strokeWidth={1.2} />
                <text x={r.x + r.width / 2} y={r.y + r.height / 2 + half} textAnchor="middle" fontFamily={MONO} fontSize={l.font} fill={INK}>
                  {w.label}
                </text>
              </g>
            </g>
          );
        })}

      {view.messages
        .filter((m) => m.t > DRAWN)
        .map((m) => {
          const [[x1, y1], [x2, y2]] = messageEnds(spec, l, m);
          // Kaybolan mesajın oku yolun bir kısmında biter; etiket yine yolun ortasındadır.
          const k = m.lost ? LOST_AT : 1;
          const tx = x1 + (x2 - x1) * m.t * k;
          const ty = y1 + (y2 - y1) * m.t * k;
          const len = Math.hypot(x2 - x1, y2 - y1);
          const ux = (x2 - x1) / len;
          const uy = (y2 - y1) / len;
          const head = 9;
          const r = labelRect(spec, l, m);
          return (
            <Pick key={m.id} id={m.id} selection={selection}>
              <g data-odak={m.id === latest ? '' : undefined}>
                <line x1={x1} y1={y1} x2={tx} y2={ty} stroke="transparent" strokeWidth={18} />
                <line
                  x1={x1}
                  y1={y1}
                  x2={m.lost ? tx : tx - ux * head * 0.6}
                  y2={m.lost ? ty : ty - uy * head * 0.6}
                  stroke={m.color}
                  strokeWidth={2.4}
                  strokeDasharray={m.lost ? '6 4' : undefined}
                />
                {m.lost ? (
                  <path
                    d={`M ${tx - LOST_MARK + 1} ${ty - LOST_MARK + 1} L ${tx + LOST_MARK - 1} ${ty + LOST_MARK - 1} M ${tx - LOST_MARK + 1} ${ty + LOST_MARK - 1} L ${tx + LOST_MARK - 1} ${ty - LOST_MARK + 1}`}
                    stroke={SIGNAL.dropped}
                    strokeWidth={3}
                    strokeLinecap="round"
                    opacity={m.t > 0.97 ? 1 : 0}
                  />
                ) : (
                  <polygon
                    points={[
                      [tx, ty],
                      [tx - ux * head - uy * head * 0.45, ty - uy * head + ux * head * 0.45],
                      [tx - ux * head + uy * head * 0.45, ty - uy * head - ux * head * 0.45],
                    ]
                      .map((p) => p.map((n) => n.toFixed(1)).join(','))
                      .join(' ')}
                    fill={m.color}
                    stroke={INK}
                    strokeWidth={1}
                    strokeLinejoin="round"
                  />
                )}
                <g opacity={clamp01((m.t - 0.35) / 0.3)}>
                  <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={r.height / 2} fill="#fff" stroke={INK} strokeWidth={1.2} />
                  <text x={r.x + r.width / 2} y={r.y + r.height / 2 + half} textAnchor="middle" fontFamily={MONO} fontSize={l.font} fill={INK}>
                    {m.label}
                  </text>
                </g>
              </g>
            </Pick>
          );
        })}

      {view.states
        .filter((s) => s.opacity > 0)
        .map((s) => {
          const r = stateRect(spec, l, s);
          const fill = s.current ? (s.text === 'ESTABLISHED' ? ESTABLISHED : INK) : '#fff';
          return (
            <Pick key={s.id} id={s.id} selection={selection}>
              <g opacity={s.opacity}>
                <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={4} fill={fill} stroke={s.current ? fill : '#b8c2cb'} strokeWidth={1.2} />
                <text
                  x={r.x + r.width / 2}
                  y={r.y + r.height / 2 + half}
                  textAnchor="middle"
                  fontFamily={MONO}
                  fontSize={l.font}
                  fill={s.current ? '#fff' : '#55616d'}
                >
                  {s.text}
                </text>
              </g>
            </Pick>
          );
        })}

      {selectedRect && <Ring r={selectedRect} />}
    </svg>
  );
}
