import type { Step, Timeline } from '@root101/cekirdek';
import { DATA, type FrameSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';

// VLAN ve trunk: iki switch, aralarında trunk; SW1'e trunk ile bağlı bir router, her switch'te iki bilgisayar.
// Her access portu bir VLAN'dadır; switch çerçeveyi yalnızca o VLAN'ın portlarına iletir. Trunk birden çok VLAN'ı
// taşır ve çerçeveye 802.1Q etiketi koyar, native VLAN'ınkiler etiketsiz gider. Router her VLAN için bir alt
// arayüzle VLAN'lar arasında yönlendirir. Bilgisayarların IP adresi bulundukları VLAN'ın ağından gelir.
export type HostId = 'a' | 'b' | 'c' | 'd';
export type SwitchId = 'sw1' | 'sw2';
export type NodeId = HostId | SwitchId | 'router';
export type AccessVlan = 10 | 20;
export type NativeVlan = 1 | 10 | 20;
export type Allowed = '10,20' | '10' | '20';
export type LinkId = 'kablo-a' | 'kablo-b' | 'kablo-c' | 'kablo-d' | 'trunk' | 'trunk-router';

export const HOSTS: readonly HostId[] = ['a', 'b', 'c', 'd'];
export const SWITCHES: readonly SwitchId[] = ['sw1', 'sw2'];
export const ACCESS_VLANS: readonly AccessVlan[] = [10, 20];
export const NATIVE_VLANS: readonly NativeVlan[] = [1, 10, 20];
export const ALLOWED: readonly Allowed[] = ['10,20', '10', '20'];

export interface VlanParams {
  // Her bilgisayarın bağlı olduğu access portunun VLAN'ı.
  readonly access: Readonly<Record<HostId, AccessVlan>>;
  // SW1 ile SW2 arasındaki trunk'ta izinli VLAN'lar; iki uçta aynıdır.
  readonly allowed: Allowed;
  // Trunk'ın iki ucundaki native VLAN; etiketsiz çerçeveler bu VLAN'a sayılır.
  readonly native: Readonly<Record<SwitchId, NativeVlan>>;
}

// Yayın: ARP isteği; ask verilmezse gönderen ağ geçidini sorar. Ping: yalnızca istek yolu çizilir.
export type VlanAction = { readonly kind: 'broadcast'; readonly from: HostId; readonly ask?: HostId } | { readonly kind: 'ping'; readonly from: HostId; readonly to: HostId };

export const VLAN_LESSON: VlanParams = { access: { a: 10, b: 20, c: 10, d: 20 }, allowed: '10,20', native: { sw1: 1, sw2: 1 } };
// Derste önce A, C'nin MAC adresini ARP ile sorar; sonra başka VLAN'daki D'ye ping gönderir.
export const LESSON_ACTIONS: readonly VlanAction[] = [
  { kind: 'broadcast', from: 'a', ask: 'c' },
  { kind: 'ping', from: 'a', to: 'd' },
];
export const LAB_START: VlanAction = { kind: 'broadcast', from: 'a' };

export const MAC: Readonly<Record<HostId | 'router', string>> = {
  a: '3c:22:fb:41:0a:11',
  b: '3c:22:fb:41:0b:12',
  c: 'f0:18:98:5e:0c:13',
  d: 'f0:18:98:5e:0d:14',
  router: '00:1e:7a:33:c2:01',
};
const HOST_NUMBER: Readonly<Record<HostId, number>> = { a: 11, b: 12, c: 13, d: 14 };
export const BROADCAST = 'ff:ff:ff:ff:ff:ff';
export const hostIp = (h: HostId, vlan: number) => `192.168.${vlan}.${HOST_NUMBER[h]}`;
export const gatewayOf = (vlan: number) => `192.168.${vlan}.1`;
const vlanOfIp = (ip: string) => Number(ip.split('.')[2]);

export const HOST_SWITCH: Readonly<Record<HostId, SwitchId>> = { a: 'sw1', b: 'sw1', c: 'sw2', d: 'sw2' };
export const ACCESS_PORT: Readonly<Record<HostId, string>> = { a: 'Fa0/1', b: 'Fa0/2', c: 'Fa0/1', d: 'Fa0/2' };
export const TRUNK_PORT = 'Gi0/1';
export const ROUTER_PORT = 'Gi0/2';
// Router'ın trunk'ı yalnızca alt arayüzü olan VLAN'ları taşır; native VLAN'ı 1'dir.
const ROUTER_VLANS: readonly number[] = [10, 20];

export interface Port {
  readonly name: string;
  readonly link: LinkId;
  readonly peer: NodeId;
}

export function portsOf(sw: SwitchId): Port[] {
  const access = HOSTS.filter((h) => HOST_SWITCH[h] === sw).map((h): Port => ({ name: ACCESS_PORT[h], link: `kablo-${h}`, peer: h }));
  const trunk: Port = { name: TRUNK_PORT, link: 'trunk', peer: sw === 'sw1' ? 'sw2' : 'sw1' };
  return sw === 'sw1' ? [...access, trunk, { name: ROUTER_PORT, link: 'trunk-router', peer: 'router' }] : [...access, trunk];
}

export const allowedOf = (p: VlanParams, link: LinkId): readonly number[] => (link === 'trunk' ? p.allowed.split(',').map(Number) : ROUTER_VLANS);
export const nativeOf = (p: VlanParams, node: NodeId, link: LinkId): number => (link === 'trunk' && (node === 'sw1' || node === 'sw2') ? p.native[node] : 1);
const isSwitch = (n: NodeId): n is SwitchId => n === 'sw1' || n === 'sw2';
const isHost = (n: NodeId): n is HostId => (HOSTS as readonly string[]).includes(n);

interface Packet {
  readonly proto: 'arp' | 'icmp';
  readonly srcMac: string;
  readonly dstMac: string;
  readonly srcIp: string;
  // ARP isteğinde sorulan adres, ping'de hedef IP.
  readonly dstIp: string;
  readonly ttl: number;
}

// forward: switch'e varır ve iletilir; accept: çerçeve alıcının kendisi içindir; ignore: hedef MAC alıcınınki değildir;
// drop: karşı uç çerçeveyi kabul etmez; blocked: switch çerçeveyi bu porttan hiç göndermez.
export type Outcome = 'forward' | 'accept' | 'ignore' | 'drop' | 'blocked';

export interface Hop {
  readonly wave: number;
  readonly link: LinkId;
  readonly from: NodeId;
  readonly to: NodeId;
  // Gönderen uçta çerçevenin VLAN'ı.
  readonly vlan: number;
  // Kablodaki 802.1Q etiketi; etiketsizse null.
  readonly tag: number | null;
  readonly frame: string;
  readonly outcome: Outcome;
  // Karşı switch'in çerçeveyi koyduğu VLAN; yalnızca forward'da.
  readonly arrived: number | null;
  // Switch hedef MAC'i o VLAN'ın tablosunda bulamayıp bütün portlara gönderdi.
  readonly flooded: boolean;
}

export interface VlanRun {
  readonly params: VlanParams;
  readonly action: VlanAction;
  readonly hops: readonly Hop[];
  readonly waves: number;
  readonly frames: Readonly<Record<string, FrameSpec>>;
}

function frameSpec(pk: Packet, tag: number | null): FrameSpec {
  const type = pk.proto === 'arp' ? 0x0806 : 0x0800;
  const head: FrameSpec =
    tag === null
      ? [{ layer: 'eth', values: { dst: pk.dstMac, src: pk.srcMac, type } }]
      : [
          { layer: 'eth', values: { dst: pk.dstMac, src: pk.srcMac, type: 0x8100 } },
          { layer: 'dot1q', values: { tci: tag, type } },
        ];
  if (pk.proto === 'arp') {
    return [
      ...head,
      {
        layer: 'arp',
        values: { htype: 1, ptype: 0x0800, hlen: 6, plen: 4, opcode: 1, sha: pk.srcMac, spa: pk.srcIp, tha: '00:00:00:00:00:00', tpa: pk.dstIp },
      },
    ];
  }
  return [
    ...head,
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x4d21, flagsfrag: 0x4000, ttl: pk.ttl, proto: 1, src: pk.srcIp, dst: pk.dstIp } },
    { layer: 'icmp', values: { type: 8, code: 0, rest: 0x2b170001 } },
    { layer: DATA, values: { length: 56 } },
  ];
}

// Switch'in VLAN'a göre MAC tablosu: önceki trafikten öğrenildiği varsayılır. Cihaz o VLAN'da değilse ya da
// ona giden trunk o VLAN'ı taşımıyorsa kayıt yoktur.
function locate(p: VlanParams, sw: SwitchId, vlan: number, mac: string): Port | null {
  const ports = portsOf(sw);
  const trunk = ports.find((x) => x.link === 'trunk') as Port;
  const carries = allowedOf(p, 'trunk').includes(vlan);
  if (mac === MAC.router) {
    if (!ROUTER_VLANS.includes(vlan)) return null;
    if (sw === 'sw1') return ports.find((x) => x.link === 'trunk-router') ?? null;
    return carries ? trunk : null;
  }
  const h = HOSTS.find((x) => MAC[x] === mac);
  if (!h || p.access[h] !== vlan) return null;
  if (HOST_SWITCH[h] === sw) return ports.find((x) => x.peer === h) ?? null;
  return carries ? trunk : null;
}

interface Arrival {
  readonly node: SwitchId | 'router';
  readonly vlan: number;
  readonly via: LinkId;
  readonly pk: Packet;
}

export function simulate(p: VlanParams, action: VlanAction, prefix = 'f'): VlanRun {
  const hops: Hop[] = [];
  const frames: Record<string, FrameSpec> = {};
  const refs = new Map<string, string>();
  const refOf = (pk: Packet, tag: number | null) => {
    const key = JSON.stringify([pk, tag]);
    let ref = refs.get(key);
    if (!ref) {
      ref = `${prefix}${refs.size + 1}`;
      refs.set(key, ref);
      frames[ref] = frameSpec(pk, tag);
    }
    return ref;
  };

  const from = action.from;
  const v0 = p.access[from];
  const pk: Packet =
    action.kind === 'broadcast'
      ? { proto: 'arp', srcMac: MAC[from], dstMac: BROADCAST, srcIp: hostIp(from, v0), dstIp: action.ask ? hostIp(action.ask, p.access[action.ask]) : gatewayOf(v0), ttl: 64 }
      : {
          proto: 'icmp',
          srcMac: MAC[from],
          // Hedef aynı ağdaysa çerçeve doğrudan ona, değilse ağ geçidine, yani router'a gider.
          dstMac: p.access[action.to] === v0 ? MAC[action.to] : MAC.router,
          srcIp: hostIp(from, v0),
          dstIp: hostIp(action.to, p.access[action.to]),
          ttl: 64,
        };

  const first = HOST_SWITCH[from];
  hops.push({ wave: 0, link: `kablo-${from}`, from, to: first, vlan: v0, tag: null, frame: refOf(pk, null), outcome: 'forward', arrived: v0, flooded: false });
  let queue: Arrival[] = [{ node: first, vlan: v0, via: `kablo-${from}`, pk }];

  for (let wave = 1; queue.length > 0; wave++) {
    if (wave > 12) throw new Error('VLAN benzetimi bitmedi');
    const next: Arrival[] = [];
    for (const at of queue) {
      if (at.node === 'router') {
        // Router hedef IP'nin ağına bakar, paketi o VLAN'ın alt arayüzünden etiketli gönderir; TTL bir azalır.
        const out = vlanOfIp(at.pk.dstIp);
        const target = HOSTS.find((h) => hostIp(h, p.access[h]) === at.pk.dstIp);
        if (!target || !ROUTER_VLANS.includes(out)) continue;
        const routed: Packet = { ...at.pk, srcMac: MAC.router, dstMac: MAC[target], ttl: at.pk.ttl - 1 };
        hops.push({ wave, link: 'trunk-router', from: 'router', to: 'sw1', vlan: out, tag: out, frame: refOf(routed, out), outcome: 'forward', arrived: out, flooded: false });
        next.push({ node: 'sw1', vlan: out, via: 'trunk-router', pk: routed });
        continue;
      }
      const sw = at.node;
      const known = at.pk.dstMac === BROADCAST ? null : locate(p, sw, at.vlan, at.pk.dstMac);
      const flooded = at.pk.dstMac !== BROADCAST && known === null;
      // Yayında ve tabloda olmayan hedefte switch çerçeveyi VLAN'ın geldiği port dışındaki bütün portlarına gönderir.
      const out = known ? [known] : portsOf(sw).filter((x) => x.link !== at.via && (!isHost(x.peer) || p.access[x.peer] === at.vlan));
      for (const port of out) {
        if (port.link === at.via) continue;
        const base = { wave, link: port.link, from: sw as NodeId, to: port.peer, vlan: at.vlan, flooded };
        if (isHost(port.peer)) {
          const mine = at.pk.dstMac === BROADCAST || at.pk.dstMac === MAC[port.peer];
          hops.push({ ...base, tag: null, frame: refOf(at.pk, null), outcome: mine ? 'accept' : 'ignore', arrived: null });
          continue;
        }
        const allowed = allowedOf(p, port.link);
        if (!allowed.includes(at.vlan)) {
          hops.push({ ...base, tag: null, frame: refOf(at.pk, null), outcome: 'blocked', arrived: null });
          continue;
        }
        const tag = at.vlan === nativeOf(p, sw, port.link) ? null : at.vlan;
        const frame = refOf(at.pk, tag);
        if (isSwitch(port.peer)) {
          // Karşı switch etiketsiz çerçeveyi kendi native VLAN'ına koyar; iki uçta native VLAN farklıysa çerçeve VLAN değiştirir.
          const arrived = tag === null ? nativeOf(p, port.peer, port.link) : tag;
          if (!allowed.includes(arrived)) {
            hops.push({ ...base, tag, frame, outcome: 'drop', arrived: null });
            continue;
          }
          hops.push({ ...base, tag, frame, outcome: 'forward', arrived });
          next.push({ node: port.peer, vlan: arrived, via: port.link, pk: at.pk });
          continue;
        }
        // Router: etiketsiz çerçeve native VLAN 1'e düşer ve onun alt arayüzü yoktur.
        if (tag === null) {
          hops.push({ ...base, tag, frame, outcome: 'drop', arrived: null });
          continue;
        }
        const mine = at.pk.dstMac === BROADCAST || at.pk.dstMac === MAC.router;
        hops.push({ ...base, tag, frame, outcome: mine ? 'accept' : 'ignore', arrived: null });
        if (at.pk.dstMac === MAC.router) next.push({ node: 'router', vlan: tag, via: port.link, pk: at.pk });
      }
    }
    queue = next;
  }
  return { params: p, action, hops, waves: Math.max(...hops.map((h) => h.wave)) + 1, frames };
}

// Çerçeveyi kendisi için alan cihazlar; ping'de hedef, yayında yayını alanlar.
export const receivers = (run: VlanRun): NodeId[] => run.hops.filter((h) => h.outcome === 'accept').map((h) => h.to);
export const reached = (run: VlanRun) => (run.action.kind === 'ping' ? receivers(run).includes(run.action.to) : receivers(run).length > 0);

// Sahnenin oynattığı gönderimler: her biri sırayla, kendi dalgalarıyla. Saat bir dalga boyunca bir birim ilerler.
export interface PlacedHop extends Hop {
  readonly index: number;
  // Dalganın saatteki başlangıcı; gönderim [at, at + 1] aralığında kabloda ilerler.
  readonly at: number;
  readonly group: number;
}

export interface VlanPlan {
  readonly params: VlanParams;
  readonly hops: readonly PlacedHop[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly end: number;
}

export function plan(runs: readonly VlanRun[]): VlanPlan {
  const hops: PlacedHop[] = [];
  let offset = 0;
  runs.forEach((run, group) => {
    for (const h of run.hops) hops.push({ ...h, index: hops.length, at: offset + h.wave, group });
    offset += run.waves;
  });
  return { params: runs[0]?.params ?? VLAN_LESSON, hops, frames: Object.assign({}, ...runs.map((r) => r.frames)), end: offset };
}

// Saatin gösterdiği dalga ve onun içindeki ilerleme. Saat 0 başlangıçtır, hiçbir çerçeve yoktur.
export function waveAt(now: number): { wave: number; progress: number } {
  if (now <= 0) return { wave: -1, progress: 0 };
  const wave = Math.ceil(now) - 1;
  return { wave, progress: now - wave };
}

export const STEP_MS = 1400;

const clockSteps = (ids: readonly string[]): Step[] => ids.map((id, i) => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } }));
const clockTimeline = (ids: readonly string[]): Timeline => ({ initial: { saat: { kind: 'clock', now: 0 } }, steps: clockSteps(ids) });

// Dersin adımları: önce kurulum, sonra her dalga bir adım.
export const LESSON_STEPS = ['kurulum', 'yayin', 'etiket', 'etiket-cikar', 'gecit', 'router-alir', 'yonlendirir', 'trunk-yirmi', 'teslim'] as const;

export function lesson() {
  const p = plan(LESSON_ACTIONS.map((a, i) => simulate(VLAN_LESSON, a, `ders${i + 1}-`)));
  if (p.end !== LESSON_STEPS.length - 1) throw new Error(`Dersin dalga sayısı adımlarla uyuşmuyor: ${p.end}`);
  return { plan: p, timeline: clockTimeline(LESSON_STEPS) };
}

// Deneyin adım metinleri: her dalga kendi olaylarından yazılır. Anahtarlar src/i18n/vlan-deney.ts'tedir.
const dev = (id: NodeId) => `@${id}`;
const list = (ids: readonly NodeId[]) => ids.map(dev).join('|');
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function startText(run: VlanRun): LabText {
  const { params: p, action: a } = run;
  const v = p.access[a.from];
  const body: TextPart[] = [];
  if (a.kind === 'broadcast') {
    body.push(part('basla-yayin', { from: dev(a.from), vlan: v, ip: hostIp(a.from, v), ask: gatewayOf(v) }));
  } else {
    const same = p.access[a.to] === v;
    body.push(part(same ? 'basla-ping' : 'basla-ping-gecit', { from: dev(a.from), to: dev(a.to), ip: hostIp(a.from, v), dst: hostIp(a.to, p.access[a.to]), vlan: v }));
  }
  if (p.allowed !== '10,20') body.push(part('ayar-izinli', { vlans: p.allowed.replace(',', '|') }));
  if (p.native.sw1 !== p.native.sw2) body.push(part('ayar-native-farkli', { a: p.native.sw1, b: p.native.sw2 }));
  else if (p.native.sw1 !== 1) body.push(part('ayar-native', { vlan: p.native.sw1 }));
  return { title: part(a.kind === 'broadcast' ? 'b-basla-yayin' : 'b-basla-ping', { from: dev(a.from) }), body };
}

function waveText(run: VlanRun, wave: number): LabText {
  const hops = run.hops.filter((h) => h.wave === wave);
  const body: TextPart[] = [];
  const senders = [...new Set(hops.map((h) => h.from))];
  for (const s of senders) {
    const out = hops.filter((h) => h.from === s);
    const first = out[0] as Hop;
    if (isHost(s)) {
      body.push(part('gonder', { from: dev(s), sw: dev(first.to), port: ACCESS_PORT[s], vlan: first.vlan }));
      continue;
    }
    if (s === 'router') {
      body.push(part('router-yonlendir', { vlan: first.vlan, to: run.action.kind === 'ping' ? dev(run.action.to) : '' }));
      continue;
    }
    const vlan = first.vlan;
    if (first.flooded) body.push(part('sw-bilinmiyor', { sw: dev(s), vlan }));
    else if (run.action.kind === 'broadcast') body.push(part('sw-yayin', { sw: dev(s), vlan }));
    const accept = out.filter((h) => isHost(h.to) && h.outcome === 'accept').map((h) => h.to);
    const ignore = out.filter((h) => isHost(h.to) && h.outcome === 'ignore').map((h) => h.to);
    if (accept.length + ignore.length > 0) body.push(part('sw-access', { sw: dev(s), vlan, hosts: list([...accept, ...ignore]) }));
    for (const h of out.filter((x) => !isHost(x.to))) {
      const port = portsOf(s).find((x) => x.link === h.link)?.name ?? '';
      if (h.outcome === 'blocked') {
        body.push(part('sw-izinsiz', { sw: dev(s), port, vlan }));
        continue;
      }
      body.push(part(h.tag === null ? 'sw-trunk-native' : 'sw-trunk-etiket', { sw: dev(s), port, vlan }));
      if (h.to === 'router') {
        if (h.outcome === 'drop') body.push(part('router-native'));
        else if (h.outcome === 'accept') body.push(part(run.action.kind === 'broadcast' ? 'router-yayin' : sameNetwork(run, vlan) ? 'router-alir-ayni' : 'router-alir', { vlan }));
        else body.push(part('router-atar', { vlan }));
        continue;
      }
      if (h.outcome === 'drop') {
        body.push(part('karsi-izinsiz', { sw: dev(h.to), vlan: h.tag ?? nativeOf(run.params, h.to, h.link) }));
        continue;
      }
      body.push(part(h.tag === null ? 'karsi-native' : 'karsi-etiket', { sw: dev(h.to), vlan: h.arrived ?? vlan }));
      if (h.arrived !== null && h.arrived !== vlan) body.push(part('sizinti', { a: vlan, b: h.arrived }));
      // Karşı switch'in bu VLAN'da çerçeveyi gönderecek portu yoksa çerçeve orada kalır.
      if (!run.hops.some((x) => x.wave === wave + 1 && x.from === h.to)) body.push(part('sw-kimse', { sw: dev(h.to), vlan: h.arrived ?? vlan }));
    }
    if (ignore.length > 0) body.push(part('atar', { hosts: list(ignore) }));
  }
  if (wave === run.waves - 1) body.push(closing(run));
  return { title: waveTitle(run, hops), body };
}

// Ping'in hedefi, router'ın çerçeveyi aldığı VLAN'ın ağında mı? Ancak native VLAN sızıntısıyla olur.
const sameNetwork = (run: VlanRun, vlan: number) => run.action.kind === 'ping' && run.params.access[run.action.to] === vlan;

function waveTitle(run: VlanRun, hops: readonly Hop[]): TextPart {
  const sender = hops[0]?.from;
  if (sender && isHost(sender)) return part('b-gonder', { from: dev(sender) });
  if (sender === 'router') {
    // Router paketi geldiği alt arayüzün VLAN'ından hedefin VLAN'ına geçirir.
    const inbound = run.hops.find((h) => h.to === 'router' && h.outcome === 'accept')?.tag;
    const out = hops[0]?.vlan;
    // Sızıntıyla hedefin kendi VLAN'ından gelen paket aynı alt arayüzden geri çıkar; iki VLAN arasında yönlendirme yoktur.
    if (inbound === out) return part('b-yonlendir-ayni', { vlan: out ?? '' });
    return part('b-yonlendir', { a: inbound ?? '', b: out ?? '' });
  }
  if (hops.some((h) => h.arrived !== null && h.arrived !== h.vlan)) return part('b-sizinti');
  if (hops.some((h) => h.outcome === 'blocked' || h.outcome === 'drop')) return part('b-durur');
  const accept = hops.filter((h) => h.outcome === 'accept').map((h) => h.to);
  const trunk = hops.find((h) => h.outcome === 'forward' && isSwitch(h.to));
  if (trunk) return trunk.tag === null ? part('b-etiketsiz') : part('b-etiket', { vlan: trunk.tag });
  if (accept.length > 0) return part('b-alir', { hosts: list(accept) });
  return part('b-atar');
}

function closing(run: VlanRun): TextPart {
  const got = receivers(run);
  if (run.action.kind === 'ping') return part(got.includes(run.action.to) ? 'son-ulasti' : 'son-ulasmadi', { to: dev(run.action.to) });
  return got.length > 0 ? part('son-yayin', { hosts: list(got) }) : part('son-yayin-kimse');
}

export interface VlanLab {
  readonly run: VlanRun;
  readonly plan: VlanPlan;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

// Deney: ayarlar ve bir işlem; ilk adım ayarları anlatır, sonra her dalga bir adım.
export function experiment(p: VlanParams, action: VlanAction, prefix = 'deney-'): VlanLab {
  const run = simulate(p, action, prefix);
  const ids = ['deney-basla', ...Array.from({ length: run.waves }, (_, i) => `deney-dalga-${i + 1}`)];
  return { run, plan: plan([run]), timeline: clockTimeline(ids), texts: [startText(run), ...Array.from({ length: run.waves }, (_, i) => waveText(run, i))] };
}

export const sameParams = (p: VlanParams, q: VlanParams) =>
  HOSTS.every((h) => p.access[h] === q.access[h]) && p.allowed === q.allowed && p.native.sw1 === q.native.sw1 && p.native.sw2 === q.native.sw2;

export const sameAction = (a: VlanAction, b: VlanAction) => a.kind === b.kind && a.from === b.from && (a.kind !== 'ping' || (b.kind === 'ping' && a.to === b.to));

// Deneyin bütün birleşimleri; testler her birini çalıştırır.
export function labVariants(): { params: VlanParams; action: VlanAction }[] {
  const out: { params: VlanParams; action: VlanAction }[] = [];
  const accesses = HOSTS.reduce<Record<HostId, AccessVlan>[]>((acc, h) => acc.flatMap((x) => ACCESS_VLANS.map((v) => ({ ...x, [h]: v }))), [{} as Record<HostId, AccessVlan>]);
  const actions: VlanAction[] = HOSTS.flatMap((from) => [{ kind: 'broadcast', from } as VlanAction, ...HOSTS.filter((to) => to !== from).map((to): VlanAction => ({ kind: 'ping', from, to }))]);
  for (const access of accesses)
    for (const allowed of ALLOWED)
      for (const n1 of NATIVE_VLANS)
        for (const n2 of NATIVE_VLANS) for (const action of actions) out.push({ params: { access, allowed, native: { sw1: n1, sw2: n2 } }, action });
  return out;
}

// Switch'in Cisco çıktısı: VLAN'lar ve portları, trunk'lar ve izinli VLAN'lar.
export function showSwitch(p: VlanParams, sw: SwitchId): string[] {
  const name = sw.toUpperCase();
  const ports = portsOf(sw);
  const members = (v: number) => ports.filter((x) => isHost(x.peer) && p.access[x.peer] === v).map((x) => x.name).join(', ');
  const pad = (s: string, n: number) => s.padEnd(n, ' ');
  const trunks = ports.filter((x) => !isHost(x.peer));
  return [
    `${name}# show vlan brief`,
    '',
    'VLAN Name             Status    Ports',
    '---- ---------------- --------- ---------------',
    `1    ${pad('default', 16)} active    ${members(1)}`.trimEnd(),
    ...[10, 20].map((v) => `${pad(String(v), 4)} ${pad(`VLAN00${v}`, 16)} active    ${members(v)}`.trimEnd()),
    '',
    `${name}# show interfaces trunk`,
    '',
    'Port     Mode   Encapsulation  Status     Native vlan',
    ...trunks.map((x) => `${pad(x.name, 8)} on     802.1q         trunking   ${nativeOf(p, sw, x.link)}`),
    '',
    'Port     Vlans allowed on trunk',
    ...trunks.map((x) => `${pad(x.name, 8)} ${allowedOf(p, x.link).join(',')}`),
  ];
}

// Şemanın yerleşimi: üstte router, ortada iki switch, altta bilgisayarlar. Telefonda dar düzen kullanılır.
export type Point = readonly [number, number];
export interface VlanView {
  readonly width: number;
  readonly height: number;
  readonly router: Point;
  readonly sw: Readonly<Record<SwitchId, Point>>;
  readonly host: Readonly<Record<HostId, Point>>;
  readonly swSize: Point;
  readonly hostSize: Point;
  readonly routerSize: Point;
  readonly font: number;
}

export const VLAN_WIDE: VlanView = {
  width: 600,
  height: 440,
  router: [140, 52],
  sw: { sw1: [140, 226], sw2: [460, 226] },
  host: { a: [80, 384], b: [220, 384], c: [380, 384], d: [520, 384] },
  swSize: [160, 56],
  hostSize: [104, 58],
  routerSize: [124, 48],
  font: 13,
};

export const VLAN_NARROW: VlanView = {
  width: 400,
  height: 420,
  router: [85, 44],
  sw: { sw1: [85, 196], sw2: [315, 196] },
  host: { a: [50, 350], b: [150, 350], c: [250, 350], d: [350, 350] },
  swSize: [130, 54],
  hostSize: [88, 56],
  routerSize: [110, 44],
  font: 12,
};

// Bir kablonun iki ucu: ilk nokta kablonun adındaki ilk cihazdadır, örneğin trunk'ta SW1.
export function linkEnds(link: LinkId, v: VlanView): { readonly ends: readonly [Point, Point]; readonly nodes: readonly [NodeId, NodeId] } {
  const [sw, sh] = v.swSize;
  if (link === 'trunk') {
    const a = v.sw.sw1;
    const b = v.sw.sw2;
    return { ends: [[a[0] + sw / 2, a[1]], [b[0] - sw / 2, b[1]]], nodes: ['sw1', 'sw2'] };
  }
  if (link === 'trunk-router') {
    const s = v.sw.sw1;
    return { ends: [[s[0], s[1] - sh / 2], [v.router[0], v.router[1] + v.routerSize[1] / 2]], nodes: ['sw1', 'router'] };
  }
  const h = link.slice(-1) as HostId;
  const s = HOST_SWITCH[h];
  const c = v.sw[s];
  // Access portları switch'in alt kenarında: soldaki bilgisayar sol çeyrekte, sağdaki sağ çeyrekte.
  const left = ACCESS_PORT[h] === 'Fa0/1';
  const px = c[0] + (left ? -sw / 4 : sw / 4);
  const hp = v.host[h];
  return { ends: [[px, c[1] + sh / 2], [hp[0], hp[1] - v.hostSize[1] / 2]], nodes: [s, h] };
}

// Gönderimin kablodaki yeri: progress 0'da gönderende, 1'de alıcıda.
export function hopPoint(hop: Hop, progress: number, v: VlanView): Point {
  const { ends, nodes } = linkEnds(hop.link, v);
  const [p, q] = nodes[0] === hop.from ? ends : [ends[1], ends[0]];
  // Paket kablonun iki ucundaki kutuların ve port yazılarının üstüne binmesin diye uçlardan biraz içeride yürür.
  // Switch çerçeveyi göndermezse paket portun hemen dışında durur.
  const t = hop.outcome === 'blocked' ? 0.14 + 0.1 * Math.min(progress / 0.12, 1) : 0.14 + 0.68 * progress;
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}
