import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  BAR_TAIL,
  barLabelWidth,
  binomial,
  CHANNELS,
  endOf,
  frameAt,
  LINKS,
  MODES,
  boxWidth,
  laptopScale,
  NODES,
  OTHER_LANES,
  OUR_LANE,
  overflowOf,
  packetAt,
  percentText,
  receivedAt,
  secondsText,
  SETUP_S,
  setupAt,
  TINY,
  timeOf,
  type AnahtarlamaLayout,
  type Mode,
  type Stage,
} from '@/lib/anahtarlama.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f4f1ea';
// İki yolun kendi rengi: devre koyu yeşil, paket mor. Başka konuşmaların kanalları gri.
export const MODE_COLOR: Readonly<Record<Mode, string>> = { devre: '#2d7a5b', paket: '#6b4fa3' };
const OTHER = '#8e979f';
const FREE = '#ddd7ca';
const OVER = '#c0392b';
const DONE = '#2f8a4a';

type Labels = {
  readonly nodes: Readonly<Record<(typeof NODES)[number], string>>;
  readonly modes: Readonly<Record<Mode, string>>;
  readonly link: string;
  readonly channels: string;
  readonly message: string;
  readonly received: string;
  readonly setup: string;
  readonly ack: string;
  readonly clock: string;
  readonly done: string;
  readonly axisK: string;
  readonly axisP: string;
  readonly limit: string;
  readonly over: string;
  readonly overTiny: string;
  readonly overNone: string;
};

// Sahnede seçilebilen parçalar: gönderen, alıcı, yönlendiriciler, hatlar, iki yolun süre çubukları ve dağılım grafiği.
export const ANAHTARLAMA_PARTS = ['kaynak', 'hedef', 'yonlendiriciler', 'hatlar', 'sure-devre', 'sure-paket', 'dagilim'] as const;

// Paket ve devre anahtarlama: A, iki yönlendirici üzerinden B'ye 1 Mbit gönderir. Devrede her hat on kanala bölünmüş
// çizilir; bizim kanalımız renklidir, gri kanallar başka konuşmalarındır, kesikli olanlar ayrılmış ama sessizdir.
// Pakette hat tek bir şerittir ve numaralı paketler hat hat ilerler. Altta iki yolun süresi aynı ölçekte durur;
// dağılım adımında aynı anda etkin kullanıcı sayısının olasılıkları çizilir.
export default function AnahtarlamaSahnesi({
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
  layout: AnahtarlamaLayout;
  labels: Labels;
  decimal: string;
}) {
  const f = frameAt(stages, now);
  const cur = f.stage;
  const p = cur.p;
  const mode = cur.mode;
  const t = f.t;
  const sel = selection.selected;
  const num = (x: number | string) => String(x).replace('.', decimal);
  const secs = (s: number) => num(secondsText(s));
  const isChart = (s: Stage) => s.show === 'dagilim';
  const chartOpacity = isChart(cur) ? (isChart(f.prev) ? 1 : f.fade) : isChart(f.prev) ? 1 - f.fade : 0;
  const netOpacity = 1 - chartOpacity;
  // Kanallar devrede görünür, pakette tek şeride döner.
  const laneOf = (s: Stage) => (s.mode === 'devre' ? 1 : 0);
  const laneOpacity = laneOf(f.prev) + (laneOf(cur) - laneOf(f.prev)) * f.fade;
  const running = cur.show === 'run' || cur.show === 'kur';
  const sending = cur.show !== 'bos';

  const { xs, y, lane } = v;
  const node = v.node;
  const band = lane * CHANNELS;
  const linkX = (j: number): readonly [number, number] => [(xs[j] as number) + node + 4, (xs[j + 1] as number) - node - 4];
  const laneY = (l: number) => y - ((CHANNELS - 1) / 2) * lane + l * lane;
  // Kurulumda ayrılmış hat sayısı; kurulumdan sonra hepsi ayrılmıştır.
  const setup = mode === 'devre' && sending && t < SETUP_S ? setupAt(t) : null;
  const reserved = mode !== 'devre' || !sending ? 0 : setup ? setup.reserved : LINKS;
  const flowing = mode === 'devre' && cur.show === 'run' && t > SETUP_S && t < endOf(cur);

  const links: ReactNode[] = [];
  for (let j = 0; j < LINKS; j++) {
    const [x0, x1] = linkX(j);
    const lanes = Array.from({ length: CHANNELS }, (_, l) => {
      const ly = laneY(l);
      if (l === OUR_LANE[j]) {
        const on = j < reserved;
        return (
          <line
            key={l}
            x1={x0}
            y1={ly}
            x2={x1}
            y2={ly}
            stroke={on ? MODE_COLOR.devre : FREE}
            strokeWidth={on ? 2.4 : 1}
            strokeDasharray={flowing ? '7 4' : undefined}
            strokeDashoffset={flowing ? -t * 30 : undefined}
          />
        );
      }
      const s = OTHER_LANES[j]?.[l] ?? 'bos';
      return <line key={l} x1={x0} y1={ly} x2={x1} y2={ly} stroke={s === 'bos' ? FREE : OTHER} strokeWidth={s === 'konusuyor' ? 1.8 : 1} strokeDasharray={s === 'susuyor' ? '3 3' : undefined} />;
    });
    links.push(
      <g key={j}>
        <g opacity={laneOpacity}>{lanes}</g>
        {/* Pakette hat tek bir şerittir; paketin yüksekliğinden biraz kalın. */}
        <rect x={x0} y={y - 11} width={x1 - x0} height={22} rx={4} fill={FREE} opacity={1 - laneOpacity} />
      </g>,
    );
  }

  // Paketler: hattaki paket hattın başından sonuna kayar; yönlendirici paketin tamamını alınca sonraki hatta verir.
  const packets: ReactNode[] = [];
  const buffers: number[] = [0, 0];
  if (mode === 'paket' && sending) {
    const pw = p.packets > 4 ? 13 : 20;
    for (let i = 0; i < p.packets; i++) {
      const at = packetAt(p.packets, i, t);
      if (at.where !== 'hat') continue;
      const [x0, x1] = linkX(at.link);
      const x = x0 + pw / 2 + (x1 - x0 - pw) * at.q;
      if (at.link < LINKS - 1) buffers[at.link] = at.q;
      packets.push(
        <g key={i}>
          <rect x={x - pw / 2} y={y - 7} width={pw} height={14} rx={2.5} fill={MODE_COLOR.paket} />
          <text x={x} y={y + 4} textAnchor="middle" fontSize={p.packets > 4 ? 8 : 10} fontWeight={800} fill="#fff" fontFamily={UI}>
            {i + 1}
          </text>
        </g>,
      );
    }
  }

  // Kurulum sinyali: gidişte kanal ayırır, dönüşte onay getirir.
  const signal = (() => {
    if (!setup) return null;
    const j = Math.min(LINKS - 1, Math.floor(setup.x));
    const [x0, x1] = linkX(j);
    const xj = setup.x - j;
    const x = setup.x >= LINKS ? linkX(LINKS - 1)[1] : x0 + (x1 - x0) * xj;
    return (
      <g pointerEvents="none" fontFamily={UI}>
        <circle cx={x} cy={y} r={6} fill={setup.forward ? MODE_COLOR.devre : '#fff'} stroke={MODE_COLOR.devre} strokeWidth={2.2} />
        <text x={x} y={y - band / 2 - 6} textAnchor="middle" fontSize={v.font - 2} fontWeight={700} fill={MODE_COLOR.devre}>
          {setup.forward ? labels.setup : labels.ack}
        </text>
      </g>
    );
  })();

  const laptop = (x: number, k: number) => (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <rect x={-14} y={-12} width={28} height={17} rx={2.5} fill="#fff" stroke={INK} strokeWidth={1.6} />
      <path d="M -17 5 L 17 5" stroke={INK} strokeWidth={2} strokeLinecap="round" />
    </g>
  );
  // Yönlendirici: daire içinde iki yönlü ok; çizim 22 birimlik düğüme göre yapılıp düğümün boyuna ölçeklenir.
  const router = (x: number) => (
    <g key={x} transform={`translate(${x} ${y}) scale(${node / 22})`}>
      <circle r={16} fill="#fff" stroke={INK} strokeWidth={2} />
      <path
        d="M -8 -3 L 8 -3 M 4 -7 L 8 -3 L 4 1 M 8 4 L -8 4 M -4 0 L -8 4 L -4 8"
        fill="none"
        stroke={INK}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
  const k = laptopScale(v);

  // Mesaj kutuları: A'da gönderilmeyi bekleyen, B'de alınan pay. Pakette kutu paket sayısı kadar parçaya bölünür.
  const boxW = boxWidth(v);
  // Gönderenin yazısı kutunun soluna, alıcınınki sağına hizalanır; dar sahnede kenardan taşmaz.
  const msgBox = (x: number, label: string, part: (i: number) => number, side: 'start' | 'end') => {
    const n = mode === 'paket' ? p.packets : 1;
    const w = boxW / n;
    return (
      <g pointerEvents="none" fontFamily={UI}>
        <text x={side === 'start' ? x - boxW / 2 : x + boxW / 2} y={v.boxY - 8} textAnchor={side} fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
          {label}
        </text>
        {Array.from({ length: n }, (_, i) => (
          <g key={i}>
            <rect x={x - boxW / 2 + i * w + 1} y={v.boxY} width={w - 2} height={14} rx={2} fill="#fff" stroke={MODE_COLOR[mode]} strokeWidth={1} />
            <rect x={x - boxW / 2 + i * w + 1} y={v.boxY} width={(w - 2) * part(i)} height={14} rx={2} fill={MODE_COLOR[mode]} />
          </g>
        ))}
      </g>
    );
  };
  const got = receivedAt(mode, p, t);
  const left = (i: number) => {
    if (!sending) return 1;
    if (mode === 'devre') return 1 - got;
    const at = packetAt(p.packets, i, t);
    return at.where === 'bekliyor' || (at.where === 'hat' && at.link === 0) ? 1 : 0;
  };
  const arrived = (i: number) => {
    if (!sending) return 0;
    if (mode === 'devre') return got;
    return packetAt(p.packets, i, t).where === 'vardi' ? 1 : 0;
  };

  const [ax, , , bx] = xs;
  // Grafik tam görünürken ağ gizlenir; görünmeyen parçalar tıklanamaz, sekmeyle de ulaşılamaz.
  const network = (
    <g opacity={netOpacity} visibility={netOpacity <= 0 ? 'hidden' : undefined}>
      <Pick id="hatlar" selection={selection}>
        <g>{links}</g>
      </Pick>
      {packets}
      {signal}
      <Pick id="kaynak" selection={selection}>
        {laptop(ax, k)}
      </Pick>
      <Pick id="hedef" selection={selection}>
        {laptop(bx, k)}
      </Pick>
      <Pick id="yonlendiriciler" selection={selection}>
        <g>{[xs[1], xs[2]].map((x) => router(x))}</g>
      </Pick>
      <g pointerEvents="none" fontFamily={UI}>
        {NODES.map((id, i) => (
          <text key={id} x={xs[i]} y={y - band / 2 - 22} textAnchor="middle" fontWeight={800} fontSize={v.font} fill={INK}>
            {labels.nodes[id]}
          </text>
        ))}
        {/* Yönlendiricinin tamponu: gelen paketin ne kadarı alındı; tamamı gelmeden paket iletilmez. */}
        {mode === 'paket' &&
          [xs[1], xs[2]].map((x, r) => (
            <g key={x} opacity={1 - laneOpacity}>
              <rect x={x - 16} y={y + node} width={32} height={6} rx={2} fill="#fff" stroke={MODE_COLOR.paket} strokeWidth={1} />
              <rect x={x - 16} y={y + node} width={32 * (buffers[r] ?? 0)} height={6} rx={2} fill={MODE_COLOR.paket} />
            </g>
          ))}
        {Array.from({ length: LINKS }, (_, j) => {
          const [x0, x1] = linkX(j);
          return (
            <text key={j} x={(x0 + x1) / 2} y={y + band / 2 + 16} textAnchor="middle" fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
              {labels.link}
            </text>
          );
        })}
        <text x={((xs[1] as number) + (xs[2] as number)) / 2} y={y + band / 2 + 32} textAnchor="middle" fontSize={v.font - 2} fontWeight={650} fill={MODE_COLOR.devre} opacity={laneOpacity}>
          {labels.channels}
        </text>
        {sel === 'kaynak' && <rect x={ax - 21 * k} y={y - 16 * k} width={42 * k} height={30 * k} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        {sel === 'hedef' && <rect x={bx - 21 * k} y={y - 16 * k} width={42 * k} height={30 * k} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        {sel === 'yonlendiriciler' &&
          [xs[1], xs[2]].map((x) => <rect key={x} x={x - node} y={y - node} width={node * 2} height={node * 2} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />)}
        {sel === 'hatlar' && <rect x={linkX(0)[0] - 4} y={y - band / 2 - 5} width={linkX(LINKS - 1)[1] - linkX(0)[0] + 8} height={band + 10} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
      </g>
      {msgBox(ax, labels.message, left, 'start')}
      {msgBox(bx, labels.received, arrived, 'end')}
    </g>
  );

  // Dağılım: aynı anda etkin kullanıcı sayısının olasılıkları. Kanal sayısının üstü kırmızıdır; devre o kullanıcıları
  // hiç kabul etmez, pakette o anlarda hat yetmez.
  const chart = (() => {
    if (chartOpacity <= 0) return null;
    const [cx, cy, cw, ch] = v.chart;
    const pmf = binomial(p.users, p.active / 100);
    const max = Math.max(...pmf);
    const slot = cw / (p.users + 1);
    const X = (kk: number) => cx + (kk + 0.5) * slot;
    const o = overflowOf(p.users, p.active);
    const over = p.users <= CHANNELS ? fill(labels.overNone, { channels: CHANNELS }) : o < TINY ? fill(labels.overTiny, { channels: CHANNELS }) : fill(labels.over, { channels: CHANNELS, p: num(percentText(o)) });
    const limitX = cx + (CHANNELS + 1) * slot;
    return (
      <g opacity={chartOpacity}>
        <Pick id="dagilim" selection={selection}>
          <rect x={cx} y={cy} width={cw} height={ch} fill="#fff" stroke={FREE} strokeWidth={1.2} />
        </Pick>
        <g pointerEvents="none" fontFamily={UI}>
          {pmf.map((q, kk) => (
            <rect key={kk} x={X(kk) - slot * 0.38} y={cy + ch - (q / max) * (ch - 24)} width={slot * 0.76} height={(q / max) * (ch - 24)} fill={kk > CHANNELS ? OVER : MODE_COLOR.paket} />
          ))}
          <line x1={limitX} y1={cy} x2={limitX} y2={cy + ch} stroke={MODE_COLOR.devre} strokeWidth={1.4} strokeDasharray="5 4" />
          <text x={limitX - 4} y={cy + 14} textAnchor="end" fontSize={v.font - 2} fontWeight={700} fill={MODE_COLOR.devre}>
            {fill(labels.limit, { channels: CHANNELS })}
          </text>
          <text x={cx + cw - 6} y={cy + 14} textAnchor="end" fontSize={v.font - 1} fontWeight={800} fill={p.users > CHANNELS && o >= TINY ? OVER : MUTED}>
            {over}
          </text>
          {Array.from({ length: Math.floor(p.users / 10) + 1 }, (_, i) => i * 10).map((kk) => (
            <text key={kk} x={X(kk)} y={cy + ch + 14} textAnchor="middle" fontSize={v.font - 3} fill={MUTED}>
              {kk}
            </text>
          ))}
          <text x={cx + cw} y={cy + ch + 28} textAnchor="end" fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
            {labels.axisK}
          </text>
          <text x={cx} y={cy - 8} fontSize={v.font - 2} fontWeight={650} fill={MUTED}>
            {labels.axisP}
          </text>
          {sel === 'dagilim' && <rect x={cx - 4} y={cy - 4} width={cw + 8} height={ch + 8} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  })();

  // Süre çubukları: iki yolun süresi aynı ölçekte; oynayan yolun çubuğu saatle dolar, oynamış yol dolu kalır.
  const [rx, ry, rw, rh] = v.bars;
  const longest = Math.max(...MODES.map((m) => timeOf(m, p)));
  const labelW = barLabelWidth(v);
  const barW = rw - labelW - BAR_TAIL;
  const rowH = (rh - 12) / 2;
  const bars = MODES.map((m, i) => {
    const yy = ry + 8 + i * rowH;
    const d = timeOf(m, p);
    const len = (d / longest) * barW;
    const played = stages.slice(0, f.step).some((s) => s.mode === m && s.show === 'run');
    const on = running && m === mode;
    const filled = on ? Math.min(t, d) / d : played || cur.show === 'dagilim' || cur.show === 'ozet' ? 1 : 0;
    const id = `sure-${m}`;
    return (
      <g key={m}>
        <Pick id={id} selection={selection}>
          <g>
            <rect x={rx} y={yy} width={labelW - 8} height={rowH - 4} fill="transparent" />
            <text x={rx + 4} y={yy + rowH / 2 + 3} fontFamily={UI} fontWeight={on ? 800 : 650} fontSize={v.font} fill={MODE_COLOR[m]}>
              {labels.modes[m]}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none">
          <rect x={rx + labelW} y={yy + rowH / 2 - 7} width={len} height={14} rx={3} fill="none" stroke={MODE_COLOR[m]} strokeWidth={1.2} strokeDasharray="4 3" opacity={on || filled > 0 ? 0.6 : 0} />
          <rect x={rx + labelW} y={yy + rowH / 2 - 7} width={len * filled} height={14} rx={3} fill={MODE_COLOR[m]} />
          {filled > 0 && (
            <text x={rx + labelW + len + 6} y={yy + rowH / 2 + 4} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={filled >= 1 ? INK : MUTED}>
              {secs(filled >= 1 ? d : Math.min(t, d))}
            </text>
          )}
          {sel === id && <rect x={rx - 3} y={yy - 2} width={rw + 6} height={rowH} rx={6} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} />}
        </g>
      </g>
    );
  });

  const end = endOf(cur);
  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.bars[1] - 8} rx={12} fill={PAPER} />
      {network}
      {chart}
      <g pointerEvents="none" fontFamily={UI}>
        {sending && !isChart(cur) && (
          <text x={12} y={22} fontWeight={800} fontSize={v.font} fill={MODE_COLOR[mode]}>
            {labels.modes[mode]}
          </text>
        )}
        {running && (
          <text x={v.width - 12} y={22} textAnchor="end" fontWeight={700} fontSize={v.font} fill={t >= end ? DONE : INK}>
            {t >= end ? `${secs(end)}, ${labels.done}` : fill(labels.clock, { t: secs(t) })}
          </text>
        )}
      </g>
      <rect x={rx} y={ry} width={rw} height={rh} rx={10} fill="#fff" stroke="#e3ddd1" strokeWidth={1.2} />
      {bars}
      {/* Telefonda sahnenin tamamı odaktır; süre çubukları da görünmeli. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
