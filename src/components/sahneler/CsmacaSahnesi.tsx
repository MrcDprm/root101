import type { ReactElement } from 'react';
import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import {
  counterAt,
  onAirAt,
  placeOf,
  ROWS,
  rowY,
  stateAt,
  STATIONS,
  timeX,
  windowOf,
  type CaRun,
  type CaView,
  type FrameKind,
  type NodeId,
  type Station,
  type StationState,
  type Tx,
} from '@/lib/csmaca.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
const NAV_COLOR = '#7a4fb3';
// Çerçeve türlerinin renkleri: RTS sarı, CTS camgöbeği, DATA mavi, ACK yeşil.
export const FRAME_STYLE: Readonly<Record<FrameKind, { fill: string; line: string; text: string }>> = {
  rts: { fill: '#fff1cf', line: '#a8740f', text: '#6e4b06' },
  cts: { fill: '#d7f0ee', line: '#1d7a72', text: '#0f4e49' },
  data: { fill: '#dfeaf8', line: '#2b5d9e', text: '#1d406e' },
  ack: { fill: '#dcf3e2', line: '#2f8a4c', text: '#1c5a30' },
};
export const FRAME_LABEL: Readonly<Record<FrameKind, string>> = { rts: 'RTS', cts: 'CTS', data: 'DATA', ack: 'ACK' };
export const CA_PARTS = ['a', 'b', 'c', 'ap'] as const;
export const frameId = (tx: Tx) => `cerceve-${tx.index}`;

export interface CaSceneLabels {
  readonly rangeA: string;
  readonly rangeC: string;
  readonly states: Readonly<Record<StationState, string>>;
  readonly counter: string;
  readonly nav: string;
  readonly collision: string;
  readonly lost: string;
  readonly time: string;
}

// İstasyonun haritadaki durum yazısı: sayaç, NAV, gönderdiği çerçeve gibi.
export function stateText(run: CaRun, s: Station, now: number, labels: CaSceneLabels): string {
  const st = stateAt(run, s, now);
  const n = counterAt(run, s, now).value;
  if (st.state === 'backoff') return `${labels.counter} ${n}`;
  if (st.state === 'frozen') return `${labels.states.frozen}, ${n}`;
  if (st.state === 'send' && st.frame) return FRAME_LABEL[st.frame];
  return labels.states[st.state];
}

// Üstte harita: AP, üç istasyon ve A ile C'nin menzili; gönderen istasyonun menzili çerçevenin rengine boyanır.
// Altta zaman çizelgesi: DIFS, backoff slotları, NAV ve çerçeveler; saat çizgisi şimdiki anı gösterir.
export default function CsmacaSahnesi({ run, now, selection, title, layout: v, labels }: { run: CaRun; now: number; selection: Selection; title: string; layout: CaView; labels: CaSceneLabels }) {
  const p = run.params;
  const [bw, bh] = v.box;
  const selected = selection.selected;
  const air = onAirAt(run, now);
  const at = (n: NodeId) => placeOf(v, p, n);
  const [from] = windowOf(v, now);
  const x = (t: number) => timeX(v, now, t);
  const nowX = x(now);
  const clipId = `csmaca-zaman-${v.width}`;
  const mapClip = `csmaca-harita-${v.width}`;
  const rowsBottom = v.rowsTop + ROWS.length * v.rowHeight;
  const small = v.font - 3;

  // Menzil yazısı haritanın üst kenarında, çemberin içinde durur: A'nınki solda, C'ninki sağda.
  const rangeLabel = (s: 'a' | 'c', text: string) => {
    const [cx] = at(s);
    const left = s === 'a';
    const lx = left ? Math.max(cx - v.range + 10, 8) : Math.min(cx + v.range - 10, v.width - 8);
    return (
      <text key={`menzil-${s}`} x={lx} y={v.font + 2} textAnchor={left ? 'start' : 'end'} fontFamily={UI} fontSize={small} fill={MUTED} pointerEvents="none">
        {`${text} `}
      </text>
    );
  };

  const ring = (n: NodeId, kind: FrameKind | null) => {
    const [cx, cy] = at(n);
    const style = kind ? FRAME_STYLE[kind] : null;
    // AP'yi herkes duyar; gönderirken bütün harita onun rengine boyanır.
    // Boştaki menzil de hafifçe boyanır; A ile C'nin ortak alanı iki kat koyu görünür.
    const r = n === 'ap' ? v.width : v.range;
    return (
      <circle
        key={`menzil-${n}-${kind ?? 'bos'}`}
        cx={cx}
        cy={cy}
        r={r}
        fill={style ? style.line : INK}
        fillOpacity={style ? (n === 'ap' ? 0.06 : 0.1) : 0.035}
        stroke={style ? style.line : INK}
        strokeOpacity={style ? 0.8 : 0.35}
        strokeWidth={style ? 2 : 1.4}
        strokeDasharray={style ? undefined : '6 5'}
        pointerEvents="none"
      />
    );
  };

  const stationBox = (s: Station) => {
    const [cx, cy] = at(s);
    const sending = air.find((t) => t.from === s);
    const text = stateText(run, s, now, labels);
    const state = stateAt(run, s, now).state;
    const tone = state === 'nav' ? NAV_COLOR : state === 'done' ? SIGNAL.reply : sending ? FRAME_STYLE[sending.kind].line : MUTED;
    return (
      <g key={s}>
        <Pick id={s} selection={selection}>
          <g>
            <rect x={cx - bw / 2} y={cy - bh / 2} width={bw} height={bh} rx={8} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={cx} y={cy + 5} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font + 3} fill={INK}>
              {`${s.toUpperCase()} `}
            </text>
          </g>
        </Pick>
        <text x={cx} y={cy + bh / 2 + 14} textAnchor="middle" fontFamily={MONO} fontWeight={600} fontSize={small} fill={tone} pointerEvents="none">
          {`${text} `}
        </text>
      </g>
    );
  };

  const apBox = () => {
    const [cx, cy] = at('ap');
    const sending = air.find((t) => t.from === 'ap');
    // AP'de aynı anda iki istasyonun çerçevesi varsa çakışma yazar.
    const incoming = air.filter((t) => t.from !== 'ap');
    const clash = incoming.length > 1;
    return (
      <g key="ap">
        <Pick id="ap" selection={selection}>
          <g>
            <rect x={cx - bw / 2 - 6} y={cy - bh / 2} width={bw + 12} height={bh} rx={8} fill="#3f4a56" stroke={INK} strokeWidth={1.4} />
            <text x={cx} y={cy + 5} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font + 1} fill="#fff">
              {'AP '}
            </text>
          </g>
        </Pick>
        <g pointerEvents="none" aria-hidden="true">
          <line x1={cx - 14} y1={cy - bh / 2} x2={cx - 20} y2={cy - bh / 2 - 12} stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <line x1={cx + 14} y1={cy - bh / 2} x2={cx + 20} y2={cy - bh / 2 - 12} stroke={INK} strokeWidth={2} strokeLinecap="round" />
        </g>
        {sending && (
          <text x={cx + bw / 2 + 12} y={cy + 5} fontFamily={MONO} fontWeight={600} fontSize={small} fill={FRAME_STYLE[sending.kind].line} pointerEvents="none">
            {`${FRAME_LABEL[sending.kind]} `}
          </text>
        )}
        {clash && (
          <text x={cx - bw / 2 - 12} y={cy + 5} textAnchor="end" fontFamily={UI} fontWeight={700} fontSize={small} fill={SIGNAL.dropped} pointerEvents="none">
            {`${labels.collision} `}
          </text>
        )}
      </g>
    );
  };

  // Zaman çizelgesindeki bir aralık; pencerenin dışında kalan kısım kırpılır.
  const span = (start: number, end: number) => {
    const x0 = x(Math.max(start, from));
    const x1 = x(Math.min(end, now));
    return x1 > x0 ? [x0, x1 - x0] : null;
  };

  const frameRect = (tx: Tx) => {
    const sp = span(tx.start, tx.end);
    if (!sp) return null;
    const [x0, w] = sp as [number, number];
    const y = rowY(v, tx.from);
    const style = FRAME_STYLE[tx.kind];
    const done = now >= tx.end;
    // Bozulan çerçeve: istasyonunki AP'de çakıştı, AP'nin ACK'i istasyona bozuk ulaştı.
    const failed = done && (tx.from === 'ap' ? tx.lost : !tx.ok);
    const label = FRAME_LABEL[tx.kind];
    const fits = w >= label.length * 7 + 6;
    return (
      <Pick key={frameId(tx)} id={frameId(tx)} selection={selection}>
        <g>
          <rect x={x0} y={y - 10} width={w} height={20} rx={3} fill={style.fill} stroke={failed ? SIGNAL.dropped : style.line} strokeWidth={failed ? 2.2 : 1.4} />
          {fits && (
            <text x={x0 + w / 2} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={small} fill={style.text}>
              {`${label} `}
            </text>
          )}
          {failed && w > 14 && (
            <path d={`M ${x0 + w - 12} ${y - 6} l 8 12 M ${x0 + w - 4} ${y - 6} l -8 12`} stroke={SIGNAL.dropped} strokeWidth={2.2} strokeLinecap="round" />
          )}
        </g>
      </Pick>
    );
  };

  const stationRow = (s: Station) => {
    const y = rowY(v, s);
    const parts: ReactElement[] = [];
    run.difs
      .filter((d) => d.station === s)
      .forEach((d, i) => {
        const sp = span(d.start, d.end);
        if (!sp) return;
        const [x0, w] = sp as [number, number];
        parts.push(
          <g key={`difs-${i}`}>
            <rect x={x0} y={y - 7} width={w} height={14} rx={2} fill="#eef1f4" stroke="#b8c2cb" strokeWidth={1} />
            {w >= 28 && (
              <text x={x0 + w / 2} y={y + 3.5} textAnchor="middle" fontFamily={MONO} fontSize={9} fill={MUTED}>
                DIFS
              </text>
            )}
          </g>,
        );
      });
    run.slots
      .filter((d) => d.station === s)
      .forEach((d, i) => {
        const sp = span(d.start, d.end);
        if (!sp) return;
        const [x0, w] = sp as [number, number];
        parts.push(<rect key={`slot-${i}`} x={x0 + 0.5} y={y - 6} width={Math.max(0, w - 1)} height={12} rx={1.5} fill={d.left % 2 === 0 ? '#c9d2db' : '#dde3e9'} />);
      });
    run.navs
      .filter((d) => d.station === s)
      .forEach((d, i) => {
        const sp = span(d.start, d.end);
        if (!sp) return;
        const [x0, w] = sp as [number, number];
        parts.push(
          <g key={`nav-${i}`}>
            <rect x={x0} y={y - 6} width={w} height={12} rx={2} fill={NAV_COLOR} fillOpacity={0.14} stroke={NAV_COLOR} strokeWidth={1} />
            {w >= 30 && (
              <text x={x0 + 4} y={y + 3.5} fontFamily={MONO} fontSize={9} fill={NAV_COLOR}>
                {labels.nav}
              </text>
            )}
          </g>,
        );
      });
    // Sayacın donduğu an ve kalan slot sayısı.
    run.freezes
      .filter((f) => f.station === s && f.t >= from && f.t <= now)
      .forEach((f, i) => {
        const fx = x(f.t);
        parts.push(
          <g key={`donma-${i}`}>
            <rect x={fx - 9} y={y - 21} width={18} height={12} rx={3} fill={INK} />
            <text x={fx} y={y - 12} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={9} fill="#fff">
              {f.left}
            </text>
          </g>,
        );
      });
    return <g key={`satir-${s}`}>{parts}</g>;
  };

  // AP'de iki istasyonun çerçevesinin üst üste bindiği aralıklar.
  const clashBands = () => {
    const mine = run.txs.filter((t) => t.from !== 'ap');
    const y = rowY(v, 'ap');
    const out: ReactElement[] = [];
    mine.forEach((a, i) =>
      mine.slice(i + 1).forEach((b) => {
        // AP herkesi duyduğu için havada üst üste binen iki çerçeve AP'de çakışır.
        if (!(a.start < b.end && b.start < a.end)) return;
        const sp = span(Math.max(a.start, b.start), Math.min(a.end, b.end));
        if (!sp) return;
        const [x0, w] = sp as [number, number];
        out.push(
          <g key={`carpisma-${a.index}-${b.index}`}>
            <rect x={x0} y={y - 10} width={w} height={20} rx={3} fill={SIGNAL.dropped} fillOpacity={0.22} stroke={SIGNAL.dropped} strokeWidth={1.4} />
            {w >= labels.collision.length * 6 + 6 && (
              <text x={x0 + w / 2} y={y + 4} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={small} fill="#8f2622">
                {`${labels.collision} `}
              </text>
            )}
          </g>,
        );
      }),
    );
    return out;
  };

  const ticks = (() => {
    const [a, b] = windowOf(v, now);
    const step = v.window > 400 ? 100 : 50;
    const out: number[] = [];
    for (let t = Math.ceil(a / step) * step; t <= b; t += step) out.push(t);
    return out;
  })();

  const highlight = (() => {
    if (!selected) return null;
    if ((CA_PARTS as readonly string[]).includes(selected)) {
      const [cx, cy] = at(selected as NodeId);
      const w = selected === 'ap' ? bw + 12 : bw;
      return <rect x={cx - w / 2 - 4} y={cy - bh / 2 - 4} width={w + 8} height={bh + 8} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />;
    }
    const tx = run.txs.find((t) => frameId(t) === selected);
    const sp = tx ? span(tx.start, tx.end) : null;
    if (!tx || !sp) return null;
    const [x0, w] = sp as [number, number];
    const y = rowY(v, tx.from);
    return <rect x={x0 - 3} y={y - 13} width={w + 6} height={26} rx={5} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />;
  })();

  const sendingKind = (n: NodeId) => air.find((t) => t.from === n)?.kind ?? null;

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <defs>
        <clipPath id={mapClip}>
          <rect x={0} y={0} width={v.width} height={v.mapHeight} />
        </clipPath>
        <clipPath id={clipId}>
          <rect x={v.left} y={v.rowsTop - 24} width={Math.max(0, nowX - v.left)} height={ROWS.length * v.rowHeight + 24} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${mapClip})`}>
        {sendingKind('ap') && ring('ap', sendingKind('ap'))}
        {(['a', 'c'] as const).map((s) => ring(s, sendingKind(s)))}
        {sendingKind('b') && ring('b', sendingKind('b'))}
      </g>
      {rangeLabel('a', labels.rangeA)}
      {rangeLabel('c', labels.rangeC)}
      {apBox()}
      {STATIONS.map(stationBox)}
      <line x1={0} y1={v.mapHeight + 0.5} x2={v.width} y2={v.mapHeight + 0.5} stroke="#d8dee5" strokeWidth={1} />

      <g pointerEvents="none" aria-hidden="true">
        {ROWS.map((n, i) => (
          <g key={`etiket-${n}`}>
            <rect x={0} y={v.rowsTop + i * v.rowHeight} width={v.width} height={v.rowHeight} fill={i % 2 === 0 ? '#f6f8fa' : 'transparent'} />
            <text x={10} y={rowY(v, n) + 5} fontFamily={UI} fontWeight={700} fontSize={v.font} fill={INK}>
              {n === 'ap' ? 'AP' : n.toUpperCase()}
            </text>
          </g>
        ))}
        <line x1={v.left} y1={rowsBottom + 2} x2={v.right} y2={rowsBottom + 2} stroke={MUTED} strokeWidth={1} />
        {ticks.map((t) => (
          <g key={`cizgi-${t}`}>
            <line x1={x(t)} y1={rowsBottom + 2} x2={x(t)} y2={rowsBottom + 7} stroke={MUTED} strokeWidth={1} />
            <text x={x(t)} y={rowsBottom + 19} textAnchor="middle" fontFamily={MONO} fontSize={small} fill={MUTED}>
              {t}
            </text>
          </g>
        ))}
        <text x={10} y={rowsBottom + 19} fontFamily={MONO} fontSize={small} fill={MUTED}>
          {labels.time}
        </text>
      </g>
      <g clipPath={`url(#${clipId})`}>
        <g pointerEvents="none" aria-hidden="true">
          {STATIONS.map(stationRow)}
          {clashBands()}
        </g>
        {run.txs.filter((t) => t.end > from && t.start < now).map(frameRect)}
      </g>
      <line x1={nowX} y1={v.rowsTop - 2} x2={nowX} y2={rowsBottom + 2} stroke={HIGHLIGHT} strokeWidth={1.6} pointerEvents="none" />
      {highlight}
    </svg>
  );
}
