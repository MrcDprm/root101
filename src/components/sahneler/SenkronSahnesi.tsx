import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  asyncBits,
  BLOCKS,
  byteName,
  cellsOf,
  wordOf,
  DATA,
  efficiency,
  frameAt,
  GAUGE_MAX,
  levelAt,
  percentText,
  receive,
  syncBits,
  textWidth,
  WINDOW,
  wrongOf,
  xOf,
  type Cell,
  type CellKind,
  type Mode,
  type SenkronLayout,
  type Show,
  type Stage,
} from '@/lib/senkron.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f3f1ec';
const WAVE = '#26507a';
const BAD = '#b5452e';
const GOOD = '#2f7a45';
const EXTRA = '#c9772f';
const CELL: Record<CellKind, string> = { baslangic: '#f4d6c9', bitis: '#d3e8d6', bayrak: '#e4dbf1', veri: '#ffffff' };

type Labels = {
  readonly clock: string;
  readonly line: string;
  readonly receiver: string;
  readonly skew: string;
  readonly half: string;
  readonly start: string;
  readonly stop: string;
  readonly flag: string;
  readonly data: string;
  readonly message: string;
  readonly async: string;
  readonly sync: string;
  readonly recovery: string;
  readonly same: string;
  readonly slow: string;
  readonly overhead: string;
  readonly read: string;
  readonly wrong: string;
  readonly wrongOne: string;
  readonly verim: string;
  readonly group: string;
  readonly asyncBar: string;
  readonly syncBar: string;
  readonly percent: string;
  readonly extra: string;
  readonly bits: string;
};

// Sahnede seçilebilen parçalar: gönderenin saati, hat, alıcının saati, okunan baytlar, kayma göstergesi ve verim.
export const SENKRON_PARTS = ['saat', 'hat', 'alici', 'okunan', 'kayma', 'verim'] as const;

type Layer = Mode | 'verim';
const layerOf = (s: Show): Layer => (s === 'bos' ? 'asenkron' : s);

// Senkron ve asenkron iletim: üstte gönderenin saati, ortada hat; her bit türüne göre renklenir, altında değeri yazar.
// Altında alıcının okuma anları: yeşil doğru, kırmızı yanlış okunan bit; mavi üçgen alıcının saatini bir kenarda yeniden
// hizaladığı yerdir. En altta kayma göstergesi: her okumanın bitin ortasından uzaklığı; kesikli çizgi yarım bittir.
export default function SenkronSahnesi({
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
  layout: SenkronLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const sel = selection.selected;
  const num = (x: string) => x.replace(/(\d)\.(\d)/g, `$1${decimal}$2`);
  const fs = v.font;
  const narrow = v.width < 500;
  const opacityOf = (l: Layer) => {
    const a = layerOf(cur.show) === l;
    const b = layerOf(f.prev.show) === l;
    return a ? (b ? 1 : f.fade) : b ? 1 - f.fade : 0;
  };
  const [d0, d1] = v.diagram;
  const [l0, l1] = v.line;
  const [g0, g1] = v.gauge;
  const X = (t: number) => xOf(v, t);
  const pad = (l1 - l0) * 0.2;
  const hi = l0 + pad;
  const lo = l1 - pad;

  // Solan katman seçilemez; parçaları yalnız gösterilen katmanda tıklanır ve sekmeyle ulaşılır.
  const pickOf = (interactive: boolean) => (id: string, children: ReactNode) =>
    interactive ? (
      <Pick id={id} selection={selection}>
        {children}
      </Pick>
    ) : (
      <g aria-hidden="true" pointerEvents="none">
        {children}
      </g>
    );
  const ring = (on: boolean, id: string, x: number, y: number, w: number, h: number) =>
    on && sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;

  const head = (text: string, sub: string) => (
    <g pointerEvents="none" fontFamily={UI}>
      <text x={v.labelX} y={narrow ? 20 : 24} fontSize={fs} fontWeight={800} fill={INK}>
        {text}
      </text>
      <text x={v.width - 12} y={narrow ? 20 : 24} textAnchor="end" fontSize={fs - 1} fontWeight={700} fill={MUTED}>
        {num(sub)}
      </text>
    </g>
  );

  // Renk anahtarı: bit türleri, yan yana.
  const legend = (items: readonly [string, string][]) => {
    const xs = items.reduce<number[]>((acc, [, label]) => [...acc, (acc[acc.length - 1] as number) + 14 + textWidth(label, fs - 3) + 12], [v.labelX]);
    return (
      <g pointerEvents="none" fontFamily={UI}>
        {items.map(([color, label], i) => (
          <g key={label}>
            <rect x={xs[i]} y={v.legendY - 8} width={10} height={10} rx={2} fill={color} stroke="#b9b1a2" strokeWidth={0.8} />
            <text x={(xs[i] as number) + 14} y={v.legendY + 1} fontSize={fs - 3} fontWeight={700} fill={MUTED}>
              {label}
            </text>
          </g>
        ))}
      </g>
    );
  };

  // Hattın dalgası: imlecin ötesi çizilmez.
  const wavePath = (cells: readonly Cell[], to: number) => {
    const from = WINDOW[0];
    if (to <= from) return '';
    const edges = [...new Set(cells.flatMap((c) => [c.start, c.start + 1]))].filter((t) => t > from && t < to).sort((a, b) => a - b);
    let level = levelAt(cells, from);
    const y = (l: number) => (l ? hi : lo).toFixed(1);
    const pts = [`M ${X(from).toFixed(1)} ${y(level)}`];
    for (const e of edges) {
      const next = levelAt(cells, e);
      if (next === level) continue;
      pts.push(`L ${X(e).toFixed(1)} ${y(level)}`, `L ${X(e).toFixed(1)} ${y(next)}`);
      level = next;
    }
    pts.push(`L ${X(to).toFixed(1)} ${y(level)}`);
    return pts.join(' ');
  };

  const lineLayer = (layer: Mode) => {
    const o = opacityOf(layer);
    if (o <= 0) return null;
    const on = layerOf(cur.show) === layer;
    const st = on ? cur : f.prev;
    const pick = pickOf(on);
    const { d, data } = st.p;
    const cells = cellsOf(layer, data);
    const r = receive(layer, data, d);
    const idle = st.show === 'bos';
    const span = WINDOW[1] - WINDOW[0];
    // Kurulumda mesaj bütünüyle görünür ama alıcı okumaz; adımlarda hat imleçle dolar.
    const cursor = idle ? WINDOW[1] : WINDOW[0] + (st === cur ? f.q : 1) * span;
    const seen = idle ? [] : r.samples.filter((s) => s.t <= cursor);
    const shown = cells.filter((c) => c.start < cursor);
    const dataCells = (k: number) => cells.filter((c) => c.byte === k && c.kind === 'veri');
    const bytes = DATA[data];
    const kinds: [string, string][] = layer === 'asenkron' ? [[CELL.baslangic, labels.start], [CELL.veri, labels.data], [CELL.bitis, labels.stop]] : [[CELL.bayrak, labels.flag], [CELL.veri, labels.data]];
    const titleText = idle ? fill(labels.message, { data: wordOf(bytes) }) : layer === 'asenkron' ? labels.async : layer === 'senkron' ? labels.sync : labels.recovery;
    const setup = d === 0 ? labels.same : fill(labels.slow, { d });
    const total = layer === 'asenkron' ? asyncBits(bytes.length) : syncBits(bytes.length);
    const done = !idle && seen.length === r.samples.length;
    const wrong = wrongOf(r).length;
    const gy = (off: number) => g1 - (Math.min(GAUGE_MAX, Math.abs(off)) / GAUGE_MAX) * (g1 - g0);
    const rowH = narrow ? 12 : 16;
    return (
      <g opacity={o}>
        {head(titleText, setup)}
        {legend(kinds)}
        {/* Gönderenin saati: her bit sınırında bir çentik. */}
        {pick('saat', <rect x={d0 - 2} y={v.clockY - rowH / 2} width={d1 - d0 + 4} height={rowH} rx={3} fill="#fbf6e9" />)}
        <g pointerEvents="none" stroke="#8a6d1f" strokeWidth={1}>
          {Array.from({ length: Math.floor(WINDOW[1]) - Math.ceil(WINDOW[0]) + 1 }, (_, i) => {
            const t = Math.ceil(WINDOW[0]) + i;
            return <line key={t} x1={X(t)} y1={v.clockY - 4} x2={X(t)} y2={v.clockY + 4} />;
          })}
        </g>
        {pick(
          'hat',
          <>
            <rect x={d0 - 2} y={l0 - 2} width={d1 - d0 + 4} height={l1 - l0 + 4} rx={4} fill="#fbfaf6" />
            {shown.map((c, i) => (
              <rect key={i} x={X(c.start)} y={l0} width={Math.max(0, X(Math.min(c.start + 1, cursor)) - X(c.start))} height={l1 - l0} fill={CELL[c.kind]} stroke="#d8d0c1" strokeWidth={0.6} />
            ))}
          </>,
        )}
        <g pointerEvents="none">
          <path d={wavePath(cells, Math.min(cursor, WINDOW[1]))} fill="none" stroke={WAVE} strokeWidth={2} />
          {shown.map((c, i) => (
            <text key={i} x={(X(c.start) + X(c.start + 1)) / 2} y={v.valuesY} textAnchor="middle" fontFamily={MONO} fontSize={fs - 4} fill={c.kind === 'veri' ? INK : MUTED}>
              {c.level}
            </text>
          ))}
          {bytes.map((b, k) => {
            const dc = dataCells(k);
            const x = (X((dc[0] as Cell).start) + X((dc[7] as Cell).start + 1)) / 2;
            return (
              <text key={k} x={x} y={v.sentY} textAnchor="middle" fontFamily={MONO} fontSize={fs - 1} fontWeight={800} fill={INK} opacity={(dc[0] as Cell).start < cursor ? 1 : 0.35}>
                {byteName(b)}
              </text>
            );
          })}
        </g>
        {/* Alıcının saati: okuma anları. */}
        {pick('alici', <rect x={d0 - 2} y={v.receiverY - rowH / 2} width={d1 - d0 + 4} height={rowH} rx={3} fill="#eef2f7" />)}
        <g pointerEvents="none">
          {seen.map((s, i) => {
            const x = X(s.t);
            const ok = s.got === s.want;
            return (
              <g key={i}>
                <line x1={x} y1={l0} x2={x} y2={v.receiverY} stroke={MUTED} strokeWidth={0.7} strokeDasharray="2 2" opacity={0.6} />
                <line x1={x} y1={v.receiverY - 5} x2={x} y2={v.receiverY + 5} stroke={ok ? GOOD : BAD} strokeWidth={1.8} />
                <circle cx={x} cy={s.got ? hi : lo} r={narrow ? 2.2 : 2.8} fill={ok ? GOOD : BAD} />
                {s.aligned && <path d={`M ${x - 3.5} ${v.receiverY - 11} L ${x + 3.5} ${v.receiverY - 11} L ${x} ${v.receiverY - 6} Z`} fill={HIGHLIGHT} />}
              </g>
            );
          })}
        </g>
        {/* Okunan baytlar: baytın bütün bitleri okununca. */}
        {pick('okunan', <rect x={d0 - 2} y={v.readY - fs} width={d1 - d0 + 4} height={fs + 6} rx={3} fill={PAPER} />)}
        <g pointerEvents="none">
          {bytes.map((b, k) => {
            const own = r.samples.filter((s) => s.byte === k && s.kind === 'veri');
            if (own.length < 8 || !own.every((s) => seen.includes(s))) return null;
            const got = r.bytes[k] as number;
            const x = (X((own[0] as { t: number }).t) + X((own[7] as { t: number }).t)) / 2;
            return (
              <text key={k} x={x} y={v.readY} textAnchor="middle" fontFamily={MONO} fontSize={fs - 1} fontWeight={800} fill={got === b ? GOOD : BAD}>
                {byteName(got)}
              </text>
            );
          })}
        </g>
        {/* Kayma göstergesi. */}
        {pick('kayma', <rect x={d0 - 2} y={g0 - 2} width={d1 - d0 + 4} height={g1 - g0 + 4} rx={3} fill="#fbfaf6" />)}
        <g pointerEvents="none">
          <line x1={d0} y1={g1} x2={d1} y2={g1} stroke="#b9b1a2" strokeWidth={1} />
          <line x1={d0} y1={gy(0.5)} x2={d1} y2={gy(0.5)} stroke={BAD} strokeWidth={1} strokeDasharray="4 3" opacity={0.7} />
          {/* Kayma soldan büyüdüğü için yazı solda çubuklara değmez. */}
          <text x={d0 + 4} y={gy(0.5) - 4} fontFamily={UI} fontSize={fs - 3} fontWeight={700} fill={BAD} opacity={0.85}>
            {labels.half}
          </text>
          {seen.map((s, i) => (
            <line key={i} x1={X(s.t)} y1={g1} x2={X(s.t)} y2={gy(s.offset)} stroke={Math.abs(s.offset) > 0.5 ? BAD : WAVE} strokeWidth={narrow ? 2 : 2.6} />
          ))}
        </g>
        <g pointerEvents="none" fontFamily={UI} fontSize={fs - 2} fontWeight={700} fill={INK}>
          <text x={v.labelX} y={v.clockY + fs * 0.35}>
            {labels.clock}
          </text>
          <text x={v.labelX} y={(l0 + l1) / 2 + fs * 0.35}>
            {labels.line}
          </text>
          <text x={v.labelX} y={v.receiverY + fs * 0.35}>
            {labels.receiver}
          </text>
          <text x={v.labelX} y={(g0 + g1) / 2 + fs * 0.35}>
            {labels.skew}
          </text>
          <text x={d0} y={v.footY} fill={MUTED}>
            {fill(labels.overhead, { bits: total, data: bytes.length * 8 })}
          </text>
          <text x={d1} y={v.footY} textAnchor="end" fill={done ? (wrong ? BAD : GOOD) : MUTED} fontWeight={800}>
            {done ? (wrong === 0 ? fill(labels.read, { got: wordOf(r.bytes) }) : wrong === 1 ? labels.wrongOne : fill(labels.wrong, { n: wrong })) : ''}
          </text>
        </g>
        {ring(on, 'saat', d0 - 2, v.clockY - rowH / 2, d1 - d0 + 4, rowH)}
        {ring(on, 'hat', d0 - 2, l0 - 2, d1 - d0 + 4, l1 - l0 + 4)}
        {ring(on, 'alici', d0 - 2, v.receiverY - rowH / 2, d1 - d0 + 4, rowH)}
        {ring(on, 'okunan', d0 - 2, v.readY - fs, d1 - d0 + 4, fs + 6)}
        {ring(on, 'kayma', d0 - 2, g0 - 2, d1 - d0 + 4, g1 - g0 + 4)}
      </g>
    );
  };

  // Verim: aynı veri iki yolda kaç bit tutar; çubuklar gruptaki en uzun yola göre ölçeklenir.
  const verim = (() => {
    const o = opacityOf('verim');
    if (o <= 0) return null;
    const on = cur.show === 'verim';
    const pick = pickOf(on);
    const grow = on ? f.q : 1;
    const labelW = Math.max(textWidth(labels.asyncBar, fs - 1), textWidth(labels.syncBar, fs - 1)) + 10;
    const bx = v.labelX + labelW;
    const pctW = narrow ? 48 : 62;
    const bw = v.width - 12 - pctW - bx;
    const bh = narrow ? 16 : 22;
    const groups = narrow ? [70, 160] : [100, 238];
    const gap = narrow ? 26 : 40;
    const top = groups[0] as number;
    const bottom = (groups[1] as number) + 18 + gap + bh;
    return (
      <g opacity={o}>
        {head(labels.verim, '')}
        {legend([
          [WAVE, labels.data],
          [EXTRA, labels.extra],
        ])}
        {pick('verim', <rect x={v.labelX - 6} y={top - 22} width={v.width - v.labelX - 6} height={bottom - top + 34} rx={8} fill="#fff" fillOpacity={0.6} />)}
        <g pointerEvents="none" fontFamily={UI}>
          {BLOCKS.map((n, gi) => {
            const y0 = groups[gi] as number;
            const rows = [
              { name: labels.asyncBar, bits: asyncBits(n) },
              { name: labels.syncBar, bits: syncBits(n) },
            ];
            const max = Math.max(...rows.map((x) => x.bits));
            return (
              <g key={n}>
                <text x={v.labelX} y={y0} fontSize={fs - 1} fontWeight={800} fill={INK}>
                  {fill(labels.group, { n })}
                </text>
                {rows.map((row, i) => {
                  const y = y0 + 14 + i * gap;
                  const w = (row.bits / max) * bw * grow;
                  const dw = w * efficiency(row.bits, n);
                  return (
                    <g key={i}>
                      <text x={v.labelX} y={y + bh * 0.72} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
                        {row.name}
                      </text>
                      <rect x={bx} y={y} width={bw} height={bh} rx={3} fill="#ebe6db" />
                      <rect x={bx} y={y} width={Math.max(0, dw)} height={bh} fill={WAVE} />
                      <rect x={bx + dw} y={y} width={Math.max(0, w - dw)} height={bh} fill={EXTRA} />
                      <text x={bx + 6} y={y + bh * 0.7} fontFamily={MONO} fontSize={fs - 3} fontWeight={700} fill="#fff" opacity={grow}>
                        {fill(labels.bits, { n: row.bits })}
                      </text>
                      <text x={bx + bw + 8} y={y + bh * 0.72} fontFamily={MONO} fontSize={fs - 1} fontWeight={800} fill={INK}>
                        {num(fill(labels.percent, { e: percentText(efficiency(row.bits, n)) }))}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
        {ring(on, 'verim', v.labelX - 6, top - 22, v.width - v.labelX - 6, bottom - top + 34)}
      </g>
    );
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      {lineLayer('asenkron')}
      {lineLayer('senkron')}
      {lineLayer('kurtarma')}
      {verim}
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
