import type { Timeline } from '@root101/cekirdek';
import { DATA, encodeFrame, textBytes, type FrameSpec } from './cerceve.ts';
import { ADDRESS, hostOf, httpRequest, LOG_TIME, MAC_CLIENT, MAC_SERVER } from './kapsulleme.ts';
import type { StackRun, StackSpec } from './yigin.ts';

// OSI modeli konusunun adımları. Ders, kapsüllemedeki aynı yerel ağda A bilgisayarının web sunucusuna gönderdiği
// HTTPS isteğidir. Kişi sunum katmanında TLS'yi kapatıp isteği düz HTTP ile, ağ katmanında IPv6 ile gönderebilir;
// bir katman değişince diğerlerinin aynı kaldığını görür.
export const OSI_LAYERS = ['uygulama', 'sunum', 'oturum', 'tasima', 'ag', 'bag', 'fiziksel'] as const;

export interface OsiParams {
  readonly tls: boolean;
  readonly ip: 4 | 6;
}

export const OSI_LESSON: OsiParams = { tls: true, ip: 4 };

const PORT = { client: 51522, https: 443, http: 80 };
// TLS 1.3'te şifreli veri mesajdan 17 bayt uzundur: sonuna 1 baytlık gerçek tür ve 16 baytlık doğrulama etiketi gelir.
// curl'ün anlaştığı şifre TLS_AES_256_GCM_SHA384; AES-GCM'nin etiketi 16 bayttır.
const TLS_OVERHEAD = 17;
const TLS_HEADER = 5;

// Şifreli verinin baytları. Gerçek bir anahtar yok; her derlemede aynı çıkan sözde rastgele baytlar kullanılır.
function cipherBytes(n: number): number[] {
  let s = 0x2f6fd0;
  return Array.from({ length: n }, () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s >>> 24;
  });
}

export function osiFrame(p: OsiParams): FrameSpec {
  const a = ADDRESS[p.ip];
  const request = httpRequest(p.ip);
  return [
    { layer: 'eth', values: { dst: MAC_SERVER, src: MAC_CLIENT, type: p.ip === 6 ? 0x86dd : 0x0800 } },
    p.ip === 6
      ? { layer: 'ipv6', values: { vtcfl: (6 * 2 ** 28 + 0x0b7e2) >>> 0, nh: 6, hlim: 64, src: a.client, dst: a.server } }
      : { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x1c52, flagsfrag: 0x4000, ttl: 64, proto: 6, src: a.client, dst: a.server } },
    {
      layer: 'tcp',
      values: { sport: PORT.client, dport: p.tls ? PORT.https : PORT.http, seq: 2841900517, ack: 709113402, flags: 0x018, win: 64240, urg: 0 },
    },
    ...(p.tls
      ? [
          { layer: 'tls', values: { type: 23, version: 0x0303, app: 'Hypertext Transfer Protocol' } },
          { layer: DATA, values: { bytes: cipherBytes(textBytes(request).length + TLS_OVERHEAD).join(','), title: 'Encrypted Application Data', field: 'Data' } },
        ]
      : [{ layer: DATA, values: { text: request, title: 'Hypertext Transfer Protocol' } }]),
  ];
}

// İstemcide curl, sunucuda nginx'in erişim günlüğü. HTTPS'te curl --http1.1 ile çağrılır; yoksa sunucuyla HTTP/2'de
// anlaşabilir ve istek metin olmaz. Sunucunun sertifikası yerel ağın kendi sertifika otoritesinden, ca.pem ile doğrulanır.
export function osiTerminals(p: OsiParams) {
  const a = ADDRESS[p.ip];
  const host = hostOf(p.ip);
  const port = p.tls ? PORT.https : PORT.http;
  const cmd = p.tls ? `$ curl -v --http1.1 --cacert ca.pem https://${host}/` : `$ curl -v http://${host}/`;
  const sent = [
    cmd,
    `*   Trying ${host}:${port}...`,
    `* Connected to ${a.server} (${a.server}) port ${port}`,
    ...(p.tls ? ['* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384'] : []),
    '> GET / HTTP/1.1',
    `> Host: ${host}`,
    '> User-Agent: curl/8.5.0',
    '> Accept: */*',
    '>',
  ];
  const log = '$ sudo tail -f /var/log/nginx/access.log';
  return {
    client: { title: 'curl', start: cmd, sent: sent.join('\n'), highlight: p.tls ? 4 : 3 },
    server: { title: 'nginx', start: log, received: `${log}\n${a.client} - - ${LOG_TIME.nginx} "GET / HTTP/1.1" 200 615 "-" "curl/8.5.0"` },
  };
}

const block = (id: string, state: 'new' | 'read' | 'normal') => ({ kind: 'block', block: id, state });
const pdu = (side: number, layer: number, name: string, bits = 0) => ({ kind: 'pdu', side, layer, name, bits });
const active = (side: 'gonderen' | 'alici', layer: string) => ({ kind: 'active', side, layer });

export function osi(p: OsiParams): StackRun {
  const frame = osiFrame(p);
  const { spans } = encodeFrame(frame);
  const size = (from: number, to = from) => spans.filter((s) => s.layer >= from && s.layer <= to).reduce((n, s) => n + s.end - s.start, 0);
  const request = textBytes(httpRequest(p.ip)).length;
  const sizes = { eth: size(0), ip: size(1), tcp: size(2), top: size(3, frame.length - 1) };
  const ipId = p.ip === 6 ? 'ip6' : 'ip';
  // TLS varsa sunum katmanı HTTP isteğini şifreleyip bir TLS kaydına çevirir: alt katmanlar artık yalnızca kaydı görür.
  // Kayıt, 5 baytlık başlık ve şifreli veridir. TLS yoksa sunum katmanı bir şey eklemez, istek olduğu gibi iner.
  const top = p.tls ? 'tls' : 'http';
  const stack: StackSpec = {
    layers: OSI_LAYERS,
    blocks: [
      { id: 'eth', name: 'Eth', bytes: sizes.eth, layer: 'bag' },
      { id: ipId, name: p.ip === 6 ? 'IPv6' : 'IPv4', bytes: sizes.ip, layer: 'ag' },
      { id: 'tcp', name: 'TCP', bytes: sizes.tcp, layer: 'tasima' },
      ...(p.tls ? [{ id: 'tls', name: 'TLS', bytes: sizes.top, layer: 'sunum' }] : []),
      { id: 'http', name: 'HTTP', bytes: request, layer: 'uygulama' },
      { id: 'fcs', name: 'FCS', bytes: 4, layer: 'bag' },
    ],
    dataBlock: 'http',
    // Çerçevenin ilk üç baytı, hedef MAC adresinin başı: 00 1b 21.
    bits: '00000000 00011011 00100001 …',
  };
  const a = ADDRESS[p.ip];
  const t = osiTerminals(p);
  const wireshark = sizes.eth + sizes.ip + sizes.tcp + sizes.top;
  // Adım metinlerindeki değerler; hepsi dilden bağımsızdır.
  const vars = {
    istemci: t.client.title,
    sunucu: t.server.title,
    url: `${p.tls ? 'https' : 'http'}://${hostOf(p.ip)}/`,
    protokol: p.tls ? 'HTTPS' : 'HTTP',
    veri: request,
    sifreli: request + TLS_OVERHEAD,
    kayit: sizes.top,
    tlsBaslik: TLS_HEADER,
    hedefPort: p.tls ? PORT.https : PORT.http,
    kaynakPort: PORT.client,
    ipAd: p.ip === 6 ? 'IPv6' : 'IPv4',
    ipBayt: sizes.ip,
    kaynak: a.client,
    hedef: a.server,
    cerceve: wireshark + 4,
    wireshark,
  };
  // TLS yoksa sunum ve oturum adımlarının anlatımı farklıdır; bu adımların kimliği -duz ile biter.
  const plain = p.tls ? '' : '-duz';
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
          birim: pdu(0, 0, 'veri'),
          'blok-http': block('http', 'new'),
          katman: active('gonderen', 'uygulama'),
          'terminal-istemci': { text: t.client.sent, highlight: t.client.highlight },
        },
      },
      {
        id: `sunum${plain}`,
        duration: 1100,
        patch: {
          birim: { layer: 1 },
          ...(p.tls ? { 'blok-http': null, 'blok-tls': block('tls', 'new') } : { 'blok-http': { state: 'normal' } }),
          katman: { layer: 'sunum' },
        },
      },
      {
        id: `oturum${plain}`,
        duration: 1100,
        patch: { birim: { layer: 2 }, [`blok-${top}`]: { state: 'normal' }, katman: { layer: 'oturum' } },
      },
      {
        id: 'tasima',
        duration: 1100,
        patch: { birim: { layer: 3, name: 'segment' }, 'blok-tcp': block('tcp', 'new'), katman: { layer: 'tasima' } },
      },
      {
        id: 'ag',
        duration: 1100,
        patch: { birim: { layer: 4, name: 'paket' }, 'blok-tcp': { state: 'normal' }, [`blok-${ipId}`]: block(ipId, 'new'), katman: { layer: 'ag' } },
      },
      {
        id: 'bag',
        duration: 1100,
        patch: {
          birim: { layer: 5, name: 'cerceve' },
          [`blok-${ipId}`]: { state: 'normal' },
          'blok-eth': block('eth', 'new'),
          'blok-fcs': block('fcs', 'new'),
          katman: { layer: 'bag' },
          cerceve: { kind: 'frame', ref: 'cerceve' },
        },
      },
      {
        id: 'fiziksel',
        duration: 1100,
        patch: { birim: { layer: 6, name: 'bitler', bits: 1 }, 'blok-eth': { state: 'normal' }, 'blok-fcs': { state: 'normal' }, katman: { layer: 'fiziksel' } },
      },
      { id: 'kablo', duration: 1600, patch: { birim: { side: 1 }, katman: { side: 'alici' } } },
      {
        id: 'alici-bag',
        duration: 1100,
        patch: { birim: { layer: 5, name: 'cerceve', bits: 0 }, 'blok-eth': { state: 'read' }, 'blok-fcs': { state: 'read' }, katman: { layer: 'bag' } },
      },
      {
        id: 'alici-ag',
        duration: 1100,
        patch: { birim: { layer: 4, name: 'paket' }, 'blok-eth': null, 'blok-fcs': null, [`blok-${ipId}`]: { state: 'read' }, katman: { layer: 'ag' }, cerceve: null },
      },
      {
        id: 'alici-tasima',
        duration: 1100,
        patch: { birim: { layer: 3, name: 'segment' }, [`blok-${ipId}`]: null, 'blok-tcp': { state: 'read' }, katman: { layer: 'tasima' } },
      },
      {
        id: `alici-oturum${plain}`,
        duration: 1100,
        patch: { birim: { layer: 2, name: 'veri' }, 'blok-tcp': null, katman: { layer: 'oturum' } },
      },
      {
        id: `alici-sunum${plain}`,
        duration: 1100,
        patch: { birim: { layer: 1 }, ...(p.tls ? { 'blok-tls': { state: 'read' } } : {}), katman: { layer: 'sunum' } },
      },
      {
        id: 'alici-uygulama',
        duration: 1100,
        patch: {
          birim: { layer: 0 },
          ...(p.tls ? { 'blok-tls': null, 'blok-http': block('http', 'read') } : { 'blok-http': { state: 'read' } }),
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
