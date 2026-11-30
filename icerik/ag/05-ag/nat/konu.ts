import { SIGNAL } from '@root101/cizim';
import type { FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// Ev ağındaki bilgisayar özel bir adresle internetteki web sunucusuna bağlanır. Router'ın NAT'ı giden paketin
// kaynak adresini ve portunu kendi genel adresine ve boş bir porta çevirir, eşleşmeyi tablosuna yazar,
// cevapta tersini yapar. Dışarıdan istenmeden gelen paketin tabloda eşi olmadığı için atılır.
// Genel adresler belgeleme bloklarındandır, RFC 5737.
const CLIENT_IP = '192.168.1.10';
const PUBLIC_IP = '198.51.100.7';
const SERVER_IP = '203.0.113.80';
const OTHER_IP = '203.0.113.99';
const CLIENT_PORT = 51514;
const NAT_PORT = 40001;
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_LAN = 'c8:d3:ff:41:7a:02';
const MAC_WAN = 'c8:d3:ff:41:7a:03';
// Operatör tarafındaki bir sonraki router; WAN tarafındaki çerçevelerin öbür ucu.
const MAC_ISP = '00:1b:54:9c:20:e1';

const X = 3912500000;
const Y = 1062400000;
const MSS_1460 = 0x020405b4;
const SYN = 0x002;
const ACK = 0x010;

interface Hop {
  readonly lan: boolean;
  readonly out: boolean;
  readonly id: number;
  readonly ttl: number;
  readonly flags: number;
  readonly seq: number;
  readonly ack: number;
  readonly src: string;
  readonly sport: number;
  readonly dst: string;
  readonly dport: number;
}

// Çerçeve, okun geçtiği kablodaki haliyle: ev ağında bilgisayar ile router, dışarıda router ile operatör arasında.
function frame(h: Hop): FrameSpec {
  const [dstMac, srcMac] = h.lan ? (h.out ? [MAC_LAN, MAC_CLIENT] : [MAC_CLIENT, MAC_LAN]) : h.out ? [MAC_ISP, MAC_WAN] : [MAC_WAN, MAC_ISP];
  return [
    { layer: 'eth', values: { dst: dstMac, src: srcMac, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: h.id, flagsfrag: 0x4000, ttl: h.ttl, proto: 6, src: h.src, dst: h.dst } },
    {
      layer: 'tcp-mss',
      values: { sport: h.sport, dport: h.dport, seq: h.seq, ack: h.ack, flags: h.flags, win: h.out ? 64240 : 65160, urg: 0, opt: MSS_1460 },
    },
  ];
}

const C = 'istemci';
const R = 'router';
const S = 'sunucu';
// lab: deneydeki kimlik; syn-dis.1 çevrilmiş ilk SYN. Router'ın attığı istenmeyen bağlantının kimliği yok.
const message = (from: string, to: string, start: number, label: string, ref: string, lost = 0, lab?: string) => ({
  kind: 'message',
  from,
  to,
  start,
  end: start + 1,
  t: 0,
  label,
  frame: ref,
  color: from === C || (from === R && to === S) ? SIGNAL.request : SIGNAL.reply,
  lost,
  ...(lab ? { lab } : {}),
});

const RULE = '$ sudo iptables -t nat -A POSTROUTING -o wan0 -j MASQUERADE';
const LIST = '$ sudo conntrack -L -p tcp';
const ENTRY = (state: string, timeout: number, replied: boolean) =>
  `tcp 6 ${timeout} ${state} src=${CLIENT_IP} dst=${SERVER_IP} sport=${CLIENT_PORT} dport=80${replied ? '' : ' [UNREPLIED]'} src=${SERVER_IP} dst=${PUBLIC_IP} sport=80 dport=${NAT_PORT} mark=0 use=1`;
const table = (lines: string[], highlight: number) => ({ text: [RULE, LIST, ...lines].join('\n'), highlight });

const DUMP = '$ sudo tcpdump -n -i wan0 tcp';
const D = [
  `12:00:01.100212 IP ${PUBLIC_IP}.${NAT_PORT} > ${SERVER_IP}.80: Flags [S], seq ${X}, win 64240, length 0`,
  `12:00:01.112870 IP ${SERVER_IP}.80 > ${PUBLIC_IP}.${NAT_PORT}: Flags [S.], seq ${Y}, ack ${X + 1}, win 65160, length 0`,
  `12:00:03.408551 IP ${OTHER_IP}.51000 > ${PUBLIC_IP}.22: Flags [S], seq 77210000, win 64240, length 0`,
];
const dump = (n: number) => ({ text: [DUMP, ...D.slice(0, n)].join('\n'), highlight: n });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'nat',
  textPath: 'ag/05-ag/nat',
  requires: ['ipv4-adres', 'tcp-baglanti'],
  related: ['dhcp', 'ipv4-adres', 'ipv6-gecis'],
  details: {
    istemci: { ip: CLIENT_IP, mac: MAC_CLIENT },
    router: { ip: PUBLIC_IP, mac: MAC_WAN },
    sunucu: { ip: SERVER_IP, mac: MAC_ISP },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: `${CLIENT_IP}:${CLIENT_PORT}` },
      { id: R, device: 'router', address: PUBLIC_IP },
      { id: S, device: 'server', address: `${SERVER_IP}:80` },
    ],
    end: 8,
  },
  lab: {
    kind: 'nat',
    client: C,
    router: R,
    server: S,
    addresses: {
      clientIp: CLIENT_IP,
      publicIp: PUBLIC_IP,
      serverIp: SERVER_IP,
      otherIp: OTHER_IP,
      clientPort: CLIENT_PORT,
      natPort: NAT_PORT,
      macClient: MAC_CLIENT,
      macLan: MAC_LAN,
      macWan: MAC_WAN,
      macIsp: MAC_ISP,
      isn: X,
      irs: Y,
    },
    lesson: { gelen: 'var', yonlendirme: 'yok', lost: [] },
  },
  frames: {
    'syn-ic': frame({ lan: true, out: true, id: 0x5a01, ttl: 64, flags: SYN, seq: X, ack: 0, src: CLIENT_IP, sport: CLIENT_PORT, dst: SERVER_IP, dport: 80 }),
    'syn-dis': frame({ lan: false, out: true, id: 0x5a01, ttl: 63, flags: SYN, seq: X, ack: 0, src: PUBLIC_IP, sport: NAT_PORT, dst: SERVER_IP, dport: 80 }),
    'synack-dis': frame({ lan: false, out: false, id: 0x0000, ttl: 55, flags: SYN | ACK, seq: Y, ack: X + 1, src: SERVER_IP, sport: 80, dst: PUBLIC_IP, dport: NAT_PORT }),
    'synack-ic': frame({ lan: true, out: false, id: 0x0000, ttl: 54, flags: SYN | ACK, seq: Y, ack: X + 1, src: SERVER_IP, sport: 80, dst: CLIENT_IP, dport: CLIENT_PORT }),
    istenmeyen: frame({ lan: false, out: false, id: 0x3c10, ttl: 50, flags: SYN, seq: 77210000, ack: 0, src: OTHER_IP, sport: 51000, dst: PUBLIC_IP, dport: 22 }),
  },
  timeline: {
    initial: {
      'ok-syn-ic': message(C, R, 1, `SYN :${CLIENT_PORT}`, 'syn-ic', 0, 'syn-ic.1'),
      'ok-syn-dis': message(R, S, 2, `SYN :${NAT_PORT}`, 'syn-dis', 0, 'syn-dis.1'),
      'ok-synack-dis': message(S, R, 3, `SYN,ACK :${NAT_PORT}`, 'synack-dis', 0, 'synack-dis.1'),
      'ok-synack-ic': message(R, C, 4, `SYN,ACK :${CLIENT_PORT}`, 'synack-ic', 0, 'synack-ic.1'),
      'ok-istenmeyen': message(S, R, 6, 'SYN :22', 'istenmeyen', 1),
      'terminal-conntrack': { kind: 'terminal', title: 'conntrack', ...table([], 0) },
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 },
    },
    steps: [
      { id: 'baslangic', patch: {} },
      { id: 'syn-ic', duration: 1200, patch: { 'ok-syn-ic': { t: 1 }, cerceve: { kind: 'frame', ref: 'syn-ic' }, 'terminal-conntrack': { highlight: -1 } } },
      {
        id: 'ceviri',
        duration: 1200,
        patch: { 'ok-syn-dis': { t: 1 }, cerceve: { ref: 'syn-dis' }, 'terminal-conntrack': table([ENTRY('SYN_SENT', 120, false)], 2), 'terminal-dump': dump(1) },
      },
      { id: 'cevap-dis', duration: 1200, patch: { 'ok-synack-dis': { t: 1 }, cerceve: { ref: 'synack-dis' }, 'terminal-dump': dump(2) } },
      {
        id: 'geri-ceviri',
        duration: 1200,
        patch: { 'ok-synack-ic': { t: 1 }, cerceve: { ref: 'synack-ic' }, 'terminal-conntrack': table([ENTRY('SYN_RECV', 60, true)], 2), 'terminal-dump': { highlight: -1 } },
      },
      {
        id: 'istenmeyen',
        duration: 1400,
        patch: { 'ok-istenmeyen': { t: 1 }, cerceve: { ref: 'istenmeyen' }, 'terminal-dump': dump(3), 'terminal-conntrack': { highlight: -1 } },
      },
    ],
  },
});
