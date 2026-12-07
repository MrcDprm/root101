import type { Step, Timeline } from '@root101/cekirdek';
import { DATA, type FrameSpec, type LayerSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';

// Port ve çoğullama: iki istemci tek bir sunucuya segment gönderir. Sunucunun içinde ağ kartı, IP, taşıma katmanı,
// soketler ve süreçler görünür. Taşıma katmanı gelen segmentin hangi sokete gideceğine bakar: UDP yalnız hedef adres
// ve porta, TCP bağlantıyı dört alanla, kaynak adres, kaynak port, hedef adres ve hedef portla ayırır. Kişi ilk
// segmentin protokolünü ve portunu, ikinci bağlantının nereden geldiğini, servisleri ve A'nın geçici port aralığını
// değiştirir; adımlar, çerçeveler ve metinler her ayarda yeniden üretilir.
export type ClientId = 'a' | 'b';
export type ServiceId = 'nginx' | 'sshd' | 'unbound';
export type Proto = 'tcp' | 'udp';
export type Port = 443 | 22 | 53 | 8080;
// genis: Linux'un varsayılan aralığı; tek: aralıkta tek port var.
export type Range = 'genis' | 'tek';
// İkinci bağlantı başka bir makineden, B'den, ya da aynı makineden, A'nın başka bir soketinden gelir.
export type Second = 'baska' | 'ayni';

export const CLIENTS: readonly ClientId[] = ['a', 'b'];
export const SERVICES: readonly ServiceId[] = ['nginx', 'sshd', 'unbound'];
export const PROTOS: readonly Proto[] = ['tcp', 'udp'];
export const PORTS: readonly Port[] = [443, 22, 53, 8080];
export const RANGES: readonly Range[] = ['genis', 'tek'];
export const SECONDS: readonly Second[] = ['baska', 'ayni'];

export interface CoklamaParams {
  readonly proto: Proto;
  readonly port: Port;
  readonly second: Second;
  readonly range: Range;
  // Durdurulmuş servisler; portları kapanır.
  readonly stopped: readonly ServiceId[];
}

// Deneyin açılıştaki ayarı: A ve B, nginx'in dinlediği TCP 443'e bağlanır.
export const COKLAMA_DEFAULT: CoklamaParams = { proto: 'tcp', port: 443, second: 'baska', range: 'genis', stopped: [] };

export const sameParams = (x: CoklamaParams, y: CoklamaParams) =>
  x.proto === y.proto && x.port === y.port && x.second === y.second && x.range === y.range && SERVICES.every((s) => x.stopped.includes(s) === y.stopped.includes(s));

// Bütün ayarlar: 2 protokol, 4 port, ikinci bağlantının 2 kaynağı, 2 aralık ve durdurulmuş servislerin 8 birleşimi.
const SUBSETS: readonly (readonly ServiceId[])[] = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => SERVICES.filter((_, i) => m & (1 << i)));
export const ALL_PARAMS: readonly CoklamaParams[] = PROTOS.flatMap((proto) =>
  PORTS.flatMap((port) => SECONDS.flatMap((second) => RANGES.flatMap((range) => SUBSETS.map((stopped) => ({ proto, port, second, range, stopped }))))),
);

// Adresler belgelere ayrılmış bloklardan, RFC 5737.
export const SERVER_IP = '203.0.113.80';
export const CLIENT_IP: Readonly<Record<ClientId, string>> = { a: '198.51.100.10', b: '198.51.100.20' };
// Sunucuya gelen çerçeveler internetten router üzerinden gelir: kaynak MAC her istemci için router'ınkidir.
const ROUTER_MAC = '00:1c:42:00:00:01';
const SERVER_MAC = '00:1c:42:00:00:80';
// DNS sunucusunun example.com için verdiği adres.
export const ANSWER = '192.0.2.44';
export const NAME = 'example.com';

export interface Service {
  readonly proto: Proto;
  readonly port: Port;
  readonly pid: number;
  readonly fd: number;
}
// unbound bu sunucuda yalnız UDP 53'ü dinler; TCP 53 kapalıdır.
export const SERVICE: Readonly<Record<ServiceId, Service>> = {
  nginx: { proto: 'tcp', port: 443, pid: 812, fd: 6 },
  sshd: { proto: 'tcp', port: 22, pid: 640, fd: 3 },
  unbound: { proto: 'udp', port: 53, pid: 733, fd: 5 },
};
// Bağlantıyı kabul edince sshd her bağlantı için yeni bir süreç açar; nginx aynı süreçte tutar.
const SSHD_CHILD = 1904;

// Linux'un varsayılan geçici port aralığı; sahnede çekirdek bu aralıktan 50412'yi ve sonrakileri seçer.
export const RANGE_PORTS: Readonly<Record<Range, readonly [number, number]>> = { genis: [32768, 60999], tek: [50412, 50412] };
export const FIRST_PORT = 50412;

export const serviceOf = (proto: Proto, port: number): ServiceId | null =>
  SERVICES.find((s) => SERVICE[s].proto === proto && SERVICE[s].port === port) ?? null;
export const isOpen = (p: Pick<CoklamaParams, 'stopped'>, proto: Proto, port: number) => {
  const s = serviceOf(proto, port);
  return s !== null && !p.stopped.includes(s);
};

// Sunucudaki bir soket. LISTEN bağlantı bekler, ESTAB tek bir bağlantıya aittir, UNCONN bağlantısız UDP soketidir.
// SYN-RECV, SYN gelip SYN,ACK gönderilmiş ama istemcinin ACK segmenti henüz gelmemiş bağlantının kaydıdır; çekirdek
// onu dinleyen soketin kuyruğunda tutar, kayıt henüz hiçbir sürece bağlı değildir.
export type SockState = 'LISTEN' | 'ESTAB' | 'UNCONN' | 'SYN-RECV';
export interface Sock {
  readonly id: string;
  readonly service: ServiceId;
  readonly proto: Proto;
  readonly state: SockState;
  readonly port: number;
  readonly peer: { readonly client: ClientId; readonly port: number } | null;
  // Soketin sahibi süreç; SYN-RECV kaydının sahibi yoktur.
  readonly pid: number | null;
  readonly fd: number | null;
}

const listening = (stopped: readonly ServiceId[]): Sock[] =>
  SERVICES.filter((s) => !stopped.includes(s)).map((s) => {
    const d = SERVICE[s];
    return { id: `dinle-${s}`, service: s, proto: d.proto, state: d.proto === 'udp' ? 'UNCONN' : 'LISTEN', port: d.port, peer: null, pid: d.pid, fd: d.fd };
  });

// Bir istemcinin isteği. veri: ilk TCP bağlantısının veri segmenti.
export interface Event {
  readonly client: ClientId;
  readonly proto: Proto;
  readonly port: Port;
  readonly kind: 'istek' | 'veri';
}

// Paketin sunucu içindeki durakları: ağ kartı, IP, taşıma katmanının TCP ya da UDP bölümü ve soket.
export type HopKind = 'syn' | 'synack' | 'ack' | 'veri' | 'rst' | 'sorgu' | 'cevap' | 'icmp';
export interface Hop {
  readonly kind: HopKind;
  readonly label: string;
  readonly client: ClientId;
  // in: istemciden sokete doğru; out: sunucudan istemciye.
  readonly dir: 'in' | 'out';
  readonly proto: Proto;
  // Paketin yukarıda durduğu ya da yola çıktığı soket; kapalı portta yoktur ve paket taşıma katmanında kalır.
  readonly sock: string | null;
  // Taşıma katmanında sütunun yeri: soketin servisi, soket yoksa protokolün bölümü.
  readonly column: ServiceId | Proto;
  readonly frame: string;
  readonly drop: boolean;
  // Dalganın içinde paketin yolda olduğu süre, 0 ile 1 arası.
  readonly start: number;
  readonly end: number;
}

export type Result = 'ok' | 'refused' | 'local';
export interface Wave {
  readonly event: Event;
  readonly sport: number;
  readonly result: Result;
  readonly hops: readonly Hop[];
  // Soketler dalga başında, ortasında ve sonunda. TCP'de SYN sokete varınca SYN-RECV kaydı açılır, mid onu gösterir;
  // ACK varınca kayıt ESTAB olur, after onu gösterir. Diğer dalgalarda üçü aynıdır.
  readonly before: readonly Sock[];
  readonly mid: readonly Sock[];
  readonly after: readonly Sock[];
  readonly switchAt: number;
  readonly settleAt: number;
  // Bağlantının sunucudaki soketi: TCP'de yeni ESTAB soketi ya da veri segmentinin gittiği soket.
  readonly sock: string | null;
}

export interface CoklamaRun {
  readonly params: CoklamaParams;
  readonly events: readonly Event[];
  readonly waves: readonly Wave[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly initial: readonly Sock[];
}

const ip = (id: number, proto: number, src: string, dst: string, ttl: number, tos = 0, flagsfrag = 0x4000): LayerSpec => ({
  layer: 'ipv4',
  values: { verihl: 0x45, tos, id, flagsfrag, ttl, proto, src, dst },
});
// Linux sunucudan DF bitiyle çıkan SYN,ACK, RST ve bağlantısız UDP cevaplarında IP kimliğini 0 yazar.
const SERVER_ID = 0;
// ICMP hata mesajları DF bitsiz gider ve TOS alanında ağ denetimi önceliği, 0xc0 taşır.
const ICMP_TOS = 0xc0;
// Sunucuya gelen ve sunucudan çıkan çerçeve; ikisi de sunucunun ağ kartında görülür.
const ethIn = (): LayerSpec => ({ layer: 'eth', values: { dst: SERVER_MAC, src: ROUTER_MAC, type: 0x0800 } });
const ethOut = (): LayerSpec => ({ layer: 'eth', values: { dst: ROUTER_MAC, src: SERVER_MAC, type: 0x0800 } });

const ISN = 2918000000;
const IRS = 1077000000;
const SYN = 0x002;
const ACK = 0x010;
const PSH = 0x008;
const RST = 0x004;
// İstemcinin gönderdiği veri: 443'e TLS ClientHello, 22'ye SSH sürüm satırı.
const PAYLOAD: Readonly<Record<number, LayerSpec>> = {
  443: { layer: DATA, values: { length: 517, title: 'Transport Layer Security' } },
  22: { layer: DATA, values: { text: 'SSH-2.0-OpenSSH_9.6\r\n', title: 'SSH Protocol' } },
};

function dnsUpper(sport: number, dport: number, query: boolean): LayerSpec[] {
  const list = `q:${NAME}:A${query ? '' : `;a:${NAME}:A:300:${ANSWER}`}`;
  return [
    { layer: 'udp', values: query ? { sport, dport } : { sport: dport, dport: sport } },
    { layer: 'dns', values: { msg: query ? 'query' : 'response', id: 0x4c21, flags: query ? 0x0100 : 0x8180, qd: 1, an: query ? 0 : 1, ns: 0, ar: 0 } },
    { layer: 'dns-rr', values: { list } },
  ];
}

// Gelen paketin IP başlığındaki TTL: istemci 64 ile gönderir, yolda yedi router geçer.
const TTL_IN = 57;
// Açık TCP portunda dalga üç pakete bölünür: SYN, SYN,ACK ve ACK.
const SYN_END = 0.36;
const SYNACK_END = 0.66;
// Soketleri değişmeyen dalga.
const still = (before: readonly Sock[]) => ({ before, mid: before, after: before, switchAt: 1, settleAt: 1 });

export function build(p: CoklamaParams, events: readonly Event[], prefix = 'c'): CoklamaRun {
  const frames: Record<string, FrameSpec> = {};
  let n = 0;
  const frameOf = (f: FrameSpec) => {
    const ref = `${prefix}${++n}`;
    frames[ref] = f;
    return ref;
  };
  const initial = listening(p.stopped);
  let sockets: Sock[] = [...initial];
  // A'nın açık TCP bağlantılarının yerel portları ve hedefleri; UDP soketleri cevap gelince kapanır.
  const held: { client: ClientId; sport: number; port: number }[] = [];
  // İlk TCP bağlantısı; veri segmenti ona aittir.
  let firstConn: { client: ClientId; sport: number; sock: string } | null = null;
  let conns = 0;
  const waves: Wave[] = [];

  // Çekirdek aralıktan boş bir port seçer. Aynı hedefe açık bir bağlantının portu yeniden kullanılamaz.
  const pickPort = (c: ClientId, port: number): number | null => {
    const [lo, hi] = c === 'a' ? RANGE_PORTS[p.range] : RANGE_PORTS.genis;
    for (let x = Math.max(lo, FIRST_PORT); x <= hi; x++) if (!held.some((h) => h.client === c && h.sport === x)) return x;
    for (let x = lo; x <= hi; x++) if (!held.some((h) => h.client === c && h.sport === x && h.port === port)) return x;
    return null;
  };

  events.forEach((e, k) => {
    const before = [...sockets];
    const src = CLIENT_IP[e.client];
    const id = 0x3100 + k * 0x10;
    if (e.kind === 'veri') {
      const c = firstConn as { client: ClientId; sport: number; sock: string };
      const sock = sockets.find((s) => s.id === c.sock) as Sock;
      const ref = frameOf([
        ethIn(),
        ip(id, 6, CLIENT_IP[c.client], SERVER_IP, TTL_IN),
        { layer: 'tcp', values: { sport: c.sport, dport: e.port, seq: ISN + 1, ack: IRS + 1, flags: ACK | PSH, win: 502, urg: 0 } },
        PAYLOAD[e.port] as LayerSpec,
      ]);
      const hop: Hop = { kind: 'veri', label: e.port === 443 ? 'TLS' : 'SSH', client: c.client, dir: 'in', proto: 'tcp', sock: sock.id, column: sock.service, frame: ref, drop: false, start: 0, end: 1 };
      waves.push({ event: { ...e, client: c.client }, sport: c.sport, result: 'ok', hops: [hop], ...still(before), sock: sock.id });
      return;
    }
    const sport = pickPort(e.client, e.port);
    if (sport === null) {
      waves.push({ event: e, sport: RANGE_PORTS[p.range][0], result: 'local', hops: [], ...still(before), sock: null });
      return;
    }
    const service = serviceOf(e.proto, e.port);
    const open = service !== null && !p.stopped.includes(service);
    const listen = open ? (sockets.find((s) => s.id === `dinle-${service}`) as Sock) : null;
    const column: ServiceId | Proto = service && open ? service : e.proto;
    const IN_END = 0.55;
    if (e.proto === 'tcp') {
      const syn = frameOf([
        ethIn(),
        ip(id, 6, src, SERVER_IP, TTL_IN),
        { layer: 'tcp-mss', values: { sport, dport: e.port, seq: ISN, ack: 0, flags: SYN, win: 64240, urg: 0, opt: 0x02040000 + 1460 } },
      ]);
      const inHop: Hop = { kind: 'syn', label: 'SYN', client: e.client, dir: 'in', proto: 'tcp', sock: listen?.id ?? null, column, frame: syn, drop: !open, start: 0, end: IN_END };
      if (!listen) {
        // Kapalı port: çekirdek SYN'e RST ile cevap verir, ACK numarası SYN'in sıra numarasının bir fazlasıdır.
        const rst = frameOf([
          ethOut(),
          ip(SERVER_ID, 6, SERVER_IP, src, 64),
          { layer: 'tcp', values: { sport: e.port, dport: sport, seq: 0, ack: ISN + 1, flags: RST | ACK, win: 0, urg: 0 } },
        ]);
        const out: Hop = { kind: 'rst', label: 'RST', client: e.client, dir: 'out', proto: 'tcp', sock: null, column, frame: rst, drop: false, start: IN_END, end: 1 };
        waves.push({ event: e, sport, result: 'refused', hops: [inHop, out], ...still(before), sock: null });
        return;
      }
      conns++;
      const sid = `bag-${conns}`;
      // Üçlü el sıkışma: SYN dinleyen sokete varınca çekirdek SYN-RECV kaydı açar ve SYN,ACK gönderir; istemcinin ACK
      // segmenti gelince kayıt ESTAB olur ve servis onu accept ile alır. sshd her bağlantı için yeni bir süreç açar.
      const pending: Sock = { id: sid, service: listen.service, proto: 'tcp', state: 'SYN-RECV', port: e.port, peer: { client: e.client, port: sport }, pid: null, fd: null };
      const sock: Sock = {
        ...pending,
        state: 'ESTAB',
        pid: listen.service === 'sshd' ? SSHD_CHILD + conns : listen.pid,
        fd: listen.service === 'sshd' ? 4 : 11 + conns,
      };
      const synack = frameOf([
        ethOut(),
        ip(SERVER_ID, 6, SERVER_IP, src, 64),
        { layer: 'tcp-mss', values: { sport: e.port, dport: sport, seq: IRS, ack: ISN + 1, flags: SYN | ACK, win: 65160, urg: 0, opt: 0x02040000 + 1460 } },
      ]);
      const ack = frameOf([
        ethIn(),
        ip(id + 1, 6, src, SERVER_IP, TTL_IN),
        { layer: 'tcp', values: { sport, dport: e.port, seq: ISN + 1, ack: IRS + 1, flags: ACK, win: 502, urg: 0 } },
      ]);
      const synIn: Hop = { ...inHop, end: SYN_END };
      const out: Hop = { kind: 'synack', label: 'SYN,ACK', client: e.client, dir: 'out', proto: 'tcp', sock: sid, column, frame: synack, drop: false, start: SYN_END, end: SYNACK_END };
      const ackIn: Hop = { kind: 'ack', label: 'ACK', client: e.client, dir: 'in', proto: 'tcp', sock: sid, column, frame: ack, drop: false, start: SYNACK_END, end: 1 };
      const mid = [...sockets, pending];
      sockets = [...sockets, sock];
      held.push({ client: e.client, sport, port: e.port });
      if (!firstConn) firstConn = { client: e.client, sport, sock: sid };
      waves.push({ event: e, sport, result: 'ok', hops: [synIn, out, ackIn], before, mid, after: [...sockets], switchAt: SYN_END, settleAt: 1, sock: sid });
      return;
    }
    // UDP: dig sorguyu gönderir, cevap gelince soketini kapatır.
    const query = frameOf([ethIn(), ip(id, 17, src, SERVER_IP, TTL_IN), ...dnsUpper(sport, e.port, true)]);
    const inHop: Hop = { kind: 'sorgu', label: 'DNS', client: e.client, dir: 'in', proto: 'udp', sock: listen?.id ?? null, column, frame: query, drop: !open, start: 0, end: IN_END };
    if (!listen) {
      // Kapalı UDP portu: çekirdek ICMP Port Unreachable gönderir ve gelen paketi içinde alıntılar.
      const quoted = (frames[query] as FrameSpec).slice(1);
      const icmp = frameOf([ethOut(), ip(0x8d20 + k, 1, SERVER_IP, src, 64, ICMP_TOS, 0), { layer: 'icmp', values: { type: 3, code: 3, rest: 0 } }, ...quoted]);
      const out: Hop = { kind: 'icmp', label: 'ICMP', client: e.client, dir: 'out', proto: 'udp', sock: null, column, frame: icmp, drop: false, start: IN_END, end: 1 };
      waves.push({ event: e, sport, result: 'refused', hops: [inHop, out], ...still(before), sock: null });
      return;
    }
    const answer = frameOf([ethOut(), ip(SERVER_ID, 17, SERVER_IP, src, 64), ...dnsUpper(sport, e.port, false)]);
    const out: Hop = { kind: 'cevap', label: 'DNS', client: e.client, dir: 'out', proto: 'udp', sock: listen.id, column, frame: answer, drop: false, start: IN_END, end: 1 };
    waves.push({ event: e, sport, result: 'ok', hops: [inHop, out], ...still(before), sock: listen.id });
  });
  return { params: p, events, waves, frames, initial };
}

// Deneyin olayları: A'nın ilk isteği, ikinci bağlantı ve TCP bağlantısı kurulduysa ilk bağlantının verisi.
export function eventsOf(p: CoklamaParams): Event[] {
  const first: Event = { client: 'a', proto: p.proto, port: p.port, kind: 'istek' };
  const second: Event = { ...first, client: p.second === 'baska' ? 'b' : 'a' };
  const out = [first, second];
  if (p.proto === 'tcp' && isOpen(p, 'tcp', p.port)) out.push({ ...first, kind: 'veri' });
  return out;
}

// Ders: DNS sorgusu, A ve B'nin 443'e bağlantısı, A'nın verisi, kapalı TCP ve UDP portu.
export const LESSON_EVENTS: readonly Event[] = [
  { client: 'a', proto: 'udp', port: 53, kind: 'istek' },
  { client: 'a', proto: 'tcp', port: 443, kind: 'istek' },
  { client: 'b', proto: 'tcp', port: 443, kind: 'istek' },
  { client: 'a', proto: 'tcp', port: 443, kind: 'veri' },
  { client: 'a', proto: 'tcp', port: 8080, kind: 'istek' },
  { client: 'a', proto: 'udp', port: 8080, kind: 'istek' },
];
export const LESSON_STEPS = ['kurulum', 'udp-sorgu', 'syn-a', 'syn-b', 'veri-a', 'kapali-tcp', 'kapali-udp'] as const;

export const STEP_MS = 1800;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export function lesson() {
  const run = build(COKLAMA_DEFAULT, LESSON_EVENTS, 'ders-');
  if (run.waves.length !== LESSON_STEPS.length - 1) throw new Error(`Dersin dalga sayısı adımlarla uyuşmuyor: ${run.waves.length}`);
  return { run, timeline: clockTimeline(LESSON_STEPS) };
}

// Saat: dalga i, saatte [i, i + 1] aralığında oynar.
export function waveAt(now: number): { wave: number; progress: number } {
  if (now <= 0) return { wave: -1, progress: 0 };
  const wave = Math.ceil(now) - 1;
  return { wave, progress: now - wave };
}

// Saatte sunucudaki soketler.
export function socketsAt(run: CoklamaRun, now: number): readonly Sock[] {
  const { wave, progress } = waveAt(now);
  const w = run.waves[wave];
  if (!w) return wave < 0 ? run.initial : (run.waves.at(-1)?.after ?? run.initial);
  return progress >= w.settleAt ? w.after : progress >= w.switchAt ? w.mid : w.before;
}

// O anda yolda olan paketler ve yoldaki yerleri, 0 ile 1 arası.
export function hopsAt(run: CoklamaRun, now: number): { readonly hop: Hop; readonly t: number; readonly index: number }[] {
  const { wave, progress } = waveAt(now);
  const w = run.waves[wave];
  if (!w) return [];
  const out: { hop: Hop; t: number; index: number }[] = [];
  w.hops.forEach((hop, i) => {
    const last = i === w.hops.length - 1;
    const on = progress >= hop.start && (progress < hop.end || (last && progress >= hop.end));
    if (on) out.push({ hop, t: Math.min(1, (progress - hop.start) / (hop.end - hop.start)), index: wave * 10 + i });
  });
  return out;
}

// Taşıma katmanının o anda aradığı anahtar: yukarı çıkan son paket taşıma katmanına vardıysa.
export function lookupAt(run: CoklamaRun, now: number): { readonly proto: Proto; readonly client: ClientId; readonly sport: number; readonly port: number; readonly found: boolean } | null {
  const { wave, progress } = waveAt(now);
  const w = run.waves[wave];
  if (!w) return null;
  const hop = [...w.hops].reverse().find((h) => h.dir === 'in' && (progress - h.start) / (h.end - h.start) >= ARRIVE_LAYER);
  if (!hop) return null;
  return { proto: hop.proto, client: hop.client, sport: w.sport, port: w.event.port, found: !hop.drop };
}
// Gelen paketin taşıma katmanına vardığı an, yolun oranı olarak; sahne yolu bu orana göre böler.
export const ARRIVE_LAYER = 0.75;

// Saatte bir istemcinin bitmiş son isteği; sahne sonucunu ve protokolünü gösterir.
export function lastRequest(run: CoklamaRun, now: number, c: ClientId): Wave | null {
  const { wave, progress } = waveAt(now);
  let last: Wave | null = null;
  run.waves.forEach((w, i) => {
    if (w.event.client !== c || w.event.kind === 'veri') return;
    if (i < wave || (i === wave && progress >= 1)) last = w;
  });
  return last;
}
export const clientStatus = (run: CoklamaRun, now: number, c: ClientId): Result | null => lastRequest(run, now, c)?.result ?? null;

// Sunucudaki ss -tuanp çıktısı.
const pad = (s: string, n: number) => (s.length >= n ? `${s} ` : s.padEnd(n));
const padL = (s: string, n: number) => (s.length >= n ? ` ${s}` : s.padStart(n));
export function ssLines(sockets: readonly Sock[]): string[] {
  const head = `${pad('Netid', 6)}${pad('State', 9)}${pad('Recv-Q', 7)}${pad('Send-Q', 7)}${padL('Local Address:Port', 20)} ${pad(padL('Peer Address:Port', 20), 21)}Process`;
  const order = [...sockets].sort((x, y) => (x.proto === y.proto ? 0 : x.proto === 'udp' ? -1 : 1));
  const rows = order.map((s) => {
    const local = s.peer ? `${SERVER_IP}:${s.port}` : `0.0.0.0:${s.port}`;
    const peer = s.peer ? `${CLIENT_IP[s.peer.client]}:${s.peer.port}` : '0.0.0.0:*';
    const backlog = s.state === 'LISTEN' ? (s.service === 'nginx' ? '511' : '128') : '0';
    const row = `${pad(s.proto, 6)}${pad(s.state, 9)}${pad('0', 7)}${pad(backlog, 7)}${padL(local, 20)} ${pad(padL(peer, 20), 21)}`;
    // SYN-RECV kaydı henüz bir sürece bağlı değildir; ss onun için süreç yazmaz.
    return s.pid === null ? row.trimEnd() : `${row}users:(("${s.service}",pid=${s.pid},fd=${s.fd}))`;
  });
  return ['$ ss -tuanp', head, ...rows];
}

// İstemcinin terminali: geçici port aralığı ve her isteğin çıktısı; satırlar dalgalar ilerledikçe görünür.
export function clientLines(run: CoklamaRun, now: number, c: ClientId): string[] {
  const { wave, progress } = waveAt(now);
  const [lo, hi] = c === 'a' ? RANGE_PORTS[run.params.range] : RANGE_PORTS.genis;
  const lines = ['$ sysctl net.ipv4.ip_local_port_range', `net.ipv4.ip_local_port_range = ${lo} ${hi}`];
  run.waves.forEach((w, i) => {
    const e = w.event;
    if (e.client !== c || e.kind === 'veri' || i > wave || (i === wave && progress <= 0)) return;
    const done = i < wave || progress >= 1;
    if (e.proto === 'udp') {
      lines.push(`$ dig @${SERVER_IP}${e.port === 53 ? '' : ` -p ${e.port}`} ${NAME} +short`);
      if (!done) return;
      if (w.result === 'ok') lines.push(ANSWER);
      else if (w.result === 'refused') lines.push(`;; communications error to ${SERVER_IP}#${e.port}: connection refused`);
      return;
    }
    lines.push(`$ nc -v ${SERVER_IP} ${e.port}`);
    if (w.result === 'local') lines.push(`nc: connect to ${SERVER_IP} port ${e.port} (tcp) failed: Cannot assign requested address`);
    if (!done) return;
    if (w.result === 'ok') lines.push(`Connection to ${SERVER_IP} ${e.port} port [tcp/${e.port === 443 ? 'https' : e.port === 22 ? 'ssh' : '*'}] succeeded!`);
    else if (w.result === 'refused') lines.push(`nc: connect to ${SERVER_IP} port ${e.port} (tcp) failed: Connection refused`);
  });
  return lines;
}

// Deneyin adım metinleri. Anahtarlar src/i18n/coklama-deney.ts'tedir; @ ile başlayan değerler cihaz adıdır.
const dev = (id: string) => `@${id}`;
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function startText(run: CoklamaRun): LabText {
  const p = run.params;
  const body: TextPart[] = [part('basla')];
  const running = SERVICES.filter((s) => !p.stopped.includes(s));
  body.push(running.length > 0 ? part('basla-servis', { list: running.map((s) => `${s} ${SERVICE[s].proto.toUpperCase()} ${SERVICE[s].port}`).join('|') }) : part('basla-servis-yok'));
  for (const s of p.stopped) body.push(part('basla-durdu', { s: dev(s), proto: SERVICE[s].proto.toUpperCase(), port: SERVICE[s].port }));
  body.push(part(p.proto === 'tcp' ? 'basla-tcp' : 'basla-udp', { port: p.port }));
  body.push(part(p.second === 'baska' ? 'basla-ikinci-b' : 'basla-ikinci-a'));
  if (p.range === 'tek') body.push(part('basla-tek', { port: FIRST_PORT }));
  return { title: part('b-basla'), body };
}

function waveText(run: CoklamaRun, w: Wave, index: number): LabText {
  const e = w.event;
  const c = dev(e.client);
  const firstOfClient = run.waves.findIndex((x) => x.event.client === e.client && x.event.kind === 'istek') === index;
  const body: TextPart[] = [];
  if (w.result === 'local') {
    return { title: part('b-yerel', { c }), body: [part('yerel', { c, port: w.sport, dport: e.port })] };
  }
  const service = serviceOf(e.proto, e.port);
  if (e.kind === 'veri') {
    const sock = w.after.find((s) => s.id === w.sock) as Sock;
    const others = w.after.filter((s) => s.state === 'ESTAB' && s.port === e.port && s.id !== sock.id);
    body.push(part('veri', { c, sport: w.sport, port: e.port, ip: CLIENT_IP[e.client] }));
    body.push(part(others.length > 0 ? 'veri-ayir' : 'veri-tek', { s: dev(sock.service) }));
    return { title: part('b-veri', { c }), body };
  }
  body.push(part(firstOfClient ? 'port-sec' : 'port-sec-yine', { c, port: w.sport }));
  body.push(part(e.proto === 'tcp' ? 'gonder-tcp' : 'gonder-udp', { c, ip: CLIENT_IP[e.client], sport: w.sport, server: SERVER_IP, port: e.port }));
  if (w.result === 'refused') {
    if (service && run.params.stopped.includes(service)) body.push(part('kapali-durdu', { s: dev(service) }));
    body.push(part(e.proto === 'tcp' ? 'kapali-tcp' : 'kapali-udp', { port: e.port }));
    return { title: part(e.proto === 'tcp' ? 'b-rst' : 'b-icmp', { port: e.port }), body };
  }
  if (e.proto === 'udp') {
    const sameSock = run.waves.slice(0, index).some((x) => x.event.kind === 'istek' && x.event.proto === 'udp' && x.result === 'ok');
    body.push(part(sameSock ? 'udp-ayni-soket' : 'udp-ayir', { port: e.port, s: dev(service as ServiceId) }));
    body.push(part('udp-cevap', { c, sport: w.sport }));
    return { title: part('b-udp', { port: e.port }), body };
  }
  const sock = w.after.find((s) => s.id === w.sock) as Sock;
  const others = w.after.filter((s) => s.state === 'ESTAB' && s.port === e.port && s.id !== sock.id);
  body.push(part('tcp-dinle', { s: dev(sock.service), port: e.port }));
  body.push(part(sock.service === 'sshd' ? 'tcp-yeni-sshd' : 'tcp-yeni', { s: dev(sock.service), ip: CLIENT_IP[e.client], sport: w.sport, server: SERVER_IP, port: e.port }));
  // Öbür bağlantıyla yalnız bir alan farklıysa söylenir: aynı istemcinin başka portu ya da başka istemcinin aynı portu.
  const peer = others[0]?.peer;
  if (peer && peer.client === e.client) body.push(part('tcp-fark-port', { oport: peer.port, sport: w.sport }));
  else if (peer && peer.port === w.sport) body.push(part('tcp-fark-ip', { o: dev(peer.client), oport: peer.port }));
  return { title: part('b-tcp', { c, port: e.port }), body };
}

export interface CoklamaLab {
  readonly run: CoklamaRun;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

export function experiment(p: CoklamaParams, prefix = 'deney-'): CoklamaLab {
  const run = build(p, eventsOf(p), prefix);
  const ids = [`${prefix}basla`, ...run.waves.map((_, i) => `${prefix}dalga-${i + 1}`)];
  return { run, timeline: clockTimeline(ids), texts: [startText(run), ...run.waves.map((w, i) => waveText(run, w, i))] };
}

// Sahnenin yerleşimi: üstte süreçler ve soketleri, altında taşıma katmanı, IP ve ağ kartı; istemciler sunucunun
// altında, ağ kartına bağlı. Paket ağ kartından girer, katmanları dikine çıkar.
export type Point = readonly [number, number];
export interface CoklamaView {
  readonly width: number;
  readonly height: number;
  readonly server: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly column: Readonly<Record<ServiceId | Proto, number>>;
  readonly processY: number;
  readonly processBox: Point;
  readonly sockY: number;
  readonly sockStep: number;
  readonly sockBox: Point;
  // Taşıma katmanı: TCP ve UDP bölümlerinin sol ve sağ kenarı.
  readonly transportY: number;
  readonly tcp: readonly [number, number];
  readonly udp: readonly [number, number];
  readonly ipY: number;
  readonly nicY: number;
  readonly layerH: number;
  readonly layerX: readonly [number, number];
  readonly client: Readonly<Record<ClientId, Point>>;
  readonly clientBox: Point;
  readonly font: number;
}

export const COKLAMA_WIDE: CoklamaView = {
  width: 600,
  height: 496,
  server: { x: 12, y: 8, w: 576, h: 402 },
  column: { nginx: 132, sshd: 300, unbound: 482, tcp: 216, udp: 482 },
  processY: 58,
  processBox: [136, 34],
  sockY: 102,
  sockStep: 48,
  sockBox: [140, 24],
  transportY: 278,
  tcp: [28, 388],
  udp: [396, 572],
  ipY: 332,
  nicY: 380,
  layerH: 34,
  layerX: [28, 572],
  client: { a: [196, 464], b: [404, 464] },
  clientBox: [156, 52],
  font: 13,
};

export const COKLAMA_NARROW: CoklamaView = {
  width: 400,
  height: 450,
  server: { x: 6, y: 6, w: 388, h: 362 },
  column: { nginx: 72, sshd: 200, unbound: 330, tcp: 138, udp: 330 },
  processY: 50,
  processBox: [118, 32],
  sockY: 88,
  sockStep: 46,
  sockBox: [120, 22],
  transportY: 253,
  tcp: [18, 262],
  udp: [270, 384],
  ipY: 297,
  nicY: 341,
  layerH: 30,
  layerX: [18, 384],
  client: { a: [120, 420], b: [280, 420] },
  clientBox: [140, 50],
  font: 12,
};

// Soketin sahnedeki yeri: kendi servisinin sütununda, sırasıyla alt alta.
export function sockPoint(v: CoklamaView, sockets: readonly Sock[], id: string): Point | null {
  const s = sockets.find((x) => x.id === id);
  if (!s) return null;
  const row = sockets.filter((x) => x.service === s.service).findIndex((x) => x.id === id);
  return [v.column[s.service], v.sockY + row * v.sockStep];
}

// Paketin yolu: istemciden ağ kartına, kartın içinde sütuna, sonra IP ve taşıma katmanından sokete.
export function hopPath(v: CoklamaView, hop: Hop, sockets: readonly Sock[]): Point[] {
  const [cx] = v.client[hop.client];
  const top = v.client[hop.client][1] - v.clientBox[1] / 2;
  const x = v.column[hop.column];
  const sock = hop.sock ? sockPoint(v, sockets, hop.sock) : null;
  const up: Point[] = [
    [cx, top],
    [cx, v.nicY],
    [x, v.nicY],
    [x, v.ipY],
    [x, v.transportY],
    ...(sock ? [[x, sock[1] + v.sockBox[1] / 2 + 12] as Point] : []),
  ];
  return hop.dir === 'in' ? up : [...up].reverse();
}

// Yolun t oranındaki noktası; her parçaya uzunluğu kadar süre düşer. Gelen paket taşıma katmanına yolun ARRIVE_LAYER
// oranında varır: o noktaya kadar ve sonrası ayrı ayrı uzunluğa göre bölünür.
export function pointAlong(path: readonly Point[], t: number, layerAt?: number): Point {
  const seg = path.slice(1).map((b, i) => Math.hypot(b[0] - (path[i] as Point)[0], b[1] - (path[i] as Point)[1]));
  const at = (d: number): Point => {
    let left = d;
    for (let i = 0; i < seg.length; i++) {
      const len = seg[i] as number;
      if (left <= len || i === seg.length - 1) {
        const a = path[i] as Point;
        const b = path[i + 1] as Point;
        const f = len === 0 ? 1 : Math.min(1, left / len);
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      left -= len;
    }
    return path.at(-1) as Point;
  };
  const total = seg.reduce((s, x) => s + x, 0);
  const x = Math.min(1, Math.max(0, t));
  if (layerAt === undefined) return at(total * x);
  // Taşıma katmanına kadarki uzunluk: yolun ilk beş noktası.
  const toLayer = seg.slice(0, 4).reduce((s, d) => s + d, 0);
  if (x <= ARRIVE_LAYER) return at((toLayer * x) / ARRIVE_LAYER);
  return at(toLayer + ((total - toLayer) * (x - ARRIVE_LAYER)) / (1 - ARRIVE_LAYER));
}

export const PACKET_H = 20;
export const packetWidth = (label: string, font: number) => label.length * (font - 2) * 0.62 + 16;

// İstemcinin sonucu, bağlantı çizgisinin yanında; paket çizginin üstünden geçtiği için çizgiden paketin yarı genişliğinden
// uzakta durur. A'nınki çizginin solunda, B'ninki sağında; iki etiket hiçbir zaman aynı yere düşmez.
export const PILL_GAP = 36;
export const pillWidth = (text: string, font: number) => text.length * (font - 3) * 0.6 + 14;
export const pillLeft = (v: CoklamaView, c: ClientId, w: number) => (c === 'a' ? v.client.a[0] - PILL_GAP - w : v.client.b[0] + PILL_GAP);
