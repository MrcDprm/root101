import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  BYTES,
  bitOf,
  byteName,
  FAST_SERIAL,
  frameAt,
  bitRateText,
  freqText,
  lengthText,
  maxParallelHz,
  offsetNs,
  parallelNs,
  readParallel,
  rowY,
  serialNs,
  serialRowY,
  tickNs,
  timeText,
  windowTicks,
  WIRES,
  type SeriLayout,
  type Show,
  type Stage,
} from '@/lib/seri.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f3f1ec';
const ONE = '#1f5f8b';
const WAVE = '#1f5f8b';
const CLOCK = '#8a6d1f';
const BAD = '#b5452e';
const GOOD = '#2f7a45';
const RIBBON = '#e3ddd1';

type Labels = {
  readonly clock: string;
  readonly data: string;
  readonly sender: string;
  readonly reader: string;
  readonly message: string;
  readonly parallel: string;
  readonly serial: string;
  readonly setup: string;
  readonly tick: string;
  readonly time: string;
  readonly done: string;
  readonly cmpTitle: string;
  readonly cmpParallel: string;
  readonly cmpSerial: string;
  readonly cmpParallelWires: string;
  readonly cmpSerialWires: string;
};

// Sahnede seçilebilen parçalar: gönderen, kablo, saat teli, zamanlama, okunan baytlar ve karşılaştırma.
export const SERI_PARTS = ['gonderen', 'kablo', 'saat', 'zamanlama', 'alici', 'karsilastirma'] as const;

type Layer = 'paralel' | 'seri' | 'karsilastir';
const layerOf = (s: Show): Layer => (s === 'bos' ? 'paralel' : s);

// Seri ve paralel iletim: solda gönderenin iki baytı, D0'dan D7'ye satır satır. Ortada kablo: paralelde 8 veri teli ve
// saat teli, seride tek tel. Sağda alıcının gördüğü zamanlama; her tel bir satır, kesikli çizgiler alıcının okuduğu
// anlar. Paralelde her telin dalgası kendi kaymasıyla kayar; yarım tiki aşan tel komşu tikin bitini okutur. En sağda
// okunan bitler ve baytlar; yanlış okunan bit kırmızıdır.
export default function SeriSahnesi({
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
  layout: SeriLayout;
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
  const [s0, s1] = v.sender;
  const [r0, r1] = v.reader;
  const [k0, k1] = v.cable;
  const cell = v.cell;
  const rh = v.row;
  const amp = rh * 0.28;

  // Bir katmanın zaman ekseni: tik 0 mesajın ilk tikidir; pencere bir boş tikle başlar.
  const axis = (show: 'paralel' | 'seri', st: Stage) => {
    const T = tickNs(st.p.f);
    const W = windowTicks(show);
    const X = (t: number) => d0 + ((t / T + 1) / W) * (d1 - d0);
    const live = st.show !== 'bos';
    const cursor = live ? (-1 + f.q * W) * T : -T;
    return { T, W, X, cursor, live };
  };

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

  const cells = (pick: ReturnType<typeof pickOf>, on: boolean, showBit: (k: number, i: number) => boolean, mark: (k: number, i: number) => string | null, x0: number, x1: number, id: 'gonderen' | 'alici', bits: (k: number, i: number) => number) => {
    const out: ReactNode[] = [];
    const texts: ReactNode[] = [];
    for (let k = 0; k < BYTES.length; k++) {
      const cx = k === 0 ? x0 : x1;
      for (let i = 0; i < WIRES; i++) {
        const y = rowY(v, i + 1);
        const shown = showBit(k, i);
        const b = bits(k, i);
        const m = mark(k, i);
        out.push(
          <rect key={`${k}-${i}`} x={cx - cell / 2} y={y - cell / 2 + 1} width={cell} height={cell - 2} rx={3} fill={!shown ? '#fbfaf6' : b === 1 ? ONE : '#fff'} stroke={m ?? '#c9c1b2'} strokeWidth={m ? 2 : 1} />,
        );
        if (shown)
          texts.push(
            <text key={`${k}-${i}`} x={cx} y={y + fs * 0.32} textAnchor="middle" fontFamily={MONO} fontSize={fs - 3} fontWeight={700} fill={b === 1 ? '#fff' : INK}>
              {b}
            </text>,
          );
      }
    }
    const top = rowY(v, 1) - cell / 2;
    const bottom = rowY(v, WIRES) + cell / 2;
    return (
      <>
        {pick(
          id,
          <>
            <rect x={x0 - cell / 2 - 3} y={top - 3} width={x1 - x0 + cell + 6} height={bottom - top + 6} rx={6} fill="#fff" fillOpacity={0} />
            {out}
          </>,
        )}
        <g pointerEvents="none">{texts}</g>
        {on && sel === id && <rect x={x0 - cell / 2 - 6} y={top - 6} width={x1 - x0 + cell + 12} height={bottom - top + 12} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      </>
    );
  };

  // Dijital dalga: seviye değişimleri verilen anlarda; imlecin ötesi çizilmez.
  const wavePath = (y: number, levels: (t: number) => number, edges: number[], X: (t: number) => number, from: number, to: number) => {
    if (to <= from) return '';
    const hi = y - amp;
    const lo = y + amp;
    const pts: string[] = [];
    let level = levels(from + 1e-9);
    pts.push(`M ${X(from).toFixed(1)} ${(level ? hi : lo).toFixed(1)}`);
    for (const e of edges.filter((e) => e > from && e < to).sort((a, b) => a - b)) {
      pts.push(`L ${X(e).toFixed(1)} ${(level ? hi : lo).toFixed(1)}`);
      level = levels(e + 1e-9);
      pts.push(`L ${X(e).toFixed(1)} ${(level ? hi : lo).toFixed(1)}`);
    }
    pts.push(`L ${X(to).toFixed(1)} ${(level ? hi : lo).toFixed(1)}`);
    return pts.join(' ');
  };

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

  const columnHeads = (readChars: readonly string[] | null, wrong: readonly boolean[]) => {
    const y0 = rowY(v, 0) - (narrow ? 2 : 4);
    return (
      <g pointerEvents="none" fontFamily={UI}>
        <text x={(s0 + s1) / 2} y={y0 - fs - 2} textAnchor="middle" fontSize={fs - 2} fontWeight={700} fill={MUTED}>
          {labels.sender}
        </text>
        {BYTES.map((b, k) => (
          <text key={k} x={k === 0 ? s0 : s1} y={y0} textAnchor="middle" fontFamily={MONO} fontSize={fs - 1} fontWeight={800} fill={INK}>
            {byteName(b)}
          </text>
        ))}
        <text x={(r0 + r1) / 2} y={y0 - fs - 2} textAnchor="middle" fontSize={fs - 2} fontWeight={700} fill={MUTED}>
          {labels.reader}
        </text>
        {readChars?.map((c, k) => (
          <text key={k} x={k === 0 ? r0 : r1} y={y0} textAnchor="middle" fontFamily={MONO} fontSize={c.length > 1 ? fs - 4 : fs - 1} fontWeight={800} fill={wrong[k] ? BAD : GOOD}>
            {c}
          </text>
        ))}
      </g>
    );
  };

  // Paralel katman: saat satırı ve 8 veri satırı.
  const parallel = (() => {
    const o = opacityOf('paralel');
    if (o <= 0) return null;
    const on = layerOf(cur.show) === 'paralel';
    const st = on ? cur : f.prev;
    const pick = pickOf(on);
    const { T, W, X, cursor, live } = axis('paralel', st);
    const { L } = st.p;
    const got = readParallel(st.p.f, L);
    const sampled = (k: number) => live && cursor >= k * T + T / 2;
    const rows: ReactNode[] = [];
    // Saat: her tikin ilk yarısında yüksek; alıcı düşen kenarda, tikin ortasında okur.
    const yc = rowY(v, 0);
    const clockEdges = Array.from({ length: W + 1 }, (_, j) => [(j - 1) * T, (j - 1) * T + T / 2]).flat();
    const clockLevel = (t: number) => (((t / T) % 1) + 1) % 1 < 0.5 ? 1 : 0;
    const tEnd = live ? Math.min(cursor, (W - 1) * T) : -T;
    rows.push(<path key="saat" d={wavePath(yc, clockLevel, clockEdges, X, -T, tEnd)} fill="none" stroke={CLOCK} strokeWidth={2} />);
    for (let i = 0; i < WIRES; i++) {
      const y = rowY(v, i + 1);
      const dt = offsetNs(i, L);
      const level = (t: number) => {
        const k = Math.floor((t - dt) / T);
        return k >= 0 && k < BYTES.length ? bitOf(BYTES[k] as number, i) : 0;
      };
      const edges = Array.from({ length: BYTES.length + 1 }, (_, k) => k * T + dt);
      rows.push(<path key={`d${i}`} d={wavePath(y, level, edges, X, -T, tEnd)} fill="none" stroke={WAVE} strokeWidth={2} />);
      for (let k = 0; k < BYTES.length; k++) {
        if (!sampled(k)) continue;
        const ok = bitOf(got[k] as number, i) === bitOf(BYTES[k] as number, i);
        const b = bitOf(got[k] as number, i);
        rows.push(<circle key={`s${i}-${k}`} cx={X(k * T + T / 2)} cy={b ? y - amp : y + amp} r={3.4} fill={ok ? GOOD : BAD} />);
      }
    }
    const samples = BYTES.map((_, k) => (
      <line key={k} x1={X(k * T + T / 2)} y1={yc - rh / 2} x2={X(k * T + T / 2)} y2={rowY(v, WIRES) + rh / 2} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" opacity={sampled(k) ? 0.9 : 0.25} />
    ));
    const wrong = BYTES.map((b, k) => got[k] !== b);
    const done = live && cursor >= (BYTES.length - 1) * T + T / 2;
    return (
      <g opacity={o}>
        {head(st.show === 'bos' ? labels.message : labels.parallel, fill(labels.setup, { f: freqText(st.p.f), L: lengthText(L) }))}
        {pick(
          'kablo',
          <>
            <rect x={k0} y={yc - rh / 2 + 2} width={k1 - k0} height={WIRES * rh + rh - 4} rx={4} fill={RIBBON} />
            {Array.from({ length: WIRES + 1 }, (_, r) => (
              <line key={r} x1={k0} y1={rowY(v, r)} x2={k1} y2={rowY(v, r)} stroke={r === 0 ? CLOCK : '#9b9283'} strokeWidth={1.6} />
            ))}
          </>,
        )}
        <g pointerEvents="none">
          {Array.from({ length: WIRES + 1 }, (_, r) => (
            <g key={r}>
              <line x1={s1 + cell / 2 + 2} y1={rowY(v, r)} x2={k0} y2={rowY(v, r)} stroke="#b9b1a2" strokeWidth={1} opacity={r === 0 ? 0 : 1} />
              <line x1={k1} y1={rowY(v, r)} x2={d0 - 4} y2={rowY(v, r)} stroke="#b9b1a2" strokeWidth={1} />
            </g>
          ))}
        </g>
        {pick('zamanlama', <rect x={d0 - 4} y={rowY(v, 1) - rh / 2} width={d1 - d0 + 8} height={WIRES * rh} rx={4} fill="#fff" />)}
        {pick('saat', <rect x={d0 - 4} y={yc - rh / 2 + 1} width={d1 - d0 + 8} height={rh - 2} rx={4} fill="#fbf6e9" />)}
        <g pointerEvents="none">
          {samples}
          {rows}
        </g>
        {cells(
          pick,
          on,
          () => true,
          (k) => (live && cursor >= k * T && cursor < (k + 1) * T ? HIGHLIGHT : null),
          s0,
          s1,
          'gonderen',
          (k, i) => bitOf(BYTES[k] as number, i),
        )}
        {cells(
          pick,
          on,
          (k) => sampled(k),
          (k, i) => (sampled(k) && bitOf(got[k] as number, i) !== bitOf(BYTES[k] as number, i) ? BAD : null),
          r0,
          r1,
          'alici',
          (k, i) => bitOf(got[k] as number, i),
        )}
        {columnHeads(
          BYTES.map((_, k) => (sampled(k) ? byteName(got[k] as number) : '')),
          wrong,
        )}
        <g pointerEvents="none" fontFamily={UI} fontSize={fs - 2} fontWeight={700}>
          <text x={v.labelX} y={yc + fs * 0.35} fill={CLOCK}>
            {labels.clock}
          </text>
          {Array.from({ length: WIRES }, (_, i) => (
            <text key={i} x={v.labelX} y={rowY(v, i + 1) + fs * 0.35} fontFamily={MONO} fill={INK}>
              {`D${i}`}
            </text>
          ))}
          <text x={d0} y={v.footY} fill={MUTED}>
            {num(fill(labels.tick, { T: timeText(T) }))}
          </text>
          <text x={d1} y={v.footY} textAnchor="end" fill={done ? INK : MUTED} fontWeight={800}>
            {done ? num(fill(labels.done, { t: timeText(parallelNs(st.p.f)) })) : labels.time}
          </text>
        </g>
        {on && sel === 'kablo' && <rect x={k0 - 4} y={yc - rh / 2 - 2} width={k1 - k0 + 8} height={WIRES * rh + rh + 4} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
        {on && sel === 'zamanlama' && <rect x={d0 - 7} y={rowY(v, 1) - rh / 2 - 3} width={d1 - d0 + 14} height={WIRES * rh + 6} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
        {on && sel === 'saat' && <rect x={d0 - 7} y={yc - rh / 2 - 2} width={d1 - d0 + 14} height={rh + 4} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      </g>
    );
  })();

  // Seri katman: tek tel; 16 bit sırayla, önce O'nun D0'ı.
  const serial = (() => {
    const o = opacityOf('seri');
    if (o <= 0) return null;
    const on = layerOf(cur.show) === 'seri';
    const st = on ? cur : f.prev;
    const pick = pickOf(on);
    const { T, W, X, cursor, live } = axis('seri', st);
    const n = BYTES.length * WIRES;
    const bitAt = (j: number) => bitOf(BYTES[Math.floor(j / WIRES)] as number, j % WIRES);
    const ys = serialRowY(v);
    const tEnd = live ? Math.min(cursor, (W - 1) * T) : -T;
    const level = (t: number) => {
      const j = Math.floor(t / T);
      return j >= 0 && j < n ? bitAt(j) : 0;
    };
    const edges = Array.from({ length: n + 1 }, (_, j) => j * T);
    const sampledBits = live ? Math.max(0, Math.min(n, Math.floor((cursor - T / 2) / T) + 1)) : 0;
    const sending = live ? Math.floor(cursor / T) : -1;
    const dots = Array.from({ length: sampledBits }, (_, j) => <circle key={j} cx={X(j * T + T / 2)} cy={bitAt(j) ? ys - amp : ys + amp} r={2.6} fill={GOOD} />);
    const ticks = Array.from({ length: n }, (_, j) => (
      <line key={j} x1={X(j * T + T / 2)} y1={ys - rh * 0.6} x2={X(j * T + T / 2)} y2={ys + rh * 0.6} stroke={MUTED} strokeWidth={0.8} strokeDasharray="2 2" opacity={j < sampledBits ? 0.8 : 0.2} />
    ));
    // Gönderenden tele ve telden okunana giden ince çizgiler: bitler tek sıraya dizilir, alıcıda yeniden baytlara ayrılır.
    const fan: ReactNode[] = [];
    for (let k = 0; k < BYTES.length; k++)
      for (let i = 0; i < WIRES; i++) {
        const y = rowY(v, i + 1);
        const j = k * WIRES + i;
        const hot = j === sending;
        fan.push(<line key={`a${j}`} x1={(k === 0 ? s0 : s1) + cell / 2} y1={y} x2={k0} y2={ys} stroke={hot ? HIGHLIGHT : '#d4ccbd'} strokeWidth={hot ? 1.8 : 0.8} opacity={k === 0 || hot ? 1 : 0.6} />);
      }
    const doneAll = sampledBits >= n;
    return (
      <g opacity={o}>
        {head(labels.serial, fill(labels.setup, { f: bitRateText(st.p.f), L: lengthText(st.p.L) }))}
        <g pointerEvents="none">{fan}</g>
        {pick(
          'kablo',
          <>
            <rect x={k0} y={ys - 6} width={k1 - k0} height={12} rx={6} fill={RIBBON} />
            <line x1={k0} y1={ys} x2={k1} y2={ys} stroke="#9b9283" strokeWidth={2} />
          </>,
        )}
        <line x1={k1} y1={ys} x2={d0 - 4} y2={ys} stroke="#b9b1a2" strokeWidth={1} pointerEvents="none" />
        {pick('zamanlama', <rect x={d0 - 4} y={ys - rh} width={d1 - d0 + 8} height={rh * 2} rx={4} fill="#fff" />)}
        <g pointerEvents="none">
          {ticks}
          <path d={wavePath(ys, level, edges, X, -T, tEnd)} fill="none" stroke={WAVE} strokeWidth={2} />
          {dots}
        </g>
        {cells(
          pick,
          on,
          () => true,
          (k, i) => (k * WIRES + i === sending ? HIGHLIGHT : null),
          s0,
          s1,
          'gonderen',
          (k, i) => bitOf(BYTES[k] as number, i),
        )}
        {cells(
          pick,
          on,
          (k, i) => k * WIRES + i < sampledBits,
          () => null,
          r0,
          r1,
          'alici',
          (k, i) => bitOf(BYTES[k] as number, i),
        )}
        {columnHeads(
          BYTES.map((b, k) => (sampledBits >= (k + 1) * WIRES ? byteName(b) : '')),
          [false, false],
        )}
        <g pointerEvents="none" fontFamily={UI} fontSize={fs - 2} fontWeight={700}>
          <text x={(k0 + k1) / 2} y={ys - (narrow ? 9 : 12)} textAnchor="middle" fill={INK}>
            {labels.data}
          </text>
          {Array.from({ length: WIRES }, (_, i) => (
            <text key={i} x={v.labelX} y={rowY(v, i + 1) + fs * 0.35} fontFamily={MONO} fill={MUTED} opacity={0.8}>
              {`D${i}`}
            </text>
          ))}
          <text x={d0} y={v.footY} fill={MUTED}>
            {num(fill(labels.tick, { T: timeText(T) }))}
          </text>
          <text x={d1} y={v.footY} textAnchor="end" fill={doneAll ? INK : MUTED} fontWeight={800}>
            {doneAll ? num(fill(labels.done, { t: timeText(serialNs(st.p.f)) })) : labels.time}
          </text>
        </g>
        {on && sel === 'kablo' && <rect x={k0 - 4} y={ys - 10} width={k1 - k0 + 8} height={20} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
        {on && sel === 'zamanlama' && <rect x={d0 - 7} y={ys - rh - 3} width={d1 - d0 + 14} height={rh * 2 + 6} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      </g>
    );
  })();

  // Karşılaştırma: paralel yol bu kabloda hatasız çalıştığı en yüksek saatte, seri yol 8 Gbit/s hızla; çubuklar süreyle orantılı.
  const compare = (() => {
    const o = opacityOf('karsilastir');
    if (o <= 0) return null;
    const on = cur.show === 'karsilastir';
    const st = on ? cur : f.prev;
    const pick = pickOf(on);
    const fmax = maxParallelHz(st.p.L);
    const tp = parallelNs(fmax);
    const ts = serialNs(FAST_SERIAL);
    const max = Math.max(tp, ts);
    const x0 = v.labelX;
    const x1 = v.width - 12;
    const barX = x0;
    const barW = x1 - x0 - (narrow ? 64 : 80);
    const y1 = narrow ? 92 : 128;
    const y2 = narrow ? 186 : 268;
    const grow = cur.show === 'karsilastir' ? f.q : 1;
    const ribbon = narrow ? 60 : 90;
    const bar = (y: number, label: string, t: number, color: string, wires: number, note: string) => (
      <g>
        <text x={barX} y={y - 14} fontFamily={UI} fontSize={fs} fontWeight={800} fill={INK} pointerEvents="none">
          {num(label)}
        </text>
        <rect x={barX} y={y - 4} width={barW} height={18} rx={4} fill="#ebe6db" />
        <rect x={barX} y={y - 4} width={Math.max(3, (t / max) * barW * grow)} height={18} rx={4} fill={color} />
        <text x={barX + barW + 8} y={y + 10} fontFamily={MONO} fontSize={fs} fontWeight={800} fill={INK} pointerEvents="none">
          {num(timeText(t))}
        </text>
        {Array.from({ length: wires }, (_, i) => (
          <line key={i} x1={barX} y1={y + 24 + i * 3} x2={barX + ribbon} y2={y + 24 + i * 3} stroke={i === 0 && wires > 1 ? CLOCK : '#9b9283'} strokeWidth={1.4} pointerEvents="none" />
        ))}
        <text x={barX + ribbon + 8} y={y + 24 + (wires - 1) * 1.5 + (fs - 2) * 0.35} fontFamily={UI} fontSize={fs - 2} fontWeight={700} fill={MUTED} pointerEvents="none">
          {note}
        </text>
      </g>
    );
    return (
      <g opacity={o}>
        {head(fill(labels.cmpTitle, { L: lengthText(st.p.L) }), '')}
        {pick('karsilastirma', <rect x={x0 - 6} y={y1 - 34} width={x1 - x0 + 12} height={y2 - y1 + 80} rx={8} fill="#fff" fillOpacity={0.6} />)}
        {bar(y1, fill(labels.cmpParallel, { f: freqText(fmax) }), tp, WAVE, WIRES + 1, labels.cmpParallelWires)}
        {bar(y2, fill(labels.cmpSerial, { f: bitRateText(FAST_SERIAL) }), ts, GOOD, 1, labels.cmpSerialWires)}
        {on && sel === 'karsilastirma' && <rect x={x0 - 9} y={y1 - 37} width={x1 - x0 + 18} height={y2 - y1 + 86} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      </g>
    );
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      {parallel}
      {serial}
      {compare}
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
