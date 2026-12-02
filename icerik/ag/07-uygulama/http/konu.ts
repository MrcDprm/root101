import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// TCP bağlantısı konusundaki istemci ve web sunucusu. curl iki dosyayı aynı bağlantı üzerinden ister.
const CLIENT_IP = '192.168.1.10';
const SERVER_IP = '203.0.113.80';
const PORT = 51514;
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_GATEWAY = 'c8:d3:ff:41:7a:02';
const X = 3912500000;
const Y = 1062400000;

const request = (path: string) => `GET ${path} HTTP/1.1\r\nHost: ${SERVER_IP}\r\nUser-Agent: curl/8.5.0\r\nAccept: */*\r\n\r\n`;
const response = (type: string, body: string) =>
  `HTTP/1.1 200 OK\r\nServer: nginx\r\nContent-Type: ${type}\r\nContent-Length: ${body.length}\r\n\r\n${body}`;

const HTML = '<!doctype html><title>Root 101</title><img src="logo.svg" alt="">';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>';
const GET1 = request('/index.html');
const RES1 = response('text/html', HTML);
const GET2 = request('/logo.svg');
const RES2 = response('image/svg+xml', SVG);

const SYN = 0x002;
const ACK = 0x010;
const PSH = 0x008;

function segment(out: boolean, id: number, flags: number, seq: number, ack: number, text?: string, title?: string): FrameSpec {
  return [
    { layer: 'eth', values: { dst: out ? MAC_GATEWAY : MAC_CLIENT, src: out ? MAC_CLIENT : MAC_GATEWAY, type: 0x0800 } },
    {
      layer: 'ipv4',
      values: { verihl: 0x45, tos: 0, id, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? CLIENT_IP : SERVER_IP, dst: out ? SERVER_IP : CLIENT_IP },
    },
    {
      layer: flags & SYN ? 'tcp-mss' : 'tcp',
      values: {
        sport: out ? PORT : 80,
        dport: out ? 80 : PORT,
        seq,
        ack,
        flags,
        win: out ? 64240 : 65160,
        urg: 0,
        ...(flags & SYN ? { opt: 0x020405b4 } : {}),
      },
    },
    ...(text ? [{ layer: DATA, values: { text, title: title ?? 'Hypertext Transfer Protocol' } }] : []),
  ];
}

// Sıra numaraları gerçek bayt sayılarından: her taraf karşıdan gelen baytları onaylar.
const c1 = X + 1;
const s1 = Y + 1;
const c2 = c1 + GET1.length;
const s2 = s1 + RES1.length;
const c3 = c2 + GET2.length;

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

const CURL = `$ curl -v http://${SERVER_IP}/index.html http://${SERVER_IP}/logo.svg`;
const lines = (http: string, dir: '>' | '<') =>
  http
    .split('\r\n')
    .map((l, i, all) => (i === all.length - 1 && dir === '<' ? l : `${dir} ${l}`.trimEnd()))
    .filter((l, i, all) => !(dir === '>' && i === all.length - 1));
const CONNECT = [`*   Trying ${SERVER_IP}:80...`, `* Connected to ${SERVER_IP} (${SERVER_IP}) port 80`];
const OUT1 = [CURL, ...CONNECT, ...lines(GET1, '>')];
const IN1 = [...OUT1, ...lines(RES1, '<'), '* Connection #0 to host 203.0.113.80 left intact'];
const OUT2 = [...IN1, '* Re-using existing connection with host 203.0.113.80', ...lines(GET2, '>')];
const IN2 = [...OUT2, ...lines(RES2, '<'), '* Connection #0 to host 203.0.113.80 left intact'];
const curl = (all: string[], highlight: number) => ({ text: all.join('\n'), highlight });

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'http',
  textPath: 'ag/07-uygulama/http',
  requires: ['tcp-baglanti', 'dns'],
  related: ['tcp-baglanti', 'dns', 'soket'],
  details: {
    istemci: { ip: CLIENT_IP, mac: MAC_CLIENT },
    sunucu: { ip: SERVER_IP },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: `${CLIENT_IP}:${PORT}` },
      { id: S, device: 'server', address: `${SERVER_IP}:80` },
    ],
    end: 8,
  },
  lab: {
    kind: 'http',
    client: C,
    server: S,
    addresses: { clientIp: CLIENT_IP, serverIp: SERVER_IP, port: PORT, macClient: MAC_CLIENT, macGateway: MAC_GATEWAY, isn: X, irs: Y },
    lesson: { baglanti: 'kalici', onbellek: 'yok', sayfa: 'var', lost: [] },
  },
  frames: {
    syn: segment(true, 0x1c46, SYN, X, 0),
    synack: segment(false, 0, SYN | ACK, Y, X + 1),
    get: segment(true, 0x1c48, PSH | ACK, c1, s1, GET1),
    cevap: segment(false, 0x9a31, PSH | ACK, s1, c2, RES1),
    'get-2': segment(true, 0x1c4a, PSH | ACK, c2, s2, GET2),
    'cevap-2': segment(false, 0x9a33, PSH | ACK, s2, c3, RES2),
  },
  timeline: {
    initial: {
      'ok-syn': message(C, 1, 'SYN', 'syn'),
      'ok-synack': message(S, 2, 'SYN,ACK', 'synack'),
      'ok-get': message(C, 3, 'GET /index.html', 'get'),
      'ok-cevap': message(S, 4, '200 OK index.html', 'cevap'),
      'ok-get-2': message(C, 5.4, 'GET /logo.svg', 'get-2'),
      'ok-cevap-2': message(S, 6.4, '200 OK logo.svg', 'cevap-2'),
      'terminal-curl': { kind: 'terminal', title: 'curl', ...curl([CURL], -1) },
    },
    steps: [
      { id: 'baslangic', patch: { 'terminal-curl': { highlight: 0 } } },
      { id: 'syn', duration: 1200, patch: { 'ok-syn': { t: 1 }, cerceve: { kind: 'frame', ref: 'syn' }, 'terminal-curl': curl([CURL, CONNECT[0] as string], 1) } },
      { id: 'syn-ack', duration: 1200, patch: { 'ok-synack': { t: 1 }, cerceve: { ref: 'synack' }, 'terminal-curl': curl([CURL, ...CONNECT], 2) } },
      { id: 'get', duration: 1200, patch: { 'ok-get': { t: 1 }, cerceve: { ref: 'get' }, 'terminal-curl': curl(OUT1, 3) } },
      { id: 'cevap', duration: 1200, patch: { 'ok-cevap': { t: 1 }, cerceve: { ref: 'cevap' }, 'terminal-curl': curl(IN1, OUT1.length) } },
      { id: 'get-2', duration: 1200, patch: { 'ok-get-2': { t: 1 }, cerceve: { ref: 'get-2' }, 'terminal-curl': curl(OUT2, IN1.length) } },
      { id: 'cevap-2', duration: 1200, patch: { 'ok-cevap-2': { t: 1 }, cerceve: { ref: 'cevap-2' }, 'terminal-curl': curl(IN2, OUT2.length) } },
      { id: 'ozet', patch: { cerceve: null, 'terminal-curl': { highlight: -1 } } },
    ],
  },
});
