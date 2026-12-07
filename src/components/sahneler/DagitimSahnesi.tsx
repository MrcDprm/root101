import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CHART_N,
  chartMax,
  chartPoints,
  chartTicks,
  frameAt,
  MODES,
  p2pLimit,
  BAR_TAIL,
  barLabelWidth,
  peerPos,
  peerScale,
  snakeOrder,
  progressAt,
  rateOf,
  secondsText,
  SERVER_UP,
  sharesOf,
  timeOf,
  type DagitimLayout,
  type Mode,
  type Stage,
} from '@/lib/dagitim.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f7f4ee';
// İki yolun kendi rengi: istemci sunucu koyu mavi, eşler arası turuncu.
export const MODE_COLOR: Readonly<Record<Mode, string>> = { cs: '#2c5c8f', p2p: '#c4621b' };
const DONE = '#2f8a4a';
const LINE = '#c9c2b4';

type Labels = {
  readonly server: string;
  readonly file: string;
  readonly up: string;
  readonly modes: Readonly<Record<Mode, string>>;
  readonly clock: string;
  readonly done: string;
  readonly perPeer: string;
  readonly axisN: string;
  readonly axisT: string;
  readonly limit: string;
};

// Sahnede seçilebilen parçalar: sunucu, alıcılar, iki yolun süre çubukları ve grafik.
export const DAGITIM_PARTS = ['sunucu', 'alicilar', 'sure-cs', 'sure-p2p', 'grafik'] as const;

type Pt = readonly [number, number];
const frac = (x: number) => x - Math.floor(x);

// İstemci sunucu ve eşler arası: sunucu bir dosyayı N alıcıya dağıtır. Alıcıların altındaki çubuk dosyanın ne kadarını
// aldığını gösterir; çizgilerdeki noktalar veri akışıdır, hızları bağlantının hızıyla orantılıdır. Altta iki yolun
// süresi aynı ölçekte; grafik adımında süre alıcı sayısına göre çizilir.
export default function DagitimSahnesi({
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
  layout: DagitimLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const p = cur.p;
  const mode = cur.mode;
  const sel = selection.selected;
  const grafik = cur.show === 'grafik';
  // Grafik adımında ağ silinir, grafik belirir; grafikten çıkarken tersi.
  const chartOpacity = grafik ? (f.prev.show === 'grafik' ? 1 : f.fade) : f.prev.show === 'grafik' ? 1 - f.fade : 0;
  const netOpacity = 1 - chartOpacity;
  const running = cur.show !== 'bos';
  const t = f.t;
  const total = timeOf(mode, p);
  const prog = running ? progressAt(mode, p, t) : 0;
  const active = running && prog < 1;
  const [sx, sy] = v.server;
  const peers: Pt[] = Array.from({ length: p.n }, (_, i) => peerPos(v, p.n, i));
  const num = (x: number) => String(x).replace('.', decimal);

  // Akış noktaları: çizgi boyunca kayan küçük daireler; hız bağlantının Mbit/s değeriyle orantılı.
  const phase = (t / 1000) * 3;
  const dots = (a: Pt, b: Pt, rate: number, color: string, key: string) => {
    if (!active || rate <= 0) return null;
    const count = 3;
    return Array.from({ length: count }, (_, j) => {
      const q = frac(phase * (rate / 6) + j / count);
      return <circle key={`${key}-${j}`} cx={a[0] + (b[0] - a[0]) * q} cy={a[1] + (b[1] - a[1]) * q} r={3} fill={color} />;
    });
  };
  const shares = mode === 'p2p' ? sharesOf(p) : { fromServer: rateOf('cs', p), fromPeers: 0 };
  const serverOut: Pt = [sx + 26, sy];
  const color = MODE_COLOR[mode];

  const k = peerScale(v, p.n);
  const lines: ReactNode[] = [];
  const flow: ReactNode[] = [];
  peers.forEach((q, i) => {
    const end: Pt = [q[0] - 18 * k, q[1]];
    lines.push(<line key={`s${i}`} x1={serverOut[0]} y1={serverOut[1]} x2={end[0]} y2={end[1]} stroke={LINE} strokeWidth={1.4} />);
    flow.push(dots(serverOut, end, shares.fromServer, color, `s${i}`));
  });
  if (mode === 'p2p') {
    // Eşler birbirine yükler. Çizim karışmasın diye yalnız yılan sırasındaki komşular bağlanır: satırlar sırayla soldan
    // sağa ve sağdan sola okunur, satır sonları dikey bağlanır.
    const order = snakeOrder(p.n);
    order.forEach((a, j) => {
      const b = order[j + 1];
      if (b === undefined) return;
      const qa = peers[a] as Pt;
      const qb = peers[b] as Pt;
      lines.push(<line key={`p${j}`} x1={qa[0]} y1={qa[1] + 4} x2={qb[0]} y2={qb[1] + 4} stroke={MODE_COLOR.p2p} strokeWidth={1.4} strokeDasharray="3 4" opacity={0.75} />);
      flow.push(dots([qa[0], qa[1] + 4], [qb[0], qb[1] + 4], shares.fromPeers, MODE_COLOR.p2p, `p${j}`));
      flow.push(dots([qb[0], qb[1] + 4], [qa[0], qa[1] + 4], shares.fromPeers, MODE_COLOR.p2p, `r${j}`));
    });
  }

  const peerNode = (q: Pt, i: number) => {
    const [x, y] = q;
    const done = running && prog >= 1;
    return (
      <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
        <rect x={-14} y={-12} width={28} height={17} rx={2.5} fill="#fff" stroke={INK} strokeWidth={1.6} />
        <path d="M -17 5 L 17 5" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <rect x={-15} y={10} width={30} height={5} rx={2} fill="#e6e1d6" />
        <rect x={-15} y={10} width={30 * prog} height={5} rx={2} fill={done ? DONE : color} />
      </g>
    );
  };

  // Grafik tam görünürken ağ gizlenir; görünmeyen parçalar tıklanamaz, sekmeyle de ulaşılamaz.
  const network = (
    <g opacity={netOpacity} visibility={netOpacity <= 0 ? 'hidden' : undefined}>
      {lines}
      {flow}
      <Pick id="sunucu" selection={selection}>
        <g>
          <rect x={sx - 24} y={sy - 38} width={48} height={76} rx={5} fill="#fff" stroke={INK} strokeWidth={2} />
          {[-24, -8, 8, 24].map((dy) => (
            <g key={dy}>
              <line x1={sx - 16} y1={sy + dy} x2={sx + 8} y2={sy + dy} stroke={INK} strokeWidth={1.6} />
              <circle cx={sx + 15} cy={sy + dy} r={2.4} fill={active ? color : MUTED} />
            </g>
          ))}
        </g>
      </Pick>
      <g pointerEvents="none" fontFamily={UI} textAnchor="middle">
        <text x={sx} y={sy - 48} fontWeight={650} fontSize={v.font - 2} fill={MUTED}>
          {labels.file}
        </text>
        <text x={sx} y={sy + 56} fontWeight={800} fontSize={v.font} fill={INK}>
          {labels.server}
        </text>
        <text x={sx} y={sy + 72} fontWeight={650} fontSize={v.font - 2} fill={MUTED}>
          {fill(labels.up, { rate: SERVER_UP })}
        </text>
        {sel === 'sunucu' && <rect x={sx - 30} y={sy - 44} width={60} height={88} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
      </g>
      <Pick id="alicilar" selection={selection}>
        <g>{peers.map(peerNode)}</g>
      </Pick>
      {sel === 'alicilar' && (
        <rect x={v.peers[0] - 4} y={v.peers[1] - 4} width={v.peers[2] + 8} height={v.peers[3] + 8} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
      )}
      {running && (
        <g pointerEvents="none" fontFamily={UI}>
          <text x={v.peers[0] + v.peers[2] / 2} y={v.peers[1] + v.peers[3] + 16} textAnchor="middle" fontWeight={650} fontSize={v.font - 2} fill={MUTED}>
            {fill(labels.perPeer, { rate: num(Math.round(rateOf(mode, p) * 10) / 10) })}
          </text>
        </g>
      )}
    </g>
  );

  // Grafik: iki yolun süresi alıcı sayısına göre; şimdiki N işaretli, eşler arasının sınırı kesikli.
  const chart = (() => {
    if (chartOpacity <= 0) return null;
    const [cx, cy, cw, ch] = v.chart;
    const max = chartMax();
    const X = (n: number) => cx + (n / CHART_N) * cw;
    const Y = (s: number) => cy + ch - (s / max) * ch;
    const limit = p2pLimit(p.u);
    return (
      <g opacity={chartOpacity}>
        <Pick id="grafik" selection={selection}>
          <rect x={cx} y={cy} width={cw} height={ch} fill="#fff" stroke={LINE} strokeWidth={1.2} />
        </Pick>
        <g pointerEvents="none" fontFamily={UI}>
          {chartTicks(max).map((s) => (
            <g key={s}>
              <line x1={cx} y1={Y(s)} x2={cx + cw} y2={Y(s)} stroke="#eee8dc" strokeWidth={1} />
              <text x={cx - 6} y={Y(s) + 4} textAnchor="end" fontSize={v.font - 3} fill={MUTED}>
                {s}
              </text>
            </g>
          ))}
          {[0, 10, 20, 30].map((n) => (
            <text key={n} x={X(n)} y={cy + ch + 14} textAnchor="middle" fontSize={v.font - 3} fill={MUTED}>
              {n}
            </text>
          ))}
          <text x={cx + cw} y={cy + ch + 27} textAnchor="end" fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
            {labels.axisN}
          </text>
          <text x={cx} y={cy - 8} fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
            {labels.axisT}
          </text>
          <line x1={cx} y1={Y(limit)} x2={cx + cw} y2={Y(limit)} stroke={MODE_COLOR.p2p} strokeWidth={1.2} strokeDasharray="5 4" />
          <text x={cx + cw - 4} y={Y(limit) - 6} textAnchor="end" fontSize={v.font - 2} fontWeight={650} fill={MODE_COLOR.p2p}>
            {fill(labels.limit, { time: secondsText(limit) })}
          </text>
          {MODES.map((m) => {
            const pts = chartPoints(m, p.u);
            const here: Pt = [X(p.n), Y(timeOf(m, p))];
            return (
              <g key={m}>
                <path d={pts.map(([n, s], i) => `${i === 0 ? 'M' : 'L'} ${X(n).toFixed(1)} ${Y(s).toFixed(1)}`).join(' ')} fill="none" stroke={MODE_COLOR[m]} strokeWidth={2.6} />
                <circle cx={here[0]} cy={here[1]} r={5} fill="#fff" stroke={MODE_COLOR[m]} strokeWidth={2.6} />
                {/* İstemci sunucunun etiketi çizginin sol üstüne, eşler arasınınki altına yazılır; ikisi de çizgiye binmez. */}
                <text x={here[0] + (m === 'cs' ? -9 : 9)} y={here[1] + (m === 'cs' ? -8 : 18)} textAnchor={m === 'cs' ? 'end' : 'start'} fontSize={v.font - 1} fontWeight={800} fill={MODE_COLOR[m]}>
                  {secondsText(timeOf(m, p))}
                </text>
              </g>
            );
          })}
          {sel === 'grafik' && <rect x={cx - 4} y={cy - 4} width={cw + 8} height={ch + 8} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  })();

  // Süre çubukları: iki yolun süresi aynı ölçekte; oynayan yolun çubuğu saatle dolar.
  const [bx, by, bw, bh] = v.bars;
  const longest = Math.max(...MODES.map((m) => timeOf(m, p)));
  const labelW = barLabelWidth(v);
  const barW = bw - labelW - BAR_TAIL;
  const rowH = (bh - 12) / 2;
  const bars = MODES.map((m, i) => {
    const y = by + 8 + i * rowH;
    const d = timeOf(m, p);
    const len = (d / longest) * barW;
    // Bu adımda oynayan yol saatle dolar; daha önce oynamış yol dolu kalır.
    const played = stages.slice(0, f.step + 1).some((s) => s.mode === m && s.show === 'run' && s.p.n === p.n);
    const filled = !running ? 0 : m === mode && cur.show === 'run' ? Math.min(t, d) / d : played || cur.show !== 'run' ? 1 : 0;
    const on = m === mode && running;
    const id = `sure-${m}`;
    return (
      <g key={m}>
        <Pick id={id} selection={selection}>
          <g>
            <rect x={bx} y={y} width={labelW - 8} height={rowH - 4} fill="transparent" />
            <text x={bx + 4} y={y + rowH / 2 + 3} fontFamily={UI} fontWeight={on ? 800 : 650} fontSize={v.font} fill={MODE_COLOR[m]}>
              {labels.modes[m]}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none">
          <rect x={bx + labelW} y={y + rowH / 2 - 7} width={len} height={14} rx={3} fill="none" stroke={MODE_COLOR[m]} strokeWidth={1.2} strokeDasharray="4 3" opacity={on || played ? 0.6 : 0} />
          <rect x={bx + labelW} y={y + rowH / 2 - 7} width={len * filled} height={14} rx={3} fill={MODE_COLOR[m]} />
          {filled > 0 && (
            <text x={bx + labelW + len + 6} y={y + rowH / 2 + 4} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={filled >= 1 ? INK : MUTED}>
              {filled >= 1 ? secondsText(d) : secondsText(Math.min(t, d))}
            </text>
          )}
          {sel === id && <rect x={bx - 3} y={y - 2} width={bw + 6} height={rowH} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  });

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.bars[1] - 8} rx={12} fill={PAPER} />
      {network}
      {chart}
      <g pointerEvents="none" fontFamily={UI}>
        {running && !grafik && (
          <text x={12} y={22} fontWeight={800} fontSize={v.font} fill={color}>
            {labels.modes[mode]}
          </text>
        )}
        {cur.show === 'run' && (
          <text x={v.width - 12} y={22} textAnchor="end" fontWeight={700} fontSize={v.font} fill={prog >= 1 ? DONE : INK}>
            {prog >= 1 ? `${secondsText(total)}, ${labels.done}` : fill(labels.clock, { t: secondsText(t) })}
          </text>
        )}
      </g>
      <rect x={bx} y={by} width={bw} height={bh} rx={10} fill="#fff" stroke="#e3ddd1" strokeWidth={1.2} />
      {bars}
      {/* Telefonda sahnenin tamamı odaktır; süre çubukları da görünmeli. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
