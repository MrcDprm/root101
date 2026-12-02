import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// Python'da küçük bir TCP sunucusu ve istemcisi: istemci bir satır gönderir, sunucu büyük harfe çevirip geri yollar.
const CLIENT_IP = '192.168.1.10';
const SERVER_IP = '203.0.113.80';
const CLIENT_PORT = 51514;
const SERVER_PORT = 12000;
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_GATEWAY = 'c8:d3:ff:41:7a:02';
const X = 3912500000;
const Y = 1062400000;
const MESSAGE = 'merhaba\n';
const REPLY = MESSAGE.toUpperCase();

const SYN = 0x002;
const ACK = 0x010;
const PSH = 0x008;
const FIN = 0x001;

function segment(out: boolean, id: number, flags: number, seq: number, ack: number, text?: string): FrameSpec {
  return [
    { layer: 'eth', values: { dst: out ? MAC_GATEWAY : MAC_CLIENT, src: out ? MAC_CLIENT : MAC_GATEWAY, type: 0x0800 } },
    {
      layer: 'ipv4',
      values: { verihl: 0x45, tos: 0, id, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? CLIENT_IP : SERVER_IP, dst: out ? SERVER_IP : CLIENT_IP },
    },
    {
      layer: flags & SYN ? 'tcp-mss' : 'tcp',
      values: {
        sport: out ? CLIENT_PORT : SERVER_PORT,
        dport: out ? SERVER_PORT : CLIENT_PORT,
        seq,
        ack,
        flags,
        win: out ? 64240 : 65160,
        urg: 0,
        ...(flags & SYN ? { opt: 0x020405b4 } : {}),
      },
    },
    ...(text ? [{ layer: DATA, values: { text, title: 'Data' } }] : []),
  ];
}

const C = 'istemci';
const S = 'sunucu';
const message = (from: string, start: number, label: string, ref: string) => ({
  kind: 'message',
  from,
  to: from === C ? S : C,
  start,
  end: start + 1,
  t: 0,
  label,
  frame: ref,
  color: from === C ? SIGNAL.request : SIGNAL.reply,
});
const call = (lane: string, at: number, text: string) => ({ kind: 'state', lane, at, text });

// Kodun satırları; terminal panelinde o anda çalışan satır vurgulanır.
const SERVER_CODE = [
  'import socket',
  '',
  'srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)',
  "srv.bind(('', 12000))",
  'srv.listen()',
  'conn, addr = srv.accept()',
  'data = conn.recv(1024)',
  'conn.sendall(data.upper())',
  'rest = conn.recv(1024)',
  'conn.close()',
];
const CLIENT_CODE = [
  'import socket',
  '',
  'sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)',
  `sock.connect(('${SERVER_IP}', 12000))`,
  "sock.sendall(b'merhaba\\n')",
  'reply = sock.recv(1024)',
  "print(reply.decode(), end='')",
  'sock.close()',
];
const server = (line: number) => ({ text: SERVER_CODE.join('\n'), highlight: line });
const client = (line: number) => ({ text: CLIENT_CODE.join('\n'), highlight: line });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'soket',
  textPath: 'ag/07-uygulama/soket',
  requires: ['tcp-baglanti', 'port-cogullama'],
  related: ['tcp-baglanti', 'http', 'udp'],
  details: {
    istemci: { ip: CLIENT_IP, mac: MAC_CLIENT },
    sunucu: { ip: SERVER_IP },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: `${CLIENT_IP}:${CLIENT_PORT}` },
      { id: S, device: 'server', address: `${SERVER_IP}:${SERVER_PORT}` },
    ],
    end: 14,
  },
  lab: {
    kind: 'socket',
    client: C,
    server: S,
    addresses: { clientIp: CLIENT_IP, serverIp: SERVER_IP, clientPort: CLIENT_PORT, serverPort: SERVER_PORT, macClient: MAC_CLIENT, macGateway: MAC_GATEWAY, isn: X, irs: Y },
    lesson: { protokol: 'tcp', sunucu: 'calisiyor', lost: [] },
  },
  frames: {
    syn: segment(true, 0x1c70, SYN, X, 0),
    synack: segment(false, 0, SYN | ACK, Y, X + 1),
    ack: segment(true, 0x1c71, ACK, X + 1, Y + 1),
    veri: segment(true, 0x1c72, PSH | ACK, X + 1, Y + 1, MESSAGE),
    cevap: segment(false, 0x9a60, PSH | ACK, Y + 1, X + 1 + MESSAGE.length, REPLY),
    fin1: segment(true, 0x1c73, FIN | ACK, X + 1 + MESSAGE.length, Y + 1 + REPLY.length),
    fin2: segment(false, 0x9a61, FIN | ACK, Y + 1 + REPLY.length, X + 2 + MESSAGE.length),
  },
  timeline: {
    initial: {
      'ok-syn': message(C, 4.4, 'SYN', 'syn'),
      'ok-synack': message(S, 5.4, 'SYN,ACK', 'synack'),
      // El sıkışmanın son iki oku aynı adımda art arda çizilir.
      'ok-ack': { ...message(C, 6.4, 'ACK', 'ack'), t: -1 },
      'ok-veri': message(C, 8, 'merhaba', 'veri'),
      'ok-cevap': message(S, 9.4, 'MERHABA', 'cevap'),
      'ok-fin1': message(C, 11, 'FIN', 'fin1'),
      'ok-fin2': message(S, 12.4, 'FIN', 'fin2'),
      'terminal-sunucu': { kind: 'terminal', title: 'server.py', ...server(-1) },
      'terminal-istemci': { kind: 'terminal', title: 'client.py', ...client(-1) },
    },
    steps: [
      {
        id: 'sunucu-hazir',
        duration: 1200,
        patch: {
          's-socket': call(S, 0, 'socket()'),
          's-bind': call(S, 1, 'bind()'),
          's-listen': call(S, 2, 'listen()'),
          'terminal-sunucu': server(4),
        },
      },
      { id: 'accept', patch: { 's-accept': call(S, 3, 'accept()'), 'terminal-sunucu': server(5) } },
      {
        id: 'connect',
        duration: 1400,
        patch: {
          'c-socket': call(C, 3.4, 'socket()'),
          'c-connect': call(C, 4.4, 'connect()'),
          'ok-syn': { t: 1 },
          cerceve: { kind: 'frame', ref: 'syn' },
          'terminal-istemci': client(3),
        },
      },
      { id: 'el-sikisma', duration: 1600, patch: { 'ok-synack': { t: 2 }, 'ok-ack': { t: 1 }, cerceve: { ref: 'ack' } } },
      {
        id: 'sendall',
        duration: 1400,
        patch: {
          's-recv': call(S, 7.4, 'recv()'),
          'c-sendall': call(C, 8, 'sendall()'),
          'ok-veri': { t: 1 },
          cerceve: { ref: 'veri' },
          'terminal-sunucu': server(6),
          'terminal-istemci': client(4),
        },
      },
      {
        id: 'cevap',
        duration: 1400,
        patch: {
          'c-recv': call(C, 9, 'recv()'),
          's-sendall': call(S, 9.4, 'sendall()'),
          'ok-cevap': { t: 1 },
          cerceve: { ref: 'cevap' },
          'terminal-sunucu': server(7),
          'terminal-istemci': client(5),
        },
      },
      {
        id: 'kapat',
        duration: 1400,
        patch: {
          's-recv-2': call(S, 10.4, 'recv()'),
          'c-close': call(C, 11, 'close()'),
          'ok-fin1': { t: 1 },
          cerceve: { ref: 'fin1' },
          'terminal-sunucu': server(8),
          'terminal-istemci': client(7),
        },
      },
      {
        id: 'sunucu-kapat',
        duration: 1400,
        patch: { 's-close': call(S, 12.4, 'close()'), 'ok-fin2': { t: 1 }, cerceve: { ref: 'fin2' }, 'terminal-sunucu': server(9), 'terminal-istemci': client(-1) },
      },
    ],
  },
});
