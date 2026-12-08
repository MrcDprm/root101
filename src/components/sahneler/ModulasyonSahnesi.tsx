import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  bitRate,
  bitsPerSymbol,
  bitsText,
  carrierAt,
  constellation,
  frameAt,
  MESSAGE,
  minDistance,
  numText,
  rateText,
  SIGMA,
  STAR_RANGE,
  symbolsOf,
  trials,
  TRIALS,
  WAVE_NOISE,
  WAVE_SAMPLES,
  waveAt,
  type ModLayout,
  type Noise,
  type Point,
  type Scheme,
  type Stage,
} from '@/lib/modulasyon.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f3f1ec';
const WAVE = '#7a2e5c';
const CARRIER_INK = '#b9a9b3';
const BAD = '#b5452e';
const GOOD = '#2f7a45';
const SYMBOL_TINT = ['#f6eef3', '#fbf8fa'];

type Labels = {
  readonly bits: string;
  readonly wave: string;
  readonly message: string;
  readonly carrier: string;
  readonly received: string;
  readonly carrierName: string;
  readonly carrierInfo: string;
  readonly carrierBits: string;
  readonly perSymbol: string;
  readonly perSymbolOne: string;
  readonly rate: string;
  readonly distance: string;
  readonly noise: string;
  readonly errors: string;
  readonly schemes: Readonly<Record<Scheme, string>>;
  readonly short: Readonly<Record<Scheme, string>>;
  readonly noises: Readonly<Record<Noise, string>>;
};

// Sahnede seçilebilen parçalar: bitler, dalga, yıldız diyagramı ve bilgi kutusu.
export const MOD_PARTS = ['bitler', 'dalga', 'yildiz', 'bilgi'] as const;

// Modülasyon: üstte mesajın bitleri, sembollere bölünmüş. Altında dalga: kesikli gri çizgi taşıyıcı, renkli çizgi
// gönderilen ya da alınan dalga; imleç soldan sağa ilerler. Altta solda yıldız diyagramı: içi boş daireler yöntemin
// sembolleri, dolu daire o an gönderilen sembol; gürültü adımında küçük noktalar alınan semboller, kırmızısı yanlış
// çözülendir ve kesikli çizgiler alıcının karar sınırlarıdır. Sağda yöntemin bilgisi.
export default function ModulasyonSahnesi({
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
  layout: ModLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const sel = selection.selected;
  const num = (x: string) => x.replace(/(\d)\.(\d)/g, `$1${decimal}$2`);
  const fs = v.font;
  const narrow = v.width < 500;
  const { s, noise } = st.p;
  const idle = st.show === 'bos';
  const noisy = st.show === 'gurultu';
  const k = bitsPerSymbol(s);
  const [x0, x1, y0, y1] = v.wave;
  const bitW = (x1 - x0) / MESSAGE.length;
  const X = (t: number) => x0 + t * bitW;
  const mid = (y0 + y1) / 2;
  const amp = (y1 - y0) * 0.4;
  const [cx, cy, R] = v.star;
  const unit = R / STAR_RANGE;
  const P = (p: Point) => [cx + p.i * unit, cy - p.q * unit] as const;
  // Dalga adımında imleç mesajın sonuna kadar gider; kurulumda ve gürültüde dalga baştan tamdır.
  const cursor = noisy || idle ? MESSAGE.length : f.q * MESSAGE.length;
  const symbols = symbolsOf(s);
  const currentSymbol = idle ? -1 : Math.min(symbols.length - 1, Math.floor(cursor / k));

  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, x: number, y: number, w: number, h: number) =>
    sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;

  // Dalga yolu: t, 0 ile imleç arası; gürültü adımında örneklere gürültü biner.
  const path = (value: (t: number) => number, to: number, withNoise: boolean) => {
    if (to <= 0) return '';
    const n = Math.max(1, Math.round((to / MESSAGE.length) * WAVE_SAMPLES));
    const sigma = withNoise ? SIGMA[noise] : 0;
    return Array.from({ length: n + 1 }, (_, j) => {
      const t = (j / n) * to;
      const y = value(t) + sigma * 0.8 * (WAVE_NOISE[Math.round((t / MESSAGE.length) * WAVE_SAMPLES)] as number);
      return `${j === 0 ? 'M' : 'L'} ${X(t).toFixed(1)} ${(mid - Math.max(-1.25, Math.min(1.25, y)) * amp).toFixed(1)}`;
    }).join(' ');
  };

  const head = (
    <g pointerEvents="none" fontFamily={UI}>
      <text x={v.labelX} y={narrow ? 20 : 24} fontSize={fs} fontWeight={800} fill={INK}>
        {fill(labels.message, { bits: bitsText(MESSAGE) })}
      </text>
      <text x={v.width - 12} y={narrow ? 20 : 24} textAnchor="end" fontSize={fs - 1} fontWeight={700} fill={MUTED}>
        {idle ? labels.carrier : labels.short[s]}
      </text>
    </g>
  );

  // Bit satırı: her sembolün bitleri bir kutuda; gönderilen sembol vurgulanır.
  const bitRow = (
    <>
      {pick(
        'bitler',
        <>
          <rect x={x0 - 2} y={v.bitsY - fs} width={x1 - x0 + 4} height={fs + 6} rx={3} fill={PAPER} />
          {!idle &&
            symbols.map((_, n) => (
              <rect key={n} x={X(n * k) + 1} y={v.bitsY - fs + 1} width={k * bitW - 2} height={fs + 4} rx={3} fill={n === currentSymbol && !noisy ? '#ead7e3' : (SYMBOL_TINT[n % 2] as string)} stroke="#d9c9d3" strokeWidth={0.8} />
            ))}
        </>,
      )}
      <g pointerEvents="none" fontFamily={MONO} fontSize={fs - 1} fontWeight={800}>
        {MESSAGE.map((b, i) => (
          <text key={i} x={X(i + 0.5)} y={v.bitsY} textAnchor="middle" fill={INK}>
            {b}
          </text>
        ))}
      </g>
    </>
  );

  const waveBox = (
    <>
      {pick('dalga', <rect x={x0 - 2} y={y0} width={x1 - x0 + 4} height={y1 - y0} rx={4} fill="#fff" />)}
      <g pointerEvents="none">
        <line x1={x0} y1={mid} x2={x1} y2={mid} stroke="#e3dbe0" strokeWidth={1} />
        {!idle && symbols.slice(1).map((_, n) => <line key={n} x1={X((n + 1) * k)} y1={y0 + 4} x2={X((n + 1) * k)} y2={y1 - 4} stroke="#d9c9d3" strokeWidth={1} strokeDasharray="3 3" />)}
        <path d={path(carrierAt, MESSAGE.length, false)} fill="none" stroke={CARRIER_INK} strokeWidth={idle ? 2 : 1.2} strokeDasharray={idle ? undefined : '4 3'} />
        {!idle && <path d={path((t) => waveAt(s, t), cursor, noisy)} fill="none" stroke={WAVE} strokeWidth={2} />}
        <text x={x1} y={y1 + fs - 1} textAnchor="end" fontFamily={UI} fontSize={fs - 3} fontWeight={700} fill={MUTED}>
          {idle ? labels.carrier : noisy ? labels.received : ''}
        </text>
      </g>
    </>
  );

  // Yıldız diyagramı: eksenler, karar sınırları, semboller ve gürültü adımında alınan noktalar.
  const star = (() => {
    const c = constellation(s);
    const used = new Set(symbols.slice(0, currentSymbol + 1).map((b) => bitsText(b)));
    const results = noisy ? trials(s, noise) : [];
    const seen = Math.round(f.q * TRIALS);
    const fskAxes = s === 'fsk';
    const lim = STAR_RANGE * unit;
    // Karar sınırları: komşu iki noktanın ortası.
    const bounds: [number, number, number, number][] = [];
    if (noisy) {
      if (s === 'ask') bounds.push([cx + (Math.SQRT2 / 2) * unit, cy - lim, cx + (Math.SQRT2 / 2) * unit, cy + lim]);
      if (s === 'bpsk' || s === 'qpsk') bounds.push([cx, cy - lim, cx, cy + lim]);
      if (s === 'qpsk') bounds.push([cx - lim, cy, cx + lim, cy]);
      // FSK'da iki frekansın gücünün eşit olduğu çapraz.
      if (s === 'fsk') bounds.push([cx - lim, cy + lim, cx + lim, cy - lim]);
      if (s === 'qam16')
        for (const g of [-2, 0, 2].map((x) => (x / Math.sqrt(10)) * unit)) {
          bounds.push([cx + g, cy - lim, cx + g, cy + lim]);
          bounds.push([cx - lim, cy - g, cx + lim, cy - g]);
        }
    }
    // 16-QAM'de yalnız mesajın kullandığı noktalar adlanır; gürültü adımında alınan noktalar adları örter, ad yazılmaz.
    const labelOf = (bits: readonly (0 | 1)[]) => k < 4 || (!noisy && used.has(bitsText(bits)));
    return (
      <>
        {pick('yildiz', <rect x={cx - R - 4} y={cy - R - 4} width={2 * R + 8} height={2 * R + 8} rx={6} fill="#fff" />)}
        <g pointerEvents="none">
          <line x1={cx - lim} y1={cy} x2={cx + lim} y2={cy} stroke="#cfc3cb" strokeWidth={1} />
          <line x1={cx} y1={cy - lim} x2={cx} y2={cy + lim} stroke="#cfc3cb" strokeWidth={1} />
          <circle cx={cx} cy={cy} r={unit} fill="none" stroke="#ece4e9" strokeWidth={1} />
          <text x={cx + lim - 2} y={cy + fs - 1} textAnchor="end" fontFamily={MONO} fontSize={fs - 3} fill={MUTED}>
            {fskAxes ? 'f0' : 'I'}
          </text>
          <text x={cx - 4} y={cy - lim + fs - 2} textAnchor="end" fontFamily={MONO} fontSize={fs - 3} fill={MUTED}>
            {fskAxes ? 'f1' : 'Q'}
          </text>
          {bounds.map((b, i) => (
            <line key={i} x1={b[0]} y1={b[1]} x2={b[2]} y2={b[3]} stroke={MUTED} strokeWidth={0.8} strokeDasharray="3 3" opacity={0.7} />
          ))}
          {results.slice(0, seen).map((t, i) => {
            // Kutunun dışına düşen gürültülü noktalar kenarda gösterilir.
            const clamp = (x: number) => Math.max(-STAR_RANGE * 0.95, Math.min(STAR_RANGE * 0.95, x));
            const [px, py] = P({ i: clamp(t.got.i), q: clamp(t.got.q) });
            return <circle key={i} cx={px} cy={py} r={narrow ? 1.7 : 2.2} fill={t.bitErrors > 0 ? BAD : GOOD} opacity={0.85} />;
          })}
          {c.map((x, i) => {
            const [px, py] = P(x.p);
            const on = !idle && !noisy && used.has(bitsText(x.bits));
            const now = !idle && !noisy && bitsText(symbols[currentSymbol] ?? []) === bitsText(x.bits);
            return (
              <g key={i}>
                <circle cx={px} cy={py} r={now ? (narrow ? 5 : 6) : narrow ? 3.2 : 4} fill={on ? WAVE : '#fff'} stroke={WAVE} strokeWidth={1.4} opacity={idle ? 0.3 : 1} />
                {!idle && labelOf(x.bits) && (
                  <text x={px} y={py - (narrow ? 6 : 8)} textAnchor="middle" fontFamily={MONO} fontSize={k === 4 ? fs - 5 : fs - 3} fontWeight={700} fill={INK}>
                    {bitsText(x.bits)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </>
    );
  })();

  // Bilgi kutusu.
  const info = (() => {
    const [ix, iy, gap] = v.info;
    const results = noisy ? trials(s, noise) : [];
    const seen = Math.round(f.q * TRIALS);
    const wrong = results.slice(0, seen).filter((t) => t.bitErrors > 0).length;
    const lines: [string, boolean][] = idle
      ? [
          [labels.carrierName, true],
          [labels.carrierInfo, false],
          [labels.carrierBits, false],
        ]
      : [
          [labels.schemes[s], true],
          [k === 1 ? labels.perSymbolOne : fill(labels.perSymbol, { k }), false],
          [fill(labels.rate, { rate: rateText(bitRate(s)) }), false],
          [fill(labels.distance, { d: numText(minDistance(s)) }), false],
          ...(noisy
            ? ([
                [fill(labels.noise, { noise: labels.noises[noise] }), false],
                [fill(labels.errors, { n: TRIALS, se: wrong }), true],
              ] as [string, boolean][])
            : []),
        ];
    const w = v.width - 12 - ix + 8;
    const h = 6 * gap + 6;
    return (
      <>
        {pick('bilgi', <rect x={ix - 8} y={iy - fs - 6} width={w} height={h} rx={6} fill="#fff" fillOpacity={0.7} />)}
        <g pointerEvents="none" fontFamily={UI}>
          {lines.map(([t, strong], i) => (
            <text key={i} x={ix} y={iy + i * gap} fontSize={strong && i === 0 ? fs : fs - 1} fontWeight={strong ? 800 : 600} fill={noisy && i === 5 ? (wrong > 0 ? BAD : GOOD) : strong ? INK : MUTED}>
              {num(t)}
            </text>
          ))}
        </g>
        {ring('bilgi', ix - 8, iy - fs - 6, w, h)}
      </>
    );
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {head}
        {bitRow}
        {waveBox}
        <g pointerEvents="none" fontFamily={UI} fontSize={fs - 2} fontWeight={700} fill={INK}>
          <text x={v.labelX} y={v.bitsY}>
            {labels.bits}
          </text>
          <text x={v.labelX} y={mid + fs * 0.35}>
            {labels.wave}
          </text>
        </g>
        {star}
        {info}
        {ring('bitler', x0 - 2, v.bitsY - fs, x1 - x0 + 4, fs + 6)}
        {ring('dalga', x0 - 2, y0, x1 - x0 + 4, y1 - y0)}
        {ring('yildiz', cx - R - 4, cy - R - 4, 2 * R + 8, 2 * R + 8)}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
