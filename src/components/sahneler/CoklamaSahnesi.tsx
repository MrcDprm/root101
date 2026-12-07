import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import {
  ARRIVE_LAYER,
  CLIENT_IP,
  CLIENTS,
  lastRequest,
  hopPath,
  hopsAt,
  lookupAt,
  packetWidth,
  pillLeft,
  pillWidth,
  PACKET_H,
  pointAlong,
  SERVER_IP,
  SERVICE,
  SERVICES,
  sockPoint,
  socketsAt,
  type ClientId,
  type CoklamaRun,
  type CoklamaView,
  type Hop,
  type Point,
  type ServiceId,
  type Sock,
} from '@/lib/coklama.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';
// TCP mavi, UDP yeşil; reddedilen paket ve cevabı kırmızı. Bağlantıya ait ESTAB ve SYN-RECV soketi kehribar.
const TCP = { fill: '#e3ecf9', line: '#2b5d9e', text: '#1d406e' };
const UDP = { fill: '#e2f3e8', line: '#2f7d4f', text: '#1f5535' };
const ERR = { fill: '#fbe4e2', line: '#b43a36', text: '#7d2420' };
const ESTAB = { fill: '#fff3d6', line: '#a8740f', text: '#6e4b06' };
const IDLE = { fill: '#f1f4f7', line: '#7b8794', text: '#33404d' };
const LAYER = '#eef1f4';

export interface CoklamaSceneLabels {
  readonly names: Readonly<Record<ClientId, string>>;
  readonly short: Readonly<Record<ClientId, string>>;
  readonly server: string;
  readonly nic: string;
  readonly ip: string;
  readonly tcp: string;
  readonly udp: string;
  readonly stopped: string;
  readonly found: string;
  readonly none: string;
  readonly ok: string;
  readonly answered: string;
  readonly refused: string;
  readonly local: string;
}

// Sahnede seçilebilen sabit parçalar; soketler soket-<kimlik>, paketler paket-<sıra> adıyla eklenir.
export const COKLAMA_PARTS = ['a', 'b', 'kart', 'ip', 'tcp', 'udp', ...SERVICES] as const;

// Soketin kısa etiketi: dinleyen soket her yerden gelene açıktır, ESTAB soketi tek bir istemcinin portuna bağlıdır.
export const sockLabel = (s: Sock, short: Readonly<Record<ClientId, string>>) =>
  s.peer ? `${s.state} ${short[s.peer.client]}:${s.peer.port}` : `${s.state} *:${s.port}`;

const hopColor = (h: Hop) => (h.kind === 'rst' || h.kind === 'icmp' ? ERR : h.proto === 'tcp' ? TCP : UDP);

// Sunucunun içi: üstte süreçler ve soketleri, altta taşıma katmanı, IP ve ağ kartı; istemciler sunucunun altında.
// Saat ilerledikçe paket ağ kartından girer, katmanları çıkıp sokete varır; taşıma katmanı aradığı anahtarı gösterir.
export default function CoklamaSahnesi({
  run,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  run: CoklamaRun;
  now: number;
  selection: Selection;
  title: string;
  layout: CoklamaView;
  labels: CoklamaSceneLabels;
}) {
  const p = run.params;
  const sockets = socketsAt(run, now);
  const moving = hopsAt(run, now);
  const lookup = lookupAt(run, now);
  const selected = selection.selected;
  const right = v.server.x + v.server.w;
  const [lx0, lx1] = v.layerX;

  const badge = (x: number, y: number, ok: boolean, key: string) => (
    <g key={key} aria-hidden="true" pointerEvents="none">
      <circle cx={x} cy={y} r={8} fill={ok ? SIGNAL.reply : SIGNAL.dropped} stroke="#fff" strokeWidth={1.6} />
      {ok ? (
        <path d={`M ${x - 4} ${y} l 2.8 2.8 l 4.8 -5.6`} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d={`M ${x - 3.2} ${y - 3.2} l 6.4 6.4 m 0 -6.4 l -6.4 6.4`} stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      )}
    </g>
  );

  const server = (
    <g pointerEvents="none">
      <rect x={v.server.x} y={v.server.y} width={v.server.w} height={v.server.h} rx={14} fill="#fbfcfd" stroke={INK} strokeWidth={1.6} />
      <text x={v.server.x + 14} y={v.server.y + 20} fontFamily={UI} fontWeight={700} fontSize={v.font} fill={INK}>
        {fill(labels.server, { ip: SERVER_IP })}
      </text>
    </g>
  );

  // Ağ kartı ve IP katmanı tek parça; taşıma katmanı TCP ve UDP olarak iki bölümdür.
  const layer = (id: 'kart' | 'ip', y: number, text: string) => (
    <Pick key={id} id={id} selection={selection}>
      <g>
        <rect x={lx0} y={y - v.layerH / 2} width={lx1 - lx0} height={v.layerH} rx={8} fill={LAYER} stroke={MUTED} strokeWidth={1.2} />
        <text x={lx0 + 10} y={y + 4} fontFamily={UI} fontWeight={650} fontSize={v.font - 1} fill={INK}>
          {text}
        </text>
      </g>
    </Pick>
  );
  const section = (id: 'tcp' | 'udp', [x0, x1]: readonly [number, number], text: string) => {
    const c = id === 'tcp' ? TCP : UDP;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g>
          <rect x={x0} y={v.transportY - v.layerH / 2} width={x1 - x0} height={v.layerH} rx={8} fill={c.fill} stroke={c.line} strokeWidth={1.4} />
          <text x={x0 + 10} y={v.transportY + 4} fontFamily={UI} fontWeight={700} fontSize={v.font - 1} fill={c.text}>
            {text}
          </text>
        </g>
      </Pick>
    );
  };

  // Süreç kutusu ve altındaki soketleri bağlayan çizgi; durdurulmuş servisin kutusu kesik çizgili ve soketsizdir.
  const process = (s: ServiceId) => {
    const x = v.column[s];
    const [bw, bh] = v.processBox;
    const stopped = p.stopped.includes(s);
    const own = sockets.filter((k) => k.service === s);
    const last = own.length > 0 ? (sockPoint(v, sockets, (own.at(-1) as Sock).id) as Point) : null;
    return (
      <g key={s}>
        {last && <line x1={x} y1={v.processY + bh / 2} x2={x} y2={last[1]} stroke={MUTED} strokeWidth={1.4} pointerEvents="none" />}
        <Pick id={s} selection={selection}>
          <g opacity={stopped ? 0.75 : 1}>
            <rect x={x - bw / 2} y={v.processY - bh / 2} width={bw} height={bh} rx={8} fill="#fff" stroke={stopped ? MUTED : INK} strokeWidth={1.6} strokeDasharray={stopped ? '5 4' : undefined} />
            <text x={x - bw / 2 + 8} y={v.processY + 4} fontFamily={MONO} fontWeight={700} fontSize={v.font - 1} fill={stopped ? MUTED : INK}>
              {s}
            </text>
          </g>
        </Pick>
        {/* Çalışan sürecin numarası kutunun sağında; durdurulan servisin soketi yoktur, yerinde durduğu yazar. */}
        {stopped ? (
          <text x={x} y={v.sockY + 4} textAnchor="middle" fontFamily={UI} fontStyle="italic" fontSize={v.font - 2} fill={MUTED} pointerEvents="none">
            {labels.stopped}
          </text>
        ) : (
          <text x={x + bw / 2 - 8} y={v.processY + 4} textAnchor="end" fontFamily={MONO} fontSize={v.font - 2} fill={MUTED} pointerEvents="none">
            {`pid ${SERVICE[s].pid}`}
          </text>
        )}
      </g>
    );
  };

  const socket = (s: Sock) => {
    const [x, y] = sockPoint(v, sockets, s.id) as Point;
    const [bw, bh] = v.sockBox;
    const c = s.peer ? ESTAB : IDLE;
    // SYN-RECV kaydı kesik çizgiyle çizilir: bağlantı yarım, sahibi süreç yok.
    const half = s.state === 'SYN-RECV';
    return (
      <Pick key={s.id} id={`soket-${s.id}`} selection={selection}>
        <g>
          <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={5} fill={half ? '#fff' : c.fill} stroke={c.line} strokeWidth={1.3} strokeDasharray={half ? '4 3' : undefined} />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 2} fill={c.text}>
            {sockLabel(s, labels.short)}
          </text>
        </g>
      </Pick>
    );
  };

  // Taşıma katmanının aradığı anahtar, katmanın hemen üstünde: TCP dört alana, UDP yalnız hedef porta bakar.
  const lookupTag = (() => {
    if (!lookup) return null;
    const w = run.waves[Math.ceil(now) - 1];
    const hop = w?.hops[0];
    if (!hop) return null;
    const x = v.column[hop.column];
    const text = lookup.proto === 'tcp' ? `${labels.short[lookup.client]}:${lookup.sport} → :${lookup.port}` : `*:* → :${lookup.port}`;
    const tw = text.length * (v.font - 2) * 0.62 + 34;
    const left = x + 16 + tw > right - 6;
    const x0 = left ? x - 16 - tw : x + 16;
    const y = v.transportY - v.layerH / 2 - 14;
    const c = lookup.found ? (lookup.proto === 'tcp' ? TCP : UDP) : ERR;
    return (
      <g pointerEvents="none">
        <title>{lookup.found ? labels.found : labels.none}</title>
        <rect x={x0} y={y - 10} width={tw} height={20} rx={10} fill="#fff" stroke={c.line} strokeWidth={1.4} />
        <text x={x0 + 10} y={y + 4} fontFamily={MONO} fontSize={v.font - 2} fill={c.text}>
          {text}
        </text>
        {badge(x0 + tw - 12, y, lookup.found, 'arama')}
      </g>
    );
  })();

  const client = (c: ClientId) => {
    const [x, y] = v.client[c];
    const [bw, bh] = v.clientBox;
    const last = lastRequest(run, now, c);
    const status = last?.result ?? null;
    const statusText = status === 'ok' ? (last?.event.proto === 'udp' ? labels.answered : labels.ok) : status === 'refused' ? labels.refused : labels.local;
    const pillW = pillWidth(statusText, v.font);
    const pillX = pillLeft(v, c, pillW);
    return (
      <g key={c}>
        <line x1={x} y1={y - bh / 2} x2={x} y2={v.nicY + v.layerH / 2} stroke={INK} strokeWidth={2} pointerEvents="none" />
        <Pick id={c} selection={selection}>
          <g>
            <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={10} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={x} y={y - 4} textAnchor="middle" fontFamily={UI} fontWeight={700} fontSize={v.font} fill={INK}>
              {labels.names[c]}
            </text>
          </g>
        </Pick>
        {/* Adres seçilen parçanın adında yok; ekran okuyucu adı okusun diye seçim kutusunun dışında çizilir. */}
        <text x={x} y={y + 14} textAnchor="middle" fontFamily={MONO} fontSize={v.font - 2} fill={MUTED} pointerEvents="none">
          {`${CLIENT_IP[c]} `}
        </text>
        {status && (
          <g pointerEvents="none">
            <rect x={pillX} y={y - bh / 2 - 21} width={pillW} height={17} rx={8.5} fill={status === 'ok' ? SIGNAL.reply : SIGNAL.dropped} />
            <text x={pillX + pillW / 2} y={y - bh / 2 - 8.5} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={v.font - 3} fill="#fff">
              {statusText}
            </text>
          </g>
        )}
      </g>
    );
  };

  const packetAt = (hop: Hop, t: number): Point => pointAlong(hopPath(v, hop, sockets), t, hop.dir === 'in' ? ARRIVE_LAYER : undefined);

  const packet = ({ hop, t, index }: { hop: Hop; t: number; index: number }) => {
    const [x, y] = packetAt(hop, t);
    const w = packetWidth(hop.label, v.font);
    const c = hopColor(hop);
    // Kapalı porta giden paket taşıma katmanında durur ve atılır.
    const dropped = hop.drop && t >= ARRIVE_LAYER;
    const id = `paket-${index}`;
    return (
      <Pick key={id} id={id} selection={selection}>
        <g opacity={dropped ? 0.6 : 1}>
          <rect x={x - w / 2} y={y - PACKET_H / 2} width={w} height={PACKET_H} rx={5} fill={dropped ? ERR.fill : c.fill} stroke={dropped ? ERR.line : c.line} strokeWidth={1.8} />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily={MONO} fontWeight={650} fontSize={v.font - 2} fill={dropped ? ERR.text : c.text}>
            {`${hop.label} `}
          </text>
        </g>
      </Pick>
    );
  };

  const highlight = (() => {
    if (!selected) return null;
    const box = (cx: number, cy: number, w: number, h: number, r = 10) => (
      <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={r} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    );
    if (selected === 'a' || selected === 'b') return box(v.client[selected][0], v.client[selected][1], v.clientBox[0], v.clientBox[1]);
    if (selected === 'kart' || selected === 'ip') return box((lx0 + lx1) / 2, selected === 'kart' ? v.nicY : v.ipY, lx1 - lx0, v.layerH);
    if (selected === 'tcp' || selected === 'udp') {
      const [x0, x1] = v[selected];
      return box((x0 + x1) / 2, v.transportY, x1 - x0, v.layerH);
    }
    if ((SERVICES as readonly string[]).includes(selected)) return box(v.column[selected as ServiceId], v.processY, v.processBox[0], v.processBox[1]);
    if (selected.startsWith('soket-')) {
      const at = sockPoint(v, sockets, selected.slice('soket-'.length));
      return at ? box(at[0], at[1], v.sockBox[0], v.sockBox[1], 7) : null;
    }
    const m = moving.find((h) => `paket-${h.index}` === selected);
    if (!m) return null;
    const [x, y] = packetAt(m.hop, m.t);
    return box(x, y, packetWidth(m.hop.label, v.font), PACKET_H, 8);
  })();

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {server}
      {layer('kart', v.nicY, labels.nic)}
      {layer('ip', v.ipY, labels.ip)}
      {section('tcp', v.tcp, labels.tcp)}
      {section('udp', v.udp, labels.udp)}
      {SERVICES.map(process)}
      {sockets.map(socket)}
      {CLIENTS.map(client)}
      {lookupTag}
      <g data-odak="">{moving.map(packet)}</g>
      {highlight}
    </svg>
  );
}

