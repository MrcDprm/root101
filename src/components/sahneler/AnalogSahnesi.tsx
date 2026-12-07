import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ANALOG_NODES,
  codeFont,
  codesStaggered,
  DIGITAL_NODES,
  END_NODES,
  frameAt,
  levelCount,
  levelValue,
  LINE_V,
  MID,
  nodeEdges,
  nodeIndex,
  nodeY,
  PLOT_A_V,
  PLOT_D_V,
  POINTS,
  segmentOf,
  SUB,
  timeX,
  voltY,
  wrongSamples,
  type AnalogLayout,
  type AnalogRun,
  type Node,
} from '@/lib/analog.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// Asıl ses gri, mikrofon ve sayısal yolun temiz sinyali mavi, gürültülü sinyal kehribar; hata kırmızı.
const ORIGINAL = '#9aa5b1';
const CLEAN = '#2b5d9e';
const NOISY = '#a8740f';
const ERR = '#b43a36';
const BAND = '#f4f6f8';

export interface AnalogSceneLabels {
  readonly analogRow: string;
  readonly digitalRow: string;
  readonly ends: Readonly<Record<'mikrofon' | 'hoparlor' | 'adc' | 'dac', string>>;
  readonly marks: Readonly<Record<'y1' | 'y2' | 't1' | 't2', string>>;
  readonly plotA: { readonly kaynak: string; readonly hat: string; readonly son: string };
  readonly plotD: { readonly ornek: string; readonly hat: string; readonly son: string };
}

// Sahnede seçilebilen parçalar: sekiz cihaz ve iki hat.
export const ANALOG_PARTS = [...ANALOG_NODES, ...DIGITAL_NODES, 'hat-analog', 'hat-sayisal'] as const;

const path = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

// Analog ve sayısal: üstte iki yol, altta iki grafik. Saat ilerledikçe ADC örnekler, nicemler ve kodlar; sinyal hat
// parçalarından geçerken analog grafik yükseltecin çıkışını, sayısal grafik hattaki bitleri ve tekrarlayıcıyı gösterir;
// sonda iki yolun sonucu asıl sesle karşılaştırılır.
export default function AnalogSahnesi({
  run,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  run: AnalogRun;
  now: number;
  selection: Selection;
  title: string;
  layout: AnalogLayout;
  labels: AnalogSceneLabels;
}) {
  const f = frameAt(run, now);
  const { bits, rate, noise } = run.params;
  const small = v.font - 2;
  const onLine = f.stage.startsWith('hat');
  const wrong = new Set(wrongSamples(run));
  const sampleX = (i: number) => timeX(v, i / rate);
  const pointX = (k: number) => timeX(v, k / POINTS);

  const rowLabel = (text: string, y: number) => (
    <text x={6} y={y} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={MUTED}>
      {text}
    </text>
  );

  // Hat parçaları ve üstlerindeki gürültü işareti; güçlü gürültüde işaret büyür.
  const line = (row: 'analog' | 'sayisal') => {
    const y = row === 'analog' ? v.analogY : v.digitalY;
    const amp = noise === 'guclu' ? 6 : 3;
    return (
      <Pick id={`hat-${row}`} selection={selection}>
        <g>
          {[1, 2, 3].map((s) => {
            const [x0, x1] = segmentOf(v, row, s);
            const mid = (x0 + x1) / 2;
            return (
              <g key={s}>
                <rect x={x0} y={y - 16} width={x1 - x0} height={26} fill="transparent" />
                <line x1={x0} y1={y} x2={x1} y2={y} stroke={INK} strokeWidth={2.4} />
                <path d={`M ${mid - 12} ${y - 9} l 4 ${-amp} l 4 ${2 * amp} l 4 ${-2 * amp} l 4 ${2 * amp} l 4 ${-2 * amp} l 4 ${amp}`} fill="none" stroke={ERR} strokeWidth={1.3} />
              </g>
            );
          })}
        </g>
      </Pick>
    );
  };

  const node = (id: Node) => {
    const x = v.nodeX[nodeIndex(id)] as number;
    const y = nodeY(v, id);
    if (END_NODES.includes(id)) {
      const [w, h] = v.endBox;
      return (
        <Pick key={id} id={id} selection={selection}>
          <g>
            <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={8} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={x} y={y + 4.5} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={INK}>
              {labels.ends[id as keyof AnalogSceneLabels['ends']]}
            </text>
          </g>
        </Pick>
      );
    }
    // Yükselteç ve tekrarlayıcı devre şemasındaki gibi üçgen; tekrarlayıcının içinde kare dalga var.
    const t = v.tri;
    const repeater = id === 't1' || id === 't2';
    return (
      <g key={id}>
        <Pick id={id} selection={selection}>
          <g>
            <path d={`M ${x - t / 2} ${y - t / 2} L ${x + t / 2} ${y} L ${x - t / 2} ${y + t / 2} Z`} fill="#fff" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
            {repeater && <path d={`M ${x - t / 2 + 3} ${y + 3} h 3 v -6 h 4 v 6 h 3`} fill="none" stroke={CLEAN} strokeWidth={1.4} />}
          </g>
        </Pick>
        {/* Kısa ad seçilen parçanın adında yok; ekran okuyucu adı okusun diye seçim kutusunun dışında çizilir. */}
        <text x={x} y={y + t / 2 + 12} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={small} fill={MUTED} pointerEvents="none">
          {labels.marks[id as keyof AnalogSceneLabels['marks']]}
        </text>
      </g>
    );
  };

  // Yoldaki sinyal: analog yolda küçük sinüs, sayısal yolda kare dalga.
  const tag = (row: 'analog' | 'sayisal') => {
    if (!onLine || f.segAt >= 1) return null;
    const [x0, x1] = segmentOf(v, row, f.seg);
    const x = x0 + 12 + (x1 - x0 - 24) * f.segAt;
    const y = row === 'analog' ? v.analogY : v.digitalY;
    return (
      <g key={row} pointerEvents="none" transform={`translate(${x.toFixed(1)} ${y})`}>
        <rect x={-12} y={-9} width={24} height={18} rx={4} fill="#fff" stroke={row === 'analog' ? NOISY : CLEAN} strokeWidth={1.6} />
        <path d={row === 'analog' ? 'M -8 0 q 2 -7 4 0 t 4 0 t 4 0 t 4 0' : 'M -8 4 h 4 v -8 h 4 v 8 h 4 v -8 h 4'} fill="none" stroke={row === 'analog' ? NOISY : CLEAN} strokeWidth={1.4} />
      </g>
    );
  };

  const band = (b: readonly [number, number], range: number, ticks: readonly number[]) => (
    <g pointerEvents="none">
      <rect x={v.left} y={b[0]} width={v.right - v.left} height={b[1] - b[0]} fill={BAND} />
      <line x1={v.left} y1={voltY(b, range, 0)} x2={v.right} y2={voltY(b, range, 0)} stroke="#cfd6dd" strokeWidth={1} />
      {ticks.map((t) => (
        <text key={t} x={v.left - 4} y={voltY(b, range, t) + 4} textAnchor="end" fontFamily={MONO} fontSize={small - 1} fill={MUTED}>
          {t > 0 ? `+${t} V` : t < 0 ? `−${-t} V` : '0 V'}
        </text>
      ))}
    </g>
  );

  const curve = (values: readonly number[], b: readonly [number, number], range: number, upTo: number, color: string, width: number, dash?: string) => {
    const count = Math.min(values.length, Math.floor(upTo + 1e-9));
    if (count < 2) return null;
    return (
      <path
        d={path(values.slice(0, count).map((val, k) => [pointX(k), voltY(b, range, val)] as const))}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
        strokeLinejoin="round"
        pointerEvents="none"
      />
    );
  };

  // Analog grafik: önce mikrofonun çıkışı, hat parçalarında yükseltecin çıkışı, sonda hoparlöre giden sinyal.
  const plotA = (() => {
    const b = v.plotA;
    if (f.seg === 0) return [curve(run.original, b, PLOT_A_V, POINTS, CLEAN, 2)];
    const prev = f.seg > 1 && f.segAt < 1 ? curve(run.analog[f.seg - 1] as number[], b, PLOT_A_V, POINTS, NOISY, 1.2, '3 3') : null;
    return [curve(run.original, b, PLOT_A_V, POINTS, ORIGINAL, 1.6), prev, curve(run.analog[f.seg] as number[], b, PLOT_A_V, f.segAt * POINTS, NOISY, 1.8)];
  })();
  const plotALabel = f.seg === 0 ? labels.plotA.kaynak : f.stage === 'karsilastir' ? labels.plotA.son : fill(labels.plotA.hat, { s: f.seg });

  // Sayısal grafik, örnek görünümü: asıl ses, seviyeler, örnekler ve yuvarlama; sonda DAC'nin basamaklı çıkışı.
  const samplesView = (() => {
    const b = v.plotD;
    const L = levelCount(bits);
    const levelLines =
      f.quantized > 0
        ? Array.from({ length: L }, (_, k) => {
            const y = voltY(b, PLOT_D_V, levelValue(k, bits));
            return <line key={`l${k}`} x1={v.left} y1={y} x2={v.right} y2={y} stroke="#c3ccd5" strokeWidth={1} strokeDasharray="2 3" />;
          })
        : null;
    const stems = run.samples.slice(0, f.sampled).map((x, i) => {
      const sx = sampleX(i);
      const quant = i < f.quantized;
      const qy = voltY(b, PLOT_D_V, run.quantized[i] as number);
      const y = voltY(b, PLOT_D_V, x);
      return (
        <g key={`o${i}`}>
          <line x1={sx} y1={voltY(b, PLOT_D_V, 0)} x2={sx} y2={y} stroke={MUTED} strokeWidth={1} />
          <circle cx={sx} cy={y} r={2.6} fill={quant ? '#fff' : MUTED} stroke={MUTED} strokeWidth={1} />
          {quant && <line x1={sx} y1={y} x2={sx} y2={qy} stroke={ERR} strokeWidth={2} />}
          {quant && <circle cx={sx} cy={qy} r={3.4} fill={CLEAN} stroke="#fff" strokeWidth={1} />}
        </g>
      );
    });
    // DAC her değeri bir sonraki örneğe kadar tutar; yanlış seviyeye düşen örnek kırmızı.
    const stairs = run.receivedValues.slice(0, f.compared).map((val, i) => {
      const y = voltY(b, PLOT_D_V, val);
      const bad = wrong.has(i);
      return <line key={`d${i}`} x1={sampleX(i)} y1={y} x2={timeX(v, (i + 1) / rate)} y2={y} stroke={bad ? ERR : CLEAN} strokeWidth={bad ? 3 : 2.4} />;
    });
    return (
      <g pointerEvents="none">
        {levelLines}
        {curve(run.original, b, PLOT_D_V, POINTS, ORIGINAL, 1.6)}
        {f.stage === 'karsilastir' ? stairs : stems}
      </g>
    );
  })();

  // Sayısal grafik, hat görünümü: parçanın sonuna varan gürültülü bitler ve tekrarlayıcının yeniden ürettiği temiz bitler.
  const lineView = (() => {
    const b = v.plotD;
    const seg = run.line[f.seg - 1];
    if (!seg) return null;
    const total = run.bits.length;
    const bw = (v.right - v.left) / total;
    const shown = f.segAt * total;
    const arrived = seg.arrived.slice(0, Math.floor(shown * SUB + 1e-9)).map((val, k) => [v.left + (k + 0.5) * (bw / SUB), voltY(b, PLOT_D_V, val)] as const);
    const out: [number, number][] = [];
    seg.out.forEach((bit, i) => {
      if (i >= shown) return;
      const y = voltY(b, PLOT_D_V, bit === 1 ? LINE_V : -LINE_V);
      out.push([v.left + i * bw, y], [v.left + Math.min(i + 1, shown) * bw, y]);
    });
    return (
      <g pointerEvents="none">
        {seg.flipped.filter((i) => i < shown).map((i) => (
          <rect key={`h${i}`} x={v.left + i * bw} y={b[0]} width={bw} height={b[1] - b[0]} fill={ERR} opacity={0.14} />
        ))}
        <line x1={v.left} y1={voltY(b, PLOT_D_V, 0)} x2={v.right} y2={voltY(b, PLOT_D_V, 0)} stroke={ERR} strokeWidth={1} strokeDasharray="5 4" />
        {arrived.length > 1 && <path d={path(arrived)} fill="none" stroke={NOISY} strokeWidth={1.2} />}
        {out.length > 1 && <path d={path(out)} fill="none" stroke={CLEAN} strokeWidth={2} />}
        {seg.out.slice(0, Math.floor(shown + 1e-9)).map((_, i) => (
          <circle key={`m${i}`} cx={v.left + (i * SUB + MID + 0.5) * (bw / SUB)} cy={voltY(b, PLOT_D_V, seg.arrived[i * SUB + MID] as number)} r={1.8} fill={seg.flipped.includes(i) ? ERR : MUTED} />
        ))}
      </g>
    );
  })();
  const plotDLabel = onLine ? fill(labels.plotD.hat, { s: f.seg }) : f.stage === 'karsilastir' ? labels.plotD.son : labels.plotD.ornek;

  // Örneklerin kodları grafiğin altında; sığmazsa tek ve çift sıradakiler iki sıraya ayrılır.
  const stagger = codesStaggered(v, rate, bits);
  const codes = run.codes.slice(0, f.coded).map((c, i) => (
    <text
      key={`k${i}`}
      x={sampleX(i)}
      y={v.codeY + (stagger && i % 2 === 1 ? 12 : 0)}
      textAnchor="middle"
      fontFamily={MONO}
      fontWeight={650}
      fontSize={codeFont(v)}
      fill={f.stage === 'karsilastir' && i < f.compared && wrong.has(i) ? ERR : INK}
      pointerEvents="none"
    >
      {c}
    </text>
  ));

  // Telefonda adımın odağı.
  const focus = (() => {
    const r = (a: number, b: number) => <rect data-odak="" x={v.left} y={a} width={v.right - v.left} height={b - a} fill="none" pointerEvents="none" />;
    switch (f.stage) {
      case 'kurulum':
        return r(0, v.plotA[1]);
      case 'ornekleme':
      case 'nicemleme':
        return r(v.plotDLabelY - 12, v.plotD[1]);
      case 'kodlama':
        return r(v.plotDLabelY - 12, v.codeY + 14);
      case 'karsilastir':
        return r(v.plotALabelY - 12, v.codeY + 14);
      default:
        return r(v.plotALabelY - 12, v.plotD[1]);
    }
  })();

  const highlight = (() => {
    const s = selection.selected;
    if (!s) return null;
    const ring = (x0: number, y0: number, x1: number, y1: number, key = 'r') => (
      <rect key={key} x={x0 - 4} y={y0 - 4} width={x1 - x0 + 8} height={y1 - y0 + 8} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if (s === 'hat-analog' || s === 'hat-sayisal') {
      const row = s === 'hat-analog' ? 'analog' : 'sayisal';
      const y = row === 'analog' ? v.analogY : v.digitalY;
      return (
        <g>
          {[1, 2, 3].map((k) => {
            const [x0, x1] = segmentOf(v, row, k);
            return ring(x0, y - 16, x1, y + 10, `s${k}`);
          })}
        </g>
      );
    }
    if ((ANALOG_PARTS as readonly string[]).includes(s)) {
      const id = s as Node;
      const [x0, x1] = nodeEdges(v, id);
      const y = nodeY(v, id);
      const h = END_NODES.includes(id) ? v.endBox[1] : v.tri;
      return ring(x0, y - h / 2, x1, y + h / 2);
    }
    return null;
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {rowLabel(labels.analogRow, v.analogLabelY)}
      {rowLabel(labels.digitalRow, v.digitalLabelY)}
      {line('analog')}
      {line('sayisal')}
      {ANALOG_NODES.map(node)}
      {DIGITAL_NODES.map(node)}
      {tag('analog')}
      {tag('sayisal')}
      {rowLabel(plotALabel, v.plotALabelY)}
      {band(v.plotA, PLOT_A_V, [1, 0, -1])}
      {plotA}
      {rowLabel(plotDLabel, v.plotDLabelY)}
      {band(v.plotD, PLOT_D_V, [1, 0, -1])}
      {onLine ? lineView : samplesView}
      {codes}
      {focus}
      {highlight}
    </svg>
  );
}

