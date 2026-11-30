import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// Güvenilir iletim konusundaki yükleme: istemci sunucuya 100 baytlık segmentler gönderiyor.
// Alıcının tamponu bu örnekte 200 bayt; sunucudaki uygulama veriyi yavaş okuyor.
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

interface Segment {
  readonly out: boolean;
  readonly id: number;
  // Göreli sıra numarası ve onay numarası; gerçek değer ilk sıra numarasının üstüne eklenir.
  readonly seq: number;
  readonly ack: number;
  readonly win: number;
  readonly length: number;
}

function segment(s: Segment): FrameSpec {
  const o = s.out;
  return [
    { layer: 'eth', values: { dst: o ? MAC_GATEWAY : MAC_CLIENT, src: o ? MAC_CLIENT : MAC_GATEWAY, type: 0x0800 } },
    {
      layer: 'ipv4',
      values: { verihl: 0x45, tos: 0, id: s.id, flagsfrag: 0x4000, ttl: o ? 64 : 54, proto: 6, src: o ? CLIENT_IP : SERVER_IP, dst: o ? SERVER_IP : CLIENT_IP },
    },
    {
      layer: 'tcp',
      values: {
        sport: o ? PORT : 80,
        dport: o ? 80 : PORT,
        seq: (o ? X : Y) + s.seq,
        ack: (o ? Y : X) + s.ack,
        flags: s.length > 0 ? PSH_ACK : ACK,
        win: s.win,
        urg: 0,
      },
    },
    ...(s.length > 0 ? [{ layer: DATA, values: { length: s.length } }] : []),
  ];
}

const C = 'gonderen';
const S = 'alici';
// lab: deneydeki kimlik; ack.1 ilk onay, probe.1 ilk yoklama, upd.1 ilk pencere güncellemesi. Veri oklarının kimliği yok.
const message = (from: string, start: number, label: string, ref: string, lab?: string) => ({
  kind: 'message',
  from,
  to: from === C ? S : C,
  start,
  end: start + 1,
  t: 0,
  label,
  frame: ref,
  color: from === C ? SIGNAL.request : SIGNAL.reply,
  ...(lab ? { lab } : {}),
});
const state = (lane: string, at: number, text: string) => ({ kind: 'state', lane, at, text });

const DUMP = '$ sudo tcpdump -n tcp port 80';
const out = (time: string, rest: string) => `12:00:05.${time} IP ${CLIENT_IP}.${PORT} > ${SERVER_IP}.80: ${rest}`;
const inc = (time: string, rest: string) => `12:00:05.${time} IP ${SERVER_IP}.80 > ${CLIENT_IP}.${PORT}: ${rest}`;
const LINES = [
  out('000100', 'Flags [P.], seq 1:101, ack 1, win 64240, length 100'),
  out('000180', 'Flags [P.], seq 101:201, ack 1, win 64240, length 100'),
  inc('021400', 'Flags [.], ack 201, win 0, length 0'),
  out('221500', 'Flags [.], ack 1, win 64240, length 0'),
  inc('242700', 'Flags [.], ack 201, win 0, length 0'),
  inc('380200', 'Flags [.], ack 201, win 200, length 0'),
  out('380300', 'Flags [P.], seq 201:301, ack 1, win 64240, length 100'),
];
const dump = (n: number) => ({ text: [DUMP, ...LINES.slice(0, n)].join('\n'), highlight: n });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'akis-kontrolu',
  textPath: 'ag/06-tasima/akis-kontrolu',
  requires: ['tcp-baglanti', 'guvenilir-iletim'],
  related: ['tikaniklik-kontrolu', 'guvenilir-iletim', 'tcp-baglanti'],
  details: {
    gonderen: { ip: CLIENT_IP, mac: MAC_CLIENT },
    alici: { ip: SERVER_IP },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: `${CLIENT_IP}:${PORT}` },
      { id: S, device: 'server', address: `${SERVER_IP}:80` },
    ],
    end: 10.2,
  },
  lab: {
    kind: 'flow',
    sender: C,
    receiver: S,
    addresses: { clientIp: CLIENT_IP, serverIp: SERVER_IP, port: PORT, macClient: MAC_CLIENT, macGateway: MAC_GATEWAY, isn: X, irs: Y },
    lesson: { buffer: 200, read: 'durdu', segments: 3, lost: [] },
  },
  frames: {
    d1: segment({ out: true, id: 0x1c60, seq: 1, ack: 1, win: 64240, length: SIZE }),
    d2: segment({ out: true, id: 0x1c61, seq: 101, ack: 1, win: 64240, length: SIZE }),
    sifir: segment({ out: false, id: 0x9a50, seq: 1, ack: 201, win: 0, length: 0 }),
    yoklama: segment({ out: true, id: 0x1c62, seq: 200, ack: 1, win: 64240, length: 0 }),
    'yoklama-cevap': segment({ out: false, id: 0x9a51, seq: 1, ack: 201, win: 0, length: 0 }),
    guncelleme: segment({ out: false, id: 0x9a52, seq: 1, ack: 201, win: 200, length: 0 }),
    d3: segment({ out: true, id: 0x1c63, seq: 201, ack: 1, win: 64240, length: SIZE }),
  },
  timeline: {
    initial: {
      'ok-d1': message(C, 1, 'seq=1, 100 B', 'd1'),
      'ok-d2': message(C, 1.7, 'seq=101, 100 B', 'd2'),
      'ok-sifir': message(S, 2.7, 'ack=201, win=0', 'sifir', 'ack.1'),
      'ok-yoklama': message(C, 4.9, 'seq=200, 0 B', 'yoklama', 'probe.1'),
      'ok-yoklama-cevap': message(S, 5.9, 'ack=201, win=0', 'yoklama-cevap', 'pack.1'),
      'ok-guncelleme': message(S, 7.4, 'ack=201, win=200', 'guncelleme', 'upd.1'),
      'ok-d3': message(C, 8.6, 'seq=201, 100 B', 'd3'),
      bekleme: { kind: 'wait', lane: C, start: 3.7, end: 4.9, t: 0, label: 'persist' },
      'tampon-0': state(S, 0, '0/200 B'),
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 },
    },
    steps: [
      { id: 'baslangic', patch: {} },
      {
        id: 'gonder',
        duration: 1600,
        patch: { 'ok-d1': { t: 1 }, 'ok-d2': { t: 1 }, cerceve: { kind: 'frame', ref: 'd2' }, 'terminal-dump': dump(2), 'tampon-1': state(S, 2.7, '200/200 B') },
      },
      { id: 'sifir', duration: 1200, patch: { 'ok-sifir': { t: 1 }, cerceve: { ref: 'sifir' }, 'terminal-dump': dump(3) } },
      { id: 'yoklama', duration: 1600, patch: { bekleme: { t: 1 }, 'ok-yoklama': { t: 1 }, cerceve: { ref: 'yoklama' }, 'terminal-dump': dump(4) } },
      { id: 'yoklama-cevap', duration: 1200, patch: { 'ok-yoklama-cevap': { t: 1 }, cerceve: { ref: 'yoklama-cevap' }, 'terminal-dump': dump(5) } },
      {
        id: 'guncelleme',
        duration: 1200,
        patch: { 'ok-guncelleme': { t: 1 }, cerceve: { ref: 'guncelleme' }, 'terminal-dump': dump(6), 'tampon-2': state(S, 7.4, '0/200 B') },
      },
      { id: 'devam', duration: 1200, patch: { 'ok-d3': { t: 1 }, cerceve: { ref: 'd3' }, 'terminal-dump': dump(7) } },
    ],
  },
});
