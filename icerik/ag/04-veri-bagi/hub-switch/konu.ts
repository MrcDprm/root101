import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';
import { macId } from '@/lib/deney.ts';
import { arpEntry, DESK_DETAILS, DESK_LAB, DESK_SCENE, led, MAC_A, MAC_B, MAC_ROUTER, MAC_SERVER, packet } from '../masa.ts';

// Önce masada 8 portlu bir hub var: gelen sinyali diğer bütün portlara tekrarlar, iki cihaz aynı anda
// gönderince sinyaller çakışır. Sonra aynı yere switch takılır: çerçeveyi yalnızca hedefin portuna iletir,
// iki iletim aynı anda olur. Switch portları: router 1, A 3, B 6, sunucu 8.
const IP = { a: '192.168.1.10', b: '192.168.1.20', router: '192.168.1.1', sunucu: '192.168.1.50' };

const echo = (srcMac: string, dstMac: string, src: string, dst: string, id: number): FrameSpec => [
  { layer: 'eth', values: { dst: dstMac, src: srcMac, type: 0x0800 } },
  { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id, flagsfrag: 0x4000, ttl: 64, proto: 1, src, dst } },
  // Echo'da Unused alanı kimlik ve sıra numarasını taşır.
  { layer: 'icmp', values: { type: 8, code: 0, rest: 0x3a7d0001 } },
  { layer: DATA, values: { length: 56 } },
];

// Çakışmada kablolardaki sinyal hiçbir çerçeveye ait değildir; bu yüzden çerçeve adı yoktur.
const noise = (cable: string, label?: string) => ({ kind: 'packet', cable, t: 1, color: SIGNAL.dropped, opacity: 0, ...(label ? { label } : {}) });
const ALL_LEDS = (state: 'on' | 'blink') => ({ 'led-1': { state }, 'led-3': { state }, 'led-6': { state }, 'led-8': { state } });

export default defineTopic({
  kind: 'masa',
  course: 'ag',
  slug: 'hub-switch',
  textPath: 'ag/04-veri-bagi/hub-switch',
  requires: ['mac-ethernet'],
  related: ['csma-cd', 'mac-tablosu', 'vlan'],
  details: DESK_DETAILS,
  lab: DESK_LAB,
  frames: {
    'ping-b': echo(MAC_A, MAC_B, IP.a, IP.b, 0x5a10),
    'ping-router': echo(MAC_SERVER, MAC_ROUTER, IP.sunucu, IP.router, 0x7e21),
  },
  scene: DESK_SCENE,
  timeline: {
    initial: {
      kasa: { kind: 'model', device: 'switch', model: 'hub' },
      'led-1': led(1, 'on'),
      'led-3': led(3, 'on'),
      'led-6': led(6, 'on'),
      'led-8': led(8, 'on'),
      'ekran-a': { kind: 'screen', device: 'a', mode: 'idle' },
      'ekran-b': { kind: 'screen', device: 'b', mode: 'idle' },
      'paket-a': packet('kablo-a', 0, SIGNAL.request, 0, 'ping-b', 'ping'),
      // Cihazlar birbirinin MAC adresini ARP önbelleğinden biliyor; konu ARP'yi değil hub ile switch farkını anlatır.
      ...arpEntry('a', IP.b, MAC_B),
      ...arpEntry('b', IP.a, MAC_A),
      ...arpEntry('sunucu', IP.router, MAC_ROUTER),
      ...arpEntry('router', IP.sunucu, MAC_SERVER),
    },
    steps: [
      // Port ışığı yeniden yazılır ki telefonda kamera ilk adımda hub'a yaklaşsın.
      { id: 'hub', patch: { 'led-3': { state: 'on' } } },
      {
        id: 'gonder',
        duration: 1400,
        patch: {
          'ekran-a': { mode: 'busy' },
          'paket-a': { t: 0.8, opacity: 1 },
          cerceve: { kind: 'frame', ref: 'ping-b' },
          'led-3': { state: 'blink' },
          'tekrar-router': packet('kablo-router', 1, SIGNAL.request, 0, 'ping-b'),
          'tekrar-sunucu': packet('kablo-sunucu', 1, SIGNAL.request, 0, 'ping-b'),
          'tekrar-b': packet('kablo-b', 1, SIGNAL.request, 0, 'ping-b', 'ping'),
        },
      },
      {
        id: 'tekrar',
        duration: 1600,
        patch: {
          'paket-a': null,
          'tekrar-router': { t: 0.25, opacity: 1 },
          'tekrar-sunucu': { t: 0.25, opacity: 1 },
          'tekrar-b': { t: 0.25, opacity: 1 },
          'led-3': { state: 'on' },
          'led-1': { state: 'blink' },
          'led-6': { state: 'blink' },
          'led-8': { state: 'blink' },
        },
      },
      {
        id: 'eleme',
        patch: {
          'tekrar-router': { color: SIGNAL.dropped, scale: 0, opacity: 0 },
          'tekrar-sunucu': { color: SIGNAL.dropped, scale: 0, opacity: 0 },
          ...ALL_LEDS('on'),
          'ekran-b': { mode: 'busy' },
          'paket-a2': packet('kablo-a', 0, SIGNAL.request, 0, 'ping-b', 'ping'),
          'paket-s': packet('kablo-sunucu', 0, SIGNAL.request, 0, 'ping-router', 'ping'),
        },
      },
      {
        id: 'ayni-anda',
        duration: 1400,
        patch: {
          'tekrar-router': null,
          'tekrar-sunucu': null,
          'tekrar-b': null,
          'ekran-b': { mode: 'idle' },
          'paket-a2': { t: 0.8, opacity: 1 },
          'paket-s': { t: 0.8, opacity: 1 },
          cerceve: { ref: 'ping-router' },
          'led-3': { state: 'blink' },
          'led-8': { state: 'blink' },
          'carp-router': noise('kablo-router'),
          'carp-a': noise('kablo-a'),
          'carp-b': noise('kablo-b', 'cakisma'),
          'carp-sunucu': noise('kablo-sunucu'),
        },
      },
      {
        id: 'cakisma',
        duration: 1600,
        patch: {
          'paket-a2': null,
          'paket-s': null,
          cerceve: null,
          'carp-router': { t: 0.45, opacity: 1 },
          'carp-a': { t: 0.45, opacity: 1 },
          'carp-b': { t: 0.45, opacity: 1 },
          'carp-sunucu': { t: 0.45, opacity: 1 },
          ...ALL_LEDS('blink'),
        },
      },
      {
        id: 'degisim',
        patch: {
          'carp-router': { scale: 0, opacity: 0 },
          'carp-a': { scale: 0, opacity: 0 },
          'carp-b': { scale: 0, opacity: 0 },
          'carp-sunucu': { scale: 0, opacity: 0 },
          ...ALL_LEDS('on'),
          kasa: { model: 'switch' },
          'ekran-a': { mode: 'idle' },
          // Switch'in adresleri nasıl öğrendiği Switch MAC tablosu konusunda; burada tablo dolu başlar.
          [macId(MAC_ROUTER)]: { kind: 'mac', port: 1, mac: MAC_ROUTER, device: 'router' },
          [macId(MAC_A)]: { kind: 'mac', port: 3, mac: MAC_A, device: 'a' },
          [macId(MAC_B)]: { kind: 'mac', port: 6, mac: MAC_B, device: 'b' },
          [macId(MAC_SERVER)]: { kind: 'mac', port: 8, mac: MAC_SERVER, device: 'sunucu' },
          'paket-a3': packet('kablo-a', 0, SIGNAL.request, 0, 'ping-b', 'ping'),
          'paket-s3': packet('kablo-sunucu', 0, SIGNAL.request, 0, 'ping-router', 'ping'),
          'cikis-b': packet('kablo-b', 1, SIGNAL.request, 0, 'ping-b', 'ping'),
          'cikis-router': packet('kablo-router', 1, SIGNAL.request, 0, 'ping-router', 'ping'),
        },
      },
      {
        id: 'giris',
        duration: 1400,
        patch: {
          'carp-router': null,
          'carp-a': null,
          'carp-b': null,
          'carp-sunucu': null,
          'ekran-a': { mode: 'busy' },
          'paket-a3': { t: 0.8, opacity: 1 },
          'paket-s3': { t: 0.8, opacity: 1 },
          cerceve: { kind: 'frame', ref: 'ping-b' },
          'led-3': { state: 'blink' },
          'led-8': { state: 'blink' },
        },
      },
      {
        id: 'ayri-yollar',
        duration: 1600,
        patch: {
          'paket-a3': null,
          'paket-s3': null,
          'cikis-b': { t: 0.25, opacity: 1 },
          'cikis-router': { t: 0.25, opacity: 1 },
          'led-3': { state: 'on' },
          'led-8': { state: 'on' },
          'led-6': { state: 'blink' },
          'led-1': { state: 'blink' },
        },
      },
      {
        id: 'yayin-alani',
        patch: {
          'cikis-b': null,
          'cikis-router': null,
          cerceve: null,
          ...ALL_LEDS('on'),
          'ekran-a': { mode: 'done' },
          'ekran-b': { mode: 'busy' },
        },
      },
    ],
  },
});
