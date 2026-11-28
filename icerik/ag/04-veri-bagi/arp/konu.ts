import { laptopPort, routerPort, serverPort, SIGNAL, switchPort } from '@root101/cizim';
import { defineTopic } from '@/lib/konu.ts';

const SW = { x: 5, y: 5 } as const;
const A = { x: 1, y: 8.6 } as const;
const B = { x: 13.8, y: 10.6 } as const;
const ROUTER = { x: 2, y: 0.8 } as const;
const SERVER = { x: 13, y: 2 } as const;

const MAC_A = 'a4:83:e7:2c:10:5b';
const MAC_B = '3c:52:82:1a:9e:07';
const MAC_ROUTER = 'c8:d3:ff:41:7a:02';
const MAC_SERVER = '00:1b:21:6e:4f:90';

// Switch portları: router 1, A 3, B 6, sunucu 8.
const led = (port: number, state: 'off' | 'on' | 'blink') => ({ kind: 'led', device: 'switch', port, state });
const packet = (cable: string, t: number, color: string, opacity: number, frame: string, label?: string) => ({
  kind: 'packet',
  cable,
  t,
  color,
  opacity,
  frame,
  ...(label ? { label } : {}),
});

const PING = '$ ping -c 1 192.168.1.20\nPING 192.168.1.20 (192.168.1.20) 56(84) bytes of data.';
const DUMP = '$ sudo tcpdump -n arp';
const REQUEST_LINE = '12:00:01.104 ARP, Request who-has 192.168.1.20 tell 192.168.1.10, length 28';
const REPLY_LINE = '12:00:01.104 ARP, Reply 192.168.1.20 is-at 3c:52:82:1a:9e:07, length 28';

export default defineTopic({
  kind: 'masa',
  course: 'ag',
  slug: 'arp',
  textPath: 'ag/04-veri-bagi/arp',
  requires: ['mac-ethernet', 'ipv4-adres', 'hub-switch'],
  related: ['mac-tablosu', 'dhcp', 'icmp-traceroute'],
  details: {
    a: { ip: '192.168.1.10', mac: MAC_A },
    b: { ip: '192.168.1.20', mac: MAC_B },
    router: { ip: '192.168.1.1', mac: MAC_ROUTER },
    sunucu: { ip: '192.168.1.50', mac: MAC_SERVER },
  },
  frames: {
    istek: [
      { layer: 'eth', values: { dst: 'ff:ff:ff:ff:ff:ff', src: MAC_A, type: 0x0806 } },
      {
        layer: 'arp',
        values: { htype: 1, ptype: 0x0800, hlen: 6, plen: 4, opcode: 1, sha: MAC_A, spa: '192.168.1.10', tha: '00:00:00:00:00:00', tpa: '192.168.1.20' },
      },
    ],
    cevap: [
      { layer: 'eth', values: { dst: MAC_A, src: MAC_B, type: 0x0806 } },
      {
        layer: 'arp',
        values: { htype: 1, ptype: 0x0800, hlen: 6, plen: 4, opcode: 2, sha: MAC_B, spa: '192.168.1.20', tha: MAC_A, tpa: '192.168.1.10' },
      },
    ],
  },
  scene: {
    width: 680,
    height: 430,
    projection: { scale: 24, originX: 280, originY: 40 },
    desk: { w: 17, d: 13 },
    devices: [
      { id: 'router', kind: 'router', ...ROUTER },
      { id: 'sunucu', kind: 'server', ...SERVER },
      { id: 'switch', kind: 'switch', ...SW },
      { id: 'a', kind: 'laptop', ...A },
      { id: 'b', kind: 'laptop', ...B },
      { id: 'defter', kind: 'notebook', x: 8.2, y: 11.0 },
      { id: 'kupa', kind: 'mug', x: 7.4, y: 1.6 },
    ],
    cables: [
      {
        id: 'kablo-router',
        from: 'router',
        to: 'switch',
        port: 1,
        color: 'green',
        route: [routerPort(ROUTER.x, ROUTER.y), [3.1, 4.8, 0], [3.8, 6.6, 0], [4.4, 7.9, 0], [5.6, 8.15, 0.05], switchPort(SW.x, SW.y, 0)],
      },
      {
        id: 'kablo-a',
        from: 'a',
        to: 'switch',
        port: 3,
        color: 'blue',
        route: [laptopPort(A.x, A.y, 'right'), [5.4, 9.5, 0], [6.6, 9.0, 0], [7.0, 8.4, 0.05], switchPort(SW.x, SW.y, 2)],
      },
      {
        id: 'kablo-b',
        from: 'b',
        to: 'switch',
        port: 6,
        color: 'yellow',
        route: [laptopPort(B.x, B.y, 'left'), [12.2, 11.4, 0], [10.2, 10.0, 0], [9.1, 8.6, 0.05], switchPort(SW.x, SW.y, 5)],
      },
      {
        id: 'kablo-sunucu',
        from: 'sunucu',
        to: 'switch',
        port: 8,
        color: 'gray',
        route: [serverPort(SERVER.x, SERVER.y), [13.6, 5.4, 0], [11.6, 6.2, 0], [11.2, 7.75, 0], [10.5, 7.95, 0.05], switchPort(SW.x, SW.y, 7)],
      },
    ],
    packets: [],
    tags: [
      { id: 'etiket-router', anchor: [2, 2.8, 0.55], dx: -113, dy: -44, name: 'Router', ip: '192.168.1.1', for: 'router', narrow: { dx: -113, dy: -55 } },
      { id: 'etiket-sunucu', anchor: [13.8, 3.3, 3.6], dx: 2, dy: -51, name: 'Sunucu', ip: '192.168.1.50', for: 'sunucu', narrow: { dx: -9, dy: -70 } },
      { id: 'etiket-a', anchor: [1, 10.8, 0], dx: 24, dy: 58, name: 'A', ip: '192.168.1.10', for: 'a', narrow: { dx: 34, dy: 58 } },
      { id: 'etiket-b', anchor: [16.8, 12.8, 0], dx: 117, dy: -15, name: 'B', ip: '192.168.1.20', for: 'b', narrow: { dx: 137, dy: -15 } },
    ],
  },
  timeline: {
    initial: {
      'led-1': led(1, 'on'),
      'led-3': led(3, 'on'),
      'led-6': led(6, 'on'),
      'led-8': led(8, 'on'),
      'ekran-a': { kind: 'screen', device: 'a', mode: 'idle' },
      'ekran-b': { kind: 'screen', device: 'b', mode: 'idle' },
      'terminal-a': { kind: 'terminal', title: 'A', text: '$ ping -c 1 192.168.1.20', highlight: -1 },
      'terminal-b': { kind: 'terminal', title: 'B', text: DUMP, highlight: -1 },
      'paket-istek': packet('kablo-a', 0, SIGNAL.request, 0, 'istek', 'ARP ?'),
    },
    steps: [
      {
        id: 'hazirlik',
        patch: { 'ekran-a': { mode: 'busy' }, 'terminal-a': { text: PING } },
      },
      {
        id: 'istek',
        duration: 1400,
        patch: {
          'paket-istek': { t: 0.8, opacity: 1 },
          cerceve: { kind: 'frame', ref: 'istek' },
          'led-3': { state: 'blink' },
          'paket-router': packet('kablo-router', 1, SIGNAL.request, 0, 'istek'),
          'paket-sunucu': packet('kablo-sunucu', 1, SIGNAL.request, 0, 'istek'),
          'paket-b': packet('kablo-b', 1, SIGNAL.request, 0, 'istek', 'ARP ?'),
        },
      },
      {
        id: 'kopya',
        duration: 1600,
        patch: {
          'paket-istek': null,
          'paket-router': { t: 0.25, opacity: 1 },
          'paket-sunucu': { t: 0.25, opacity: 1 },
          'paket-b': { t: 0.25, opacity: 1 },
          'led-3': { state: 'on' },
          'led-1': { state: 'blink' },
          'led-6': { state: 'blink' },
          'led-8': { state: 'blink' },
          'mac-a': { kind: 'mac', port: 3, mac: MAC_A, device: 'A' },
        },
      },
      {
        id: 'eleme',
        patch: {
          'paket-router': { color: SIGNAL.dropped, scale: 0, opacity: 0 },
          'paket-sunucu': { color: SIGNAL.dropped, scale: 0, opacity: 0 },
          'led-1': { state: 'on' },
          'led-6': { state: 'on' },
          'led-8': { state: 'on' },
          'ekran-b': { mode: 'busy' },
          'terminal-b': { text: `${DUMP}\n${REQUEST_LINE}`, highlight: 1 },
          'paket-cevap-b': packet('kablo-b', 0.25, SIGNAL.reply, 0, 'cevap', 'cevap'),
        },
      },
      {
        id: 'cevap',
        duration: 1400,
        patch: {
          'paket-router': null,
          'paket-sunucu': null,
          'paket-b': null,
          'paket-cevap-b': { t: 0.8, opacity: 1 },
          cerceve: { ref: 'cevap' },
          'paket-cevap-a': packet('kablo-a', 0.8, SIGNAL.reply, 0, 'cevap', 'cevap'),
          'led-6': { state: 'blink' },
          'ekran-b': { mode: 'idle' },
          'terminal-b': { text: `${DUMP}\n${REQUEST_LINE}\n${REPLY_LINE}`, highlight: 2 },
          'mac-b': { kind: 'mac', port: 6, mac: MAC_B, device: 'B' },
        },
      },
      {
        id: 'teslim',
        duration: 1400,
        patch: {
          'paket-cevap-b': null,
          'paket-cevap-a': { t: 0.25, opacity: 1 },
          'led-6': { state: 'on' },
          'led-3': { state: 'blink' },
        },
      },
      {
        id: 'onbellek',
        patch: {
          'paket-cevap-a': null,
          cerceve: null,
          'led-3': { state: 'on' },
          'ekran-a': { mode: 'done' },
          'terminal-a': {
            text: `${PING}\n64 bytes from 192.168.1.20: icmp_seq=1 ttl=64 time=0.41 ms\n$ ip neigh\n192.168.1.20 dev eth0 lladdr ${MAC_B} REACHABLE`,
            highlight: 4,
          },
        },
      },
    ],
  },
});
