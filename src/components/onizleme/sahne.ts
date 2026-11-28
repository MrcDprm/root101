import { laptopPort, routerPort, serverPort, SIGNAL, switchPort, type SceneSpec } from '@root101/cizim';

// Çizim katmanının önizlemesi: ARP sahnesinin yayın adımı, hareketsiz.
const SW = { x: 5, y: 5 } as const;
const A = { x: 1, y: 8.6 } as const;
const B = { x: 13.8, y: 10.6 } as const;
const ROUTER = { x: 1, y: 1.5 } as const;
const SERVER = { x: 13, y: 2 } as const;

export const onizlemeSahnesi: SceneSpec = {
  width: 680,
  height: 430,
  projection: { scale: 24, originX: 280, originY: 40 },
  desk: { w: 17, d: 13 },
  devices: [
    { id: 'router', kind: 'router', ...ROUTER },
    { id: 'sunucu', kind: 'server', ...SERVER },
    { id: 'switch', kind: 'switch', ...SW, leds: ['blink', 'off', 'on', 'off', 'off', 'blink', 'off', 'blink'] },
    { id: 'a', kind: 'laptop', ...A, screen: 'busy' },
    { id: 'b', kind: 'laptop', ...B },
    { id: 'defter', kind: 'notebook', x: 6.4, y: 10.9 },
    { id: 'kupa', kind: 'mug', x: 7.4, y: 1.6 },
  ],
  cables: [
    {
      id: 'kablo-router',
      from: 'router',
      to: 'switch',
      color: 'green',
      route: [routerPort(ROUTER.x, ROUTER.y), [3.1, 4.8, 0], [3.8, 6.6, 0], [4.4, 7.9, 0], [5.6, 8.15, 0.05], switchPort(SW.x, SW.y, 0)],
    },
    {
      id: 'kablo-a',
      from: 'a',
      to: 'switch',
      color: 'blue',
      route: [laptopPort(A.x, A.y, 'right'), [5.4, 9.5, 0], [6.6, 9.0, 0], [7.0, 8.4, 0.05], switchPort(SW.x, SW.y, 2)],
    },
    {
      id: 'kablo-b',
      from: 'b',
      to: 'switch',
      color: 'yellow',
      route: [laptopPort(B.x, B.y, 'left'), [12.2, 11.4, 0], [10.2, 10.0, 0], [9.1, 8.6, 0.05], switchPort(SW.x, SW.y, 5)],
    },
    {
      id: 'kablo-sunucu',
      from: 'sunucu',
      to: 'switch',
      color: 'gray',
      route: [serverPort(SERVER.x, SERVER.y), [13.6, 5.4, 0], [11.6, 6.2, 0], [11.2, 7.75, 0], [10.5, 7.95, 0.05], switchPort(SW.x, SW.y, 7)],
    },
  ],
  packets: [
    { id: 'paket-router', cable: 'kablo-router', t: 0.5, color: SIGNAL.request },
    { id: 'paket-sunucu', cable: 'kablo-sunucu', t: 0.45, color: SIGNAL.request },
    { id: 'paket-b', cable: 'kablo-b', t: 0.5, color: SIGNAL.request, label: 'ARP ?' },
  ],
  tags: [
    { id: 'etiket-router', anchor: [1, 3.5, 0.55], dx: -78, dy: -41, name: 'Router', ip: '192.168.1.1' },
    { id: 'etiket-sunucu', anchor: [13.8, 3.3, 3.6], dx: 2, dy: -51, name: 'Sunucu', ip: '192.168.1.50' },
    { id: 'etiket-a', anchor: [1, 10.8, 0], dx: 24, dy: 58, name: 'A', ip: '192.168.1.10' },
    { id: 'etiket-b', anchor: [16.8, 12.8, 0], dx: 117, dy: -15, name: 'B', ip: '192.168.1.20' },
  ],
};
