import { DATA } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// ARP konusundaki aynı yerel ağ: A bilgisayarı aynı ağdaki web sunucusuna bir HTTP isteği gönderiyor.
const CLIENT_IP = '192.168.1.10';
const SERVER_IP = '192.168.1.50';
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_SERVER = '00:1b:21:6e:4f:90';

// curl'ün gönderdiği istek; her satır \r\n ile biter, boş satır isteği bitirir.
const HTTP = `GET / HTTP/1.1\r\nHost: ${SERVER_IP}\r\nUser-Agent: curl/8.5.0\r\nAccept: */*\r\n\r\n`;

const CURL = [
  `$ curl -v http://${SERVER_IP}/`,
  `*   Trying ${SERVER_IP}:80...`,
  `* Connected to ${SERVER_IP} (${SERVER_IP}) port 80`,
  '> GET / HTTP/1.1',
  `> Host: ${SERVER_IP}`,
  '> User-Agent: curl/8.5.0',
  '> Accept: */*',
  '>',
].join('\n');
const LOG = '$ sudo tail -f /var/log/nginx/access.log';

const block = (id: string, state: 'new' | 'read' | 'normal') => ({ kind: 'block', block: id, state });
const pdu = (side: number, layer: number, name: string, bits = 0) => ({ kind: 'pdu', side, layer, name, bits });
const active = (side: 'gonderen' | 'alici', layer: string) => ({ kind: 'active', side, layer });

export default defineTopic({
  kind: 'yigin',
  course: 'ag',
  slug: 'kapsulleme',
  textPath: 'ag/02-katmanli-mimari/kapsulleme',
  requires: ['osi', 'tcp-ip'],
  related: ['mac-ethernet', 'ip-baslik', 'tcp-baglanti', 'http'],
  details: {
    gonderen: { ip: CLIENT_IP, mac: MAC_CLIENT },
    alici: { ip: SERVER_IP, mac: MAC_SERVER },
  },
  stack: {
    blocks: [
      { id: 'eth', name: 'Eth', bytes: 14, layer: 'bag' },
      { id: 'ip', name: 'IP', bytes: 20, layer: 'ag' },
      { id: 'tcp', name: 'TCP', bytes: 20, layer: 'tasima' },
      { id: 'http', name: 'HTTP', bytes: HTTP.length, layer: 'uygulama' },
      { id: 'fcs', name: 'FCS', bytes: 4, layer: 'bag' },
    ],
    dataBlock: 'http',
    // Çerçevenin ilk üç baytı, hedef MAC adresinin başı: 00 1b 21.
    bits: '00000000 00011011 00100001 …',
  },
  frames: {
    cerceve: [
      { layer: 'eth', values: { dst: MAC_SERVER, src: MAC_CLIENT, type: 0x0800 } },
      { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x1c4a, flagsfrag: 0x4000, ttl: 64, proto: 6, src: CLIENT_IP, dst: SERVER_IP } },
      { layer: 'tcp', values: { sport: 51514, dport: 80, seq: 3912500001, ack: 1062400001, flags: 0x018, win: 64240, urg: 0 } },
      { layer: DATA, values: { text: HTTP, title: 'Hypertext Transfer Protocol' } },
    ],
  },
  timeline: {
    initial: {
      'terminal-curl': { kind: 'terminal', title: 'curl', text: `$ curl -v http://${SERVER_IP}/`, highlight: -1 },
      'terminal-nginx': { kind: 'terminal', title: 'nginx', text: LOG, highlight: -1 },
    },
    steps: [
      {
        id: 'uygulama',
        patch: {
          birim: pdu(0, 0, 'mesaj'),
          'blok-http': block('http', 'new'),
          katman: active('gonderen', 'uygulama'),
          'terminal-curl': { text: CURL, highlight: 3 },
        },
      },
      {
        id: 'tasima',
        duration: 1100,
        patch: { birim: { layer: 1, name: 'segment' }, 'blok-http': { state: 'normal' }, 'blok-tcp': block('tcp', 'new'), katman: { layer: 'tasima' } },
      },
      {
        id: 'ag',
        duration: 1100,
        patch: { birim: { layer: 2, name: 'datagram' }, 'blok-tcp': { state: 'normal' }, 'blok-ip': block('ip', 'new'), katman: { layer: 'ag' } },
      },
      {
        id: 'bag',
        duration: 1100,
        patch: {
          birim: { layer: 3, name: 'cerceve' },
          'blok-ip': { state: 'normal' },
          'blok-eth': block('eth', 'new'),
          'blok-fcs': block('fcs', 'new'),
          katman: { layer: 'bag' },
          cerceve: { kind: 'frame', ref: 'cerceve' },
        },
      },
      {
        id: 'fiziksel',
        duration: 1100,
        patch: { birim: { layer: 4, name: 'bitler', bits: 1 }, 'blok-eth': { state: 'normal' }, 'blok-fcs': { state: 'normal' }, katman: { layer: 'fiziksel' } },
      },
      {
        id: 'kablo',
        duration: 1600,
        patch: { birim: { side: 1 }, katman: { side: 'alici' } },
      },
      {
        id: 'alici-bag',
        duration: 1100,
        patch: { birim: { layer: 3, name: 'cerceve', bits: 0 }, 'blok-eth': { state: 'read' }, 'blok-fcs': { state: 'read' }, katman: { layer: 'bag' } },
      },
      {
        id: 'alici-ag',
        duration: 1100,
        patch: { birim: { layer: 2, name: 'datagram' }, 'blok-eth': null, 'blok-fcs': null, 'blok-ip': { state: 'read' }, katman: { layer: 'ag' }, cerceve: null },
      },
      {
        id: 'alici-tasima',
        duration: 1100,
        patch: { birim: { layer: 1, name: 'segment' }, 'blok-ip': null, 'blok-tcp': { state: 'read' }, katman: { layer: 'tasima' } },
      },
      {
        id: 'alici-uygulama',
        duration: 1100,
        patch: {
          birim: { layer: 0, name: 'mesaj' },
          'blok-tcp': null,
          'blok-http': { state: 'read' },
          katman: { layer: 'uygulama' },
          'terminal-curl': { highlight: -1 },
          'terminal-nginx': {
            text: `${LOG}\n${CLIENT_IP} - - [29/Nov/2026:18:04:11 +0300] "GET / HTTP/1.1" 200 615 "-" "curl/8.5.0"`,
            highlight: 1,
          },
        },
      },
    ],
  },
});
