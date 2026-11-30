import { SIGNAL } from '@root101/cizim';
import { defineTopic } from '@/lib/konu.ts';
import { macId } from '@/lib/deney.ts';
import { arpEntry, DESK_DETAILS, DESK_LAB, DESK_SCENE, led, MAC_A, MAC_B, packet } from '../masa.ts';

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
  details: DESK_DETAILS,
  lab: DESK_LAB,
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
  scene: DESK_SCENE,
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
          [macId(MAC_A)]: { kind: 'mac', port: 3, mac: MAC_A, device: 'a' },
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
          ...arpEntry('b', '192.168.1.10', MAC_A),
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
          [macId(MAC_B)]: { kind: 'mac', port: 6, mac: MAC_B, device: 'b' },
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
          ...arpEntry('a', '192.168.1.20', MAC_B),
          'terminal-a': {
            text: `${PING}\n64 bytes from 192.168.1.20: icmp_seq=1 ttl=64 time=0.41 ms\n$ ip neigh\n192.168.1.20 dev eth0 lladdr ${MAC_B} REACHABLE`,
            highlight: 4,
          },
        },
      },
    ],
  },
});
