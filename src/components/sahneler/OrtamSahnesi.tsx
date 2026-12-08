import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CHART_DECADES,
  CHART_MAX_DB,
  curveOf,
  dbText,
  disturbed,
  distText,
  budgetOf,
  frameAt,
  GUIDED_BUDGET,
  lossOf,
  MEDIA,
  motorOn,
  ovenOn,
  reachedBy,
  repeaterSpots,
  repeatersOf,
  strengthAt,
  legendStarts,
  WIRELESS_BUDGET,
  type Medium,
  type OrtamLayout,
  type Stage,
} from '@/lib/ortam.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f3f1ec';
const GRID = '#e6e0d4';
const BAD = '#b5452e';
const DONE = '#2f7a45';
const NOISE = '#c2410c';
export const MEDIUM_COLOR: Readonly<Record<Medium, string>> = { utp: '#c0661f', koaks: '#7b4fa0', fiber: '#a77a06', kablosuz: '#2b6cb0' };

type Labels = {
  readonly lanes: Readonly<Record<Medium, string>>;
  readonly short: Readonly<Record<Medium, string>>;
  readonly loss: string;
  readonly ok: string;
  readonly repeat: string;
  readonly relay: string;
  readonly noisy: string;
  readonly motor: string;
  readonly oven: string;
  readonly off: string;
  readonly dist: string;
  readonly axisX: string;
  readonly axisY: string;
  readonly guided: string;
  readonly wifi: string;
};

// Sahnede seçilebilen parçalar: dört ortam, iki parazit kaynağı ve zayıflama grafiği.
export const ORTAM_PARTS = [...MEDIA, 'motor', 'firin', 'zayiflama'] as const;

// İletim ortamları: dört şeritte aynı veri soldan sağa gider. Solda ortamın kesiti, ortada ortamın kendisi, sağda alıcıya
// varan sinyalin kaybı ve okunup okunmadığı. Sinyal yolda güç kaybettikçe solar; tekrarlayıcı onu yeniden üretir.
// Motor bakır kablolara, fırın kablosuz bağlantıya gürültü yayar. Zayıflama adımında dört ortamın kaybı uzaklığa göre
// logaritmik bir grafikte çizilir.
export default function OrtamSahnesi({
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
  layout: OrtamLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const { d, noise } = cur.p;
  const sel = selection.selected;
  const num = (x: string) => x.replace(/(\d)\.(\d)/g, `$1${decimal}$2`);
  const isChart = (s: Stage) => s.show === 'zayiflama';
  const chartOpacity = isChart(cur) ? (isChart(f.prev) ? 1 : f.fade) : isChart(f.prev) ? 1 - f.fade : 0;
  const [c0, c1] = v.cable;
  const len = c1 - c0;
  const narrow = v.width < 500;
  const fs = v.font;
  const active = (m: Medium) => cur.show === m || cur.show === 'parazit' || cur.show === 'bos';
  const moving = (m: Medium) => (cur.show === m || cur.show === 'parazit') && f.q > 0;
  const arrived = (m: Medium) => (cur.show === m || cur.show === 'parazit') && f.q >= 1;
  const px = c0 + f.q * len;

  // Kablonun gövdesi: her ortam kendi biçiminde. Bükümlü çiftte iki tel birbirinin çevresinde döner; koaksın sol ucu
  // soyulmuştur, iletken, yalıtkan ve ekran görünür; fiberde ince çekirdek kılıfın içindedir; kablosuzda iki anten.
  const body = (m: Medium, y: number): ReactNode => {
    if (m === 'utp') {
      const a = narrow ? 3 : 3.5;
      const period = narrow ? 14 : 18;
      const wire = (sign: number) =>
        Array.from({ length: 121 }, (_, i) => {
          const x = c0 + (i / 120) * len;
          return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${(y + sign * a * Math.sin((2 * Math.PI * (x - c0)) / period)).toFixed(1)}`;
        }).join(' ');
      return (
        <>
          <rect x={c0} y={y - 7} width={len} height={14} rx={7} fill="#ece7dc" stroke="#d3cbbb" strokeWidth={1} />
          <path d={wire(1)} fill="none" stroke="#c0661f" strokeWidth={2.2} />
          <path d={wire(-1)} fill="none" stroke="#e8b98e" strokeWidth={2.2} />
        </>
      );
    }
    if (m === 'koaks') {
      const s = narrow ? 0.8 : 1;
      return (
        <>
          <rect x={c0 + 30 * s} y={y - 8} width={len - 30 * s} height={16} rx={4} fill="#454c57" />
          <rect x={c0 + 18 * s} y={y - 6.5} width={14 * s} height={13} fill="#bdb6a8" />
          {[0, 1, 2, 3].map((i) => (
            <line key={i} x1={c0 + (18 + i * 3.5) * s} y1={y - 6.5} x2={c0 + (21.5 + i * 3.5) * s} y2={y + 6.5} stroke="#8d8576" strokeWidth={0.8} />
          ))}
          <rect x={c0 + 8 * s} y={y - 4} width={10 * s + 1} height={8} fill="#fbfaf6" stroke="#cfc8ba" strokeWidth={0.6} />
          <line x1={c0} y1={y} x2={c0 + 9 * s} y2={y} stroke="#b87333" strokeWidth={2.4} />
        </>
      );
    }
    if (m === 'fiber') {
      return (
        <>
          <rect x={c0} y={y - 7} width={len} height={14} rx={7} fill="#d9e9f4" stroke="#9cc3dd" strokeWidth={1} />
          <rect x={c0} y={y - 2.5} width={len} height={5} fill="#fbfdff" stroke="#7fb0d0" strokeWidth={0.7} />
        </>
      );
    }
    const mast = (x: number) => (
      <g>
        <line x1={x} y1={y - 5} x2={x} y2={y + 9} stroke={INK} strokeWidth={1.8} />
        <path d={`M ${x - 5} ${y + 10} L ${x + 5} ${y + 10}`} stroke={INK} strokeWidth={1.8} />
        <circle cx={x} cy={y - 6} r={2.6} fill={INK} />
      </g>
    );
    return (
      <>
        <rect x={c0} y={y - 10} width={len} height={22} fill="#fff" fillOpacity={0} />
        {mast(c0 + 6)}
        {mast(c1 - 6)}
      </>
    );
  };

  // Yolda giden sinyal: geçilen kısım parça parça, gücüyle orantılı koyulukta çizilir.
  const signal = (m: Medium, y: number): ReactNode => {
    if (!moving(m)) return null;
    const color = MEDIUM_COLOR[m];
    const bad = disturbed(m, noise);
    if (m === 'kablosuz') {
      const src = c0 + 6;
      const arcs: ReactNode[] = [];
      // Dalga cepheleri vericiden çıkıp düzenli aralıkla ilerler; en öndeki sinyalin vardığı yerdir.
      const spacing = narrow ? 16 : 22;
      for (let k = 0; px - src - k * spacing > 4; k++) {
        const r = px - src - k * spacing;
        const s = strengthAt(m, d, Math.min(1, r / (c1 - 6 - src)));
        const ang = 0.32;
        const jitter = bad ? Math.sin(r * 0.7 + k) * 3 : 0;
        arcs.push(
          <path
            key={k}
            d={`M ${src + r * Math.cos(ang)} ${y - 6 - r * Math.sin(ang) + jitter} A ${r} ${r} 0 0 1 ${src + r * Math.cos(ang)} ${y - 6 + r * Math.sin(ang) - jitter}`}
            fill="none"
            stroke={bad ? BAD : color}
            strokeWidth={2}
            strokeDasharray={bad ? '3 3' : undefined}
            opacity={0.15 + 0.85 * s}
          />,
        );
      }
      return (
        <g clipPath={`url(#ortam-serit-${v.width})`} pointerEvents="none">
          {arcs}
        </g>
      );
    }
    if (m === 'fiber') {
      const period = narrow ? 10 : 14;
      const pts: string[] = [];
      for (let x = c0; x <= px; x += period / 2) pts.push(`${x.toFixed(1)} ${(y + (Math.round((x - c0) / (period / 2)) % 2 === 0 ? -1.8 : 1.8)).toFixed(1)}`);
      pts.push(`${px.toFixed(1)} ${y}`);
      return <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={1.6} opacity={0.2 + 0.8 * strengthAt(m, d, f.q)} pointerEvents="none" />;
    }
    const n = 48;
    const segs: ReactNode[] = [];
    for (let i = 0; i < n; i++) {
      const a = i / n;
      if (a >= f.q) break;
      const b = Math.min(f.q, (i + 1) / n);
      const s = strengthAt(m, d, (a + b) / 2);
      segs.push(<rect key={i} x={c0 + a * len} y={y - 1.6} width={(b - a) * len + 0.3} height={3.2} fill={color} opacity={0.12 + 0.88 * s} />);
    }
    return (
      <g pointerEvents="none">
        {segs}
        <circle cx={px} cy={y} r={4.5} fill={color} opacity={0.2 + 0.8 * strengthAt(m, d, f.q)} />
      </g>
    );
  };

  // Tekrarlayıcılar: sinyali okuyup temiz olarak yeniden gönderen kutular; yol sınırı aştıkça sıklaşır.
  const repeaters = (m: Medium, y: number): ReactNode => {
    const spots = repeaterSpots(m, d);
    if (spots.length === 0) return null;
    const gap = len / (spots.length + 1);
    const w = Math.max(1.4, Math.min(7, gap * 0.55));
    return (
      <g pointerEvents="none">
        {spots.map((s, i) => (
          <rect key={i} x={c0 + s * len - w / 2} y={y - 9} width={w} height={18} rx={1.5} fill="#fff" stroke={MUTED} strokeWidth={1.2} />
        ))}
      </g>
    );
  };

  // Kesit resmi: ortamın içinden bakış.
  const icon = (m: Medium, y: number): ReactNode => {
    const r = v.iconR;
    const x = v.iconX;
    if (m === 'utp') {
      const pairs: [string, string][] = [
        ['#c0661f', '#e8b98e'],
        ['#2f855a', '#9fd0b3'],
        ['#2b6cb0', '#a9c8ea'],
        ['#7a5230', '#cdb59c'],
      ];
      return (
        <>
          <circle cx={x} cy={y} r={r} fill="#ece7dc" stroke="#bfb6a4" strokeWidth={1.2} />
          {pairs.map(([a, b], i) => {
            const qx = x + (i % 2 === 0 ? -1 : 1) * r * 0.42;
            const qy = y + (i < 2 ? -1 : 1) * r * 0.42;
            const w = r * 0.2;
            return (
              <g key={i}>
                <circle cx={qx - w} cy={qy} r={w} fill={a} />
                <circle cx={qx + w} cy={qy} r={w} fill={b} />
              </g>
            );
          })}
        </>
      );
    }
    if (m === 'koaks') {
      return (
        <>
          <circle cx={x} cy={y} r={r} fill="#454c57" />
          <circle cx={x} cy={y} r={r * 0.78} fill="#bdb6a8" />
          <circle cx={x} cy={y} r={r * 0.62} fill="#fbfaf6" />
          <circle cx={x} cy={y} r={r * 0.18} fill="#b87333" />
        </>
      );
    }
    if (m === 'fiber') {
      return (
        <>
          <circle cx={x} cy={y} r={r} fill="#5b6470" />
          <circle cx={x} cy={y} r={r * 0.62} fill="#d9e9f4" stroke="#9cc3dd" strokeWidth={1} />
          <circle cx={x} cy={y} r={r * 0.16} fill="#fbfdff" stroke="#7fb0d0" strokeWidth={0.8} />
        </>
      );
    }
    return (
      <>
        <circle cx={x} cy={y} r={r} fill="#fff" stroke="#bfb6a4" strokeWidth={1.2} />
        {[0.3, 0.55, 0.8].map((k) => (
          <path key={k} d={`M ${x - r * k * 0.7} ${y - r * k * 0.7} A ${r * k} ${r * k} 0 0 1 ${x + r * k * 0.7} ${y - r * k * 0.7}`} fill="none" stroke={MEDIUM_COLOR.kablosuz} strokeWidth={1.6} transform={`translate(0 ${r * 0.35})`} />
        ))}
        <circle cx={x} cy={y + r * 0.35} r={1.8} fill={MEDIUM_COLOR.kablosuz} />
      </>
    );
  };

  const meter = (m: Medium, y: number): ReactNode => {
    const [mx, mw] = v.meter;
    const loss = lossOf(m, d);
    const n = repeatersOf(m, d);
    const bad = disturbed(m, noise);
    // Çubuk kaybın alıcının sınırına oranıdır: dolu çubuk sınırdadır, aşan kayıp kırmızı dolu çizilir.
    const used = Math.min(1, loss / budgetOf(m));
    const shown = arrived(m);
    const status = n > 0 ? fill(m === 'kablosuz' ? labels.relay : labels.repeat, { n }) : bad ? labels.noisy : labels.ok;
    const color = n > 0 || bad ? BAD : DONE;
    return (
      <g pointerEvents="none" fontFamily={UI}>
        <rect x={mx} y={y - 4} width={mw} height={8} rx={4} fill="#e8e3d8" />
        {shown && <rect x={mx} y={y - 4} width={Math.max(8, mw * used)} height={8} rx={4} fill={n > 0 || bad ? BAD : MEDIUM_COLOR[m]} />}
        {shown && (
          <>
            <text x={mx} y={y - 10} fontSize={fs - 2} fontWeight={650} fill={INK}>
              {num(fill(labels.loss, { loss: dbText(loss) }))}
            </text>
            <text x={mx} y={y + 18} fontSize={fs - 2} fontWeight={800} fill={color}>
              {status}
            </text>
          </>
        )}
      </g>
    );
  };

  // Parazit kaynakları: açıkken kendi rengiyle, kapalıyken soluk ve kesikli çizilir.
  const s = v.source;
  const motorAt = v.motor;
  const ovenAt = v.oven;
  const motorLive = motorOn(noise) && cur.show !== 'bos';
  const ovenLive = ovenOn(noise) && cur.show !== 'bos';
  const motorShape = (
    <g opacity={motorLive ? 1 : 0.45}>
      <circle cx={motorAt[0]} cy={motorAt[1]} r={s / 2} fill="#fff" stroke={motorLive ? NOISE : MUTED} strokeWidth={1.8} strokeDasharray={motorLive ? undefined : '4 3'} />
      <path
        d={`M ${motorAt[0] - s * 0.28} ${motorAt[1]} q ${s * 0.07} ${-s * 0.2} ${s * 0.14} 0 t ${s * 0.14} 0 t ${s * 0.14} 0 t ${s * 0.14} 0`}
        fill="none"
        stroke={motorLive ? NOISE : MUTED}
        strokeWidth={1.6}
      />
    </g>
  );
  const ovenShape = (
    <g opacity={ovenLive ? 1 : 0.45}>
      <rect x={ovenAt[0] - s * 0.62} y={ovenAt[1] - s * 0.4} width={s * 1.24} height={s * 0.8} rx={3} fill="#fff" stroke={ovenLive ? NOISE : MUTED} strokeWidth={1.8} strokeDasharray={ovenLive ? undefined : '4 3'} />
      <rect x={ovenAt[0] - s * 0.5} y={ovenAt[1] - s * 0.28} width={s * 0.7} height={s * 0.56} rx={2} fill={ovenLive ? '#fde7d6' : '#eee9df'} />
      <circle cx={ovenAt[0] + s * 0.38} cy={ovenAt[1] - s * 0.12} r={s * 0.06} fill={ovenLive ? NOISE : MUTED} />
      <circle cx={ovenAt[0] + s * 0.38} cy={ovenAt[1] + s * 0.1} r={s * 0.06} fill={ovenLive ? NOISE : MUTED} />
    </g>
  );
  // Motordan bakır kablolara şimşek biçiminde gürültü; bükümlü çiftte iki tele, koaksta ekrana kadar iner.
  const bolt = (x: number, ya: number, yb: number, key: string) => {
    const k = 5;
    const step = (yb - ya) / k;
    const pts = Array.from({ length: k + 1 }, (_, i) => `${(x + (i % 2 === 0 ? 0 : i % 4 === 1 ? 4 : -4)).toFixed(1)} ${(ya + i * step).toFixed(1)}`);
    return <polyline key={key} points={pts.join(' ')} fill="none" stroke={NOISE} strokeWidth={1.6} />;
  };
  const noiseMarks: ReactNode[] = [];
  if (motorLive) {
    const top = v.lanes.utp + 8;
    const bot = v.lanes.koaks - 9;
    for (const dx of [-s * 0.3, s * 0.3]) {
      if (reachedBy('utp', noise).motor) noiseMarks.push(bolt(motorAt[0] + dx, motorAt[1] - s / 2 - 2, top, `u${dx}`));
      if (reachedBy('koaks', noise).motor) noiseMarks.push(bolt(motorAt[0] + dx, motorAt[1] + s / 2 + 2, bot, `k${dx}`));
    }
  }
  if (ovenLive) {
    const y0 = ovenAt[1] + s * 0.4 + 2;
    const y1 = v.lanes.kablosuz - 10;
    for (let k = 0; k < 3; k++) {
      const yy = y0 + ((y1 - y0) * (k + 1)) / 4;
      noiseMarks.push(<path key={`o${k}`} d={`M ${ovenAt[0] - 10 - k * 4} ${yy} q 5 4 ${10 + k * 4} 0 t ${10 + k * 4} 0`} fill="none" stroke={NOISE} strokeWidth={1.5} />);
    }
  }

  const lanes = (
    <g opacity={1 - chartOpacity} visibility={chartOpacity >= 1 ? 'hidden' : undefined}>
      <defs>
        <clipPath id={`ortam-serit-${v.width}`}>
          <rect x={c0} y={v.lanes.kablosuz - 16} width={len} height={30} />
        </clipPath>
      </defs>
      {MEDIA.map((m) => {
        const y = v.lanes[m];
        const on = active(m);
        return (
          <g key={m}>
            <Pick id={m} selection={selection}>
              <rect x={v.iconX - v.iconR - 4} y={y - v.iconR - 4} width={c1 - v.iconX + v.iconR + 8} height={v.iconR * 2 + 8} fill="#fff" fillOpacity={0} />
              <g opacity={on ? 1 : 0.35}>
                {icon(m, y)}
                {body(m, y)}
              </g>
            </Pick>
            {on && repeaters(m, y)}
            {signal(m, y)}
            {meter(m, y)}
            <text x={c0} y={y - (narrow ? 13 : 14)} fontFamily={UI} fontWeight={750} fontSize={fs - 1} fill={on ? INK : MUTED} pointerEvents="none">
              {labels.lanes[m]}
            </text>
            {sel === m && (
              <rect x={v.iconX - v.iconR - 6} y={y - v.iconR - 6} width={c1 - v.iconX + v.iconR + 12} height={v.iconR * 2 + 12} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
            )}
          </g>
        );
      })}
      <g pointerEvents="none">{noiseMarks}</g>
      <Pick id="motor" selection={selection}>
        <rect x={motorAt[0] - s / 2 - 2} y={motorAt[1] - s / 2 - 2} width={s + 4} height={s + 4} fill="#fff" fillOpacity={0} />
        {motorShape}
      </Pick>
      <Pick id="firin" selection={selection}>
        <rect x={ovenAt[0] - s * 0.62 - 2} y={ovenAt[1] - s * 0.4 - 2} width={s * 1.24 + 4} height={s * 0.8 + 4} fill="#fff" fillOpacity={0} />
        {ovenShape}
      </Pick>
      <g pointerEvents="none" fontFamily={UI} fontSize={fs - 2} fontWeight={700}>
        <text x={motorAt[0] + s / 2 + 6} y={motorAt[1] + 4} fill={motorLive ? NOISE : MUTED}>
          {motorLive ? labels.motor : `${labels.motor}, ${labels.off}`}
        </text>
        <text x={ovenAt[0] + s * 0.62 + 6} y={ovenAt[1] + 4} fill={ovenLive ? NOISE : MUTED}>
          {ovenLive ? labels.oven : `${labels.oven}, ${labels.off}`}
        </text>
      </g>
      {sel === 'motor' && <rect x={motorAt[0] - s / 2 - 5} y={motorAt[1] - s / 2 - 5} width={s + 10} height={s + 10} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />}
      {sel === 'firin' && (
        <rect x={ovenAt[0] - s * 0.62 - 5} y={ovenAt[1] - s * 0.4 - 5} width={s * 1.24 + 10} height={s * 0.8 + 10} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
      )}
    </g>
  );

  // Zayıflama grafiği: yatayda uzaklık 1 m ile 10 km arası logaritmik, dikeyde kayıp dB. Kesikli çizgiler alıcıların
  // sınırı; dikey çizgi seçili uzaklık.
  const chart = (() => {
    if (chartOpacity <= 0) return null;
    const [cx, cy, cw, ch] = v.chart;
    const X = (dec: number) => cx + (dec / CHART_DECADES) * cw;
    const Y = (db: number) => cy + ch - (Math.min(db, CHART_MAX_DB) / CHART_MAX_DB) * ch;
    const at = Math.log10(d);
    const legendY = cy + ch + (narrow ? 44 : 52);
    const xs = legendStarts(v, MEDIA.map((m) => labels.short[m]));
    const legend = MEDIA.map((m, i) => {
      const x = xs[i] as number;
      return (
        <g key={m}>
          <rect x={x} y={legendY - 9} width={10} height={10} rx={2} fill={MEDIUM_COLOR[m]} />
          <text x={x + 14} y={legendY} fontSize={fs - 1} fontWeight={700} fill={INK}>
            {labels.short[m]}
          </text>
        </g>
      );
    });
    return (
      <g opacity={chartOpacity}>
        <Pick id="zayiflama" selection={selection}>
          <rect x={cx} y={cy} width={cw} height={ch} fill="#fff" stroke="#dcd6c9" strokeWidth={1.2} />
        </Pick>
        <g pointerEvents="none" fontFamily={UI}>
          {[0, 20, 40, 60, 80, 100, 120].map((db) => (
            <g key={db}>
              <line x1={cx} y1={Y(db)} x2={cx + cw} y2={Y(db)} stroke={GRID} strokeWidth={1} />
              <text x={cx - 6} y={Y(db) + 4} textAnchor="end" fontSize={fs - 3} fill={MUTED}>
                {db}
              </text>
            </g>
          ))}
          {[0, 1, 2, 3, 4].map((dec) => (
            <text key={dec} x={X(dec)} y={cy + ch + 14} textAnchor="middle" fontSize={fs - 3} fill={MUTED}>
              {distText(10 ** dec)}
            </text>
          ))}
          <line x1={cx} y1={Y(GUIDED_BUDGET)} x2={cx + cw} y2={Y(GUIDED_BUDGET)} stroke={MUTED} strokeWidth={1.2} strokeDasharray="5 4" />
          <text x={cx + cw - 4} y={Y(GUIDED_BUDGET) - 4} textAnchor="end" fontSize={fs - 3} fontWeight={650} fill={MUTED}>
            {labels.guided}
          </text>
          <line x1={cx} y1={Y(WIRELESS_BUDGET)} x2={cx + cw} y2={Y(WIRELESS_BUDGET)} stroke={MEDIUM_COLOR.kablosuz} strokeWidth={1.2} strokeDasharray="5 4" />
          <text x={cx + 4} y={Y(WIRELESS_BUDGET) - 4} fontSize={fs - 3} fontWeight={650} fill={MEDIUM_COLOR.kablosuz}>
            {labels.wifi}
          </text>
          <g clipPath={`url(#ortam-grafik-${v.width})`}>
            <defs>
              <clipPath id={`ortam-grafik-${v.width}`}>
                <rect x={cx} y={cy} width={cw} height={ch} />
              </clipPath>
            </defs>
            {MEDIA.map((m) => (
              <path
                key={m}
                d={curveOf(m)
                  .map(([x, db], i) => `${i === 0 ? 'M' : 'L'} ${X(x).toFixed(1)} ${Y(db).toFixed(1)}`)
                  .join(' ')}
                fill="none"
                stroke={MEDIUM_COLOR[m]}
                strokeWidth={2.6}
              />
            ))}
          </g>
          <line x1={X(at)} y1={cy} x2={X(at)} y2={cy + ch} stroke={INK} strokeWidth={1} strokeDasharray="2 3" />
          {MEDIA.map((m) => {
            const db = lossOf(m, d);
            const over = db > CHART_MAX_DB;
            return over ? (
              <path key={m} d={`M ${X(at) - 5} ${cy + 7} L ${X(at)} ${cy + 1} L ${X(at) + 5} ${cy + 7}`} fill="none" stroke={MEDIUM_COLOR[m]} strokeWidth={2.4} />
            ) : (
              <circle key={m} cx={X(at)} cy={Y(db)} r={4.5} fill="#fff" stroke={MEDIUM_COLOR[m]} strokeWidth={2.4} />
            );
          })}
          <text x={cx + cw} y={cy + ch + 30} textAnchor="end" fontSize={fs - 2} fontWeight={650} fill={MUTED}>
            {labels.axisX}
          </text>
          <text x={cx} y={cy - 8} fontSize={fs - 2} fontWeight={650} fill={MUTED}>
            {labels.axisY}
          </text>
          {legend}
          {sel === 'zayiflama' && <rect x={cx - 4} y={cy - 4} width={cw + 8} height={ch + 8} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      {lanes}
      {chart}
      <text x={v.width - 12} y={narrow ? 20 : 24} textAnchor="end" fontFamily={UI} fontWeight={800} fontSize={fs} fill={INK} pointerEvents="none">
        {num(fill(labels.dist, { d: distText(d) }))}
      </text>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}

