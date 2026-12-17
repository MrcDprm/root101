import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  cpuGeometry,
  decimal,
  ganttAxis,
  ganttCellW,
  ganttRowH,
  ganttTop,
  queueGeometry,
  tableGeometry,
  tableRowY,
  type Box,
  type PlanFrame,
  type PlanLayout,
  type Said,
  type Value,
} from '@/lib/planlama.ts';
import type { PlanSceneTexts } from '@/i18n/plan-sahne.ts';
import { fill } from '@/i18n/ui.ts';
import { localNumbers } from '@/lib/deney.ts';
import { SYNC_COLOR, WAIT_CELL } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GREEN = '#2d7a4b';
const LINE = '#d8d5ce';

// Sahnede seçilebilen parçalar: hazır kuyruğu, işlemci, zaman çizelgesi ve ölçüt tablosu.
export const PLAN_PARTS = ['kuyruk', 'cpu', 'cizelge', 'tablo'] as const;

// Anahtarı sahne yazılarında bulur: events.bitis gibi noktalı yol. Ondalık sayılar Türkçede virgülle yazılır.
export function say(labels: PlanSceneTexts, said: Said): string {
  const value = said.key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], labels);
  return typeof value === 'string' ? localNumbers(fill(value, said.vars ?? {}), labels.lang) : said.key;
}
export const formatValue = (x: Value, lang: 'tr' | 'en') => (x === null ? '-' : typeof x === 'number' ? decimal(x, lang) : x);

// CPU planlama ünitesinin ortak sahnesi. Üstte solda hazır kuyruğu, her iş kendi renginde ve yanında kısa bir not; sağda
// işlemcide o an çalışan iş. Ortada zaman çizelgesi: her iş için bir satır, dolu hücre çalışma, kesik gri hücre kuyrukta
// bekleme; en alttaki işlemci satırı klasik Gantt şemasıdır. Altta her işin ölçütleri ve bittiğinde ortalamalar.
export default function PlanSahnesi({
  frame: f,
  fade,
  selection,
  title,
  layout: v,
  labels,
  foot,
}: {
  frame: PlanFrame;
  fade: number;
  selection: Selection;
  title: string;
  layout: PlanLayout;
  labels: PlanSceneTexts;
  foot: string;
}) {
  const sel = selection.selected;
  const fs = v.font;
  const lang = labels.lang;
  const narrow = v.width < 500;
  const color = (i: number) => SYNC_COLOR[i % SYNC_COLOR.length]!;
  const pick = (pid: string, children: ReactNode) => (
    <Pick id={pid} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (pid: string, b: Box) =>
    sel === pid ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const text = (x: number, y: number, t: string | number, opts: { color?: string; weight?: number; size?: number; mono?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI} textAnchor={opts.anchor}>
      {t}
    </text>
  );
  const panel = (pid: string, b: Box) => pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={LINE} />);

  // Hazır kuyruğu: tek satırsa başlık satırın adıdır, birden çok satırsa her satırın solunda adı yazar.
  const Q = v.queue;
  const multi = f.queues.length > 1;
  const single = f.queues[0];
  const heading = !multi && single && single.label.key !== 'rows.hazir' ? say(labels, single.label) : labels.queue;
  const qg = queueGeometry(v, f.queues.map((q) => say(labels, q.label)));
  const { x: qx, rowsTop, rowH: qRowH, chipsX, gap: chipGap, chipW, chipH } = qg;
  const queue = (
    <>
      {panel('kuyruk', Q)}
      <g pointerEvents="none">
        {text(qx, Q[2] + v.pad + fs - 1, heading, { size: fs - 1, weight: 800 })}
        {f.queues.map((q, l) => {
          const top = rowsTop + l * qRowH;
          const mid = top + chipH / 2;
          return (
            <g key={l}>
              {multi ? text(qx, mid + (fs - 2) / 3, say(labels, q.label), { size: fs - 2, color: MUTED }) : null}
              {q.items.length === 0 ? text(chipsX, mid + (fs - 2) / 3, labels.empty, { size: fs - 2, color: MUTED, weight: 600 }) : null}
              {q.items.map((it, k) => {
                const x = chipsX + k * (chipW + chipGap);
                const c = color(it.job);
                return (
                  <g key={it.job}>
                    <rect x={x} y={top} width={chipW} height={chipH} rx={6} fill={c.fill} stroke={c.line} strokeWidth={1.2} />
                    {text(x + 5, mid + (fs - 1) / 3, f.jobs[it.job]!, { size: fs - 1, weight: 800, color: c.line })}
                    {it.note ? text(x + chipW - 4, mid + (fs - 3) / 3, say(labels, it.note), { size: fs - 3, weight: 700, color: c.line, mono: true, anchor: 'end' }) : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
      {ring('kuyruk', Q)}
    </>
  );

  // İşlemci.
  const C = v.cpu;
  const { x: cx, w: cw, top: cTop, h: cH, noteY } = cpuGeometry(v);
  const job = f.cpu.job;
  const cpuBox = (() => {
    if (job === null) {
      return (
        <>
          <rect x={cx} y={cTop} width={cw} height={cH} rx={6} fill="none" stroke="#c9c5bc" strokeDasharray="4 3" />
          {text(cx + cw / 2, cTop + cH / 2 + (fs - 1) / 3, labels.idle, { anchor: 'middle', color: MUTED, weight: 600 })}
        </>
      );
    }
    if (f.cpu.switching) {
      return (
        <>
          <rect x={cx} y={cTop} width={cw} height={cH} rx={6} fill={WAIT_CELL.fill} stroke={WAIT_CELL.line} strokeDasharray={WAIT_CELL.dash} />
          {text(cx + cw / 2, cTop + cH / 2 + (fs - 1) / 3, fill(labels.switching, { j: f.jobs[job]! }), { anchor: 'middle', color: WAIT_CELL.line })}
        </>
      );
    }
    const c = color(job);
    return (
      <>
        <rect x={cx} y={cTop} width={cw} height={cH} rx={6} fill={c.line} />
        {text(cx + cw / 2, cTop + cH / 2 + fs / 3, f.jobs[job]!, { anchor: 'middle', color: '#fff', size: fs + 1, weight: 800 })}
      </>
    );
  })();
  const cpu = (
    <>
      {panel('cpu', C)}
      <g pointerEvents="none">
        {text(cx, C[2] + v.pad + fs - 1, labels.cpu, { size: fs - 1, weight: 800 })}
        {cpuBox}
        {f.cpu.notes.map((n, k) => (
          <g key={k}>{text(cx, noteY(k), say(labels, n), { size: fs - 2, color: job !== null ? color(job).line : MUTED, mono: true })}</g>
        ))}
      </g>
      {ring('cpu', C)}
    </>
  );

  // Zaman çizelgesi.
  const G = v.gantt;
  const gx = G[0] + v.pad + v.label;
  const cell = ganttCellW(v, f.span);
  const rh = ganttRowH(v, f.jobs.length);
  const top = ganttTop(v);
  const rowTop = (r: number) => top + r * rh;
  const status = f.summary ? say(labels, f.summary) : f.event ? `${fill(labels.time, { t: f.time })}  ${say(labels, f.event)}` : fill(labels.time, { t: f.time });
  const axisY = ganttAxis(v);
  const every = f.span > 20 ? 5 : 2;
  const rowNames = [...f.jobs, labels.cpuRow];
  const gantt = (
    <>
      {panel('cizelge', G)}
      <g pointerEvents="none">
        {text(G[0] + v.pad, G[2] + v.pad + fs - 1, status, { size: fs - 1, weight: 800, color: f.done ? GREEN : INK })}
        {rowNames.map((name, r) => (
          <g key={r}>{text(G[0] + v.pad, rowTop(r) + rh / 2 + (fs - 3) / 3, name, { size: fs - 3, weight: 800, color: r < f.jobs.length ? color(r).line : MUTED })}</g>
        ))}
        {/* Henüz gelmemiş işin satırı boş kalır; geliş anı küçük bir üçgendir. */}
        {f.arrivals.map((a, i) => {
          const x = gx + a * cell;
          const y = rowTop(i) + rh - 1;
          return <polygon key={i} points={`${x},${y - 5} ${x - 3},${y} ${x + 3},${y}`} fill={color(i).line} />;
        })}
        {f.cells.flatMap((c, t) => {
          const x = gx + t * cell;
          const out: ReactNode[] = [];
          f.waits[t]!.forEach((w, i) => {
            if (!w) return;
            const gecis = c.kind === 'gecis' && c.job === i;
            out.push(
              <rect key={`w${t}-${i}`} x={x + 1} y={rowTop(i) + 2} width={cell - 2} height={rh - 4} rx={2} fill={gecis ? WAIT_CELL.fill : '#f6f4ef'} stroke={WAIT_CELL.line} strokeOpacity={gecis ? 1 : 0.45} strokeDasharray={WAIT_CELL.dash} />,
            );
          });
          if (c.kind === 'is' && c.job !== null) {
            const col = color(c.job);
            out.push(<rect key={`r${t}`} x={x + 1} y={rowTop(c.job) + 2} width={cell - 2} height={rh - 4} rx={2} fill={col.line} />);
            out.push(<rect key={`c${t}`} x={x + 0.5} y={rowTop(f.jobs.length) + 2} width={cell - 1} height={rh - 4} rx={2} fill={col.line} />);
          } else if (c.kind === 'gecis') {
            out.push(<rect key={`c${t}`} x={x + 1} y={rowTop(f.jobs.length) + 2} width={cell - 2} height={rh - 4} rx={2} fill={WAIT_CELL.fill} stroke={WAIT_CELL.line} strokeDasharray={WAIT_CELL.dash} />);
          }
          return out;
        })}
        <line x1={gx} y1={axisY - fs + 1} x2={gx + f.span * cell} y2={axisY - fs + 1} stroke="#c9c5bc" />
        {Array.from({ length: Math.floor(f.span / every) + 1 }, (_, k) => k * every).map((t) => (
          <g key={t}>
            <line x1={gx + t * cell} y1={axisY - fs - 1} x2={gx + t * cell} y2={axisY - fs + 3} stroke="#a8a49b" />
            {text(gx + t * cell, axisY, t, { size: fs - 3, color: MUTED, mono: true, anchor: 'middle', weight: 600 })}
          </g>
        ))}
      </g>
      {ring('cizelge', G)}
    </>
  );

  // Ölçüt tablosu.
  const T = v.table;
  const { colX } = tableGeometry(v, f.table.cols.length);
  const colLabels = labels.cols as Readonly<Record<string, string>>;
  const table = (
    <>
      {panel('tablo', T)}
      <g pointerEvents="none">
        {f.table.cols.map((c, k) => (
          <g key={c}>{text(colX(k), tableRowY(v, 0), colLabels[c] ?? c, { size: fs - 2, color: MUTED, anchor: 'end' })}</g>
        ))}
        {f.table.rows.map((row, i) => (
          <g key={i}>
            {text(T[0] + v.pad, tableRowY(v, i + 1), f.jobs[i]!, { size: fs - 2, weight: 800, color: color(i).line })}
            {row.map((x, k) => (
              <g key={k}>{text(colX(k), tableRowY(v, i + 1), formatValue(x, lang), { size: fs - 2, mono: true, anchor: 'end', color: x === null ? MUTED : INK, weight: 600 })}</g>
            ))}
          </g>
        ))}
        {f.table.foot ? (
          <g>
            <line x1={T[0] + v.pad} y1={tableRowY(v, f.jobs.length + 1) - fs + 1} x2={T[1] - v.pad} y2={tableRowY(v, f.jobs.length + 1) - fs + 1} stroke={LINE} />
            {text(T[0] + v.pad, tableRowY(v, f.jobs.length + 1), labels.avg, { size: fs - 2, weight: 800 })}
            {f.table.foot.map((x, k) =>
              x === null ? null : <g key={k}>{text(colX(k), tableRowY(v, f.jobs.length + 1), formatValue(x, lang), { size: fs - 2, mono: true, anchor: 'end', weight: 800 })}</g>,
            )}
          </g>
        ) : null}
      </g>
      {ring('tablo', T)}
    </>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={fade}>
        {queue}
        {cpu}
        {gantt}
        {table}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {foot}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
