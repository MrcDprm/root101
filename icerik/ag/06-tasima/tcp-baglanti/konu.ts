import { SIGNAL } from '@root101/cizim';
import type { FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

const CLIENT_IP = '192.168.1.10';
const SERVER_IP = '203.0.113.80';
const CLIENT_PORT = 51514;
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
// Sunucu başka bir ağda; istemcinin gördüğü çerçevelerde karşı taraf yerel router'dır.
const MAC_GATEWAY = 'c8:d3:ff:41:7a:02';

// İlk sıra numaraları rastgele seçilir. Şemada x ve y diye yazılır, Wireshark'ta gerçek değerleri görünür.
const X = 3912500000;
const Y = 1062400000;
const MSS_1460 = 0x020405b4;
const CLIENT_WIN = 64240;
const SERVER_WIN = 65160;

const SYN = 0x002;
const ACK = 0x010;
const FIN = 0x001;

// İstemcide yakalanan çerçeveler: giden çerçeve router'a, gelen çerçeve router'dan gelir. Gelenlerin TTL'i yolda azalmıştır.
function segment(dir: 'out' | 'in', id: number, flags: number, seq: number, ack: number): FrameSpec {
  const out = dir === 'out';
  return [
    { layer: 'eth', values: { dst: out ? MAC_GATEWAY : MAC_CLIENT, src: out ? MAC_CLIENT : MAC_GATEWAY, type: 0x0800 } },
    {
      layer: 'ipv4',
      values: {
        verihl: 0x45,
        tos: 0,
        id,
        flagsfrag: 0x4000,
        ttl: out ? 64 : 54,
        proto: 6,
        src: out ? CLIENT_IP : SERVER_IP,
        dst: out ? SERVER_IP : CLIENT_IP,
      },
    },
    {
      layer: flags & SYN ? 'tcp-mss' : 'tcp',
      values: {
        sport: out ? CLIENT_PORT : 80,
        dport: out ? 80 : CLIENT_PORT,
        seq,
        ack,
        flags,
        win: out ? CLIENT_WIN : SERVER_WIN,
        urg: 0,
        ...(flags & SYN ? { opt: MSS_1460 } : {}),
      },
    },
  ];
}

const C = 'istemci';
const S = 'sunucu';
// lab: deneydeki kimlik, örneğin syn.1 ilk SYN, fin-a.1 önce kapatan tarafın FIN segmenti.
const message = (from: string, start: number, label: string, frame: string, lab: string) => ({
  kind: 'message',
  from,
  to: from === C ? S : C,
  start,
  end: start + 1,
  t: 0,
  label,
  frame,
  color: from === C ? SIGNAL.request : SIGNAL.reply,
  lab,
});
const state = (lane: string, at: number, text: string) => ({ kind: 'state', lane, at, text });

const NC = `$ nc -zv ${SERVER_IP} 80`;
const NC_OK = `Connection to ${SERVER_IP} 80 port [tcp/http] succeeded!`;
const SS = `$ ss -tan dst ${SERVER_IP}`;
const SS_HEAD = 'State      Recv-Q  Send-Q  Local Address:Port   Peer Address:Port';
const SS_TW = `TIME-WAIT  0       0       ${CLIENT_IP}:${CLIENT_PORT}   ${SERVER_IP}:80`;

const DUMP = '$ sudo tcpdump -n -S tcp port 80';
const out = (time: string, flags: string, rest: string) => `${time} IP ${CLIENT_IP}.${CLIENT_PORT} > ${SERVER_IP}.80: Flags [${flags}], ${rest}, length 0`;
const inc = (time: string, flags: string, rest: string) => `${time} IP ${SERVER_IP}.80 > ${CLIENT_IP}.${CLIENT_PORT}: Flags [${flags}], ${rest}, length 0`;
const LINES = [
  out('12:00:02.000104', 'S', `seq ${X}, win ${CLIENT_WIN}, options [mss 1460]`),
  inc('12:00:02.021318', 'S.', `seq ${Y}, ack ${X + 1}, win ${SERVER_WIN}, options [mss 1460]`),
  out('12:00:02.021355', '.', `ack ${Y + 1}, win ${CLIENT_WIN}`),
  out('12:00:02.021902', 'F.', `seq ${X + 1}, ack ${Y + 1}, win ${CLIENT_WIN}`),
  inc('12:00:02.042817', '.', `ack ${X + 2}, win ${SERVER_WIN}`),
  inc('12:00:02.043106', 'F.', `seq ${Y + 1}, ack ${X + 2}, win ${SERVER_WIN}`),
  out('12:00:02.043140', '.', `ack ${Y + 2}, win ${CLIENT_WIN}`),
];
const dump = (n: number) => ({ text: [DUMP, ...LINES.slice(0, n)].join('\n'), highlight: n });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'tcp-baglanti',
  textPath: 'ag/06-tasima/tcp-baglanti',
  requires: ['port-cogullama', 'ipv4-adres'],
  related: ['udp', 'guvenilir-iletim', 'akis-kontrolu'],
  details: {
    istemci: { ip: CLIENT_IP, mac: MAC_CLIENT },
    sunucu: { ip: SERVER_IP },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: `${CLIENT_IP}:${CLIENT_PORT}` },
      { id: S, device: 'server', address: `${SERVER_IP}:80` },
    ],
    end: 11,
  },
  lab: {
    kind: 'handshake',
    client: C,
    server: S,
    addresses: { clientIp: CLIENT_IP, serverIp: SERVER_IP, port: CLIENT_PORT, macClient: MAC_CLIENT, macGateway: MAC_GATEWAY, isn: X, irs: Y },
    lesson: { server: 'listen', closer: 'client', lost: [] },
  },
  frames: {
    syn: segment('out', 0x1c46, SYN, X, 0),
    synack: segment('in', 0x0000, SYN | ACK, Y, X + 1),
    ack: segment('out', 0x1c47, ACK, X + 1, Y + 1),
    fin1: segment('out', 0x1c48, FIN | ACK, X + 1, Y + 1),
    'ack-fin1': segment('in', 0x9a31, ACK, Y + 1, X + 2),
    fin2: segment('in', 0x9a32, FIN | ACK, Y + 1, X + 2),
    'ack-fin2': segment('out', 0x1c49, ACK, X + 2, Y + 2),
  },
  timeline: {
    initial: {
      'ok-syn': message(C, 1, 'SYN seq=x', 'syn', 'syn.1'),
      'ok-synack': message(S, 2, 'SYN,ACK seq=y ack=x+1', 'synack', 'synack.1'),
      'ok-ack': message(C, 3, 'ACK ack=y+1', 'ack', 'ack.1'),
      'ok-fin1': message(C, 4.6, 'FIN seq=x+1', 'fin1', 'fin-a.1'),
      'ok-ack-fin1': message(S, 5.6, 'ACK ack=x+2', 'ack-fin1', 'ackfin-a.1'),
      'ok-fin2': message(S, 7.2, 'FIN seq=y+1', 'fin2', 'fin-b.1'),
      'ok-ack-fin2': message(C, 8.2, 'ACK ack=y+2', 'ack-fin2', 'ackfin-b.1'),
      bekleme: { kind: 'wait', lane: C, start: 8.2, end: 10.6, t: 0, label: '2MSL' },
      'durum-istemci-closed': state(C, 0, 'CLOSED'),
      'terminal-nc': { kind: 'terminal', title: 'nc', text: NC, highlight: -1 },
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 },
    },
    steps: [
      {
        id: 'dinleme',
        patch: { 'durum-sunucu-listen': state(S, 0, 'LISTEN') },
      },
      {
        id: 'syn',
        duration: 1400,
        patch: {
          'ok-syn': { t: 1 },
          'durum-istemci-syn-sent': state(C, 1, 'SYN-SENT'),
          cerceve: { kind: 'frame', ref: 'syn' },
          'terminal-dump': dump(1),
        },
      },
      {
        id: 'syn-ack',
        duration: 1400,
        patch: {
          'ok-synack': { t: 1 },
          'durum-sunucu-syn-received': state(S, 2, 'SYN-RECEIVED'),
          cerceve: { ref: 'synack' },
          'terminal-dump': dump(2),
        },
      },
      {
        id: 'ack',
        duration: 1400,
        patch: {
          'ok-ack': { t: 1 },
          'durum-istemci-established': state(C, 3, 'ESTABLISHED'),
          'durum-sunucu-established': state(S, 4, 'ESTABLISHED'),
          cerceve: { ref: 'ack' },
          'terminal-dump': dump(3),
          'terminal-nc': { text: `${NC}\n${NC_OK}`, highlight: 1 },
        },
      },
      {
        id: 'fin1',
        duration: 1400,
        patch: {
          'ok-fin1': { t: 1 },
          'durum-istemci-fin-wait-1': state(C, 4.6, 'FIN-WAIT-1'),
          cerceve: { ref: 'fin1' },
          'terminal-dump': dump(4),
          'terminal-nc': { highlight: -1 },
        },
      },
      {
        id: 'ack-fin1',
        duration: 1400,
        patch: {
          'ok-ack-fin1': { t: 1 },
          'durum-sunucu-close-wait': state(S, 5.6, 'CLOSE-WAIT'),
          'durum-istemci-fin-wait-2': state(C, 6.6, 'FIN-WAIT-2'),
          cerceve: { ref: 'ack-fin1' },
          'terminal-dump': dump(5),
        },
      },
      {
        id: 'fin2',
        duration: 1400,
        patch: {
          'ok-fin2': { t: 1 },
          'durum-sunucu-last-ack': state(S, 7.2, 'LAST-ACK'),
          cerceve: { ref: 'fin2' },
          'terminal-dump': dump(6),
        },
      },
      {
        id: 'ack-fin2',
        duration: 1400,
        patch: {
          'ok-ack-fin2': { t: 1 },
          'durum-istemci-time-wait': state(C, 8.2, 'TIME-WAIT'),
          'durum-sunucu-closed': state(S, 9.2, 'CLOSED'),
          cerceve: { ref: 'ack-fin2' },
          'terminal-dump': dump(7),
          'terminal-nc': { text: `${NC}\n${NC_OK}\n${SS}\n${SS_HEAD}\n${SS_TW}`, highlight: 4 },
        },
      },
      {
        id: 'kapanis',
        duration: 1800,
        patch: {
          bekleme: { t: 1 },
          'durum-istemci-closed-2': state(C, 10.6, 'CLOSED'),
          cerceve: null,
          'terminal-dump': { highlight: -1 },
          'terminal-nc': { text: `${NC}\n${NC_OK}\n${SS}\n${SS_HEAD}\n${SS_TW}\n$ sleep 60; ss -tan dst ${SERVER_IP}\n${SS_HEAD}`, highlight: 6 },
        },
      },
    ],
  },
});
