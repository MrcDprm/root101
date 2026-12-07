import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import {
  arrowOf,
  BOXES,
  bitX,
  boxRect,
  cableOf,
  cellWidth,
  frameAt,
  hex,
  LEVEL,
  levelOf,
  MID,
  ROW_LABELS,
  shown,
  SUB,
  voltY,
  type Box,
  type HaberLayout,
  type HaberRun,
  type Noise,
  type Point,
  type RowLabel,
} from '@/lib/haberlesme.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// Verici çıkışı mavi, alıcı girişi kehribar; eşik ve ters okunan bitler kırmızı.
const CLEAN = '#2b5d9e';
const NOISY = '#a8740f';
const ERR = '#b43a36';
const ERR_FILL = '#fbe4e2';
const BAND = '#f4f6f8';

export interface HaberSceneLabels {
  readonly kaynak: string;
  readonly verici: string;
  readonly alici: string;
  readonly hedef: string;
  readonly kanal: string;
  readonly gurultu: string;
  readonly protokol: string;
  readonly noise: Readonly<Record<Noise, string>>;
  readonly rows: Readonly<Record<RowLabel, string>>;
}

// Sahnede seçilebilen parçalar.
export const HABER_PARTS = ['kaynak', 'verici', 'kanal', 'gurultu', 'alici', 'hedef', 'protokol'] as const;

// Haberleşme modeli: üstte bileşen zinciri, altında aynı bit ızgarasına hizalı satırlar. Saat ilerledikçe mesaj
// vericiye gider, bitler ve verici çıkışı çizilir, sinyal kanaldan geçerken gürültü alır, alıcı her bitin ortasında
// ölçer, okunan bitler karaktere döner.
export default function HaberlesmeSahnesi({
  run,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  run: HaberRun;
  now: number;
  selection: Selection;
  title: string;
  layout: HaberLayout;
  labels: HaberSceneLabels;
}) {
  const f = frameAt(run, now);
  const tx = f.tx;
  const n = tx.bits.length;
  const cw = cellWidth(v, n);
  const [nw, nh] = v.noiseBox;
  const cab = cableOf(v);
  const cableX0 = cab.x0;
  const cableX1 = cab.x1;
  const cableMid = (cableX0 + cableX1) / 2;
  const noise = tx.params.noise;
  const small = v.font - 2;
  const digit = Math.min(v.font - 1, Math.floor(cw / 0.68));
  const errors = new Set(tx.errors);

  const box = (id: Box) => {
    const [x, y] = v.pos[id];
    const r = boxRect(v, id);
    const two = id === 'kaynak' || id === 'hedef';
    // Kaynakta mesaj, hedefte o ana kadar çözülen karakterler yazar; hatalı mesaj kırmızıdır.
    const sub =
      id === 'kaynak'
        ? tx.params.message
        : id === 'hedef'
          ? tx.receivedCodes.slice(0, f.decoded).map(shown).join('')
          : '';
    const wrong = id === 'hedef' && tx.receivedCodes.slice(0, f.decoded).some((c, i) => c !== tx.codes[i]);
    return (
      <g key={id}>
        <Pick id={id} selection={selection}>
          <g>
            <rect x={r.x0} y={r.y0} width={r.x1 - r.x0} height={r.y1 - r.y0} rx={10} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={x} y={two ? y - 6 : y + 5} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={INK}>
              {labels[id]}
            </text>
          </g>
        </Pick>
        {/* Mesaj seçilen parçanın adında yok; ekran okuyucu adı okusun diye seçim kutusunun dışında çizilir. */}
        {two && (
          <text x={x} y={y + 15} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={v.font + 1} fill={wrong ? ERR : INK} pointerEvents="none">
            {`${sub} `}
          </text>
        )}
      </g>
    );
  };

  // Kaynaktan vericiye ve alıcıdan hedefe giden ince oklar; ucu gidilen kutudadır.
  const arrow = ([a, b]: readonly [Point, Point], key: string) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const back = (k: number, side: number): string => `${(b[0] - dx * k - dy * side).toFixed(1)} ${(b[1] - dy * k + dx * side).toFixed(1)}`;
    return (
      <g key={key} pointerEvents="none">
        <line x1={a[0]} y1={a[1]} x2={b[0] - dx * 6} y2={b[1] - dy * 6} stroke={MUTED} strokeWidth={1.4} />
        <path d={`M ${b[0]} ${b[1]} L ${back(7, 4)} L ${back(7, -4)} z`} fill={MUTED} />
      </g>
    );
  };

  const cable = (
    <Pick id="kanal" selection={selection}>
      <g>
        <rect x={cableX0} y={cab.y - 9} width={cableX1 - cableX0} height={18} fill="transparent" />
        <line x1={cableX0} y1={cab.y} x2={cableX1} y2={cab.y} stroke={INK} strokeWidth={3} />
        <text x={cableMid} y={cab.y + 20} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill={INK}>
          {labels.kanal}
        </text>
      </g>
    </Pick>
  );

  // Gürültü kaynağı kanalın üstünde; gürültü yoksa soluk ve kesik çizgili.
  const quiet = noise === 'yok';
  const noiseSource = (
    <g>
      <path
        d={`M ${cableMid} ${v.noiseY + nh / 2} l -5 6 l 10 6 l -10 6 l 10 6 l -5 4 V ${cab.y - 6}`}
        fill="none"
        stroke={quiet ? '#b8c0c8' : ERR}
        strokeWidth={1.6}
        strokeDasharray={quiet ? '3 3' : undefined}
        pointerEvents="none"
      />
      <Pick id="gurultu" selection={selection}>
        <g opacity={quiet ? 0.75 : 1}>
          <rect x={cableMid - nw / 2} y={v.noiseY - nh / 2} width={nw} height={nh} rx={8} fill={quiet ? '#fff' : ERR_FILL} stroke={quiet ? MUTED : ERR} strokeWidth={1.4} strokeDasharray={quiet ? '5 4' : undefined} />
          <text x={cableMid} y={v.noiseY - 3} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={INK}>
            {labels.gurultu}
          </text>
        </g>
      </Pick>
      {/* Gürültünün gücü seçilen parçanın adında yok; ekran okuyucu adı okusun diye seçim kutusunun dışında çizilir. */}
      <text x={cableMid} y={v.noiseY + 12} textAnchor="middle" fontFamily={UI} fontSize={v.font - 2} fill={quiet ? MUTED : ERR} pointerEvents="none">
        {labels.noise[noise]}
      </text>
    </g>
  );

  // Protokol: verici ile alıcının altından geçen kesik çizgi; iki ucun anlaştığı kurallar.
  const protoW = labels.protokol.length * (v.font - 2) * 0.62 + 20;
  const protocol = (
    <Pick id="protokol" selection={selection}>
      <g>
        <path
          d={`M ${v.pos.verici[0]} ${boxRect(v, 'verici').y1} V ${v.protoY} H ${v.pos.alici[0]} V ${boxRect(v, 'alici').y1}`}
          fill="none"
          stroke={MUTED}
          strokeWidth={1.4}
          strokeDasharray="5 4"
        />
        <rect x={cableMid - protoW / 2} y={v.protoY - 10} width={protoW} height={20} rx={10} fill="#fff" stroke={MUTED} strokeWidth={1.2} />
        <text x={cableMid} y={v.protoY + 4} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.font - 2} fill={INK}>
          {labels.protokol}
        </text>
      </g>
    </Pick>
  );

  const rowLabel = (r: RowLabel) => (
    <text key={r} x={v.labelAbove ? 6 : 8} y={v.labelY[r]} fontFamily={UI} fontWeight={650} fontSize={v.font - 1} fill={MUTED}>
      {labels.rows[r]}
    </text>
  );

  // Karakter ve ASCII kodu, kendi sekiz bitinin üstünde ya da altında.
  const charLabel = (code: number, i: number, y: number, wrong: boolean) => (
    <text key={`k${y}-${i}`} x={v.left + (i * 8 + 4) * cw} y={y} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={small} fill={wrong ? ERR : INK}>
      {`${shown(code)} ${hex(code)}`}
    </text>
  );
  const bitDigit = (b: number, i: number, y: number, wrong: boolean) => (
    <text key={`b${y}-${i}`} x={bitX(v, n, i)} y={y} textAnchor="middle" fontFamily={MONO} fontWeight={wrong ? 800 : 600} fontSize={digit} fill={wrong ? ERR : INK}>
      {b}
    </text>
  );

  // Bayt sınırları iki çizimin boyunca ince çizgiler.
  const bytes = tx.codes.length;
  const byteLines = Array.from({ length: bytes + 1 }, (_, k) => (
    <line key={`s${k}`} x1={v.left + k * 8 * cw} y1={v.clean[0]} x2={v.left + k * 8 * cw} y2={v.noisy[1]} stroke="#dde2e7" strokeWidth={1} />
  ));

  const band = (b: readonly [number, number], key: string) => (
    <g key={key} pointerEvents="none">
      <rect x={v.left} y={b[0]} width={v.right - v.left} height={b[1] - b[0]} fill={BAND} />
      {[LEVEL, 0, -LEVEL].map((t) => (
        <text key={t} x={v.left - 4} y={voltY(b, t) + 4} textAnchor="end" fontFamily={MONO} fontSize={small - 1} fill={MUTED}>
          {t > 0 ? `+${t} V` : t < 0 ? `−${-t} V` : '0 V'}
        </text>
      ))}
    </g>
  );

  // Verici çıkışı: her bit kendi seviyesinde düz çizgi, bit değişince dikine geçiş.
  const cleanPath = (() => {
    if (f.cleanTo <= 0) return null;
    const pts: string[] = [];
    for (let i = 0; i < n && i < f.cleanTo; i++) {
      const y = voltY(v.clean, levelOf(tx.bits[i] as 0 | 1));
      const x0 = v.left + i * cw;
      const x1 = v.left + Math.min(i + 1, f.cleanTo) * cw;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x0.toFixed(1)} ${y.toFixed(1)} L ${x1.toFixed(1)} ${y.toFixed(1)}`);
    }
    return <path d={pts.join(' ')} fill="none" stroke={CLEAN} strokeWidth={2} pointerEvents="none" />;
  })();

  // Alıcı girişi: gürültülü sinyal, çizimin sınırında kırpılır.
  const noisyPath = (() => {
    const count = Math.min(n * SUB, Math.floor(f.noisyTo * SUB + 1e-9));
    if (count < 2) return null;
    const pts = tx.samples.slice(0, count).map((s, k) => {
      const x = v.left + (k + 0.5) * (cw / SUB);
      return `${k === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${voltY(v.noisy, s).toFixed(1)}`;
    });
    return <path d={pts.join(' ')} fill="none" stroke={NOISY} strokeWidth={1.6} strokeLinejoin="round" pointerEvents="none" />;
  })();

  const burstMark =
    tx.burst !== null && f.noisyTo > tx.burst ? (
      <rect x={v.left + tx.burst * cw} y={v.noisy[0]} width={cw} height={v.noisy[1] - v.noisy[0]} fill={ERR} opacity={0.12} pointerEvents="none" />
    ) : null;

  const threshold = (
    <line x1={v.left} y1={voltY(v.noisy, 0)} x2={v.right} y2={voltY(v.noisy, 0)} stroke={ERR} strokeWidth={1.2} strokeDasharray="6 4" pointerEvents="none" />
  );

  // Alıcının ölçtüğü noktalar: bitin ortası, doğru okunan yeşil, ters okunan kırmızı.
  const samples = tx.measured.slice(0, f.sampled).map((m, i) => (
    <circle key={`o${i}`} cx={v.left + (i * SUB + MID + 0.5) * (cw / SUB)} cy={voltY(v.noisy, m)} r={Math.min(4, cw / 3)} fill={errors.has(i) ? SIGNAL.dropped : SIGNAL.reply} stroke="#fff" strokeWidth={1} pointerEvents="none" />
  ));

  // Yoldaki mesaj ve kanaldaki sinyal.
  const messageTag = (() => {
    if (f.messageAt === null) return null;
    // Yatay okta mesaj okun üstünden, dikey okta okun üzerinden gider.
    const [a, b] = arrowOf(v, 'kaynak', 'verici');
    const x = a[0] + (b[0] - a[0]) * f.messageAt;
    const y = a[1] + (b[1] - a[1]) * f.messageAt - (a[1] === b[1] ? 15 : 0);
    const w = tx.params.message.length * v.font * 0.62 + 14;
    return (
      <g pointerEvents="none">
        <rect x={x - w / 2} y={y - 9} width={w} height={18} rx={5} fill="#fff" stroke={INK} strokeWidth={1.4} />
        <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={v.font - 2} fill={INK}>
          {tx.params.message}
        </text>
      </g>
    );
  })();
  const signalTag =
    f.signalAt === null ? null : (
      <g pointerEvents="none" transform={`translate(${cableX0 + 12 + (cableX1 - cableX0 - 24) * f.signalAt} ${cab.y})`}>
        <rect x={-12} y={-9} width={24} height={18} rx={4} fill="#fff" stroke={NOISY} strokeWidth={1.6} />
        <path d="M -8 4 h 4 v -8 h 4 v 8 h 4 v -8 h 4" fill="none" stroke={NOISY} strokeWidth={1.4} />
      </g>
    );

  // Telefonda adımın odağı: o aşamada değişen satırlar kutunun ortasına gelir.
  const focus = (() => {
    const y = (a: number, b: number) => <rect data-odak="" x={v.left} y={a} width={v.right - v.left} height={b - a} fill="none" pointerEvents="none" />;
    switch (f.stage) {
      case 'kurulum':
      case 'mesaj':
        return y(Math.min(v.noiseY - nh / 2, ...BOXES.map((b) => boxRect(v, b).y0)), v.protoY + 10);
      case 'kodlama':
        return y(v.sentCharsY - 14, v.bitsY + 4);
      case 'sinyal':
        return y(v.bitsY - 14, v.clean[1]);
      case 'kanal':
        return y(v.clean[0], v.noisy[1]);
      case 'ornekleme':
        return y(v.noisy[0], v.receivedY + 4);
      default:
        return y(v.noisy[0], v.receivedCharsY + 4);
    }
  })();

  const highlight = (() => {
    const s = selection.selected;
    if (!s) return null;
    const ring = (cx: number, cy: number, w: number, h: number) => (
      <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if ((BOXES as readonly string[]).includes(s)) return ring(...v.pos[s as Box], ...v.size[s as Box]);
    if (s === 'gurultu') return ring(cableMid, v.noiseY, nw, nh);
    if (s === 'kanal') return ring(cableMid, cab.y + 6, cableX1 - cableX0, 30);
    if (s === 'protokol') return ring(cableMid, v.protoY, protoW, 20);
    return null;
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {band(v.clean, 'temiz')}
      {band(v.noisy, 'gurultulu')}
      {byteLines}
      {ROW_LABELS.map(rowLabel)}
      {noiseSource}
      {arrow(arrowOf(v, 'kaynak', 'verici'), 'ok-1')}
      {arrow(arrowOf(v, 'alici', 'hedef'), 'ok-2')}
      {cable}
      {protocol}
      {BOXES.map(box)}
      {tx.codes.slice(0, f.bitsShown / 8).map((c, i) => charLabel(c, i, v.sentCharsY, false))}
      {tx.bits.slice(0, f.bitsShown).map((b, i) => bitDigit(b, i, v.bitsY, false))}
      {cleanPath}
      {burstMark}
      {threshold}
      {noisyPath}
      {samples}
      {tx.received.slice(0, f.sampled).map((b, i) => bitDigit(b, i, v.receivedY, errors.has(i)))}
      {tx.receivedCodes.slice(0, f.decoded).map((c, i) => charLabel(c, i, v.receivedCharsY, c !== tx.codes[i]))}
      {messageTag}
      {signalTag}
      {focus}
      {highlight}
    </svg>
  );
}

