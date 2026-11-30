// Ev ağı masası: router, sunucu, switch ve iki dizüstü bilgisayar. ARP ve Switch MAC tablosu konuları bu sahneyi kullanır.
import { laptopPort, routerPort, serverPort, switchPort } from '@root101/cizim';
import type { SceneSpec } from '@root101/cizim';
import { arpId, type LabConfig } from '@/lib/deney.ts';

const SW = { x: 5, y: 5 } as const;
const A = { x: 1, y: 8.6 } as const;
const B = { x: 13.8, y: 10.6 } as const;
const ROUTER = { x: 2, y: 0.8 } as const;
const SERVER = { x: 13, y: 2 } as const;

export const MAC_A = 'a4:83:e7:2c:10:5b';
export const MAC_B = '3c:52:82:1a:9e:07';
export const MAC_ROUTER = 'c8:d3:ff:41:7a:02';
export const MAC_SERVER = '00:1b:21:6e:4f:90';

// Switch portları: router 1, A 3, B 6, sunucu 8.
export const led = (port: number, state: 'off' | 'on' | 'blink') => ({ kind: 'led', device: 'switch', port, state });
export const packet = (cable: string, t: number, color: string, opacity: number, frame: string, label?: string) => ({
  kind: 'packet',
  cable,
  t,
  color,
  opacity,
  frame,
  ...(label ? { label } : {}),
});


export const DESK_DETAILS = {
  a: { ip: '192.168.1.10', mac: MAC_A },
  b: { ip: '192.168.1.20', mac: MAC_B },
  router: { ip: '192.168.1.1', mac: MAC_ROUTER },
  sunucu: { ip: '192.168.1.50', mac: MAC_SERVER },
};

// Deney masası: kullanıcı bu cihazlarla kendi senaryosunu kurar.
export const DESK_LAB: LabConfig = {
  box: 'switch',
  hosts: [
    { id: 'a', ip: '192.168.1.10', mac: MAC_A, cable: 'kablo-a', port: 3, screen: true },
    { id: 'b', ip: '192.168.1.20', mac: MAC_B, cable: 'kablo-b', port: 6, screen: true },
    { id: 'router', ip: '192.168.1.1', mac: MAC_ROUTER, cable: 'kablo-router', port: 1 },
    { id: 'sunucu', ip: '192.168.1.50', mac: MAC_SERVER, cable: 'kablo-sunucu', port: 8 },
  ],
  spareIp: '192.168.1.99',
  agingSeconds: 300,
};

// ARP önbelleğindeki bir kayıt; konular başlangıçta kimin kimi bildiğini bununla yazar.
// Kimlik deneyin kullandığıyla aynıdır; deney bu adımdan dallanınca kayıt yerinde kalır.
export const arpEntry = (device: string, ip: string, mac: string) => ({ [arpId(device, ip)]: { kind: 'arp', device, ip, mac } });

export const DESK_SCENE: SceneSpec = {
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
};
