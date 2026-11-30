import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';
import { macId } from '@/lib/deney.ts';
import { arpEntry, DESK_DETAILS, DESK_LAB, DESK_SCENE, led, MAC_A, MAC_B, packet } from '../masa.ts';

// Switch yeni açıldı, MAC tablosu boş. A, B'nin MAC adresini ARP önbelleğinden biliyor ve ona ping atıyor.
// Switch kaynak adresten öğrenir; hedefi bilmiyorsa çerçeveyi gelen port dışındaki bütün portlara kopyalar,
// biliyorsa yalnızca o porta iletir. Kullanılmayan kayıt yaşlanınca silinir.
// Switch portları: router 1, A 3, B 6, sunucu 8.
const A_IP = '192.168.1.10';
const B_IP = '192.168.1.20';

const echo = (request: boolean, seq: number): FrameSpec => [
  { layer: 'eth', values: { dst: request ? MAC_B : MAC_A, src: request ? MAC_A : MAC_B, type: 0x0800 } },
  {
    layer: 'ipv4',
    values: { verihl: 0x45, tos: 0, id: 0x4c00 + seq * 2 + (request ? 0 : 1), flagsfrag: 0x4000, ttl: 64, proto: 1, src: request ? A_IP : B_IP, dst: request ? B_IP : A_IP },
  },
  // Echo'da Unused alanı kimlik ve sıra numarasını taşır: kimlik 0x1c2b, sıra seq.
  { layer: 'icmp', values: { type: request ? 8 : 0, code: 0, rest: 0x1c2b0000 + seq } },
  { layer: DATA, values: { length: 56 } },
];

// Switch'in kendi tablosu, Cisco IOS biçiminde. MAC adresleri noktalı dörtlü gruplarla yazılır.
const ciscoMac = (mac: string) => (mac.replaceAll(':', '').match(/.{4}/g) ?? []).join('.');
const SHOW = 'switch# show mac address-table dynamic';
const HEAD = ['          Mac Address Table', '-------------------------------------------', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'];
const row = (mac: string, port: number) => `   1    ${ciscoMac(mac)}    DYNAMIC     Gi0/${port}`;
const table = (rows: string[], highlight: number) => ({ text: [SHOW, ...HEAD, ...rows, `Total Mac Addresses for this criterion: ${rows.length}`].join('\n'), highlight });
const ROW_A = row(MAC_A, 3);
const ROW_B = row(MAC_B, 6);

const PING = `$ ping -c 2 ${B_IP}`;

export default defineTopic({
  kind: 'masa',
  course: 'ag',
  slug: 'mac-tablosu',
  textPath: 'ag/04-veri-bagi/mac-tablosu',
  requires: ['mac-ethernet', 'hub-switch'],
  related: ['arp', 'vlan', 'spanning-tree'],
  details: DESK_DETAILS,
  lab: DESK_LAB,
  frames: {
    istek: echo(true, 1),
    cevap: echo(false, 1),
    'istek-2': echo(true, 2),
  },
  scene: DESK_SCENE,
  timeline: {
    initial: {
      'led-1': led(1, 'on'),
      'led-3': led(3, 'on'),
      'led-6': led(6, 'on'),
      'led-8': led(8, 'on'),
      'ekran-a': { kind: 'screen', device: 'a', mode: 'idle' },
      'ekran-b': { kind: 'screen', device: 'b', mode: 'idle' },
      'terminal-a': { kind: 'terminal', title: 'A', text: PING, highlight: -1 },
      'terminal-switch': { kind: 'terminal', title: 'switch', ...table([], -1) },
      'paket-istek': packet('kablo-a', 0, SIGNAL.request, 0, 'istek', 'ping'),
      // A ile B daha önce konuşmuş, ikisi de birbirinin MAC adresini ARP önbelleğinden biliyor.
      ...arpEntry('a', B_IP, MAC_B),
      ...arpEntry('b', A_IP, MAC_A),
    },
    steps: [
      // Port ışığı yeniden yazılır ki telefonda kamera ilk adımda switch'e yaklaşsın.
      { id: 'bos', patch: { 'terminal-switch': { highlight: 0 }, 'led-3': { state: 'on' } } },
      {
        id: 'ogren-a',
        duration: 1400,
        patch: {
          'ekran-a': { mode: 'busy' },
          'terminal-a': { highlight: 0 },
          'paket-istek': { t: 0.8, opacity: 1 },
          cerceve: { kind: 'frame', ref: 'istek' },
          'led-3': { state: 'blink' },
          [macId(MAC_A)]: { kind: 'mac', port: 3, mac: MAC_A, device: 'a' },
          'terminal-switch': table([ROW_A], 5),
          'paket-router': packet('kablo-router', 1, SIGNAL.request, 0, 'istek'),
          'paket-sunucu': packet('kablo-sunucu', 1, SIGNAL.request, 0, 'istek'),
          'paket-b': packet('kablo-b', 1, SIGNAL.request, 0, 'istek', 'ping'),
        },
      },
      {
        id: 'tasma',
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
          'terminal-switch': { highlight: -1 },
        },
      },
      {
        id: 'eleme',
        patch: {
          'paket-router': { color: SIGNAL.dropped, scale: 0, opacity: 0 },
          'paket-sunucu': { color: SIGNAL.dropped, scale: 0, opacity: 0 },
          'led-1': { state: 'on' },
          'led-8': { state: 'on' },
          'led-6': { state: 'on' },
          'ekran-b': { mode: 'busy' },
          'paket-cevap-b': packet('kablo-b', 0.25, SIGNAL.reply, 0, 'cevap', 'cevap'),
        },
      },
      {
        id: 'ogren-b',
        duration: 1400,
        patch: {
          'paket-router': null,
          'paket-sunucu': null,
          'paket-b': null,
          'paket-cevap-b': { t: 0.8, opacity: 1 },
          cerceve: { ref: 'cevap' },
          'led-6': { state: 'blink' },
          [macId(MAC_B)]: { kind: 'mac', port: 6, mac: MAC_B, device: 'b' },
          'terminal-switch': table([ROW_B, ROW_A], 5),
          'paket-cevap-a': packet('kablo-a', 0.8, SIGNAL.reply, 0, 'cevap', 'cevap'),
        },
      },
      {
        id: 'tek-port',
        duration: 1400,
        patch: {
          'paket-cevap-b': null,
          'paket-cevap-a': { t: 0.25, opacity: 1 },
          'led-6': { state: 'on' },
          'led-3': { state: 'blink' },
          'ekran-b': { mode: 'idle' },
          'terminal-switch': { highlight: -1 },
          'terminal-a': { text: `${PING}\n64 bytes from ${B_IP}: icmp_seq=1 ttl=64 time=0.39 ms`, highlight: 1 },
        },
      },
      {
        id: 'iletim',
        duration: 1800,
        patch: {
          'paket-cevap-a': null,
          'led-3': { state: 'on' },
          cerceve: { ref: 'istek-2' },
          'paket-istek-2': packet('kablo-a', 0.8, SIGNAL.request, 1, 'istek-2', 'ping'),
          'paket-istek-2b': packet('kablo-b', 0.25, SIGNAL.request, 1, 'istek-2', 'ping'),
          'led-6': { state: 'blink' },
        },
      },
      {
        id: 'yaslanma',
        patch: {
          'paket-istek-2': null,
          'paket-istek-2b': null,
          cerceve: null,
          'led-6': { state: 'on' },
          'ekran-a': { mode: 'done' },
          'terminal-switch': { text: 'switch# show mac address-table aging-time\nGlobal Aging Time:  300', highlight: 1 },
        },
      },
    ],
  },
});
