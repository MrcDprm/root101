import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// TCP bağlantısı kurulmuş, istemci sunucuya 100 baytlık segmentlerle veri yüklüyor.
// Şemada ve tcpdump'ta sıra numaraları görelidir, 1'den başlar; Wireshark'ta gerçek değerler görünür.
const CLIENT_IP = '192.168.1.10';
const SERVER_IP = '203.0.113.80';
const PORT = 51514;
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_GATEWAY = 'c8:d3:ff:41:7a:02';
const X = 3912500000;
const Y = 1062400000;
const SIZE = 100;

const PSH_ACK = 0x018;
const ACK = 0x010;

// rel: göreli sıra ya da onay numarası; gerçek değer ilk sıra numarasının üstüne eklenir.
function segment(out: boolean, id: number, rel: number): FrameSpec {
  return [
    { layer: 'eth', values: { dst: out ? MAC_GATEWAY : MAC_CLIENT, src: out ? MAC_CLIENT : MAC_GATEWAY, type: 0x0800 } },
    {
      layer: 'ipv4',
      values: { verihl: 0x45, tos: 0, id, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? CLIENT_IP : SERVER_IP, dst: out ? SERVER_IP : CLIENT_IP },
    },
    {
      layer: 'tcp',
      values: {
        sport: out ? PORT : 80,
        dport: out ? 80 : PORT,
        seq: out ? X + rel : Y + 1,
        ack: out ? Y + 1 : X + rel,
        flags: out ? PSH_ACK : ACK,
        win: out ? 64240 : 65160,
        urg: 0,
      },
    },
    ...(out ? [{ layer: DATA, values: { length: SIZE } }] : []),
  ];
}

const C = 'gonderen';
const S = 'alici';
// lab: deneydeki kimlik; d1.1 ikinci segmentin ilk gönderimi, a1.1 onun ilk varışıyla gönderilen onay.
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

const DUMP = '$ sudo tcpdump -n tcp port 80';
const data = (time: string, from: number) =>
  `12:00:03.${time} IP ${CLIENT_IP}.${PORT} > ${SERVER_IP}.80: Flags [P.], seq ${from}:${from + SIZE}, ack 1, win 64240, length ${SIZE}`;
const ack = (time: string, n: number) => `12:00:03.${time} IP ${SERVER_IP}.80 > ${CLIENT_IP}.${PORT}: Flags [.], ack ${n}, win 65160, length 0`;
// Gönderende yakalanır: kaybolan veri segmenti çıkarken görünür, kaybolan ACK hiç görünmez.
const LINES = [
  data('000100', 1),
  ack('021300', 101),
  data('021400', 101),
  data('221400', 101),
  ack('242600', 201),
  data('242700', 201),
  data('442700', 201),
  ack('463900', 301),
];
const dump = (n: number) => ({ text: [DUMP, ...LINES.slice(0, n)].join('\n'), highlight: n });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'guvenilir-iletim',
  textPath: 'ag/06-tasima/guvenilir-iletim',
  requires: ['tcp-baglanti', 'udp'],
  related: ['tcp-baglanti', 'akis-kontrolu', 'tikaniklik-kontrolu'],
  details: {
    gonderen: { ip: CLIENT_IP, mac: MAC_CLIENT },
    alici: { ip: SERVER_IP },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: `${CLIENT_IP}:${PORT}` },
      { id: S, device: 'server', address: `${SERVER_IP}:80` },
    ],
    end: 13.6,
  },
  lab: {
    kind: 'reliable',
    sender: C,
    receiver: S,
    modes: ['tcp'],
    windows: [1, 2, 3, 4],
    counts: [3, 4, 5, 6],
    lesson: { mode: 'tcp', window: 1, count: 3, lost: ['d1.1', 'a2.1'] },
    size: SIZE,
    tcp: { clientIp: CLIENT_IP, serverIp: SERVER_IP, port: PORT, macClient: MAC_CLIENT, macGateway: MAC_GATEWAY, isn: X, irs: Y },
  },
  frames: {
    d1: segment(true, 0x1c50, 1),
    a1: segment(false, 0x9a40, 101),
    d2: segment(true, 0x1c51, 101),
    d2r: segment(true, 0x1c52, 101),
    a2: segment(false, 0x9a41, 201),
    d3: segment(true, 0x1c53, 201),
    a3: segment(false, 0x9a42, 301),
    d3r: segment(true, 0x1c54, 201),
    a3r: segment(false, 0x9a43, 301),
  },
  timeline: {
    initial: {
      'ok-d1': message(C, 1, 'seq=1, 100 B', 'd1', 'd0.1'),
      'ok-a1': message(S, 2, 'ack=101', 'a1', 'a0.1'),
      'ok-d2': message(C, 3.4, 'seq=101, 100 B', 'd2', 'd1.1', 1),
      'ok-d2r': message(C, 5.8, 'seq=101, 100 B', 'd2r', 'd1.2'),
      'ok-a2': message(S, 6.8, 'ack=201', 'a2', 'a1.1'),
      'ok-d3': message(C, 8.2, 'seq=201, 100 B', 'd3', 'd2.1'),
      'ok-a3': message(S, 9.6, 'ack=301', 'a3', 'a2.1', 1),
      'ok-d3r': message(C, 11, 'seq=201, 100 B', 'd3r', 'd2.2'),
      'ok-a3r': message(S, 12, 'ack=301', 'a3r', 'a2.2'),
      rto: { kind: 'wait', lane: C, start: 3.4, end: 5.8, t: 0, label: 'RTO' },
      'rto-2': { kind: 'wait', lane: C, start: 8.2, end: 11, t: 0, label: 'RTO' },
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 },
    },
    steps: [
      { id: 'gonder', duration: 1200, patch: { 'ok-d1': { t: 1 }, cerceve: { kind: 'frame', ref: 'd1' }, 'terminal-dump': dump(1) } },
      { id: 'onay', duration: 1200, patch: { 'ok-a1': { t: 1 }, cerceve: { ref: 'a1' }, 'terminal-dump': dump(2) } },
      { id: 'kayip', duration: 1200, patch: { 'ok-d2': { t: 1 }, cerceve: { ref: 'd2' }, 'terminal-dump': dump(3) } },
      { id: 'rto', duration: 1800, patch: { rto: { t: 1 }, 'ok-d2r': { t: 1 }, cerceve: { ref: 'd2r' }, 'terminal-dump': dump(4) } },
      { id: 'onay-2', duration: 1200, patch: { 'ok-a2': { t: 1 }, cerceve: { ref: 'a2' }, 'terminal-dump': dump(5) } },
      { id: 'gonder-3', duration: 1200, patch: { 'ok-d3': { t: 1 }, cerceve: { ref: 'd3' }, 'terminal-dump': dump(6) } },
      { id: 'ack-kayip', duration: 1200, patch: { 'ok-a3': { t: 1 }, cerceve: { ref: 'a3' }, 'terminal-dump': { highlight: -1 } } },
      { id: 'rto-2', duration: 1800, patch: { 'rto-2': { t: 1 }, 'ok-d3r': { t: 1 }, cerceve: { ref: 'd3r' }, 'terminal-dump': dump(7) } },
      { id: 'kopya', duration: 1200, patch: { 'ok-a3r': { t: 1 }, cerceve: { ref: 'a3r' }, 'terminal-dump': dump(8) } },
    ],
  },
});
