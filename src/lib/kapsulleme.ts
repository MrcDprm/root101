import type { Timeline } from '@root101/cekirdek';
import { DATA, encodeFrame, type FrameSpec } from './cerceve.ts';
import { FIVE_LAYERS, type StackSpec } from './yigin.ts';

// Kapsülleme konusunun adımları, kullanıcının seçtiği protokollerden üretilir. Ders, ARP konusundaki aynı yerel
// ağda A bilgisayarının web sunucusuna gönderdiği HTTP isteğidir. Kişi uygulama ya da taşıma bloğuna tıklayıp DNS
// sorgusuna ve UDP'ye, IP bloğuna tıklayıp IPv6'ya geçebilir. Adım kimlikleri her durumda aynıdır; değişen başlık
// boyları, Wireshark paneli, terminaller ve adım metinlerindeki değerlerdir.
export interface EncapParams {
  readonly app: 'http' | 'dns';
  readonly ip: 4 | 6;
}

export const ENCAP_LESSON: EncapParams = { app: 'http', ip: 4 };

export interface EncapRun {
  readonly stack: StackSpec;
  readonly timeline: Timeline;
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly details: Readonly<Record<string, { readonly ip: string; readonly mac: string }>>;
  // Adım metinlerindeki {değişken} yerlerine yazılan değerler.
  readonly vars: Readonly<Record<string, string>>;
}

const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_SERVER = '00:1b:21:6e:4f:90';
// IPv6 adresleri belgeleme bloğundandır, RFC 3849.
const ADDRESS = {
  4: { client: '192.168.1.10', server: '192.168.1.50' },
  6: { client: '2001:db8:1::10', server: '2001:db8:1::50' },
} as const;
const HTTP_PORT = { client: 51514, server: 80 };
const DNS_PORT = { client: 53211, server: 53 };
const DNS_NAME = 'example.com';
const DNS_ID = 36666;
const LOG_TIME = { nginx: '[29/Nov/2026:18:04:11 +0300]', dnsmasq: 'Nov 29 18:04:11' };

// URL'de ve Host satırında IPv6 adresi köşeli parantez içinde yazılır.
const hostOf = (p: EncapParams) => (p.ip === 6 ? `[${ADDRESS[6].server}]` : ADDRESS[4].server);

// curl'ün gönderdiği istek; her satır \r\n ile biter, boş satır isteği bitirir.
const httpRequest = (p: EncapParams) => `GET / HTTP/1.1\r\nHost: ${hostOf(p)}\r\nUser-Agent: curl/8.5.0\r\nAccept: */*\r\n\r\n`;

export function encapFrame(p: EncapParams): FrameSpec {
  const a = ADDRESS[p.ip];
  const dns = p.app === 'dns';
  const proto = dns ? 17 : 6;
  return [
    { layer: 'eth', values: { dst: MAC_SERVER, src: MAC_CLIENT, type: p.ip === 6 ? 0x86dd : 0x0800 } },
    p.ip === 6
      ? { layer: 'ipv6', values: { vtcfl: (6 * 2 ** 28 + 0x0b7e2) >>> 0, nh: proto, hlim: 64, src: a.client, dst: a.server } }
      : { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x1c4a, flagsfrag: 0x4000, ttl: 64, proto, src: a.client, dst: a.server } },
    dns
      ? { layer: 'udp', values: { sport: DNS_PORT.client, dport: DNS_PORT.server } }
      : { layer: 'tcp', values: { sport: HTTP_PORT.client, dport: HTTP_PORT.server, seq: 3912500001, ack: 1062400001, flags: 0x018, win: 64240, urg: 0 } },
    ...(dns
      ? [
          { layer: 'dns', values: { msg: 'query', id: DNS_ID, flags: 0x0100, qd: 1, an: 0, ns: 0, ar: 0 } },
          { layer: 'dns-rr', values: { list: `q:${DNS_NAME}:A` } },
        ]
      : [{ layer: DATA, values: { text: httpRequest(p), title: 'Hypertext Transfer Protocol' } }]),
  ];
}

// Terminaller: istemci tarafında isteği gönderen program, sunucu tarafında onu günlüğüne yazan program.
function terminals(p: EncapParams) {
  const a = ADDRESS[p.ip];
  if (p.app === 'dns') {
    // dig sorguda AD bitini varsayılan olarak açar; +noadflag ile yalnızca RD kalır, çerçevedeki 0x0100 de budur.
    const cmd = `$ dig +qr +noedns +noadflag @${a.server} ${DNS_NAME}`;
    const sent = [
      cmd,
      ';; Sending:',
      `;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: ${DNS_ID}`,
      ';; flags: rd; QUERY: 1, ANSWER: 0, AUTHORITY: 0, ADDITIONAL: 0',
      '',
      ';; QUESTION SECTION:',
      `;${DNS_NAME}.                  IN      A`,
    ];
    const log = '$ sudo tail -f /var/log/dnsmasq.log';
    return {
      client: { title: 'dig', start: cmd, sent: sent.join('\n'), highlight: 6 },
      server: { title: 'dnsmasq', start: log, received: `${log}\n${LOG_TIME.dnsmasq} dnsmasq[812]: query[A] ${DNS_NAME} from ${a.client}` },
    };
  }
  const host = hostOf(p);
  const cmd = `$ curl -v http://${host}/`;
  const sent = [cmd, `*   Trying ${host}:80...`, `* Connected to ${a.server} (${a.server}) port 80`, '> GET / HTTP/1.1', `> Host: ${host}`, '> User-Agent: curl/8.5.0', '> Accept: */*', '>'];
  const log = '$ sudo tail -f /var/log/nginx/access.log';
  return {
    client: { title: 'curl', start: cmd, sent: sent.join('\n'), highlight: 3 },
    server: { title: 'nginx', start: log, received: `${log}\n${a.client} - - ${LOG_TIME.nginx} "GET / HTTP/1.1" 200 615 "-" "curl/8.5.0"` },
  };
}

const block = (id: string, state: 'new' | 'read' | 'normal') => ({ kind: 'block', block: id, state });
const pdu = (side: number, layer: number, name: string, bits = 0) => ({ kind: 'pdu', side, layer, name, bits });
const active = (side: 'gonderen' | 'alici', layer: string) => ({ kind: 'active', side, layer });

export function encapsulation(p: EncapParams): EncapRun {
  const frame = encapFrame(p);
  const { spans } = encodeFrame(frame);
  const size = (from: number, to = from) => spans.filter((s) => s.layer >= from && s.layer <= to).reduce((n, s) => n + s.end - s.start, 0);
  const sizes = { eth: size(0), ip: size(1), transport: size(2), data: size(3, frame.length - 1) };
  const dns = p.app === 'dns';
  // Blok kimlikleri protokole göre değişir; kartlar ve ekran okuyucu adları dil dosyasının cihazlar bölümünden gelir.
  const id = { app: dns ? 'dns' : 'http', transport: dns ? 'udp' : 'tcp', ip: p.ip === 6 ? 'ip6' : 'ip' };
  const stack: StackSpec = {
    layers: FIVE_LAYERS,
    blocks: [
      { id: 'eth', name: 'Eth', bytes: sizes.eth, layer: 'bag' },
      { id: id.ip, name: p.ip === 6 ? 'IPv6' : 'IPv4', bytes: sizes.ip, layer: 'ag' },
      { id: id.transport, name: dns ? 'UDP' : 'TCP', bytes: sizes.transport, layer: 'tasima' },
      { id: id.app, name: dns ? 'DNS' : 'HTTP', bytes: sizes.data, layer: 'uygulama' },
      { id: 'fcs', name: 'FCS', bytes: 4, layer: 'bag' },
    ],
    dataBlock: id.app,
    // Çerçevenin ilk üç baytı, hedef MAC adresinin başı: 00 1b 21.
    bits: '00000000 00011011 00100001 …',
  };
  const a = ADDRESS[p.ip];
  const t = terminals(p);
  const wireshark = sizes.eth + sizes.ip + sizes.transport + sizes.data;
  // Adım metinlerindeki değerler. Hepsi dilden bağımsızdır: protokol ve program adları, alan adları, sayılar.
  const vars = {
    istemci: t.client.title,
    sunucu: t.server.title,
    uygulama: dns ? 'DNS' : 'HTTP',
    veri: sizes.data,
    tasima: dns ? 'UDP' : 'TCP',
    tasimaBayt: sizes.transport,
    kaynakPort: dns ? DNS_PORT.client : HTTP_PORT.client,
    hedefPort: dns ? DNS_PORT.server : HTTP_PORT.server,
    ipAd: p.ip === 6 ? 'IPv6' : 'IPv4',
    ipBayt: sizes.ip,
    kaynak: a.client,
    hedef: a.server,
    alan: p.ip === 6 ? 'Next Header' : 'Protocol',
    protoNo: dns ? 17 : 6,
    cerceve: wireshark + 4,
    wireshark,
  };
  const timeline: Timeline = {
    initial: {
      degerler: { kind: 'vars', ...vars },
      'terminal-istemci': { kind: 'terminal', title: t.client.title, text: t.client.start, highlight: -1 },
      'terminal-sunucu': { kind: 'terminal', title: t.server.title, text: t.server.start, highlight: -1 },
    },
    steps: [
      {
        id: 'uygulama',
        patch: {
          birim: pdu(0, 0, 'mesaj'),
          [`blok-${id.app}`]: block(id.app, 'new'),
          katman: active('gonderen', 'uygulama'),
          'terminal-istemci': { text: t.client.sent, highlight: t.client.highlight },
        },
      },
      {
        id: 'tasima',
        duration: 1100,
        patch: { birim: { layer: 1, name: 'segment' }, [`blok-${id.app}`]: { state: 'normal' }, [`blok-${id.transport}`]: block(id.transport, 'new'), katman: { layer: 'tasima' } },
      },
      {
        id: 'ag',
        duration: 1100,
        patch: { birim: { layer: 2, name: 'datagram' }, [`blok-${id.transport}`]: { state: 'normal' }, [`blok-${id.ip}`]: block(id.ip, 'new'), katman: { layer: 'ag' } },
      },
      {
        id: 'bag',
        duration: 1100,
        patch: {
          birim: { layer: 3, name: 'cerceve' },
          [`blok-${id.ip}`]: { state: 'normal' },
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
      { id: 'kablo', duration: 1600, patch: { birim: { side: 1 }, katman: { side: 'alici' } } },
      {
        id: 'alici-bag',
        duration: 1100,
        patch: { birim: { layer: 3, name: 'cerceve', bits: 0 }, 'blok-eth': { state: 'read' }, 'blok-fcs': { state: 'read' }, katman: { layer: 'bag' } },
      },
      {
        id: 'alici-ag',
        duration: 1100,
        patch: { birim: { layer: 2, name: 'datagram' }, 'blok-eth': null, 'blok-fcs': null, [`blok-${id.ip}`]: { state: 'read' }, katman: { layer: 'ag' }, cerceve: null },
      },
      {
        id: 'alici-tasima',
        duration: 1100,
        patch: { birim: { layer: 1, name: 'segment' }, [`blok-${id.ip}`]: null, [`blok-${id.transport}`]: { state: 'read' }, katman: { layer: 'tasima' } },
      },
      {
        id: 'alici-uygulama',
        duration: 1100,
        patch: {
          birim: { layer: 0, name: 'mesaj' },
          [`blok-${id.transport}`]: null,
          [`blok-${id.app}`]: { state: 'read' },
          katman: { layer: 'uygulama' },
          'terminal-istemci': { highlight: -1 },
          'terminal-sunucu': { text: t.server.received, highlight: 1 },
        },
      },
    ],
  };
  return {
    stack,
    timeline,
    frames: { cerceve: frame },
    details: { gonderen: { ip: a.client, mac: MAC_CLIENT }, alici: { ip: a.server, mac: MAC_SERVER } },
    vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])),
  };
}
