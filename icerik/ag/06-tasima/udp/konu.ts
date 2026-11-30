import { SIGNAL } from '@root101/cizim';
import type { FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// DHCP konusundaki ev ağı: router aynı zamanda DNS sunucusu. Bilgisayar ona UDP ile ad soruyor.
// Cevaptaki adres örnek amaçlı bir belgeleme adresidir, RFC 5737.
const CLIENT_IP = '192.168.1.10';
const DNS_IP = '192.168.1.1';
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_ROUTER = 'c8:d3:ff:41:7a:02';
const ANSWER = '203.0.113.10';

interface Datagram {
  readonly fromClient: boolean;
  readonly port: number;
  readonly ipId: number;
  readonly dnsId: number;
  readonly name: string;
}

function frame(d: Datagram): FrameSpec {
  const c = d.fromClient;
  return [
    { layer: 'eth', values: { dst: c ? MAC_ROUTER : MAC_CLIENT, src: c ? MAC_CLIENT : MAC_ROUTER, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: d.ipId, flagsfrag: 0x4000, ttl: 64, proto: 17, src: c ? CLIENT_IP : DNS_IP, dst: c ? DNS_IP : CLIENT_IP } },
    { layer: 'udp', values: { sport: c ? d.port : 53, dport: c ? 53 : d.port } },
    { layer: 'dns', values: { msg: c ? 'query' : 'response', id: d.dnsId, flags: c ? 0x0100 : 0x8180, qd: 1, an: c ? 0 : 1, ns: 0, ar: 0 } },
    { layer: 'dns-rr', values: { list: c ? `q:${d.name}:A` : `q:${d.name}:A;a:${d.name}:A:300:${ANSWER}` } },
  ];
}

const C = 'istemci';
const S = 'sunucu';
// lab: deneydeki kimlik; q1.2 ikinci alan adının ikinci sorgusu, r1.2 onun cevabı.
const message = (from: string, start: number, label: string, ref: string, lab: string, lost = 0) => ({
  kind: 'message',
  from,
  to: from === C ? S : C,
  start,
  end: start + 1,
  t: 0,
  label,
  frame: ref,
  color: from === C ? SIGNAL.request : SIGNAL.reply,
  lost,
  lab,
});

const DIG1 = '$ dig +short +noedns example.com';
const DIG2 = '$ dig +short +noedns www.example.com';
const TIMEOUT = `;; communications error to ${DNS_IP}#53: timed out`;
const dig = (lines: string[], highlight: number) => ({ text: lines.join('\n'), highlight });

const DUMP = '$ sudo tcpdump -n udp port 53';
const D = [
  `12:00:01.100212 IP ${CLIENT_IP}.53211 > ${DNS_IP}.53: 36666+ A? example.com. (29)`,
  `12:00:01.101870 IP ${DNS_IP}.53 > ${CLIENT_IP}.53211: 36666 1/0/0 A ${ANSWER} (45)`,
  `12:00:04.230551 IP ${CLIENT_IP}.40117 > ${DNS_IP}.53: 11358+ A? www.example.com. (33)`,
  `12:00:09.236120 IP ${CLIENT_IP}.58302 > ${DNS_IP}.53: 29108+ A? www.example.com. (33)`,
  `12:00:09.237702 IP ${DNS_IP}.53 > ${CLIENT_IP}.58302: 29108 1/0/0 A ${ANSWER} (49)`,
];
const dump = (n: number) => ({ text: [DUMP, ...D.slice(0, n)].join('\n'), highlight: n });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'udp',
  textPath: 'ag/06-tasima/udp',
  requires: ['port-cogullama', 'kapsulleme'],
  related: ['tcp-baglanti', 'dhcp', 'dns'],
  details: {
    istemci: { ip: CLIENT_IP, mac: MAC_CLIENT },
    sunucu: { ip: DNS_IP, mac: MAC_ROUTER },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: CLIENT_IP },
      { id: S, device: 'router', address: `${DNS_IP}:53` },
    ],
    end: 9,
  },
  lab: {
    kind: 'datagram',
    client: C,
    server: S,
    addresses: { clientIp: CLIENT_IP, serverIp: DNS_IP, macClient: MAC_CLIENT, macServer: MAC_ROUTER, answer: ANSWER },
    names: ['example.com', 'www.example.com', 'mail.example.com'],
    lesson: { port: 'open', queries: 2, lost: ['q1.1'] },
  },
  frames: {
    sorgu: frame({ fromClient: true, port: 53211, ipId: 0x2b11, dnsId: 0x8f3a, name: 'example.com' }),
    cevap: frame({ fromClient: false, port: 53211, ipId: 0x6e02, dnsId: 0x8f3a, name: 'example.com' }),
    kayip: frame({ fromClient: true, port: 40117, ipId: 0x2b12, dnsId: 0x2c5e, name: 'www.example.com' }),
    yeniden: frame({ fromClient: true, port: 58302, ipId: 0x2b13, dnsId: 0x71b4, name: 'www.example.com' }),
    'cevap-2': frame({ fromClient: false, port: 58302, ipId: 0x6e03, dnsId: 0x71b4, name: 'www.example.com' }),
  },
  timeline: {
    initial: {
      'ok-sorgu': message(C, 1, 'A? example.com', 'sorgu', 'q0.1'),
      'ok-cevap': message(S, 2, `A ${ANSWER}`, 'cevap', 'r0.1'),
      'ok-kayip': message(C, 4, 'A? www.example.com', 'kayip', 'q1.1', 1),
      'ok-yeniden': message(C, 6.4, 'A? www.example.com', 'yeniden', 'q1.2'),
      'ok-cevap-2': message(S, 7.4, `A ${ANSWER}`, 'cevap-2', 'r1.2'),
      bekleme: { kind: 'wait', lane: C, start: 4, end: 6.4, t: 0, label: '5 s' },
      'terminal-dig': { kind: 'terminal', title: 'dig', ...dig([DIG1], -1) },
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 },
    },
    steps: [
      { id: 'baslangic', patch: { 'terminal-dig': { highlight: 0 } } },
      { id: 'sorgu', duration: 1200, patch: { 'ok-sorgu': { t: 1 }, cerceve: { kind: 'frame', ref: 'sorgu' }, 'terminal-dump': dump(1) } },
      {
        id: 'cevap',
        duration: 1200,
        patch: { 'ok-cevap': { t: 1 }, cerceve: { ref: 'cevap' }, 'terminal-dump': dump(2), 'terminal-dig': dig([DIG1, ANSWER], 1) },
      },
      {
        id: 'kayip',
        duration: 1200,
        patch: { 'ok-kayip': { t: 1 }, cerceve: { ref: 'kayip' }, 'terminal-dump': dump(3), 'terminal-dig': dig([DIG1, ANSWER, DIG2], 2) },
      },
      {
        id: 'zaman-asimi',
        duration: 1600,
        patch: { bekleme: { t: 1 }, cerceve: null, 'terminal-dump': { highlight: -1 }, 'terminal-dig': dig([DIG1, ANSWER, DIG2, TIMEOUT], 3) },
      },
      { id: 'yeniden', duration: 1200, patch: { 'ok-yeniden': { t: 1 }, cerceve: { kind: 'frame', ref: 'yeniden' }, 'terminal-dump': dump(4) } },
      {
        id: 'cevap-2',
        duration: 1200,
        patch: { 'ok-cevap-2': { t: 1 }, cerceve: { ref: 'cevap-2' }, 'terminal-dump': dump(5), 'terminal-dig': dig([DIG1, ANSWER, DIG2, TIMEOUT, ANSWER], 4) },
      },
    ],
  },
});
