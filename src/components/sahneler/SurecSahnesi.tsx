import { useId, type ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cellX,
  chipAt,
  frameAt,
  MAX_TICKS,
  MOVES,
  ms,
  PROCS,
  rowY,
  STATES,
  visible,
  type Box,
  type MoveKind,
  type Proc,
  type Show,
  type Stage,
  type State,
  type SurecLayout,
} from '@/lib/surec.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#a8a49b';
// Durumların rengi: çalışan yeşil, hazır sarı, bekleyen mor.
export const STATE_COLOR: Readonly<Record<'calisiyor' | 'hazir' | 'bekliyor', { line: string; fill: string }>> = {
  calisiyor: { line: '#2d7a4b', fill: '#cfe6d6' },
  hazir: { line: '#a86a12', fill: '#f6e3bd' },
  bekliyor: { line: '#6b5bb3', fill: '#e2ddf3' },
};
const PROC_COLOR: Readonly<Record<Proc, string>> = { A: '#c2571a', B: '#2f6f8f', C: '#7a4f9e' };

type Labels = {
  readonly states: Readonly<Record<State, string>>;
  readonly moves: Readonly<Record<MoveKind, string>>;
  readonly time: string;
  readonly waiting: string;
  readonly chart: string;
  readonly legend: Readonly<Record<'calisiyor' | 'hazir' | 'bekliyor', string>>;
  readonly summary: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: beş durum kutusu ve zaman çizelgesi.
export const SUREC_PARTS = [...STATES, 'cizelge'] as const;

// Geçiş okunun uçları: kutuların kenarlarından çıkar.
export function edge(v: SurecLayout, kind: MoveKind): readonly [number, number, number, number] {
  const b = v.boxes;
  const h = (x: Box, k: number) => x[2] + (x[3] - x[2]) * k;
  const w = (x: Box, k: number) => x[0] + (x[1] - x[0]) * k;
  switch (kind) {
    case 'kabul':
      return [b.yeni[1], h(b.yeni, 0.5), b.hazir[0], h(b.hazir, 0.5)];
    case 'secildi':
      return [b.hazir[1], h(b.hazir, 0.3), b.calisiyor[0], h(b.calisiyor, 0.3)];
    case 'sure':
      return [b.calisiyor[0], h(b.calisiyor, 0.72), b.hazir[1], h(b.hazir, 0.72)];
    case 'cikis':
      return [b.calisiyor[1], h(b.calisiyor, 0.5), b.bitti[0], h(b.bitti, 0.5)];
    case 'gc':
      return [w(b.calisiyor, 0.3), b.calisiyor[3], w(b.bekliyor, 0.82), b.bekliyor[2]];
    case 'uyandi':
      return [w(b.bekliyor, 0.18), b.bekliyor[2], w(b.hazir, 0.7), b.hazir[3]];
  }
}

// Üstte beş durumlu süreç şeması; süreçler pul olarak bulundukları durumun kutusunda durur, son geçişin oku yanar.
// Altta zaman çizelgesi: her süreç için bir satır, her 10 ms bir hücre; hücrenin rengi sürecin o anki durumudur.
export default function SurecSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: SurecLayout;
  labels: Labels;
}) {
  const id = useId().replace(/:/g, '');
  const f = frameAt(stages, now);
  const st = f.stage;
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (pid: string, children: ReactNode) => (
    <Pick id={pid} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (pid: string, b: Box) =>
    sel === pid ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;

  // Geçiş okları; son dilim sınırında kullanılanlar renkli ve kalındır.
  const lit = new Set(see.moves.map((m) => m.kind));
  const arrows = (
    <g pointerEvents="none">
      {MOVES.map((kind) => {
        const [x1, y1, x2, y2] = edge(v, kind);
        const on = lit.has(kind);
        return (
          <line key={kind} x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? HIGHLIGHT : LINE} strokeWidth={on ? 2.4 : 1.3} markerEnd={`url(#${id}-${on ? 'on' : 'off'})`} />
        );
      })}
    </g>
  );

  // Durum kutuları ve içlerindeki süreç pulları.
  const boxes = STATES.map((s) => {
    const b = v.boxes[s];
    const tone = s === 'calisiyor' || s === 'hazir' || s === 'bekliyor' ? STATE_COLOR[s] : null;
    const inside = PROCS.filter((_, i) => see.states[i] === s);
    return (
      <g key={s}>
        {pick(s, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill={inside.length && tone ? tone.fill : '#fff'} stroke={tone ? tone.line : '#d8d5ce'} strokeWidth={1.2} />)}
        <g pointerEvents="none" fontFamily={UI}>
          <text x={(b[0] + b[1]) / 2} y={b[2] + v.pad + fs - 2} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={INK}>
            {labels.states[s]}
          </text>
          {inside.map((x) => {
            const c = chipAt(v, b, PROCS.indexOf(x));
            return (
              <g key={x}>
                <circle cx={c.x} cy={c.y} r={v.chip} fill={PROC_COLOR[x]} stroke="#fff" strokeWidth={1.5} />
                <text x={c.x} y={c.y + (fs - 2) * 0.36} textAnchor="middle" fontSize={fs - 2} fontWeight={800} fill="#fff">
                  {x}
                </text>
              </g>
            );
          })}
        </g>
        {ring(s, b)}
      </g>
    );
  });

  // Şemanın altındaki satır: zaman ve son sınırdaki geçişler, türlerine göre gruplu.
  // Gruplar geçişlerin oluş sırasıyla dizilir: önce uyanan, sonra dilimi dolan, en son seçilen.
  const kinds = [...new Set(see.moves.map((m) => m.kind))];
  const groups = kinds.map((k) => [k, see.moves.filter((m) => m.kind === k).map((m) => m.proc)] as const);
  const status = (
    <text x={v.diagram[0] + v.pad} y={v.statusY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {see.started ? (
        <>
          <tspan fontFamily={MONO} fontWeight={800}>
            {fill(labels.time, { t: Math.round(ms(see.t)) })}
          </tspan>
          {groups.length > 0 && <tspan fill={HIGHLIGHT}>{`   ${groups.map(([k, ps]) => `${labels.moves[k]}: ${ps.join(', ')}`).join('; ')}`}</tspan>}
        </>
      ) : (
        <tspan fill={MUTED}>{labels.waiting}</tspan>
      )}
    </text>
  );

  // Zaman çizelgesi.
  const C = v.chart;
  const x0 = C[0] + v.pad;
  const cellH = v.lineH - 6;
  const legendKeys = ['calisiyor', 'hazir', 'bekliyor'] as const;
  const legendW = (s: string) => fs - 2 + 4 + s.length * (fs - 2) * 0.6 + 10;
  let lx = C[1] - v.pad - legendKeys.reduce((a, k) => a + legendW(labels.legend[k]), 0) + 10;
  const legend = legendKeys.map((k) => {
    const x = lx;
    lx += legendW(labels.legend[k]);
    return (
      <g key={k}>
        <rect x={x} y={rowY(v, C, 0) - (fs - 2)} width={fs - 2} height={fs - 2} rx={2} fill={STATE_COLOR[k].fill} stroke={STATE_COLOR[k].line} />
        <text x={x + fs - 2 + 4} y={rowY(v, C, 0)} fontSize={fs - 2} fontWeight={700} fill={INK}>
          {labels.legend[k]}
        </text>
      </g>
    );
  });
  const run = see.run;
  const cells = PROCS.map((x, i) => {
    const y = rowY(v, C, i + 1);
    return (
      <g key={x}>
        <text x={x0} y={y} fontSize={fs} fontWeight={800} fill={PROC_COLOR[x]} fontFamily={MONO}>
          {x}
        </text>
        {see.started &&
          run.ticks.map((row, k) => {
            const s = row[i]!;
            if (k >= see.t || (s !== 'calisiyor' && s !== 'hazir' && s !== 'bekliyor')) return null;
            const [a, b] = cellX(v, k);
            const w = (b - a) * Math.min(1, see.t - k);
            return <rect key={k} x={a + 0.5} y={y - fs + 1} width={Math.max(0, w - 1)} height={cellH} fill={STATE_COLOR[s].fill} stroke={STATE_COLOR[s].line} strokeWidth={0.8} />;
          })}
      </g>
    );
  });
  const [gx0] = cellX(v, 0);
  const [, gx1] = cellX(v, MAX_TICKS - 1);
  const axisY = rowY(v, C, 4);
  const axis = (
    <g>
      <line x1={gx0} y1={axisY - fs - 2} x2={gx1} y2={axisY - fs - 2} stroke={LINE} />
      {Array.from({ length: MAX_TICKS / 2 + 1 }, (_, j) => {
        const x = gx0 + ((gx1 - gx0) * j * 2) / MAX_TICKS;
        return (
          <text key={j} x={x} y={axisY} textAnchor={j === 0 ? 'start' : j === MAX_TICKS / 2 ? 'end' : 'middle'} fontSize={fs - 2} fontWeight={700} fill={MUTED} fontFamily={MONO}>
            {j === MAX_TICKS / 2 ? `${ms(j * 2)} ms` : ms(j * 2)}
          </text>
        );
      })}
    </g>
  );
  const cursorX = gx0 + ((gx1 - gx0) * Math.min(see.t, MAX_TICKS)) / MAX_TICKS;
  const finishText = PROCS.map((x) => `${x} ${ms(run.finish[x])} ms`).join(', ');
  const chart = (
    <>
      {pick('cizelge', <rect x={C[0]} y={C[2]} width={C[1] - C[0]} height={C[3] - C[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={x0} y={rowY(v, C, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.chart}
        </text>
        {legend}
        {cells}
        {axis}
        {see.started && !see.done && <line x1={cursorX} y1={rowY(v, C, 1) - fs - 2} x2={cursorX} y2={rowY(v, C, 3) + 5} stroke={HIGHLIGHT} strokeWidth={1.5} />}
        {see.done && (
          <text x={x0} y={rowY(v, C, 5)} fontSize={fs - 1} fontWeight={700} fill={INK}>
            {fill(labels.summary, { f: finishText, i: ms(run.idle) })}
          </text>
        )}
      </g>
      {ring('cizelge', C)}
    </>
  );

  const D = v.diagram;
  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <defs>
        {(['on', 'off'] as const).map((k) => (
          <marker key={k} id={`${id}-${k}`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={narrow ? 5 : 6} markerHeight={narrow ? 5 : 6} orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill={k === 'on' ? HIGHLIGHT : LINE} />
          </marker>
        ))}
      </defs>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        <rect x={D[0]} y={D[2]} width={D[1] - D[0]} height={D[3] - D[2]} rx={10} fill="none" stroke="#d8d5ce" strokeDasharray="4 3" pointerEvents="none" />
        {arrows}
        {boxes}
        {status}
        {chart}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
