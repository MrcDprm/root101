import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  delivered,
  frameAt,
  LOAD,
  MODES,
  numText,
  plan,
  stageAxis,
  stagePlan,
  waiting,
  type Mode,
  type ImodLayout,
  type Side,
  type Stage,
} from '@/lib/iletimmod.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f3ee';
const LINE = '#4a5560';
const BAD = '#b5452e';
const GAP_FILL = '#e4e2da';
// Her cihazın kendi rengi; çerçeveler gönderenin rengindedir.
const SIDE: Record<Side, { readonly ink: string; readonly tint: string }> = {
  a: { ink: '#1f6f78', tint: '#dcefee' },
  b: { ink: '#b0632a', tint: '#f6e6d8' },
};

type Labels = {
  readonly modes: Readonly<Record<Mode, string>>;
  readonly short: Readonly<Record<Mode, string>>;
  readonly load: string;
  readonly stationA: string;
  readonly stationB: string;
  readonly queue: string;
  readonly got: string;
  readonly laneSimplex: string;
  readonly laneHalf: string;
  readonly laneFull: string;
  readonly idle: string;
  readonly turn: string;
  readonly clash: string;
  readonly rowA: string;
  readonly rowB: string;
  readonly ms: string;
  readonly unit: string;
  readonly faster: string;
  readonly sent: string;
  readonly sentDone: string;
  readonly none: string;
  readonly blocked: string;
  readonly lost: string;
  readonly finish: string;
  readonly finishTurns: string;
  readonly bar: string;
};

// Sahnede seçilebilen parçalar: iki cihaz, hat ve zaman çizelgesi.
export const IMOD_PARTS = ['a', 'b', 'hat', 'zaman'] as const;

// İletim modları: solda cihaz A, sağda cihaz B; her cihazda sırada bekleyen çerçeveler ve aldığı çerçeve sayısı. Aradaki
// hat tek yönlüde tek oklu, yarım çift yönlüde tek yollu ve iki oklu, tam çift yönlüde iki ayrı yolludur; gönderilen
// çerçeveler hat üstünde gönderenden alıcıya kayar. Altta zaman çizelgesi: her yönün çerçeveleri, gri bloklar yön
// değişimi. Son adımda çizelgenin yerine üç modun bitiş süresi çubuklarla karşılaştırılır.
export default function IletimModSahnesi({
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
  layout: ImodLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const sel = selection.selected;
  const num = (x: string) => x.replace(/(\d)\.(\d)/g, `$1${decimal}$2`);
  const fs = v.font;
  const narrow = v.width < 500;
  const { mode, load } = st.p;
  const { a, b } = LOAD[load];
  const idle = st.show === 'bos';
  const clash = st.show === 'carpisma';
  const compare = st.show === 'karsilastir';
  const p = stagePlan(st);
  const axis = stageAxis(st);
  // Kurulumda zaman başlamaz; karşılaştırmada çerçeveler bitmiş görünür.
  const t = idle ? 0 : compare ? Infinity : f.q * axis;
  const lineMode: Mode = idle ? 'yarim' : mode;
  const total: Record<Side, number> = { a, b };

  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, x: number, y: number, w: number, h: number) =>
    sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;

  const head = (
    <g pointerEvents="none" fontFamily={UI}>
      <text x={v.labelX} y={narrow ? 20 : 24} fontSize={fs} fontWeight={800} fill={INK}>
        {idle ? fill(labels.load, { a, b }) : labels.modes[mode]}
      </text>
      <text x={v.width - 12} y={narrow ? 20 : 24} textAnchor="end" fontSize={fs - 1} fontWeight={700} fill={MUTED}>
        {idle ? '' : fill(labels.load, { a, b })}
      </text>
    </g>
  );

  // Cihaz: adı, sırada bekleyen çerçeveler ve aldığı çerçeve sayısı.
  const chip = narrow ? 7 : 9;
  const station = (side: Side) => {
    const [x, y, w, h] = side === 'a' ? v.stationA : v.stationB;
    const other: Side = side === 'a' ? 'b' : 'a';
    const queued = clash ? Math.max(0, total[side] - (t > 0 ? 1 : 0)) : mode === 'simplex' && side === 'b' && !idle ? b : waiting(p, side, total[side], t);
    const got = clash ? 0 : delivered(p, other, t).n;
    const c = SIDE[side];
    return (
      <>
        {pick(side, <rect x={x} y={y} width={w} height={h} rx={8} fill="#fff" stroke={c.ink} strokeWidth={1.6} />)}
        <g pointerEvents="none" fontFamily={UI}>
          <text x={x + 8} y={y + fs + 4} fontSize={fs - 1} fontWeight={800} fill={c.ink}>
            {side === 'a' ? labels.stationA : labels.stationB}
          </text>
          <text x={x + 8} y={y + 2 * fs + 10} fontSize={fs - 3} fontWeight={600} fill={MUTED}>
            {fill(labels.queue, { n: queued })}
          </text>
          {Array.from({ length: queued }, (_, i) => (
            <rect key={i} x={x + 8 + i * (chip + 2)} y={y + 2 * fs + 15} width={chip} height={chip} rx={2} fill={c.tint} stroke={c.ink} strokeWidth={1} />
          ))}
          <text x={x + 8} y={y + h - 8} fontSize={fs - 3} fontWeight={600} fill={got > 0 ? INK : MUTED}>
            {fill(labels.got, { n: got })}
          </text>
        </g>
        {ring(side, x, y, w, h)}
      </>
    );
  };

  // Hat: tek ya da iki yol, oklar ve üstünde kayan çerçeveler.
  const line = (() => {
    const [x0, x1, cy, gap] = v.lane;
    const two = lineMode === 'tam';
    const yOf = (side: Side) => (two ? (side === 'a' ? cy - gap / 2 : cy + gap / 2) : cy);
    const caption = lineMode === 'simplex' ? labels.laneSimplex : lineMode === 'yarim' ? labels.laneHalf : labels.laneFull;
    const moving = p.sends.filter((s) => !compare && !idle && s.start <= t && t < s.end);
    const sending = moving[0]?.from ?? null;
    const inGap = !compare && p.gaps.some((g) => g.start <= t && t < g.end);
    const arrow = (x: number, y: number, dir: 1 | -1, on: boolean) => (
      <path d={`M ${x} ${y} l ${-dir * 9} -5 l 0 10 z`} fill={on ? LINE : '#c5c8c2'} />
    );
    const chipW = narrow ? 16 : 22;
    const chipH = narrow ? 10 : 13;
    const met = clash && moving.length === 2 && (t - (moving[0]?.start ?? 0)) / ((moving[0]?.end ?? 1) - (moving[0]?.start ?? 0)) >= 0.5;
    // Hat kutusu: üstte hat yazısı, altta geçiş ya da çakışma yazısı.
    const top = cy - gap / 2 - 7 - fs;
    const boxH = gap + 2 * fs + 11;
    return (
      <>
        {pick('hat', <rect x={x0 - 4} y={top} width={x1 - x0 + 8} height={boxH} rx={6} fill={PAPER} />)}
        <g pointerEvents="none">
          <text x={(x0 + x1) / 2} y={top + fs} textAnchor="middle" fontFamily={UI} fontSize={fs - 3} fontWeight={700} fill={MUTED}>
            {caption}
          </text>
          {two ? (
            <>
              <line x1={x0} y1={yOf('a')} x2={x1 - 6} y2={yOf('a')} stroke={LINE} strokeWidth={2} />
              {arrow(x1, yOf('a'), 1, true)}
              <line x1={x0 + 6} y1={yOf('b')} x2={x1} y2={yOf('b')} stroke={LINE} strokeWidth={2} />
              {arrow(x0, yOf('b'), -1, true)}
            </>
          ) : (
            <>
              <line x1={x0 + (lineMode === 'simplex' ? 0 : 6)} y1={cy} x2={x1 - 6} y2={cy} stroke={LINE} strokeWidth={2} />
              {arrow(x1, cy, 1, lineMode === 'simplex' || sending === 'a')}
              {lineMode !== 'simplex' && arrow(x0, cy, -1, sending === 'b')}
            </>
          )}
          {moving.map((s) => {
            const u = (t - s.start) / (s.end - s.start);
            const cx = s.from === 'a' ? x0 + chipW / 2 + u * (x1 - x0 - chipW) : x1 - chipW / 2 - u * (x1 - x0 - chipW);
            const c = SIDE[s.from];
            return (
              <g key={`${s.from}${s.n}`}>
                <rect x={cx - chipW / 2} y={yOf(s.from) - chipH / 2} width={chipW} height={chipH} rx={2} fill={met ? '#f3d6cf' : c.tint} stroke={met ? BAD : c.ink} strokeWidth={1.4} />
                <text x={cx} y={yOf(s.from) + chipH / 2 - (narrow ? 2 : 3)} textAnchor="middle" fontFamily={MONO} fontSize={narrow ? 7 : 9} fontWeight={700} fill={met ? BAD : c.ink}>
                  {`${s.from.toUpperCase()}${s.n + 1}`}
                </text>
              </g>
            );
          })}
          {met && (
            <text x={(x0 + x1) / 2} y={cy + gap / 2 + fs} textAnchor="middle" fontFamily={UI} fontSize={fs - 2} fontWeight={800} fill={BAD}>
              {labels.clash}
            </text>
          )}
          {inGap && (
            <text x={(x0 + x1) / 2} y={cy + gap / 2 + fs} textAnchor="middle" fontFamily={UI} fontSize={fs - 2} fontWeight={700} fill={MUTED}>
              {labels.turn}
            </text>
          )}
        </g>
        {ring('hat', x0 - 4, top, x1 - x0 + 8, boxH)}
      </>
    );
  })();

  // Zaman çizelgesi: her yönün çerçeveleri, yön değişimleri ve imleç.
  const [cx0, cx1, yA, yB, rh] = v.chart;
  const X = (ms: number) => cx0 + (Math.min(ms, axis) / axis) * (cx1 - cx0);
  const axisY = yB + rh / 2 + 8;
  const chartBox = { x: v.labelX - 4, y: yA - rh / 2 - 6, w: v.width - 8 - (v.labelX - 4), h: axisY + fs + 6 - (yA - rh / 2 - 6) };
  const chart = (() => {
    const tick = axis <= 10 ? 1 : 2;
    const rowOf = (side: Side) => (side === 'a' ? yA : yB);
    const shown = p.sends.filter((s) => s.start < t);
    return (
      <g pointerEvents="none">
        {(['a', 'b'] as const).map((side) => (
          <g key={side}>
            <text x={v.labelX} y={rowOf(side) + fs * 0.35} fontFamily={UI} fontSize={fs - 2} fontWeight={700} fill={SIDE[side].ink}>
              {side === 'a' ? labels.rowA : labels.rowB}
            </text>
            <rect x={cx0} y={rowOf(side) - rh / 2} width={cx1 - cx0} height={rh} fill="#fff" stroke="#dcdcd4" strokeWidth={1} />
          </g>
        ))}
        {p.gaps
          .filter((g) => g.start < t)
          .map((g, i) => (
            <rect key={i} x={X(g.start)} y={yA - rh / 2} width={X(Math.min(g.end, t)) - X(g.start)} height={yB - yA + rh} fill={GAP_FILL} />
          ))}
        {shown.map((s) => {
          const x = X(s.start);
          const w = X(Math.min(s.end, t)) - x;
          const c = SIDE[s.from];
          const full = t >= s.end;
          return (
            <g key={`${s.from}${s.n}`}>
              <rect x={x + 1} y={rowOf(s.from) - rh / 2 + 2} width={Math.max(0, w - 2)} height={rh - 4} rx={2} fill={s.ok ? c.tint : '#f3d6cf'} stroke={s.ok ? c.ink : BAD} strokeWidth={1.2} />
              {full && (
                <text x={x + w / 2} y={rowOf(s.from) + (narrow ? 3 : 4)} textAnchor="middle" fontFamily={MONO} fontSize={narrow ? 8 : 10} fontWeight={700} fill={s.ok ? c.ink : BAD}>
                  {`${s.from.toUpperCase()}${s.n + 1}`}
                </text>
              )}
            </g>
          );
        })}
        {mode === 'simplex' && !idle && b > 0 && (
          <text x={cx0 + 6} y={yB + fs * 0.35} fontFamily={UI} fontSize={fs - 3} fontWeight={700} fill={BAD}>
            {fill(labels.blocked, { dir: '', n: b }).trim()}
          </text>
        )}
        <line x1={cx0} y1={axisY} x2={cx1} y2={axisY} stroke="#b9bcb4" strokeWidth={1} />
        <text x={v.labelX} y={axisY + fs + 1} fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
          {labels.unit}
        </text>
        {Array.from({ length: Math.floor(axis / tick) + 1 }, (_, i) => i * tick).map((ms) => (
          <g key={ms}>
            <line x1={X(ms)} y1={axisY} x2={X(ms)} y2={axisY + 4} stroke="#b9bcb4" strokeWidth={1} />
            <text x={X(ms)} y={axisY + fs + 1} textAnchor="middle" fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
              {ms}
            </text>
          </g>
        ))}
        {!idle && t < axis && <line x1={X(t)} y1={yA - rh / 2 - 3} x2={X(t)} y2={axisY} stroke={INK} strokeWidth={1.4} />}
      </g>
    );
  })();

  // Sonuç satırları: her yönde ulaşan çerçeveler ve bitiş.
  const results = (() => {
    const [ry, gap] = v.result;
    const row = (side: Side): [string, string] => {
      const dir = side === 'a' ? labels.rowA : labels.rowB;
      if (total[side] === 0) return [fill(labels.none, { dir }), MUTED];
      if (clash) return [fill(labels.lost, { dir }), t >= p.finish * 0.5 ? BAD : MUTED];
      if (mode === 'simplex' && side === 'b') return [fill(labels.blocked, { dir, n: b }), BAD];
      const d = delivered(p, side, t);
      if (d.n === total[side]) return [fill(labels.sentDone, { dir, n: d.n, total: total[side], t: num(numText(d.last)) }), SIDE[side].ink];
      return [fill(labels.sent, { dir, n: d.n, total: total[side] }), MUTED];
    };
    const done = !clash && t >= p.finish;
    const end = p.gaps.length > 0 ? fill(labels.finishTurns, { t: num(numText(p.finish)), sw: p.gaps.length }) : fill(labels.finish, { t: num(numText(p.finish)) });
    const lines: [string, string, boolean][] = [...(['a', 'b'] as const).map((s): [string, string, boolean] => [...row(s), false]), ...(done ? [[end, INK, true] as [string, string, boolean]] : [])];
    return (
      <g pointerEvents="none" fontFamily={UI}>
        {lines.map(([text, color, strong], i) => (
          <text key={i} x={v.labelX} y={ry + i * gap} fontSize={strong ? fs : fs - 1} fontWeight={strong ? 800 : 600} fill={color}>
            {text}
          </text>
        ))}
      </g>
    );
  })();

  // Karşılaştırma: üç modun bitiş süresi ve ulaşan çerçeve sayısı.
  const [bx0, bx1, by, bgap] = v.bars;
  const barH = narrow ? 14 : 18;
  const barsBox = { x: v.labelX - 4, y: by - barH / 2 - 8, w: v.width - 8 - (v.labelX - 4), h: 2 * bgap + barH + 16 };
  const bars = (() => {
    const rows = MODES.map((m) => {
      const pl = plan(m, load, st.p.turn);
      return { m, finish: pl.finish, n: delivered(pl, 'a').n + delivered(pl, 'b').n };
    });
    const longest = Math.max(...rows.map((r) => r.finish));
    const half = rows[1]?.finish ?? 0;
    const full = rows[2]?.finish ?? 1;
    return (
      <g pointerEvents="none" fontFamily={UI}>
        {rows.map((r, i) => {
          const y = by + i * bgap;
          const w = (r.finish / longest) * (bx1 - bx0) * f.q;
          const short = r.n < a + b;
          return (
            <g key={r.m}>
              <text x={v.labelX} y={y + fs * 0.35} fontSize={fs - 2} fontWeight={700} fill={INK}>
                {labels.short[r.m]}
              </text>
              <rect x={bx0} y={y - barH / 2} width={bx1 - bx0} height={barH} rx={3} fill="#fff" stroke="#dcdcd4" />
              <rect x={bx0} y={y - barH / 2} width={w} height={barH} rx={3} fill={r.m === mode ? '#6d7f8c' : '#aeb8bf'} />
              <text x={bx0 + w + 6} y={y + fs * 0.35} fontSize={fs - 3} fontWeight={700} fill={short ? BAD : MUTED}>
                {num(fill(labels.bar, { t: numText(r.finish), n: r.n, total: a + b }))}
              </text>
            </g>
          );
        })}
        {b > 0 && f.q >= 1 && (
          <text x={v.labelX} y={by + 3 * bgap} fontSize={fs} fontWeight={800} fill={INK}>
            {num(fill(labels.faster, { x: numText(half / full) }))}
          </text>
        )}
      </g>
    );
  })();

  const box = compare ? barsBox : chartBox;
  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {head}
        {line}
        {station('a')}
        {station('b')}
        {pick('zaman', <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={6} fill="#fbfbf8" />)}
        {compare ? bars : chart}
        {!compare && !idle && results}
        {ring('zaman', box.x, box.y, box.w, box.h)}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
