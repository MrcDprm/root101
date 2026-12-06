import type { Step, Timeline } from '@root101/cekirdek';
import { DATA, encodeFrame, type FrameSpec, type LayerSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';

// IPv6'ya geçiş: istemci ile sunucu arasında dört router, yanda operatörün DNS sunucusu. İstemci example.com'a HTTPS
// bağlantısı açar: önce DNS'e adresleri sorar, sonra SYN gönderir. Benzetim paketin her bağlantıdan hangi kapla
// geçtiğini bulur: IPv6 bilen iki router arasında düz IPv6, IPv4 adasının iki yanındaki dual stack router'lar
// arasında IPv4 içinde IPv6, yani 6in4 tüneli, düz IPv4 ya da yalnız IPv6 ağında NAT64 çevirisiyle IPv4.
// Kişi ortadaki iki router'ın bildiği IP sürümünü, sunucunun IPv6 durumunu, istemcinin ağını ve büyük paket
// gönderilip gönderilmeyeceğini değiştirir; adımlar, çerçeveler ve metinler her ayarda yeniden üretilir.
export type NodeId = 'istemci' | 'r1' | 'r2' | 'r3' | 'r4' | 'sunucu' | 'dns';
export type LinkId = 'istemci-r1' | 'r1-r2' | 'r2-r3' | 'r3-r4' | 'r4-sunucu' | 'r1-dns';
export type Stack = 'v4' | 'v6' | 'dual';
export type CoreId = 'r2' | 'r3';
// ok: AAAA kaydı yayında ve IPv6 çalışıyor; broken: AAAA kaydı yayında ama IPv6 paketleri sunucuya varmıyor;
// none: sunucunun IPv6 adresi yok, DNS'te yalnız A kaydı var.
export type ServerMode = 'ok' | 'broken' | 'none';
// dual: istemcinin IPv4 ve IPv6 adresi var; v6: yalnız IPv6 ağı, operatörde DNS64 ve R1'de NAT64.
export type ClientMode = 'dual' | 'v6';

export const NODES: readonly NodeId[] = ['istemci', 'r1', 'r2', 'r3', 'r4', 'sunucu', 'dns'];
export const LINKS: readonly LinkId[] = ['istemci-r1', 'r1-r2', 'r2-r3', 'r3-r4', 'r4-sunucu', 'r1-dns'];
// Verinin yolu; DNS sunucusu bu yolun dışında, R1'e bağlı.
export const PATH: readonly NodeId[] = ['istemci', 'r1', 'r2', 'r3', 'r4', 'sunucu'];
export const CORE: readonly CoreId[] = ['r2', 'r3'];
export const STACKS: readonly Stack[] = ['v4', 'v6', 'dual'];
export const SERVER_MODES: readonly ServerMode[] = ['ok', 'broken', 'none'];
export const CLIENT_MODES: readonly ClientMode[] = ['dual', 'v6'];

export interface GecisParams {
  readonly core: Readonly<Record<CoreId, Stack>>;
  readonly server: ServerMode;
  readonly client: ClientMode;
  // Bağlantı kurulunca istemci 1500 baytlık bir paket gönderir.
  readonly big: boolean;
}

// Derste ortadaki iki router yalnız IPv4 bilir; R1 ile R4 arasında tünel kurulur.
export const GECIS_LESSON: GecisParams = { core: { r2: 'v4', r3: 'v4' }, server: 'ok', client: 'dual', big: false };

export const sameParams = (a: GecisParams, b: GecisParams) =>
  a.core.r2 === b.core.r2 && a.core.r3 === b.core.r3 && a.server === b.server && a.client === b.client && a.big === b.big;

// Deneyin bütün ayarları: 9 router birleşimi, 3 sunucu, 2 istemci durumu ve büyük paket var ya da yok.
export const ALL_PARAMS: readonly GecisParams[] = STACKS.flatMap((r2) =>
  STACKS.flatMap((r3) => SERVER_MODES.flatMap((server) => CLIENT_MODES.flatMap((client) => [false, true].map((big) => ({ core: { r2, r3 }, server, client, big }))))),
);

export function stackOf(p: GecisParams, n: NodeId): Stack {
  if (n === 'istemci') return p.client === 'dual' ? 'dual' : 'v6';
  if (n === 'sunucu') return p.server === 'none' ? 'v4' : 'dual';
  if (n === 'r2' || n === 'r3') return p.core[n];
  return 'dual';
}
export const speaks6 = (p: GecisParams, n: NodeId) => stackOf(p, n) !== 'v4';
export const speaks4 = (p: GecisParams, n: NodeId) => stackOf(p, n) !== 'v6';

export const linkEnds = (l: LinkId) => l.split('-') as [NodeId, NodeId];
export function linkOf(x: NodeId, y: NodeId): LinkId {
  const l = LINKS.find((k) => {
    const [a, b] = linkEnds(k);
    return (a === x && b === y) || (a === y && b === x);
  });
  if (!l) throw new Error(`${x} ile ${y} arasında bağlantı yok`);
  return l;
}

// Bağlantıdan geçebilen IP sürümleri: iki uç da o sürümü bilmeli.
export function carries(p: GecisParams, l: LinkId): { readonly v6: boolean; readonly v4: boolean } {
  const [a, b] = linkEnds(l);
  return { v6: speaks6(p, a) && speaks6(p, b), v4: speaks4(p, a) && speaks4(p, b) };
}

// Bağlantıların adresleri, adındaki uçların sırasıyla. Belgelere ayrılmış bloklar: 2001:db8::/32, RFC 3849;
// 192.0.2.0/24, 198.51.100.0/24 ve 203.0.113.0/24, RFC 5737.
const NET: Readonly<Record<LinkId, { readonly v6: readonly [string, string]; readonly v4: readonly [string, string] }>> = {
  'istemci-r1': { v6: ['2001:db8:a::10', '2001:db8:a::1'], v4: ['198.51.100.10', '198.51.100.1'] },
  'r1-r2': { v6: ['2001:db8:f:1::1', '2001:db8:f:1::2'], v4: ['192.0.2.1', '192.0.2.2'] },
  'r2-r3': { v6: ['2001:db8:f:2::1', '2001:db8:f:2::2'], v4: ['192.0.2.5', '192.0.2.6'] },
  'r3-r4': { v6: ['2001:db8:f:3::1', '2001:db8:f:3::2'], v4: ['192.0.2.9', '192.0.2.10'] },
  'r4-sunucu': { v6: ['2001:db8:b::1', '2001:db8:b::80'], v4: ['203.0.113.1', '203.0.113.80'] },
  'r1-dns': { v6: ['2001:db8:d::1', '2001:db8:d::53'], v4: ['192.0.2.129', '192.0.2.153'] },
};
export const addr6 = (l: LinkId, n: NodeId) => NET[l].v6[linkEnds(l)[0] === n ? 0 : 1];
export const addr4 = (l: LinkId, n: NodeId) => NET[l].v4[linkEnds(l)[0] === n ? 0 : 1];
// Uç cihazların ve ağların adresleri.
export const NAME = 'example.com';
export const CLIENT6 = addr6('istemci-r1', 'istemci');
export const CLIENT4 = addr4('istemci-r1', 'istemci');
export const SERVER6 = addr6('r4-sunucu', 'sunucu');
export const SERVER4 = addr4('r4-sunucu', 'sunucu');
export const DNS6 = addr6('r1-dns', 'dns');
export const CLIENT_NET6 = '2001:db8:a::/64';
export const SERVER_NET6 = '2001:db8:b::/64';
// DNS64 ve NAT64'ün iyi bilinen öneki, RFC 6052. 203.0.113.80 adresi onaltılık cb00:7150 olarak önekin sonuna yazılır.
export const NAT64_PREFIX = '64:ff9b::/96';
export const SYNTH6 = '64:ff9b::cb00:7150';
// NAT64 geçidinin dışarıdaki adresi ve çevrilen bağlantıya verdiği port.
export const NAT64_IP = addr4('r1-r2', 'r1');
export const NAT64_PORT = 40001;
export const LINK_MTU = 1500;
// Tünelde IPv6 paketinin önüne 20 baytlık IPv4 başlığı eklenir; 1500 baytlık bağlantıya sığan IPv6 paketi 1480 bayttır.
export const TUNNEL_MTU = LINK_MTU - 20;
export const HTTPS = 443;

const hex2 = (n: number) => n.toString(16).padStart(2, '0');
export const macOf = (l: LinkId, n: NodeId) => `00:1c:42:${hex2(NODES.indexOf(n) + 1)}:${hex2(LINKS.indexOf(l) + 1)}:01`;

// Paketin bir bağlantıdaki kabı: düz IPv6, IPv4 içinde IPv6 ya da düz IPv4.
export type Carry = 'v6' | 'v4' | '6in4';
export interface Leg {
  readonly link: LinkId;
  readonly from: NodeId;
  readonly to: NodeId;
  readonly carry: Carry;
}
export interface Tunnel {
  readonly entry: NodeId;
  readonly exit: NodeId;
}
interface Walk {
  readonly legs: readonly Leg[];
  // Paketi iletemeyen düğüm; paket orada atılır.
  readonly stop: NodeId | null;
  readonly tunnel: Tunnel | null;
}
const legOf = (from: NodeId, to: NodeId, carry: Carry): Leg => ({ link: linkOf(from, to), from, to, carry });

// IPv6 paketinin istemciden sunucuya yolu. Sonraki düğüm IPv6 bilmiyorsa paket tünele girer: tünelin girişi IPv4 de
// bilen bu düğüm, çıkışı yoldaki ilk IPv6 bilen düğümdür ve o da IPv4 bilmelidir. Aradakiler yalnız IPv4 bilir.
function walk6(p: GecisParams): Walk {
  const legs: Leg[] = [];
  let tunnel: Tunnel | null = null;
  let i = 0;
  while (i < PATH.length - 1) {
    const a = PATH[i] as NodeId;
    const b = PATH[i + 1] as NodeId;
    if (speaks6(p, a) && speaks6(p, b)) {
      legs.push(legOf(a, b, 'v6'));
      i++;
      continue;
    }
    const k = PATH.findIndex((n, j) => j > i && speaks6(p, n));
    const exit = PATH[k];
    if (!speaks4(p, a) || !exit || !speaks4(p, exit)) return { legs, stop: a, tunnel };
    for (let j = i; j < k; j++) legs.push(legOf(PATH[j] as NodeId, PATH[j + 1] as NodeId, '6in4'));
    tunnel = { entry: a, exit };
    i = k;
  }
  return { legs, stop: null, tunnel };
}

// IPv4 paketinin yolu; from, PATH'teki başlangıç sırası. IPv4'ü IPv6 içinde taşıyan bir tünel yoktur.
function walk4(p: GecisParams, from: number): Walk {
  const legs: Leg[] = [];
  for (let i = from; i < PATH.length - 1; i++) {
    const a = PATH[i] as NodeId;
    const b = PATH[i + 1] as NodeId;
    if (!speaks4(p, a) || !speaks4(p, b)) return { legs, stop: a, tunnel: null };
    legs.push(legOf(a, b, 'v4'));
  }
  return { legs, stop: null, tunnel: null };
}

// Ağda kurulu tünel; sunucunun IPv6 durumundan bağımsızdır.
export const tunnelOf = (p: GecisParams): Tunnel | null => walk6({ ...p, server: 'ok' }).tunnel;

// İstemcinin bağlantı denemesi. v6: sunucunun AAAA adresine; v4: A adresine; nat64: DNS64'ün ürettiği adrese,
// R1 paketi IPv4'e çevirir.
export type Family = 'v6' | 'v4' | 'nat64';
export type Outcome = 'ok' | 'drop' | 'lost';
export interface Attempt {
  readonly family: Family;
  readonly dst: string;
  readonly sport: number;
  readonly legs: readonly Leg[];
  readonly outcome: Outcome;
  readonly stop: NodeId | null;
  readonly tunnel: Tunnel | null;
}

function attemptOf(p: GecisParams, family: Family): Attempt {
  if (family === 'v6') {
    const w = walk6(p);
    const outcome: Outcome = w.stop ? 'drop' : p.server === 'broken' ? 'lost' : 'ok';
    return { family, dst: SERVER6, sport: 50412, legs: w.legs, outcome, stop: w.stop, tunnel: w.tunnel };
  }
  if (family === 'v4') {
    const w = walk4(p, 0);
    return { family, dst: SERVER4, sport: 50414, legs: w.legs, outcome: w.stop ? 'drop' : 'ok', stop: w.stop, tunnel: null };
  }
  const w = walk4(p, 1);
  return { family, dst: SYNTH6, sport: 50412, legs: [legOf('istemci', 'r1', 'v6'), ...w.legs], outcome: w.stop ? 'drop' : 'ok', stop: w.stop, tunnel: null };
}

// Dual stack istemci IPv6'yı önce dener, RFC 6724. Cevap gelmezse Happy Eyeballs IPv4 adresini dener, RFC 8305.
// Yalnız IPv6 istemcinin tek adresi vardır: gerçek AAAA kaydı ya da DNS64'ün ürettiği adres.
export function attemptsOf(p: GecisParams): Attempt[] {
  if (p.client === 'v6') return [attemptOf(p, p.server === 'none' ? 'nat64' : 'v6')];
  const out: Attempt[] = [];
  if (p.server !== 'none') {
    const first = attemptOf(p, 'v6');
    out.push(first);
    if (first.outcome === 'ok') return out;
  }
  out.push(attemptOf(p, 'v4'));
  return out;
}

// DNS cevabındaki AAAA adresi: gerçek kayıt, DNS64'ün ürettiği ya da boş cevap.
export type AaaaAnswer = 'real' | 'synth' | 'none';
export const aaaaOf = (p: GecisParams): AaaaAnswer => (p.server !== 'none' ? 'real' : p.client === 'v6' ? 'synth' : 'none');

// Paketin iki ucundaki adresler ve taşıma katmanı. NAT64'te IPv6 ve IPv4 tarafının adresleri ve portu farklıdır.
interface Side {
  readonly src: string;
  readonly dst: string;
  readonly upper: readonly LayerSpec[];
}
interface Flow {
  readonly v6?: Side;
  readonly v4?: Side;
  readonly proto: number;
  readonly id: number;
}

// Tünel parçası: legs[i]'yi içeren ardışık 6in4 bağlantıları; dış başlığın adresleri girişin ve çıkışın IPv4 adresidir.
function tunnelEnds(legs: readonly Leg[], i: number): { readonly src: string; readonly dst: string } {
  let a = i;
  let b = i;
  while (legs[a - 1]?.carry === '6in4') a--;
  while (legs[b + 1]?.carry === '6in4') b++;
  const first = legs[a] as Leg;
  const last = legs[b] as Leg;
  return { src: addr4(first.link, first.from), dst: addr4(last.link, last.to) };
}

// Paketin her bağlantıdaki çerçevesi. IPv6 yönlendiren her router Hop Limit'i, IPv4 yönlendiren TTL'i bir azaltır.
// Tünelin girişi ve çıkışı IPv6 yönlendirdiği için iç paketin Hop Limit'i tünel boyunca yalnız bir azalır; aradaki
// router'lar yalnız dış başlığın TTL değerini azaltır. NAT64 çevirirken kalan sayıyı öbür başlığa taşır.
export function framesFor(legs: readonly Leg[], flow: Flow): FrameSpec[] {
  let hlim = 64;
  let ttl = 64;
  let outer = 64;
  return legs.map((l, i) => {
    const prev = legs[i - 1];
    if (prev) {
      if (l.carry === '6in4') {
        if (prev.carry === '6in4') outer--;
        else {
          hlim--;
          outer = 64;
        }
      } else if (l.carry === 'v6') hlim = prev.carry === 'v4' ? ttl - 1 : hlim - 1;
      else ttl = prev.carry === 'v4' ? ttl - 1 : hlim - 1;
    }
    const eth = (type: number): LayerSpec => ({ layer: 'eth', values: { dst: macOf(l.link, l.to), src: macOf(l.link, l.from), type } });
    const v6 = flow.v6 as Side;
    const ip6 = (): LayerSpec => ({ layer: 'ipv6', values: { vtcfl: (6 * 2 ** 28 + 0x3a5c1) >>> 0, nh: flow.proto, hlim, src: v6.src, dst: v6.dst } });
    if (l.carry === 'v6') return [eth(0x86dd), ip6(), ...v6.upper];
    if (l.carry === '6in4') {
      const t = tunnelEnds(legs, i);
      return [eth(0x0800), { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: flow.id + 0x100, flagsfrag: 0x4000, ttl: outer, proto: 41, src: t.src, dst: t.dst } }, ip6(), ...v6.upper];
    }
    const v4 = flow.v4 as Side;
    return [eth(0x0800), { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: flow.id, flagsfrag: 0x4000, ttl, proto: flow.proto, src: v4.src, dst: v4.dst } }, ...v4.upper];
  });
}

// IP paketinin bayt sayısı: çerçeveden Ethernet başlığı çıkar.
export const ipSize = (f: FrameSpec) => encodeFrame(f).bytes.length - 14;

// Sahnenin altındaki şeritte paketin katmanları ve baytları, Ethernet başlığı olmadan. DNS başlığı ve kayıtları tek
// parça; Packet Too Big mesajının taşıdığı veri, atılan paketin alıntısıdır.
export type PartKey = 'ipv4' | 'ipv6' | 'tcp' | 'udp' | 'dns' | 'icmpv6' | 'data' | 'quote';
export interface PacketPart {
  readonly key: PartKey;
  readonly bytes: number;
}
export function packetParts(f: FrameSpec): PacketPart[] {
  const { spans } = encodeFrame(f);
  const out: PacketPart[] = [];
  f.forEach((spec, i) => {
    if (i === 0) return;
    const s = spans.filter((x) => x.layer === i);
    const bytes = s.length === 0 ? 0 : Math.max(...s.map((x) => x.end)) - Math.min(...s.map((x) => x.start));
    const key: PartKey =
      spec.layer === 'tcp-mss' || spec.layer === 'tcp'
        ? 'tcp'
        : spec.layer === 'dns-rr' || spec.layer === 'dns'
          ? 'dns'
          : spec.layer === 'icmpv6-ptb'
            ? 'icmpv6'
            : spec.layer === DATA
              ? f[i - 1]?.layer === 'icmpv6-ptb'
                ? 'quote'
                : 'data'
              : (spec.layer as PartKey);
    const last = out.at(-1);
    if (last && last.key === key) out[out.length - 1] = { key, bytes: last.bytes + bytes };
    else out.push({ key, bytes });
  });
  return out;
}

// Şeritteki kutular: her katman adı ve bayt sayısıyla, soldan sağa 4 piksel arayla. Genişlik yazı tipi boyundan
// tahmin edilir; sahne ve yerleşim testi aynı hesabı kullanır.
export const STRIP_X = 12;
export interface StripBox {
  readonly key: PartKey;
  readonly text: string;
  readonly x: number;
  readonly w: number;
}
export function stripLayout(f: FrameSpec, names: { readonly data: string; readonly quote: string }, font: number): { readonly total: number; readonly boxes: StripBox[] } {
  const parts = packetParts(f);
  const name = (k: PartKey) => (k === 'data' ? names.data : k === 'quote' ? names.quote : k === 'icmpv6' ? 'ICMPv6' : k.toUpperCase().replace('V', 'v'));
  let x = STRIP_X;
  const boxes = parts.map((part) => {
    const text = `${name(part.key)} ${part.bytes}`;
    const w = text.length * font * 0.6 + 16;
    const box = { key: part.key, text, x, w };
    x += w + 4;
    return box;
  });
  return { total: parts.reduce((sum, p) => sum + p.bytes, 0), boxes };
}
// Şeridin başlığındaki düz yazının tahmini genişliği; harf başına yazı boyunun 0,55 katı.
export const headingWidth = (text: string, font: number) => text.length * font * 0.55;

const ISN = 1841920000;
const IRS = 3007500000;
const SYN = 0x002;
const ACK = 0x010;
const PSH = 0x008;
const mssOpt = (n: number) => 0x02040000 + n;
// IPv6 başlığı 40, IPv4 başlığı 20, TCP başlığı 20 bayt; MSS, 1500 baytlık bağlantıya sığan en büyük TCP verisidir.
const MSS6 = LINK_MTU - 60;
const MSS4 = LINK_MTU - 40;

const tcp = (sport: number, dport: number, seq: number, ack: number, flags: number, mss?: number): LayerSpec =>
  mss === undefined
    ? { layer: 'tcp', values: { sport, dport, seq, ack, flags, win: 502, urg: 0 } }
    : { layer: 'tcp-mss', values: { sport, dport, seq, ack, flags, win: 64800, urg: 0, opt: mssOpt(mss) } };

// Bağlantı paketleri. back: sunucudan istemciye. data verilirse ACK ile giden veri, bayt sayısıyla.
function tcpFlow(a: Attempt, back: boolean, flags: number, opts: { mss?: number; data?: number; id: number }): Flow {
  const upper = (sport: number) => {
    const ports: [number, number] = back ? [HTTPS, sport] : [sport, HTTPS];
    const seq = back ? IRS + (flags & SYN ? 0 : 1) : ISN + (flags & SYN ? 0 : 1);
    const ack = flags & ACK ? (back ? ISN + 1 : IRS + 1) : 0;
    const head = tcp(ports[0], ports[1], seq, ack, flags, opts.mss);
    return opts.data === undefined ? [head] : [head, { layer: DATA, values: { length: opts.data } }];
  };
  const side = (src: string, dst: string, sport: number): Side => (back ? { src: dst, dst: src, upper: upper(sport) } : { src, dst, upper: upper(sport) });
  if (a.family === 'v6') return { v6: side(CLIENT6, SERVER6, a.sport), proto: 6, id: opts.id };
  if (a.family === 'v4') return { v4: side(CLIENT4, SERVER4, a.sport), proto: 6, id: opts.id };
  return { v6: side(CLIENT6, SYNTH6, a.sport), v4: side(NAT64_IP, SERVER4, NAT64_PORT), proto: 6, id: opts.id };
}

// Bağlantının ters yönü: bağlantılar ters çevrilir, kaplar aynı kalır.
export const reverseLegs = (legs: readonly Leg[]): Leg[] => [...legs].reverse().map((l) => ({ ...l, from: l.to, to: l.from }));

const DNS_PORT = { AAAA: 53412, A: 53413 } as const;
const DNS_ID = { AAAA: 0x6a31, A: 0x6a32 } as const;
const DNS_LEGS: readonly Leg[] = [legOf('istemci', 'r1', 'v6'), legOf('r1', 'dns', 'v6')];

function dnsFlow(type: 'AAAA' | 'A', answer: string | null | undefined): Flow {
  const query = answer === undefined;
  const list = `q:${NAME}:${type}${answer ? `;a:${NAME}:${type}:300:${answer}` : ''}`;
  const upper: LayerSpec[] = [
    { layer: 'udp', values: { sport: query ? DNS_PORT[type] : 53, dport: query ? 53 : DNS_PORT[type] } },
    { layer: 'dns', values: { msg: query ? 'query' : 'response', id: DNS_ID[type], flags: query ? 0x0100 : 0x8180, qd: 1, an: answer ? 1 : 0, ns: 0, ar: 0 } },
    { layer: 'dns-rr', values: { list } },
  ];
  return { v6: query ? { src: CLIENT6, dst: DNS6, upper } : { src: DNS6, dst: CLIENT6, upper }, proto: 17, id: 0 };
}

// Packet Too Big: tünelin girişi, sığmayan paketin ilk baytlarını 1280 baytlık en küçük IPv6 MTU'suna sığacak kadar
// alıntılar ve istemciye geri gönderir, RFC 4443.
const PTB_QUOTE = 1280 - 40 - 8;
function ptbFlow(entry: NodeId, inLink: LinkId, dropped: FrameSpec): Flow {
  const ip = dropped.slice(1);
  const quoted = encodeFrame(ip).bytes.slice(0, PTB_QUOTE);
  const head = ip[0] as LayerSpec;
  return {
    v6: {
      src: addr6(inLink, entry),
      dst: CLIENT6,
      upper: [
        { layer: 'icmpv6-ptb', values: { type: 2, code: 0, mtu: TUNNEL_MTU } },
        { layer: DATA, values: { bytes: quoted.join(','), title: `Internet Protocol Version 6, Src: ${head.values.src}, Dst: ${head.values.dst}` } },
      ],
    },
    proto: 58,
    id: 0,
  };
}

export type HopKind = 'dns-q' | 'dns-a' | 'syn' | 'synack' | 'data' | 'ptb';
export interface HopLeg extends Leg {
  readonly frame: string;
  // IP paketinin bu bağlantıdaki bayt sayısı.
  readonly size: number;
}
// Bir dalgada yol alan paket. drop: son düğüm paketi iletemez ve atar; lost: paket son bağlantıda kaybolur.
export interface Hop {
  readonly kind: HopKind;
  readonly label: string;
  readonly legs: readonly HopLeg[];
  readonly end: 'arrive' | 'drop' | 'lost';
}
export type WaveKind = 'dns-q' | 'dns-a' | 'segment' | 'synack' | 'big' | 'ptb' | 'resend';
export interface Wave {
  readonly kind: WaveKind;
  readonly hops: readonly Hop[];
  // segment dalgalarında denemenin sırası; diğerlerinde bağlanılan deneme ya da -1.
  readonly attempt: number;
  readonly first: boolean;
  readonly last: boolean;
}

export interface GecisRun {
  readonly params: GecisParams;
  readonly attempts: readonly Attempt[];
  readonly connected: Attempt | null;
  readonly tunnel: Tunnel | null;
  readonly waves: readonly Wave[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  // Büyük paketi sığmadığı için atan tünel girişi ve paketin tünele girseydi alacağı çerçeve.
  readonly mtuDrop: NodeId | null;
  readonly oversize: string | null;
}

// Ardışık aynı kaplı bağlantılar bir parça olur; her parça bir dalga, parçanın sınırı kabın değiştiği düğümdür.
export function segmentsOf(legs: readonly Leg[]): Leg[][] {
  const out: Leg[][] = [];
  for (const l of legs) {
    const cur = out.at(-1);
    if (cur && cur.at(-1)?.carry === l.carry) cur.push(l);
    else out.push([l]);
  }
  return out;
}

export function build(p: GecisParams, prefix = 'g'): GecisRun {
  const frames: Record<string, FrameSpec> = {};
  let n = 0;
  const hopOf = (kind: HopKind, label: string, legs: readonly Leg[], fs: readonly FrameSpec[], end: Hop['end'] = 'arrive'): Hop => ({
    kind,
    label,
    end,
    legs: legs.map((l, i) => {
      const ref = `${prefix}${++n}`;
      const f = fs[i] as FrameSpec;
      frames[ref] = f;
      return { ...l, frame: ref, size: ipSize(f) };
    }),
  });
  const waves: Wave[] = [];
  const wave = (kind: WaveKind, hops: Hop[], attempt = -1, first = true, last = true) => waves.push({ kind, hops, attempt, first, last });

  // DNS: dual stack istemci iki kaydı da sorar; yalnız IPv6 istemci yalnız AAAA kaydını.
  const types: readonly ('AAAA' | 'A')[] = p.client === 'dual' ? ['AAAA', 'A'] : ['AAAA'];
  wave(
    'dns-q',
    types.map((t) => hopOf('dns-q', `${t}?`, DNS_LEGS, framesFor(DNS_LEGS, dnsFlow(t, undefined)))),
  );
  const aaaa = aaaaOf(p);
  const answers = types.map((t) => (t === 'A' ? SERVER4 : aaaa === 'real' ? SERVER6 : aaaa === 'synth' ? SYNTH6 : null));
  const back = reverseLegs(DNS_LEGS);
  wave(
    'dns-a',
    // Boş cevap NODATA: ad var ama istenen türde kaydı yok.
    types.map((t, i) => hopOf('dns-a', answers[i] ? t : 'NODATA', back, framesFor(back, dnsFlow(t, answers[i] ?? null)))),
  );

  // Bağlantı denemeleri: SYN her kap değişiminde bir dalga ilerler.
  const attempts = attemptsOf(p);
  attempts.forEach((a, k) => {
    const fs = framesFor(a.legs, tcpFlow(a, false, SYN, { mss: a.family === 'v4' ? MSS4 : MSS6, id: 0x51c0 + k }));
    const parts = segmentsOf(a.legs);
    let at = 0;
    parts.forEach((legs, i) => {
      const last = i === parts.length - 1;
      wave('segment', [hopOf('syn', 'SYN', legs, fs.slice(at, at + legs.length), last ? (a.outcome === 'ok' ? 'arrive' : a.outcome) : 'arrive')], k, i === 0, last);
      at += legs.length;
    });
  });

  const connected = attempts.find((a) => a.outcome === 'ok') ?? null;
  let mtuDrop: NodeId | null = null;
  let oversize: string | null = null;
  if (connected) {
    const k = attempts.indexOf(connected);
    const rev = reverseLegs(connected.legs);
    // Sunucu IPv4 tarafında olduğu için NAT64'te kendi MSS değerini IPv4'e göre söyler.
    wave('synack', [hopOf('synack', 'SYN,ACK', rev, framesFor(rev, tcpFlow(connected, true, SYN | ACK, { mss: connected.family === 'v6' ? MSS6 : MSS4, id: 0x7e20 })))], k);

    if (p.big) {
      const head = connected.family === 'v4' ? 40 : 60;
      const full = framesFor(connected.legs, tcpFlow(connected, false, ACK | PSH, { data: LINK_MTU - head, id: 0x51d0 }));
      // Bağlantısına sığmayan ilk bağlantı: tünelde dış başlıkla 1520 bayt.
      const over = connected.legs.findIndex((_, i) => ipSize(full[i] as FrameSpec) > LINK_MTU);
      if (over < 0) wave('big', [hopOf('data', `${LINK_MTU} B`, connected.legs, full)], k);
      else {
        const entry = (connected.legs[over] as Leg).from;
        mtuDrop = entry;
        oversize = `${prefix}buyuk`;
        frames[oversize] = full[over] as FrameSpec;
        const before = connected.legs.slice(0, over);
        wave('big', [hopOf('data', `${LINK_MTU} B`, before, full.slice(0, over), 'drop')], k);
        const toClient = reverseLegs(before);
        const inLink = (before.at(-1) as Leg).link;
        wave('ptb', [hopOf('ptb', 'PTB', toClient, framesFor(toClient, ptbFlow(entry, inLink, full[over - 1] as FrameSpec)))], k);
        const small = framesFor(connected.legs, tcpFlow(connected, false, ACK | PSH, { data: TUNNEL_MTU - head, id: 0x51d1 }));
        wave('resend', [hopOf('data', `${TUNNEL_MTU} B`, connected.legs, small)], k);
      }
    }
  }
  return { params: p, attempts, connected, tunnel: tunnelOf(p), waves, frames, mtuDrop, oversize };
}

// Sahnenin oynattığı paketler: dalga i saatte [i, i + 1] aralığında oynar.
export interface PlacedHop extends Hop {
  readonly index: number;
  readonly at: number;
  // Aynı dalgadaki sırası ve dalgadaki paket sayısı; yan yana çizilirler.
  readonly slot: number;
  readonly slots: number;
}
export interface GecisPlan {
  readonly run: GecisRun;
  readonly hops: readonly PlacedHop[];
}

export function plan(run: GecisRun): GecisPlan {
  const hops: PlacedHop[] = [];
  run.waves.forEach((w, at) => w.hops.forEach((h, slot) => hops.push({ ...h, index: hops.length, at, slot, slots: w.hops.length })));
  return { run, hops };
}

export function waveAt(now: number): { wave: number; progress: number } {
  if (now <= 0) return { wave: -1, progress: 0 };
  const wave = Math.ceil(now) - 1;
  return { wave, progress: now - wave };
}

// Paketin bulunduğu bağlantı ve bağlantıdaki yeri. Her bağlantıya eşit süre düşer; paket kutulara binmesin diye
// bağlantının iki ucundan uzak durur. Kaybolan paket son bağlantının ortasında kalır.
export function hopPosition(hop: Hop, progress: number): { readonly leg: number; readonly t: number } {
  const n = hop.legs.length;
  const span = hop.end === 'lost' ? n - 0.5 : n;
  const x = Math.min(1, Math.max(0, progress)) * span;
  const leg = Math.min(n - 1, Math.floor(x));
  return { leg, t: 0.1 + 0.8 * (x - leg) };
}

export const STEP_MS = 1600;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export const LESSON_STEPS = ['kurulum', 'dns-sorgu', 'dns-cevap', 'syn-cikar', 'tunel', 'tunel-cikis', 'syn-ack'] as const;

export function lesson() {
  const pl = plan(build(GECIS_LESSON, 'ders-'));
  if (pl.run.waves.length !== LESSON_STEPS.length - 1) throw new Error(`Dersin dalga sayısı adımlarla uyuşmuyor: ${pl.run.waves.length}`);
  return { plan: pl, timeline: clockTimeline(LESSON_STEPS) };
}

// Saatte bağlantının kurulup kurulmadığı: SYN,ACK dalgası bitince bağlı, son deneme düşünce bağlanamadı.
export function statusAt(run: GecisRun, now: number): 'waiting' | 'connected' | 'failed' {
  const { wave, progress } = waveAt(now);
  const done = (i: number) => i >= 0 && (wave > i || (wave === i && progress >= 1));
  if (done(run.waves.findIndex((w) => w.kind === 'synack'))) return 'connected';
  if (!run.connected && done(run.waves.length - 1)) return 'failed';
  return 'waiting';
}

// İstemcideki curl çıktısı; satırlar dalgalar ilerledikçe görünür.
export function curlLines(run: GecisRun, now: number): string[] {
  const { wave, progress } = waveAt(now);
  const started = (i: number) => wave >= i && i >= 0 && !(wave === i && progress <= 0);
  const done = (i: number) => i >= 0 && (wave > i || (wave === i && progress >= 1));
  const p = run.params;
  const lines: string[] = [];
  run.waves.forEach((w, i) => {
    if (w.kind === 'dns-q' && started(i)) lines.push(`$ curl -v https://${NAME}/`);
    if (w.kind === 'dns-a' && done(i)) {
      const aaaa = aaaaOf(p);
      lines.push(`* Host ${NAME}:${HTTPS} was resolved.`);
      lines.push(`* IPv6: ${aaaa === 'real' ? SERVER6 : aaaa === 'synth' ? SYNTH6 : '(none)'}`);
      lines.push(`* IPv4: ${p.client === 'dual' ? SERVER4 : '(none)'}`);
    }
    if (w.kind === 'segment' && w.first && started(i)) {
      const a = run.attempts[w.attempt] as Attempt;
      lines.push(a.family === 'v4' ? `*   Trying ${a.dst}:${HTTPS}...` : `*   Trying [${a.dst}]:${HTTPS}...`);
    }
    if (w.kind === 'synack' && done(i)) lines.push(`* Connected to ${NAME} (${run.connected?.dst}) port ${HTTPS}`);
    if (w.kind === 'segment' && !run.connected && i === run.waves.length - 1 && done(i)) lines.push(`* Failed to connect to ${NAME} port ${HTTPS} after 21004 ms: Couldn't connect to server`);
    if (w.kind === 'ptb' && done(i)) {
      const dst = run.connected?.dst ?? SERVER6;
      lines.push(`$ ip -6 route get ${dst}`);
      lines.push(`${dst} from :: via ${addr6('istemci-r1', 'r1')} dev eth0 src ${CLIENT6} metric 1024 expires 598sec mtu ${TUNNEL_MTU} pref medium`);
    }
  });
  return lines;
}

// Tünel ucundaki Linux router'ın tünel ayarı ve tünelden giden yolu.
export function tunnelLines(run: GecisRun, n: NodeId): string[] | null {
  const t = run.tunnel;
  if (!t || (n !== t.entry && n !== t.exit)) return null;
  const legs = walk6({ ...run.params, server: 'ok' }).legs.filter((l) => l.carry === '6in4');
  const first = legs[0] as Leg;
  const last = legs.at(-1) as Leg;
  const own = n === t.entry ? addr4(first.link, first.from) : addr4(last.link, last.to);
  const peer = n === t.entry ? addr4(last.link, last.to) : addr4(first.link, first.from);
  const prompt = `root@${n}:~#`;
  return [
    `${prompt} ip tunnel show sit1`,
    `sit1: ipv6/ip remote ${peer} local ${own} ttl 64`,
    `${prompt} ip -6 route show dev sit1`,
    `${n === t.entry ? SERVER_NET6 : CLIENT_NET6} metric 1024 mtu ${TUNNEL_MTU} pref medium`,
  ];
}

// Deneyin adım metinleri. Anahtarlar src/i18n/gecis-deney.ts'tedir; @ ile başlayan değerler cihaz adıdır.
const dev = (id: NodeId) => `@${id}`;
const list = (ids: readonly string[]) => ids.join('|');
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function startText(run: GecisRun): LabText {
  const p = run.params;
  const body: TextPart[] = [part(p.client === 'dual' ? 'basla-dual' : 'basla-v6', { name: NAME, r: dev('r1') })];
  for (const r of CORE) body.push(part(`ayar-${p.core[r]}`, { r: dev(r) }));
  if (!carries(p, 'r2-r3').v4 && !carries(p, 'r2-r3').v6) body.push(part('ayar-kopuk', { a: dev('r2'), b: dev('r3') }));
  if (run.tunnel) body.push(part('ayar-tunel', { a: dev(run.tunnel.entry), b: dev(run.tunnel.exit) }));
  body.push(part(`ayar-sunucu-${p.server}`));
  if (p.big) body.push(part('ayar-buyuk', { mtu: LINK_MTU }));
  return { title: part('b-basla'), body };
}

function dnsText(run: GecisRun, w: Wave): LabText {
  const p = run.params;
  if (w.kind === 'dns-q') return { title: part('b-dns-sorgu'), body: [part(p.client === 'dual' ? 'dns-sorgu-iki' : 'dns-sorgu-aaaa', { name: NAME })] };
  const aaaa = aaaaOf(p);
  const vars = { ip6: SERVER6, ip4: SERVER4, synth: SYNTH6, prefix: NAT64_PREFIX };
  const key = p.client === 'dual' ? (aaaa === 'real' ? 'dns-cevap-iki' : 'dns-cevap-a') : aaaa === 'real' ? 'dns-cevap-aaaa' : 'dns-cevap-dns64';
  return { title: part('b-dns-cevap'), body: [part(key, vars)] };
}

// Paketin son bağlantıdaki Hop Limit ya da TTL değeri.
function lastHops(run: GecisRun, hop: Hop): number {
  const f = run.frames[(hop.legs.at(-1) as HopLeg).frame] as FrameSpec;
  const ip = f.find((x) => x.layer === 'ipv6') ?? (f.find((x) => x.layer === 'ipv4') as LayerSpec);
  return Number(ip.values.hlim ?? ip.values.ttl);
}

function dropText(p: GecisParams, a: Attempt): TextPart {
  const n = a.stop as NodeId;
  const i = PATH.indexOf(n);
  const next = PATH[i + 1] as NodeId;
  if (a.family !== 'v6') return part('dur-v4', { n: dev(n), next: dev(next) });
  if (!speaks4(p, n)) return part('dur-v6-tek', { n: dev(n), next: dev(next) });
  const exit = PATH.find((x, j) => j > i && speaks6(p, x)) as NodeId;
  return part('dur-v6-tunel', { n: dev(n), exit: dev(exit) });
}

function segmentText(run: GecisRun, w: Wave): LabText {
  const p = run.params;
  const a = run.attempts[w.attempt] as Attempt;
  const hop = w.hops[0] as Hop;
  const legs = hop.legs;
  const from = (legs[0] as HopLeg).from;
  const to = (legs.at(-1) as HopLeg).to;
  const carry = (legs[0] as HopLeg).carry;
  const he = a.family === 'v4' && w.attempt > 0;
  const body: TextPart[] = [];
  if (w.first) {
    if (a.family === 'v6') body.push(part(p.client === 'dual' ? 'syn-v6-secim' : 'syn-v6', { dst: a.dst }));
    else if (a.family === 'nat64') body.push(part('syn-nat64', { dst: a.dst }));
    else body.push(part(he ? 'syn-he' : 'syn-v4', { dst: a.dst }));
  }
  if (carry === 'v6') body.push(part(a.tunnel && from === a.tunnel.exit ? 'parca-cikis-sonrasi' : 'parca-v6', { from: dev(from), to: dev(to) }));
  else if (carry === '6in4') {
    const first = legs[0] as HopLeg;
    const last = legs.at(-1) as HopLeg;
    body.push(part('tunel-giris', { a: dev(from), b: dev(to), a4: addr4(first.link, from), b4: addr4(last.link, to) }));
    const mids = legs.slice(1).map((l) => dev(l.from));
    if (mids.length > 0) body.push(part('tunel-ici', { mids: list(mids) }));
    body.push(part('tunel-cikis', { b: dev(to) }));
  } else {
    if (a.family === 'nat64') body.push(part('nat64-ceviri', { r: dev('r1'), ip4: SERVER4, pub: NAT64_IP, port: NAT64_PORT }));
    body.push(part('parca-v4', { from: dev(from), to: dev(to) }));
  }
  if (w.last) {
    if (hop.end === 'arrive') {
      body.push(part(`varir-${a.family}`, { h: lastHops(run, hop), r: dev('r1') }));
      if (a.tunnel) body.push(part('tek-atlama'));
    }
    else if (hop.end === 'drop') body.push(dropText(p, a));
    else body.push(part('kayip'));
    if (hop.end !== 'arrive' && w.attempt === run.attempts.length - 1) {
      if (p.client === 'v6' && p.server === 'broken') body.push(part('dns64-gercek'));
      body.push(part(p.client === 'dual' ? 'baglanamadi' : 'baglanamadi-v6'));
    }
  }
  // IPv4 denemesi ilk parçasında atılırsa başlık denemeyi değil sonucu söyler.
  const failed = w.last && hop.end !== 'arrive';
  const title = he && w.first && !failed
    ? part('b-he')
    : w.last
      ? hop.end === 'arrive'
        ? part('b-varir')
        : hop.end === 'drop'
          ? part('b-atildi', { n: dev(a.stop as NodeId) })
          : part('b-kayip')
      : carry === '6in4'
        ? part('b-tunel')
        : carry === 'v4'
          ? part(a.family === 'nat64' ? 'b-nat64' : 'b-v4')
          : part('b-v6');
  return { title, body };
}

function synackText(run: GecisRun): LabText {
  const a = run.connected as Attempt;
  const body: TextPart[] = [part('synack')];
  if (a.tunnel) body.push(part('synack-tunel', { a: dev(a.tunnel.exit), b: dev(a.tunnel.entry) }));
  else if (a.family === 'nat64') body.push(part('synack-nat64', { r: dev('r1'), pub: NAT64_IP, synth: SYNTH6 }));
  else body.push(part(a.family === 'v6' ? 'synack-v6' : 'synack-v4'));
  body.push(part(`bagli-${a.family}`));
  if (run.attempts.length > 1) body.push(part('he-sonuc'));
  return { title: part('b-synack'), body };
}

function bigText(run: GecisRun, w: Wave): LabText {
  const a = run.connected as Attempt;
  if (w.kind === 'ptb') {
    const entry = run.mtuDrop as NodeId;
    return { title: part('b-ptb'), body: [part('ptb', { a: dev(entry), mtu: TUNNEL_MTU })] };
  }
  if (w.kind === 'resend') return { title: part('b-yeniden'), body: [part('yeniden', { mtu: TUNNEL_MTU, n: TUNNEL_MTU + 20, link: LINK_MTU })] };
  const body: TextPart[] = [part('buyuk', { mtu: LINK_MTU })];
  if (run.mtuDrop) {
    body.push(part('buyuk-sigmaz', { a: dev(run.mtuDrop), n: LINK_MTU + 20, mtu: LINK_MTU }));
    return { title: part('b-buyuk-atildi', { n: dev(run.mtuDrop) }), body };
  }
  body.push(part(`buyuk-sigar-${a.family}`, { r: dev('r1'), n: LINK_MTU - 20 }));
  // Ağda tünel varsa IPv4 paketinin neden tünele girmediği söylenir.
  if (a.family === 'v4' && run.tunnel) body.push(part('buyuk-sigar-v4-tunel'));
  return { title: part('b-buyuk-varir'), body };
}

export interface GecisLab {
  readonly run: GecisRun;
  readonly plan: GecisPlan;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

export function experiment(p: GecisParams, prefix = 'deney-'): GecisLab {
  const run = build(p, prefix);
  const ids = [`${prefix}basla`, ...run.waves.map((_, i) => `${prefix}dalga-${i + 1}`)];
  const texts = [
    startText(run),
    ...run.waves.map((w) =>
      w.kind === 'dns-q' || w.kind === 'dns-a' ? dnsText(run, w) : w.kind === 'segment' ? segmentText(run, w) : w.kind === 'synack' ? synackText(run) : bigText(run, w),
    ),
  ];
  return { run, plan: plan(run), timeline: clockTimeline(ids), texts };
}

// Sahnenin yerleşimi: U biçiminde bir yol. Solda yukarıdan aşağı istemci, R1 ve R2; sağda aşağıdan yukarı R3, R4 ve
// sunucu. Tünel U'nun dibinden geçer. DNS sunucusu U'nun içinde, R1'in yanında. Altta paketin baytları gösterilir.
export type Point = readonly [number, number];
export interface GecisView {
  readonly width: number;
  readonly height: number;
  readonly node: Readonly<Record<NodeId, Point>>;
  readonly box: Point;
  readonly dnsBox: Point;
  readonly font: number;
  // Açıklamanın sol üst köşesi.
  readonly legend: Point;
  readonly stripTop: number;
}

export const GECIS_WIDE: GecisView = {
  width: 600,
  height: 412,
  node: { istemci: [110, 54], r1: [110, 164], r2: [110, 274], r3: [490, 274], r4: [490, 164], sunucu: [490, 54], dns: [300, 164] },
  box: [128, 52],
  dnsBox: [112, 52],
  font: 13,
  legend: [196, 20],
  stripTop: 330,
};

export const GECIS_NARROW: GecisView = {
  width: 400,
  height: 404,
  node: { istemci: [68, 50], r1: [68, 160], r2: [68, 270], r3: [332, 270], r4: [332, 160], sunucu: [332, 50], dns: [200, 160] },
  box: [112, 50],
  dnsBox: [88, 50],
  font: 12,
  legend: [134, 16],
  stripTop: 322,
};

export const boxOf = (v: GecisView, n: NodeId): Point => (n === 'dns' ? v.dnsBox : v.box);

// Kutunun kenarında, öbür kutuya bakan nokta.
function exitPoint(c: Point, size: Point, toward: Point): Point {
  const dx = toward[0] - c[0];
  const dy = toward[1] - c[1];
  const sx = dx === 0 ? Infinity : size[0] / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : size[1] / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return [c[0] + dx * s, c[1] + dy * s];
}

// Bağlantının iki ucu kutuların kenarında; ilk nokta from düğümündedir.
export function legPoints(from: NodeId, to: NodeId, v: GecisView): readonly [Point, Point] {
  return [exitPoint(v.node[from], boxOf(v, from), v.node[to]), exitPoint(v.node[to], boxOf(v, to), v.node[from])];
}
export const linkPoints = (l: LinkId, v: GecisView) => legPoints(...linkEnds(l), v);

export const PACKET_H = 20;
export const packetWidth = (label: string, font: number) => label.length * (font - 2) * 0.62 + 16;

// Paketin sahnedeki yeri. Aynı dalgadaki paketler yan yana durur: yatay bağlantıda üst üste, dikeyde yan yana.
export function hopPoint(hop: PlacedHop, progress: number, v: GecisView, widest: number): Point {
  const { leg, t } = hopPosition(hop, progress);
  const l = hop.legs[leg] as HopLeg;
  const [a, b] = legPoints(l.from, l.to, v);
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  const off = hop.slot - (hop.slots - 1) / 2;
  return Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [x, y + off * (PACKET_H + 6)] : [x + off * (widest + 8), y];
}
