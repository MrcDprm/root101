import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  BAND_HZ,
  bandText,
  DB_MAX,
  EFF_MAX,
  frameAt,
  levelAt,
  noiseHalf,
  numText,
  nyquist,
  rateText,
  reachable,
  sampleAt,
  SAMPLES,
  separable,
  shannon,
  snrRatio,
  SYMBOLS,
  symbolLevel,
  type Band,
  type CapLayout,
  type Stage,
} from '@/lib/kapasite.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f1f2f4';
const SIGNAL = '#25344a';
const NYQ = '#8a4fa3';
const SH = '#1d7a8c';
const BAD = '#b5452e';
const BAND_OK = '#d9e9ee';
const BAND_BAD = '#f3d4cc';

type Labels = {
  readonly bands: Readonly<Record<Band, string>>;
  readonly snr: string;
  readonly noNoise: string;
  readonly levels: string;
  readonly axisY: string;
  readonly axisX: string;
  readonly clean: string;
  readonly band: string;
  readonly bandNoise: string;
  readonly nyq: string;
  readonly sh: string;
  readonly reach: string;
  readonly mixed: string;
};

// Sahnede seçilebilen parçalar: seviyeler, grafik ve bilgi kutusu.
export const CAP_PARTS = ['seviyeler', 'grafik', 'bilgi'] as const;

// Kanal kapasitesi: solda sinyal, M seviyeden birini taşıyan semboller; gürültü varsa her seviyenin çevresinde gürültü
// bandı, bantlar karışırsa kırmızı. Sağda grafik: yatay eksen SNR, dikey eksen hertz başına bit; mavi eğri Shannon
// sınırı, mor kesikli çizgi seçilen seviye sayısının Nyquist hızı, nokta kanalın ulaştığı hız. Altta sayılar.
export default function KapasiteSahnesi({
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
  layout: CapLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const sel = selection.selected;
  const num = (x: string) => x.replace(/(\d)\.(\d)/g, `$1${decimal}$2`);
  const fs = v.font;
  const narrow = v.width < 500;
  const { band, snr, m } = st.p;
  const b = BAND_HZ[band];
  const idle = st.show === 'bos';
  const withShannon = st.show === 'shannon';
  const noisy = snr !== 'yok';
  const apart = separable(m, snr);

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
        {`${labels.bands[band]}, ${num(bandText(b))}`}
      </text>
      <text x={v.width - 12} y={narrow ? 20 : 24} textAnchor="end" fontSize={fs - 1} fontWeight={700} fill={MUTED}>
        {noisy ? fill(labels.snr, { db: snr }) : labels.noNoise}
      </text>
    </g>
  );

  // Sinyal: seviye çizgileri, gürültü bantları ve semboller; çizim soldan sağa ilerler.
  const [sx0, sx1, sy0, sy1] = v.signal;
  const signal = (() => {
    const px0 = sx0 + 8;
    const px1 = sx1 - 8;
    const py0 = sy0 + fs + 12;
    const py1 = sy1 - 8;
    const mid = (py0 + py1) / 2;
    const half = ((py1 - py0) / 2) * 0.92;
    const Y = (x: number) => mid - x * half;
    const w = (px1 - px0) / SYMBOLS;
    const h = noiseHalf(snr);
    const shown = idle ? SYMBOLS : Math.round(f.q * SYMBOLS);
    const points = Array.from({ length: shown }, (_, n) =>
      Array.from({ length: SAMPLES }, (_, j) => {
        const x0 = px0 + n * w + (j * w) / SAMPLES;
        const y = Y(Math.max(-1.12, Math.min(1.12, noisy ? sampleAt(m, snr, n, j) : levelAt(m, symbolLevel(m, n)))));
        return `${x0.toFixed(1)} ${y.toFixed(1)} L ${(x0 + w / SAMPLES).toFixed(1)} ${y.toFixed(1)}`;
      }).join(' L '),
    ).join(' L ');
    return (
      <>
        {pick('seviyeler', <rect x={sx0} y={sy0} width={sx1 - sx0} height={sy1 - sy0} rx={6} fill="#fff" />)}
        <g pointerEvents="none">
          <text x={sx0 + 8} y={sy0 + fs + 2} fontFamily={UI} fontSize={fs - 2} fontWeight={800} fill={INK}>
            {fill(labels.levels, { m })}
          </text>
          {noisy &&
            Array.from({ length: m }, (_, k) => (
              <rect key={`b${k}`} x={px0} y={Y(levelAt(m, k) + h)} width={px1 - px0} height={Y(levelAt(m, k) - h) - Y(levelAt(m, k) + h)} fill={apart ? BAND_OK : BAND_BAD} opacity={0.55} />
            ))}
          {Array.from({ length: m }, (_, k) => (
            <line key={k} x1={px0} y1={Y(levelAt(m, k))} x2={px1} y2={Y(levelAt(m, k))} stroke={apart ? '#b9c3cc' : '#d79a8c'} strokeWidth={m > 16 ? 0.6 : 1} />
          ))}
          {shown > 0 && <path d={`M ${points}`} fill="none" stroke={SIGNAL} strokeWidth={narrow ? 1.4 : 1.8} strokeLinejoin="round" />}
        </g>
        {ring('seviyeler', sx0, sy0, sx1 - sx0, sy1 - sy0)}
      </>
    );
  })();

  // Grafik: Shannon eğrisi, Nyquist çizgisi ve kanalın noktası.
  const [cx0, cx1, cy0, cy1, cleanW] = v.chart;
  const chart = (() => {
    const gx0 = cx0 + (narrow ? 22 : 28);
    const gx1 = cx1 - cleanW - 4;
    const gy0 = cy0 + fs + 8;
    const gy1 = cy1 - fs - 6;
    const X = (db: number) => gx0 + (db / DB_MAX) * (gx1 - gx0);
    const Y = (eff: number) => gy1 - (Math.min(eff, EFF_MAX) / EFF_MAX) * (gy1 - gy0);
    const cleanX = cx1 - cleanW / 2 - 2;
    const curve = Array.from({ length: 81 }, (_, i) => (i / 80) * DB_MAX)
      .map((db, i) => `${i === 0 ? 'M' : 'L'} ${X(db).toFixed(1)} ${Y(Math.log2(1 + snrRatio(db))).toFixed(1)}`)
      .join(' ');
    const ny = 2 * Math.log2(m);
    const px = noisy ? X(snr) : cleanX;
    const limited = withShannon && noisy && nyquist(b, m) > shannon(b, snr);
    const shEff = noisy ? Math.log2(1 + snrRatio(snr)) : Infinity;
    return (
      <>
        {pick('grafik', <rect x={cx0} y={cy0} width={cx1 - cx0} height={cy1 - cy0} rx={6} fill="#fff" />)}
        <g pointerEvents="none">
          <text x={gx0} y={cy0 + fs} fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
            {labels.axisY}
          </text>
          <text x={gx1} y={cy0 + fs} textAnchor="end" fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
            {labels.axisX}
          </text>
          {[0, 4, 8, 12].map((e) => (
            <g key={e}>
              <line x1={gx0} y1={Y(e)} x2={cx1 - 4} y2={Y(e)} stroke="#eceef0" strokeWidth={1} />
              <text x={gx0 - 4} y={Y(e) + 3} textAnchor="end" fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
                {e}
              </text>
            </g>
          ))}
          <line x1={gx0} y1={gy1} x2={cx1 - 4} y2={gy1} stroke="#b9bcc2" strokeWidth={1} />
          <line x1={gx1 + 2} y1={gy0} x2={gx1 + 2} y2={gy1} stroke="#dfe2e6" strokeWidth={1} strokeDasharray="2 3" />
          {[0, 10, 20, 30, 40].map((db) => (
            <text key={db} x={X(db)} y={gy1 + fs - 1} textAnchor="middle" fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
              {db}
            </text>
          ))}
          <text x={cleanX} y={gy1 + fs - 1} textAnchor="middle" fontFamily={MONO} fontSize={fs - 4} fill={MUTED}>
            {labels.clean}
          </text>
          {withShannon && <path d={curve} fill="none" stroke={SH} strokeWidth={2} />}
          {!idle && <line x1={gx0} y1={Y(ny)} x2={cx1 - 4} y2={Y(ny)} stroke={NYQ} strokeWidth={1.6} strokeDasharray="5 3" />}
          {!idle && limited && (
            <>
              <line x1={px} y1={Y(ny)} x2={px} y2={Y(shEff)} stroke={BAD} strokeWidth={1.2} strokeDasharray="2 2" />
              <circle cx={px} cy={Y(ny)} r={narrow ? 3.5 : 4.5} fill="#fff" stroke={BAD} strokeWidth={1.6} />
              <circle cx={px} cy={Y(shEff)} r={narrow ? 4 : 5} fill={SH} />
            </>
          )}
          {!idle && !limited && <circle cx={px} cy={Y(ny)} r={narrow ? 4 : 5} fill={apart ? NYQ : '#fff'} stroke={apart ? NYQ : BAD} strokeWidth={1.6} />}
        </g>
        {ring('grafik', cx0, cy0, cx1 - cx0, cy1 - cy0)}
      </>
    );
  })();

  // Bilgi: bant ve gürültü, Nyquist hızı, Shannon sınırı ve kanalın en çok ulaşabileceği hız; renkli çizgiler grafiğin anahtarıdır.
  const info = (() => {
    const [iy, gap] = v.info;
    const sw = narrow ? 14 : 18;
    const lines: { text: string; color: string; strong: boolean; key?: string; dash?: boolean }[] = [
      { text: noisy ? fill(labels.bandNoise, { b: bandText(b), db: snr, ratio: numText(snrRatio(snr)) }) : fill(labels.band, { b: bandText(b) }), color: MUTED, strong: false },
    ];
    if (!idle) lines.push({ text: fill(labels.nyq, { m, r: rateText(nyquist(b, m)) }), color: NYQ, strong: false, key: NYQ, dash: true });
    if (!idle && withShannon && noisy) lines.push({ text: fill(labels.sh, { r: rateText(shannon(b, snr)) }), color: SH, strong: false, key: SH });
    if (!idle && !withShannon && !apart) lines.push({ text: labels.mixed, color: BAD, strong: true });
    if (!idle && withShannon) lines.push({ text: fill(labels.reach, { r: rateText(reachable(b, m, snr)) }), color: INK, strong: true });
    const top = iy - fs - 6;
    const h = 4 * gap + 6;
    return (
      <>
        {pick('bilgi', <rect x={v.labelX - 4} y={top} width={v.width - 8 - (v.labelX - 4)} height={h} rx={6} fill="#fff" fillOpacity={0.7} />)}
        <g pointerEvents="none" fontFamily={UI}>
          {lines.map((l, i) => {
            const y = iy + i * gap;
            return (
              <g key={i}>
                {l.key && <line x1={v.labelX + 2} y1={y - fs * 0.35} x2={v.labelX + 2 + sw - 4} y2={y - fs * 0.35} stroke={l.key} strokeWidth={2.4} strokeDasharray={l.dash ? '4 2' : undefined} />}
                <text x={v.labelX + 2 + sw + 4} y={y} fontSize={l.strong ? fs : fs - 1} fontWeight={l.strong ? 800 : 600} fill={l.color}>
                  {num(l.text)}
                </text>
              </g>
            );
          })}
        </g>
        {ring('bilgi', v.labelX - 4, top, v.width - 8 - (v.labelX - 4), h)}
      </>
    );
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {head}
        {signal}
        {chart}
        {info}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
