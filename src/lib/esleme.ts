import { rectPolygon, type Rect, type SceneState, type Shape, type Timeline } from '@root101/cekirdek';
import { DATA, encodeFrame, type FrameSpec } from './cerceve.ts';
import { ADDRESS, encapFrame, encapTerminals, MAC_CLIENT, MAC_SERVER } from './kapsulleme.ts';
import { OSI_LAYERS, OSI_LESSON, osiFrame, osiTerminals } from './osi.ts';

// Model eşlemesi: solda OSI'nin yedi katmanı, sağda TCP/IP'nin dört katmanı, aralarında hangi katmanın hangisine denk
// geldiğini gösteren bantlar. Kişi bir iş seçer: web sayfası, DNS sorgusu ya da ping. O işin her katmanda kullandığı
// protokol iki modelde de yazar. Ping'de taşıma katmanı boş kalır, çünkü ICMP doğrudan IP'nin içinde taşınır.
export const TCPIP_LAYERS = ['uygulama', 'tasima', 'internet', 'ag-erisimi'] as const;
export type TcpIpLayer = (typeof TCPIP_LAYERS)[number];

// Her TCP/IP katmanının kapsadığı OSI katmanları, yukarıdan aşağı; Tanenbaum ve Wetherall, bölüm 1.4.2.
export const COVERS: Readonly<Record<TcpIpLayer, readonly (typeof OSI_LAYERS)[number][]>> = {
  uygulama: ['uygulama', 'sunum', 'oturum'],
  tasima: ['tasima'],
  internet: ['ag'],
  'ag-erisimi': ['bag', 'fiziksel'],
};

export type Job = 'web' | 'dns' | 'ping';
export const JOBS: readonly Job[] = ['web', 'dns', 'ping'];
export const MAPPING_LESSON: Job = 'web';

// Sahnede seçilebilen parçalar: osi-uygulama, tcpip-internet gibi. Kartların metinleri dil dosyasının cihazlar bölümündedir.
export const osiPart = (l: string) => `osi-${l}`;
export const tcpipPart = (l: string) => `tcpip-${l}`;
export const MAPPING_PARTS = [...OSI_LAYERS.map(osiPart), ...TCPIP_LAYERS.map(tcpipPart)];

export interface MappingSpec {
  // Her parçada o işin kullandığı protokoller; boşsa o katman bu işte kullanılmaz.
  readonly protocols: Readonly<Record<string, readonly string[]>>;
}

export interface MappingRun {
  readonly spec: MappingSpec;
  readonly timeline: Timeline;
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly vars: Readonly<Record<string, string>>;
}

// Fiziksel katmanda bakır kablo üstünde gigabit Ethernet.
const PHYSICAL = '1000BASE-T';
const PING_ID = 0x4d2a;

// İşlerin protokolleri: HTTPS isteği OSI konusundakiyle, DNS sorgusu kapsüllemedekiyle aynıdır.
const PROTOCOLS: Readonly<Record<Job, Readonly<Record<string, readonly string[]>>>> = {
  web: {
    'osi-uygulama': ['HTTP'],
    'osi-sunum': ['TLS'],
    'osi-oturum': [],
    'osi-tasima': ['TCP'],
    'osi-ag': ['IPv4'],
    'osi-bag': ['Ethernet'],
    'osi-fiziksel': [PHYSICAL],
    'tcpip-uygulama': ['HTTP', 'TLS'],
    'tcpip-tasima': ['TCP'],
    'tcpip-internet': ['IPv4'],
    'tcpip-ag-erisimi': ['Ethernet', PHYSICAL],
  },
  dns: {
    'osi-uygulama': ['DNS'],
    'osi-sunum': [],
    'osi-oturum': [],
    'osi-tasima': ['UDP'],
    'osi-ag': ['IPv4'],
    'osi-bag': ['Ethernet'],
    'osi-fiziksel': [PHYSICAL],
    'tcpip-uygulama': ['DNS'],
    'tcpip-tasima': ['UDP'],
    'tcpip-internet': ['IPv4'],
    'tcpip-ag-erisimi': ['Ethernet', PHYSICAL],
  },
  // ping bir program; uygulama protokolü yoktur. ICMP ağ katmanındadır, IP'nin yardımcısıdır.
  ping: {
    'osi-uygulama': ['ping'],
    'osi-sunum': [],
    'osi-oturum': [],
    'osi-tasima': [],
    'osi-ag': ['IPv4', 'ICMP'],
    'osi-bag': ['Ethernet'],
    'osi-fiziksel': [PHYSICAL],
    'tcpip-uygulama': ['ping'],
    'tcpip-tasima': [],
    'tcpip-internet': ['IPv4', 'ICMP'],
    'tcpip-ag-erisimi': ['Ethernet', PHYSICAL],
  },
};

export function pingFrame(): FrameSpec {
  const a = ADDRESS[4];
  return [
    { layer: 'eth', values: { dst: MAC_SERVER, src: MAC_CLIENT, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x2b10, flagsfrag: 0x4000, ttl: 64, proto: 1, src: a.client, dst: a.server } },
    // Echo isteğinde Unused alanı kimlik ve sıra numarasını taşır: kimlik 0x4d2a, sıra 1.
    { layer: 'icmp', values: { type: 8, code: 0, rest: PING_ID * 0x10000 + 1 } },
    { layer: DATA, values: { length: 56 } },
  ];
}

export const jobFrame = (job: Job): FrameSpec => (job === 'web' ? osiFrame(OSI_LESSON) : job === 'dns' ? encapFrame({ app: 'dns', ip: 4 }) : pingFrame());

// İstemcideki komut ve çıktısı; işaretli satır isteğin gittiği satırdır.
function terminal(job: Job): { title: string; text: string; highlight: number } {
  if (job === 'web') {
    const t = osiTerminals(OSI_LESSON).client;
    return { title: t.title, text: t.sent, highlight: t.highlight };
  }
  if (job === 'dns') {
    const t = encapTerminals({ app: 'dns', ip: 4 }).client;
    return { title: t.title, text: t.sent, highlight: t.highlight };
  }
  const server = ADDRESS[4].server;
  const lines = [`$ ping -c 1 ${server}`, `PING ${server} (${server}) 56(84) bytes of data.`, `64 bytes from ${server}: icmp_seq=1 ttl=64 time=0.412 ms`];
  return { title: 'ping', text: lines.join('\n'), highlight: 1 };
}

const focus = (layer: TcpIpLayer | '') => ({ kind: 'focus', layer });

export function mapping(job: Job): MappingRun {
  const frame = jobFrame(job);
  const wireshark = encodeFrame(frame).bytes.length;
  const t = terminal(job);
  const vars = {
    program: t.title,
    ip: 'IPv4',
    tasima: job === 'web' ? 'TCP' : job === 'dns' ? 'UDP' : 'ICMP',
    protoNo: job === 'web' ? 6 : job === 'dns' ? 17 : 1,
    hedefPort: job === 'web' ? 443 : job === 'dns' ? 53 : '',
    // Wireshark panelindeki son başlık; altındaki satır başlık değil, bu başlığın taşıdığı veridir.
    son: job === 'web' ? 'TLS' : job === 'dns' ? 'DNS' : 'ICMP',
    wireshark,
  };
  // İşe göre anlatımı değişen adımların kimliğinin sonunda iş adı vardır; web dersin işidir, eki yoktur.
  const of = (id: string) => (job === 'web' ? id : `${id}-${job}`);
  const timeline: Timeline = {
    initial: {
      degerler: { kind: 'vars', ...vars },
      odak: focus(''),
      cerceve: { kind: 'frame', ref: 'cerceve' },
      'terminal-istemci': { kind: 'terminal', title: t.title, text: t.text, highlight: t.highlight },
    },
    steps: [
      { id: 'iki-model', patch: {} },
      { id: of('uygulama'), duration: 1100, patch: { odak: { layer: 'uygulama' } } },
      { id: of('tasima'), duration: 1100, patch: { odak: { layer: 'tasima' } } },
      { id: job === 'ping' ? 'internet-ping' : 'internet', duration: 1100, patch: { odak: { layer: 'internet' } } },
      { id: 'ag-erisimi', duration: 1100, patch: { odak: { layer: 'ag-erisimi' } } },
      { id: 'wireshark', duration: 1100, patch: { odak: { layer: '' } } },
    ],
  };
  return {
    spec: { protocols: PROTOCOLS[job] },
    timeline,
    frames: { cerceve: frame },
    vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])),
  };
}

// O adımda öne çıkan TCP/IP katmanı; yoksa null.
export function mappingFocus(frame: SceneState): TcpIpLayer | null {
  const f = Object.values(frame).find((e) => e.kind === 'focus');
  const layer = String(f?.layer ?? '');
  return (TCPIP_LAYERS as readonly string[]).includes(layer) ? (layer as TcpIpLayer) : null;
}

// Ölçüler. Sahne telefonda da bütünüyle görünür; genişliği telefonda yazıları okunur bırakacak kadar dar tutuldu.
export const MAP = {
  width: 400,
  top: 52,
  row: 60,
  osiX: 14,
  osiWidth: 128,
  tcpX: 196,
  tcpWidth: 190,
  pad: 12,
  nameFont: 13.5,
  protoFont: 12,
  chipHeight: 18,
  chipGap: 6,
} as const;
export const mapHeight = MAP.top + OSI_LAYERS.length * MAP.row + 14;

export const osiBox = (i: number): Rect => ({ x: MAP.osiX, y: MAP.top + i * MAP.row + 5, width: MAP.osiWidth, height: MAP.row - 10 });

export function tcpBox(layer: TcpIpLayer): Rect {
  const rows = COVERS[layer].map((l) => OSI_LAYERS.indexOf(l));
  const first = Math.min(...rows);
  return { x: MAP.tcpX, y: MAP.top + first * MAP.row + 5, width: MAP.tcpWidth, height: rows.length * MAP.row - 10 };
}

// Bant: OSI kutularının sağ kenarından TCP/IP kutusunun sol kenarına; kapsadığı OSI satırları boyunca.
export function band(layer: TcpIpLayer): Rect {
  const box = tcpBox(layer);
  return { x: MAP.osiX + MAP.osiWidth, y: box.y, width: MAP.tcpX - MAP.osiX - MAP.osiWidth, height: box.height };
}

// Yazı genişlikleri: adlar kalın, protokoller eş aralıklı.
export const nameWidth = (text: string) => text.length * MAP.nameFont * 0.6;
export const protoWidth = (text: string) => text.length * MAP.protoFont * 0.6;

// TCP/IP kutusundaki protokol etiketleri: adın altında, soldan sağa.
export function chipRects(layer: TcpIpLayer, protocols: readonly string[]): { readonly text: string; readonly rect: Rect }[] {
  const box = tcpBox(layer);
  let x = box.x + MAP.pad;
  return protocols.map((text) => {
    const rect = { x, y: box.y + 27, width: protoWidth(text) + 12, height: MAP.chipHeight };
    x += rect.width + MAP.chipGap;
    return { text, rect };
  });
}

export const tcpNameRect = (layer: TcpIpLayer, name: string): Rect => {
  const box = tcpBox(layer);
  return { x: box.x + MAP.pad, y: box.y + 8, width: nameWidth(name), height: MAP.nameFont };
};

// Çakışma ve taşma testi için şekiller: kutular, bantlar, adlar ve etiketler. Ad ve etiketler kendi kutularının içindedir;
// test onları kutuyla değil birbirleriyle karşılaştırır.
export function mappingShapes(spec: MappingSpec, names: Readonly<Record<string, string>>): { boxes: Shape[]; inner: Readonly<Record<string, Shape[]>> } {
  const boxes: Shape[] = [
    ...OSI_LAYERS.map((l, i) => ({ id: osiPart(l), parts: [rectPolygon(osiBox(i))] })),
    ...TCPIP_LAYERS.map((l) => ({ id: tcpipPart(l), parts: [rectPolygon(tcpBox(l))] })),
    ...TCPIP_LAYERS.map((l) => ({ id: `bant-${l}`, parts: [rectPolygon(band(l), -0.5)] })),
  ];
  const inner = Object.fromEntries(
    TCPIP_LAYERS.map((l) => [
      l,
      [
        { id: `ad-${l}`, parts: [rectPolygon(tcpNameRect(l, names[tcpipPart(l)] ?? l))] },
        ...chipRects(l, spec.protocols[tcpipPart(l)] ?? []).map((c, i) => ({ id: `etiket-${l}-${i}`, parts: [rectPolygon(c.rect, -0.5)] })),
      ],
    ]),
  );
  return { boxes, inner };
}
