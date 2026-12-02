import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec, type LayerSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// traceroute, UDP paketlerini TTL 1, 2, 3 diye artırarak gönderir. TTL'i sıfırlanan paketin router'ı ICMP Time Exceeded
// ile cevap verir, böylece yol üzerindeki her router kendini gösterir. Hedefe varan paket kimsenin dinlemediği bir porta
// gittiği için hedef ICMP Port Unreachable döner ve traceroute durur. Burada hedef iki atlama uzakta.
// Adresler belgeleme bloklarındandır, RFC 5737.
const HOST = '198.51.100.10';
const ROUTER = '198.51.100.1';
const SERVER = '203.0.113.80';
const MAC_HOST = 'a4:83:e7:2c:10:5b';
const MAC_LAN = 'c8:d3:ff:41:7a:02';
const MAC_WAN = 'c8:d3:ff:41:7a:03';
const MAC_SERVER = '00:1b:54:9c:20:e1';
const SPORT = 44012;
// Linux traceroute'un ilk hedef portu; her denemede bir artar.
const PORT1 = 33434;
const PORT2 = 33435;
const PROBE_BYTES = 32;

const eth = (dst: string, src: string): LayerSpec => ({ layer: 'eth', values: { dst, src, type: 0x0800 } });
const ip = (id: number, ttl: number, proto: number, src: string, dst: string): LayerSpec => ({
  layer: 'ipv4',
  values: { verihl: 0x45, tos: 0, id, flagsfrag: 0, ttl, proto, src, dst },
});
// Deneme paketi: IP, UDP ve 32 baytlık boş veri.
const probe = (id: number, ttl: number, dport: number): LayerSpec[] => [
  ip(id, ttl, 17, HOST, SERVER),
  { layer: 'udp', values: { sport: SPORT, dport } },
  { layer: DATA, values: { length: PROBE_BYTES } },
];
// ICMP hata mesajı, sorun çıkaran paketi olduğu gibi içinde taşır.
const icmpError = (link: LayerSpec, id: number, ttl: number, src: string, type: number, code: number, quoted: LayerSpec[]): FrameSpec => [
  link,
  ip(id, ttl, 1, src, HOST),
  { layer: 'icmp', values: { type, code, rest: 0 } },
  ...quoted,
];

const C = 'bilgisayar';
const R = 'router';
const S = 'sunucu';
// lab: deneydeki kimlik; p2.1 TTL=2 yoklaması, r2.1 onun cevabı. Router'ın ilettiği ikinci ayaklar sabit.
const message = (from: string, to: string, start: number, label: string, frame: string, t0 = 0, lab?: string) => ({
  kind: 'message',
  from,
  to,
  start,
  end: start + 1,
  t: t0,
  label,
  frame,
  color: from === C || (from === R && to === S) ? SIGNAL.request : SIGNAL.reply,
  lost: 0,
  ...(lab ? { lab } : {}),
});

const CMD = `$ traceroute -n -q 1 ${SERVER}`;
const HEAD = `traceroute to ${SERVER} (${SERVER}), 30 hops max, 60 byte packets`;
const HOP1 = ` 1  ${ROUTER}  0.612 ms`;
const HOP2 = ` 2  ${SERVER}  1.904 ms`;
const trace = (lines: string[], highlight: number) => ({ text: [CMD, HEAD, ...lines].join('\n'), highlight });

const DUMP = '$ sudo tcpdump -n -v icmp or udp portrange 33434-33534';
const D = [
  `IP (ttl 1, proto UDP, length 60) ${HOST}.${SPORT} > ${SERVER}.${PORT1}: UDP, length 32`,
  `IP (ttl 64, proto ICMP, length 88) ${ROUTER} > ${HOST}: ICMP time exceeded in-transit, length 68`,
  `IP (ttl 2, proto UDP, length 60) ${HOST}.${SPORT} > ${SERVER}.${PORT2}: UDP, length 32`,
  `IP (ttl 63, proto ICMP, length 88) ${SERVER} > ${HOST}: ICMP ${SERVER} udp port ${PORT2} unreachable, length 68`,
];
const dump = (n: number) => ({ text: [DUMP, ...D.slice(0, n)].join('\n'), highlight: n });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'icmp-traceroute',
  textPath: 'ag/05-ag/icmp-traceroute',
  requires: ['ip-baslik', 'udp'],
  related: ['yonlendirme-tablosu', 'ip-baslik', 'ipv6-baslik'],
  details: {
    bilgisayar: { ip: HOST, mac: MAC_HOST },
    router: { ip: ROUTER, mac: MAC_LAN },
    sunucu: { ip: SERVER, mac: MAC_SERVER },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: HOST },
      { id: R, device: 'router', address: ROUTER },
      { id: S, device: 'server', address: SERVER },
    ],
    end: 8.5,
  },
  lab: {
    kind: 'trace',
    host: C,
    router: R,
    server: S,
    addresses: { host: HOST, router: ROUTER, server: SERVER, sport: SPORT, macHost: MAC_HOST, macLan: MAC_LAN, macWan: MAC_WAN, macServer: MAC_SERVER },
    lesson: { router: 'cevap', sunucu: 'port', lost: [] },
  },
  frames: {
    'ttl-1': [eth(MAC_LAN, MAC_HOST), ...probe(0x7a01, 1, PORT1)],
    'zaman-asimi': icmpError(eth(MAC_HOST, MAC_LAN), 0x1c40, 64, ROUTER, 11, 0, probe(0x7a01, 1, PORT1)),
    'ttl-2': [eth(MAC_LAN, MAC_HOST), ...probe(0x7a02, 2, PORT2)],
    'ttl-2-dis': [eth(MAC_SERVER, MAC_WAN), ...probe(0x7a02, 1, PORT2)],
    'port-dis': icmpError(eth(MAC_WAN, MAC_SERVER), 0x5e21, 64, SERVER, 3, 3, probe(0x7a02, 1, PORT2)),
    'port-ic': icmpError(eth(MAC_HOST, MAC_LAN), 0x5e21, 63, SERVER, 3, 3, probe(0x7a02, 1, PORT2)),
  },
  timeline: {
    initial: {
      'ok-ttl-1': message(C, R, 1, 'UDP TTL=1', 'ttl-1', 0, 'p1.1'),
      'ok-zaman-asimi': message(R, C, 2, 'Time Exceeded', 'zaman-asimi', 0, 'r1.1'),
      'ok-ttl-2': message(C, R, 3.5, 'UDP TTL=2', 'ttl-2', 0, 'p2.1'),
      'ok-ttl-2-dis': message(R, S, 4.5, 'UDP TTL=1', 'ttl-2-dis', -1),
      'ok-port-dis': message(S, R, 6, 'Unreachable', 'port-dis', 0, 'r2.1'),
      'ok-port-ic': message(R, C, 7, 'Unreachable', 'port-ic', -1),
      'durum-dusur': { kind: 'state', lane: R, at: 2, text: 'TTL 0', opacity: 0 },
      'terminal-traceroute': { kind: 'terminal', title: 'traceroute', ...trace([], 0) },
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 },
    },
    steps: [
      { id: 'baslangic', patch: {} },
      { id: 'ttl-bir', duration: 1200, patch: { 'ok-ttl-1': { t: 1 }, cerceve: { kind: 'frame', ref: 'ttl-1' }, 'terminal-dump': dump(1), 'terminal-traceroute': { highlight: -1 } } },
      {
        id: 'zaman-asimi',
        duration: 1200,
        patch: {
          'durum-dusur': { opacity: 1 },
          'ok-zaman-asimi': { t: 1 },
          cerceve: { ref: 'zaman-asimi' },
          'terminal-dump': dump(2),
          'terminal-traceroute': trace([HOP1], 2),
        },
      },
      {
        id: 'ttl-iki',
        duration: 1800,
        patch: { 'ok-ttl-2': { t: 2 }, 'ok-ttl-2-dis': { t: 1 }, cerceve: { ref: 'ttl-2-dis' }, 'terminal-dump': dump(3), 'terminal-traceroute': { highlight: -1 } },
      },
      {
        id: 'port',
        duration: 1800,
        patch: {
          'ok-port-dis': { t: 2 },
          'ok-port-ic': { t: 1 },
          cerceve: { ref: 'port-ic' },
          'terminal-dump': dump(4),
          'terminal-traceroute': trace([HOP1, HOP2], 3),
        },
      },
      { id: 'ozet', patch: { cerceve: null, 'terminal-dump': { highlight: -1 }, 'terminal-traceroute': { highlight: 3 } } },
    ],
  },
});
