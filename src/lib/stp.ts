import type { Step, Timeline } from '@root101/cekirdek';
import type { FrameSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';

// Spanning Tree: dört switch kare biçiminde ve bir çapraz kabloyla bağlı, ağda iki döngü var. Switch'ler BPDU
// alışverişiyle bir root seçer; her switch root'a en ucuz yolu veren portu root port yapar, her kablonun bir ucu
// designated olur, kalan portlar bloklanır ve döngüler kırılır. STP kapalıyken bir yayın döngüde çoğalarak döner.
export type SwitchId = 's1' | 's2' | 's3' | 's4';
export type HostId = 'a' | 'b';
export type NodeId = SwitchId | HostId;
export type LinkId = 's1-s2' | 's1-s3' | 's2-s4' | 's3-s4' | 's2-s3';
export type CableId = LinkId | 'kablo-a' | 'kablo-b';
export type Priority = 4096 | 32768 | 61440;
// Mb/s; klasik 802.1D maliyetleri 100 Mb/s için 19, 1 Gb/s için 4, 10 Gb/s için 2.
export type Speed = 100 | 1000 | 10000;

export const SWITCHES: readonly SwitchId[] = ['s1', 's2', 's3', 's4'];
export const HOSTS: readonly HostId[] = ['a', 'b'];
export const LINKS: readonly LinkId[] = ['s1-s2', 's1-s3', 's2-s4', 's3-s4', 's2-s3'];
export const PRIORITIES: readonly Priority[] = [4096, 32768, 61440];
export const SPEEDS: readonly Speed[] = [100, 1000, 10000];
export const COST: Readonly<Record<Speed, number>> = { 100: 19, 1000: 4, 10000: 2 };
export const DEFAULT_PRIORITY: Priority = 32768;
// Cisco önceliğe VLAN numarasını ekler; VLAN 1'de 32768 öncelik BPDU'da ve çıktıda 32769 olur.
export const SYS_ID_EXT = 1;

export interface StpParams {
  readonly priority: Readonly<Record<SwitchId, Priority>>;
  readonly speed: Readonly<Record<LinkId, Speed>>;
  // Kopuk kablo; aynı anda en çok bir tane.
  readonly broken: LinkId | null;
  readonly stp: boolean;
}

export const STP_LESSON: StpParams = {
  priority: { s1: 32768, s2: 32768, s3: 32768, s4: 32768 },
  speed: { 's1-s2': 1000, 's1-s3': 1000, 's2-s4': 1000, 's3-s4': 1000, 's2-s3': 1000 },
  broken: null,
  stp: true,
};

export const MAC: Readonly<Record<NodeId, string>> = {
  s1: '00:1e:49:0a:11:00',
  s2: '00:1e:49:0a:22:00',
  s3: '00:1e:49:0a:33:00',
  s4: '00:1e:49:0a:44:00',
  a: '3c:22:fb:41:0a:11',
  b: 'f0:18:98:5e:0b:12',
};
export const HOST_IP: Readonly<Record<HostId, string>> = { a: '192.168.1.11', b: '192.168.1.12' };
export const BPDU_MAC = '01:80:c2:00:00:00';
const BROADCAST = 'ff:ff:ff:ff:ff:ff';

export interface Port {
  readonly name: string;
  // Port numarası; port kimliği 128 önceliğiyle birlikte 0x8000 + numaradır.
  readonly n: number;
  readonly link: CableId;
  readonly peer: NodeId;
}

export const PORTS: Readonly<Record<SwitchId, readonly Port[]>> = {
  s1: [
    { name: 'Gi0/1', n: 1, link: 's1-s2', peer: 's2' },
    { name: 'Gi0/2', n: 2, link: 's1-s3', peer: 's3' },
  ],
  s2: [
    { name: 'Gi0/1', n: 1, link: 's1-s2', peer: 's1' },
    { name: 'Gi0/2', n: 2, link: 's2-s4', peer: 's4' },
    { name: 'Gi0/3', n: 3, link: 's2-s3', peer: 's3' },
  ],
  s3: [
    { name: 'Gi0/1', n: 1, link: 's1-s3', peer: 's1' },
    { name: 'Gi0/2', n: 2, link: 's3-s4', peer: 's4' },
    { name: 'Gi0/3', n: 3, link: 's2-s3', peer: 's2' },
    { name: 'Gi0/4', n: 4, link: 'kablo-a', peer: 'a' },
  ],
  s4: [
    { name: 'Gi0/1', n: 1, link: 's2-s4', peer: 's2' },
    { name: 'Gi0/2', n: 2, link: 's3-s4', peer: 's3' },
    { name: 'Gi0/3', n: 3, link: 'kablo-b', peer: 'b' },
  ],
};
export const HOST_SWITCH: Readonly<Record<HostId, SwitchId>> = { a: 's3', b: 's4' };

export const isSwitch = (n: NodeId): n is SwitchId => n.startsWith('s');
export const isHost = (n: NodeId): n is HostId => !isSwitch(n);
export const portId = (port: Port) => 0x8000 + port.n;
export const linkCost = (p: StpParams, link: CableId) => (link === 'kablo-a' || link === 'kablo-b' ? COST[1000] : COST[p.speed[link]]);
export const linkEnds = (link: LinkId) => link.split('-') as [SwitchId, SwitchId];
export const portOn = (sw: SwitchId, link: CableId) => PORTS[sw].find((x) => x.link === link) as Port;
// Kablonun öbür ucundaki port; bilgisayara giden kabloda yoktur.
const peerPort = (port: Port): Port | null => (isSwitch(port.peer) ? portOn(port.peer, port.link) : null);
const active = (p: StpParams, port: Port) => port.link !== p.broken;

// Bridge ID: önce öncelik, eşitse MAC adresi. Küçük olan daha iyidir.
export function compareBridge(p: StpParams, x: SwitchId, y: SwitchId): number {
  if (p.priority[x] !== p.priority[y]) return p.priority[x] - p.priority[y];
  return MAC[x] < MAC[y] ? -1 : MAC[x] > MAC[y] ? 1 : 0;
}

// BPDU'nun taşıdığı öncelik vektörü: Root ID, root'a maliyet, gönderenin Bridge ID'si, gönderen port.
export interface Vector {
  readonly root: SwitchId;
  readonly cost: number;
  readonly bridge: SwitchId;
  readonly port: number;
  readonly age: number;
}

export const compareVector = (p: StpParams, a: Vector, b: Vector) => compareBridge(p, a.root, b.root) || a.cost - b.cost || compareBridge(p, a.bridge, b.bridge) || a.port - b.port;
const sameVector = (a: Vector | null, b: Vector | null) => (a === null || b === null ? a === b : a.root === b.root && a.cost === b.cost && a.bridge === b.bridge && a.port === b.port && a.age === b.age);

// Switch'in kanısı: root sandığı switch, ona maliyeti ve root portu.
export interface Belief {
  readonly root: SwitchId;
  readonly cost: number;
  readonly age: number;
  readonly rootPort: Port | null;
}
export type Beliefs = Readonly<Record<SwitchId, Belief>>;
// Her switch'in her portunda en son alınan BPDU.
type Stored = Record<SwitchId, Record<number, Vector | null>>;

function beliefOf(p: StpParams, sw: SwitchId, stored: Stored): Belief {
  let best: Belief = { root: sw, cost: 0, age: 0, rootPort: null };
  let bestVec: Vector = { root: sw, cost: 0, bridge: sw, port: 0, age: 0 };
  for (const port of PORTS[sw]) {
    const v = stored[sw][port.n];
    if (!v || !active(p, port)) continue;
    const via: Vector = { ...v, cost: v.cost + linkCost(p, port.link) };
    const c = compareVector(p, via, bestVec);
    // Maliyet, komşunun Bridge ID'si ve portu da eşitse kendi port numarası küçük olan seçilir.
    if (c < 0 || (c === 0 && best.rootPort !== null && port.n < best.rootPort.n)) {
      bestVec = via;
      best = { root: v.root, cost: via.cost, age: v.age + 1, rootPort: port };
    }
  }
  return best;
}

const advert = (sw: SwitchId, b: Belief, port: Port): Vector => ({ root: b.root, cost: b.cost, bridge: sw, port: portId(port), age: b.root === sw ? 0 : b.age });

// Port designated mı: kendi BPDU'su o kablodan aldığından daha iyiyse. Bilgisayara giden port her zaman designated'dır.
function designated(p: StpParams, sw: SwitchId, b: Belief, port: Port, stored: Stored): boolean {
  if (b.rootPort?.n === port.n) return false;
  const got = stored[sw][port.n];
  return !got || compareVector(p, advert(sw, b, port), got) < 0;
}

export type Role = 'root' | 'designated' | 'blocked' | 'disabled';

export interface Bpdu {
  readonly from: SwitchId;
  readonly to: SwitchId;
  readonly link: LinkId;
  readonly port: Port;
  readonly vector: Vector;
}

export interface Round {
  readonly bpdus: readonly Bpdu[];
  readonly before: Beliefs;
  readonly after: Beliefs;
}

export interface Tree {
  readonly rounds: readonly Round[];
  readonly beliefs: Beliefs;
  readonly roles: Readonly<Record<SwitchId, Readonly<Record<number, Role>>>>;
  readonly root: SwitchId;
}

const beliefsOf = (p: StpParams, stored: Stored): Beliefs => Object.fromEntries(SWITCHES.map((s) => [s, beliefOf(p, s, stored)])) as Record<SwitchId, Belief>;

// Switch'ler açılınca her biri kendini root sanır. Her turda her switch designated portlarından BPDU gönderir,
// alan switch o portta sakladığı bilgiyi günceller. Bir turda hiçbir bilgi değişmezse ağaç kurulmuştur.
export function converge(p: StpParams): Tree {
  const stored = Object.fromEntries(SWITCHES.map((s) => [s, Object.fromEntries(PORTS[s].map((x) => [x.n, null]))])) as Stored;
  const rounds: Round[] = [];
  let beliefs = beliefsOf(p, stored);
  for (let r = 1; ; r++) {
    if (r > 12) throw new Error('Spanning Tree yakınsamadı');
    const bpdus: Bpdu[] = [];
    for (const s of SWITCHES)
      for (const port of PORTS[s]) {
        if (!isSwitch(port.peer) || !active(p, port) || !designated(p, s, beliefs[s], port, stored)) continue;
        bpdus.push({ from: s, to: port.peer, link: port.link as LinkId, port, vector: advert(s, beliefs[s], port) });
      }
    let changed = false;
    for (const m of bpdus) {
      const at = (peerPort(m.port) as Port).n;
      if (!sameVector(stored[m.to][at] ?? null, m.vector)) changed = true;
      stored[m.to][at] = m.vector;
    }
    if (!changed) break;
    const after = beliefsOf(p, stored);
    rounds.push({ bpdus, before: beliefs, after });
    beliefs = after;
  }
  const roles = Object.fromEntries(
    SWITCHES.map((s) => [
      s,
      Object.fromEntries(
        PORTS[s].map((port): [number, Role] => {
          if (!active(p, port)) return [port.n, 'disabled'];
          if (beliefs[s].rootPort?.n === port.n) return [port.n, 'root'];
          return [port.n, designated(p, s, beliefs[s], port, stored) ? 'designated' : 'blocked'];
        }),
      ),
    ]),
  ) as Tree['roles'];
  const root = SWITCHES.reduce((a, b) => (compareBridge(p, a, b) <= 0 ? a : b));
  return { rounds, beliefs, roles, root };
}

// STP kapalıyken bütün bağlı portlar iletir.
export const forwarding = (p: StpParams, tree: Tree, sw: SwitchId, port: Port) => active(p, port) && (!p.stp || tree.roles[sw][port.n] === 'root' || tree.roles[sw][port.n] === 'designated');

// Kablodaki bir gönderim. copies: aynı kablodan aynı yöne giden kopya sayısı; yalnızca yayın fırtınasında 1'den büyüktür.
export type Outcome = 'forward' | 'accept' | 'drop';
export interface Hop {
  readonly link: CableId;
  readonly from: NodeId;
  readonly to: NodeId;
  readonly kind: 'bpdu' | 'arp';
  readonly frame: string;
  readonly outcome: Outcome;
  readonly copies: number;
}

export type WaveKind = 'bpdu' | 'roles' | 'data';
export interface Wave {
  readonly kind: WaveKind;
  readonly hops: readonly Hop[];
  readonly before: Beliefs;
  readonly after: Beliefs;
}

export interface StpRun {
  readonly params: StpParams;
  readonly tree: Tree;
  readonly waves: readonly Wave[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  // Rollerin göründüğü dalga; STP kapalıyken yok.
  readonly rolesAt: number | null;
}

export const STORM_WAVES = 6;

const prioField = (p: StpParams, s: SwitchId) => p.priority[s] + SYS_ID_EXT;
const portMac = (sw: SwitchId, port: Port) => `${MAC[sw].slice(0, -2)}${port.n.toString(16).padStart(2, '0')}`;

export function bpduFrame(p: StpParams, m: Bpdu): FrameSpec {
  const v = m.vector;
  return [
    { layer: 'eth8023', values: { dst: BPDU_MAC, src: portMac(m.from, m.port), length: 0 } },
    { layer: 'llc', values: { dsap: 0x42, ssap: 0x42, control: 0x03 } },
    {
      layer: 'stp',
      values: {
        proto: 0,
        version: 0,
        type: 0,
        flags: 0,
        rootPrio: prioField(p, v.root),
        rootMac: MAC[v.root],
        cost: v.cost,
        bridgePrio: prioField(p, v.bridge),
        bridgeMac: MAC[v.bridge],
        port: v.port,
        age: v.age * 256,
        maxAge: 20 * 256,
        hello: 2 * 256,
        delay: 15 * 256,
      },
    },
  ];
}

export const ARP_FRAME: FrameSpec = [
  { layer: 'eth', values: { dst: BROADCAST, src: MAC.a, type: 0x0806 } },
  {
    layer: 'arp',
    values: { htype: 1, ptype: 0x0800, hlen: 6, plen: 4, opcode: 1, sha: MAC.a, spa: HOST_IP.a, tha: '00:00:00:00:00:00', tpa: HOST_IP.b },
  },
];

interface Arrival {
  readonly node: SwitchId;
  readonly via: CableId;
  readonly copies: number;
}

// A'nın ARP yayını: switch geldiği port dışındaki iletim durumundaki portlarından gönderir. Bloklu porta gelen
// çerçeve atılır. STP kapalıyken dalgalar STORM_WAVES ile sınırlanır; fırtına aslında hiç bitmez.
export function broadcast(p: StpParams, tree: Tree, ref: string): Hop[][] {
  const waves: Hop[][] = [[{ link: 'kablo-a', from: 'a', to: 's3', kind: 'arp', frame: ref, outcome: 'forward', copies: 1 }]];
  let queue: Arrival[] = [{ node: 's3', via: 'kablo-a', copies: 1 }];
  while (queue.length > 0 && (p.stp || waves.length < STORM_WAVES)) {
    if (waves.length > 12) throw new Error('Yayın bitmedi');
    const hops = new Map<string, Hop>();
    const next = new Map<string, Arrival>();
    for (const at of queue)
      for (const port of PORTS[at.node]) {
        if (port.link === at.via || !forwarding(p, tree, at.node, port)) continue;
        const key = `${at.node}>${port.peer}`;
        const prev = hops.get(key);
        const copies = (prev?.copies ?? 0) + at.copies;
        let outcome: Outcome = 'accept';
        if (isSwitch(port.peer)) {
          const back = peerPort(port) as Port;
          outcome = forwarding(p, tree, port.peer, back) ? 'forward' : 'drop';
          if (outcome === 'forward') next.set(`${port.peer}<${port.link}`, { node: port.peer, via: port.link, copies: (next.get(`${port.peer}<${port.link}`)?.copies ?? 0) + at.copies });
        }
        hops.set(key, { link: port.link, from: at.node, to: port.peer, kind: 'arp', frame: ref, outcome, copies });
      }
    // Çerçeveyi alan switch'in gönderecek portu kalmadıysa yayın orada biter.
    if (hops.size === 0) break;
    waves.push([...hops.values()]);
    queue = [...next.values()];
  }
  return waves;
}

export function build(p: StpParams, prefix = 'f'): StpRun {
  const tree = converge(p);
  const frames: Record<string, FrameSpec> = {};
  const refs = new Map<string, string>();
  const refOf = (key: string, spec: () => FrameSpec) => {
    let ref = refs.get(key);
    if (!ref) {
      ref = `${prefix}${refs.size + 1}`;
      refs.set(key, ref);
      frames[ref] = spec();
    }
    return ref;
  };
  const waves: Wave[] = [];
  if (p.stp) {
    for (const r of tree.rounds) {
      const hops = r.bpdus.map((m): Hop => ({ link: m.link, from: m.from, to: m.to, kind: 'bpdu', frame: refOf(`${m.from}${m.port.n}${JSON.stringify(m.vector)}`, () => bpduFrame(p, m)), outcome: 'accept', copies: 1 }));
      waves.push({ kind: 'bpdu', hops, before: r.before, after: r.after });
    }
    waves.push({ kind: 'roles', hops: [], before: tree.beliefs, after: tree.beliefs });
  }
  const rolesAt = p.stp ? waves.length - 1 : null;
  const arp = refOf('arp', () => ARP_FRAME);
  for (const hops of broadcast(p, tree, arp)) waves.push({ kind: 'data', hops, before: tree.beliefs, after: tree.beliefs });
  return { params: p, tree, waves, frames, rolesAt };
}

// Sahnenin oynattığı gönderimler: dalga i saatte [i, i + 1] aralığında oynar.
export interface PlacedHop extends Hop {
  readonly index: number;
  readonly at: number;
}

export interface StpPlan {
  readonly params: StpParams;
  readonly tree: Tree;
  readonly hops: readonly PlacedHop[];
  readonly waves: readonly Wave[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly rolesAt: number | null;
  // Saat 0'da, ilk dalgadan önce, her switch kendini root sanır.
  readonly initial: Beliefs;
}

export function plan(run: StpRun): StpPlan {
  const hops: PlacedHop[] = [];
  run.waves.forEach((w, at) => w.hops.forEach((h) => hops.push({ ...h, index: hops.length, at })));
  const initial = run.waves[0]?.before ?? run.tree.beliefs;
  return { params: run.params, tree: run.tree, hops, waves: run.waves, frames: run.frames, rolesAt: run.rolesAt, initial };
}

// Saatin gösterdiği dalga ve onun içindeki ilerleme. Saat 0 başlangıçtır.
export function waveAt(now: number): { wave: number; progress: number } {
  if (now <= 0) return { wave: -1, progress: 0 };
  const wave = Math.ceil(now) - 1;
  return { wave, progress: now - wave };
}

// Saatte switch'lerin kanısı: dalga bitince yeni bilgi görünür.
export function beliefsAt(pl: StpPlan, now: number): Beliefs {
  const { wave, progress } = waveAt(now);
  const w = pl.waves[wave];
  if (!w) return wave < 0 ? pl.initial : (pl.waves.at(-1)?.after ?? pl.initial);
  return progress >= 1 ? w.after : w.before;
}

// Roller roller dalgası bitince görünür ve sonra kalır.
export function rolesVisible(pl: StpPlan, now: number): boolean {
  if (pl.rolesAt === null) return false;
  const { wave, progress } = waveAt(now);
  return wave > pl.rolesAt || (wave === pl.rolesAt && progress >= 1);
}

export const STEP_MS = 1400;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export const LESSON_STEPS = ['kurulum', 'bpdu-ilk', 'bpdu-kok', 'roller', 'yayin-a', 'yayin-s3', 'yayin-s1', 'yayin-s2', 'yayin-b'] as const;

export function lesson() {
  const p = plan(build(STP_LESSON, 'ders-'));
  if (p.waves.length !== LESSON_STEPS.length - 1) throw new Error(`Dersin dalga sayısı adımlarla uyuşmuyor: ${p.waves.length}`);
  return { plan: p, timeline: clockTimeline(LESSON_STEPS) };
}

// Deneyin adım metinleri. Anahtarlar src/i18n/stp-deney.ts'tedir; @ ile başlayan değerler cihaz adıdır.
const dev = (id: NodeId) => `@${id}`;
const list = (ids: readonly string[]) => ids.join('|');
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
// Kablonun hızı sahnede, kartta ve adım metninde aynı biçimde yazılır: 100 Mb/s, 1 Gb/s gibi.
export const speedName = (s: Speed) => (s >= 1000 ? `${s / 1000} Gb/s` : `${s} Mb/s`);

function startText(run: StpRun): LabText {
  const p = run.params;
  const body: TextPart[] = [part(p.stp ? 'basla' : 'basla-kapali')];
  for (const s of SWITCHES) if (p.priority[s] !== DEFAULT_PRIORITY) body.push(part('ayar-oncelik', { sw: dev(s), p: p.priority[s] }));
  for (const l of LINKS) {
    const [a, b] = linkEnds(l);
    if (l === p.broken) body.push(part('ayar-kopuk', { a: dev(a), b: dev(b) }));
    else if (p.speed[l] !== 1000) body.push(part('ayar-hiz', { a: dev(a), b: dev(b), speed: speedName(p.speed[l]), cost: COST[p.speed[l]] }));
  }
  return { title: part(p.stp ? 'b-basla' : 'b-basla-kapali'), body };
}

function bpduText(run: StpRun, w: Wave, index: number): LabText {
  const body: TextPart[] = [part(index === 0 ? 'bpdu-ilk' : 'bpdu-tur')];
  for (const s of SWITCHES) {
    const a = w.before[s];
    const b = w.after[s];
    const via = b.rootPort ? (b.rootPort.peer as SwitchId) : null;
    if (a.root !== b.root && via) body.push(part('kok-ogrenir', { sw: dev(s), root: dev(b.root), cost: b.cost, via: dev(via) }));
    else if (a.cost !== b.cost && via) body.push(part('maliyet-duser', { sw: dev(s), root: dev(b.root), cost: b.cost, via: dev(via) }));
  }
  return { title: index === 0 ? part('b-bpdu-ilk') : part('b-bpdu', { n: index + 1 }), body };
}

// Root port seçiminde maliyet eşit olan başka bir yol var mı; varsa Bridge ID ya da port kimliği karar verdi.
function tieOf(run: StpRun, sw: SwitchId): Port | null {
  const p = run.params;
  const b = run.tree.beliefs[sw];
  if (!b.rootPort) return null;
  for (const port of PORTS[sw]) {
    if (port.n === b.rootPort.n || !isSwitch(port.peer) || !active(p, port)) continue;
    const peer = run.tree.beliefs[port.peer];
    if (peer.root === b.root && peer.cost + linkCost(p, port.link) === b.cost) return port;
  }
  return null;
}

function rolesText(run: StpRun): LabText {
  const { tree, params: p } = run;
  const body: TextPart[] = [];
  const lowest = SWITCHES.filter((s) => p.priority[s] === p.priority[tree.root]).length === 1;
  body.push(part(lowest ? 'kok-oncelik' : 'kok-mac', { root: dev(tree.root), p: p.priority[tree.root] }));
  for (const s of SWITCHES) {
    const b = tree.beliefs[s];
    if (!b.rootPort) continue;
    body.push(part('root-port', { sw: dev(s), port: b.rootPort.name, via: dev(b.rootPort.peer), cost: b.cost }));
    const tie = tieOf(run, s);
    if (tie) body.push(part('esit-maliyet', { sw: dev(s), via: dev(b.rootPort.peer), other: dev(tie.peer) }));
  }
  for (const s of SWITCHES)
    for (const port of PORTS[s]) if (tree.roles[s][port.n] === 'blocked') body.push(part('bloklu', { sw: dev(s), port: port.name, peer: dev(port.peer) }));
  body.push(part('dinleme'));
  if (p.broken) body.push(part('kopuk-sure'));
  return { title: part('b-roller'), body };
}

function dataText(run: StpRun, w: Wave, index: number, last: boolean): LabText {
  const p = run.params;
  const body: TextPart[] = [];
  if (index === 0) body.push(part('gonder', { sw: dev('s3') }));
  else if (!p.stp) {
    const total = w.hops.reduce((n, h) => n + h.copies, 0);
    body.push(part('firtina', { n: total }));
    const gotB = run.waves
      .filter((x) => x.kind === 'data')
      .slice(0, index + 1)
      .flatMap((x) => x.hops)
      .filter((h) => h.to === 'b')
      .reduce((n, h) => n + h.copies, 0);
    if (gotB > 0) body.push(part('firtina-b', { k: gotB }));
  } else {
    const senders = [...new Set(w.hops.map((h) => h.from))] as SwitchId[];
    for (const s of senders) {
      const out = w.hops.filter((h) => h.from === s);
      body.push(part(out.length > 1 ? 'sw-iletir-cok' : 'sw-iletir', { sw: dev(s), ports: list(out.map((h) => portOn(s, h.link).name)) }));
      const blocked = PORTS[s].filter((x) => run.tree.roles[s][x.n] === 'blocked');
      if (blocked.length > 0) body.push(part(blocked.length > 1 ? 'sw-gondermez-cok' : 'sw-gondermez', { sw: dev(s), ports: list(blocked.map((x) => x.name)) }));
      for (const h of out) {
        if (h.outcome === 'drop') body.push(part('bloklu-atar', { sw: dev(h.to), port: portOn(h.to as SwitchId, h.link).name }));
        if (h.outcome === 'accept') body.push(part('alir', { host: dev(h.to) }));
      }
    }
  }
  if (last) body.push(part(p.stp ? 'son' : 'firtina-son'));
  let title: TextPart;
  if (index === 0) title = part('b-gonder');
  else if (!p.stp) title = part('b-firtina', { n: w.hops.reduce((n, h) => n + h.copies, 0) });
  else if (w.hops.some((h) => h.outcome === 'accept')) title = part('b-alir', { hosts: list(w.hops.filter((h) => h.outcome === 'accept').map((h) => dev(h.to))) });
  else if (w.hops.some((h) => h.outcome === 'drop')) title = part('b-bloklu');
  else title = part('b-iletir');
  return { title, body };
}

export interface StpLab {
  readonly run: StpRun;
  readonly plan: StpPlan;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

export function experiment(p: StpParams, prefix = 'deney-'): StpLab {
  const run = build(p, prefix);
  const ids = ['deney-basla', ...run.waves.map((_, i) => `deney-dalga-${i + 1}`)];
  let bpdu = 0;
  let data = 0;
  const lastData = run.waves.length - 1;
  const texts = [
    startText(run),
    ...run.waves.map((w, i) => (w.kind === 'bpdu' ? bpduText(run, w, bpdu++) : w.kind === 'roles' ? rolesText(run) : dataText(run, w, data++, i === lastData))),
  ];
  return { run, plan: plan(run), timeline: clockTimeline(ids), texts };
}

export const sameParams = (a: StpParams, b: StpParams) =>
  a.stp === b.stp && a.broken === b.broken && SWITCHES.every((s) => a.priority[s] === b.priority[s]) && LINKS.every((l) => a.speed[l] === b.speed[l]);

// Cisco show spanning-tree çıktısı, ağaç kurulduktan sonraki hali.
export function showSpanningTree(p: StpParams, tree: Tree, sw: SwitchId): string[] {
  const name = sw.toUpperCase();
  const head = `${name}# show spanning-tree`;
  if (!p.stp) return [head, '', 'No spanning tree instance exists.'];
  const cisco = (mac: string) => {
    const h = mac.replace(/:/g, '');
    return `${h.slice(0, 4)}.${h.slice(4, 8)}.${h.slice(8)}`;
  };
  const b = tree.beliefs[sw];
  const timers = '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec';
  const rootLines =
    b.root === sw
      ? ['             This bridge is the root']
      : [`             Cost        ${b.cost}`, `             Port        ${b.rootPort?.n} (GigabitEthernet${b.rootPort?.name.slice(2)})`];
  const roleName: Record<Role, string> = { root: 'Root FWD', designated: 'Desg FWD', blocked: 'Altn BLK', disabled: '' };
  return [
    head,
    '',
    'VLAN0001',
    '  Spanning tree enabled protocol ieee',
    `  Root ID    Priority    ${prioField(p, b.root)}`,
    `             Address     ${cisco(MAC[b.root])}`,
    ...rootLines,
    timers,
    '',
    `  Bridge ID  Priority    ${prioField(p, sw)}  (priority ${p.priority[sw]} sys-id-ext ${SYS_ID_EXT})`,
    `             Address     ${cisco(MAC[sw])}`,
    timers,
    '',
    'Interface           Role Sts Cost      Prio.Nbr Type',
    '------------------- ---- --- --------- -------- ----',
    ...PORTS[sw]
      .filter((x) => tree.roles[sw][x.n] !== 'disabled')
      .map((x) => `${x.name.padEnd(19)} ${roleName[tree.roles[sw][x.n] as Role]} ${String(linkCost(p, x.link)).padEnd(9)} 128.${String(x.n).padEnd(5)}${isHost(x.peer) ? 'P2p Edge' : 'P2p'}`),
  ];
}

// Şemanın yerleşimi: üstte S1 ve S2, altta S3 ve S4, en altta bilgisayarlar.
export type Point = readonly [number, number];
export interface StpView {
  readonly width: number;
  readonly height: number;
  readonly sw: Readonly<Record<SwitchId, Point>>;
  readonly host: Readonly<Record<HostId, Point>>;
  readonly swSize: Point;
  readonly hostSize: Point;
  readonly font: number;
}

export const STP_WIDE: StpView = {
  width: 600,
  height: 440,
  sw: { s1: [140, 70], s2: [460, 70], s3: [140, 290], s4: [460, 290] },
  host: { a: [140, 398], b: [460, 398] },
  swSize: [156, 62],
  hostSize: [96, 44],
  font: 13,
};

export const STP_NARROW: StpView = {
  width: 400,
  height: 430,
  sw: { s1: [72, 64], s2: [328, 64], s3: [72, 284], s4: [328, 284] },
  host: { a: [72, 392], b: [328, 392] },
  swSize: [132, 60],
  hostSize: [84, 42],
  font: 12,
};

const center = (v: StpView, n: NodeId): Point => (isSwitch(n) ? v.sw[n] : v.host[n]);
const sizeOf = (v: StpView, n: NodeId): Point => (isSwitch(n) ? v.swSize : v.hostSize);

// Kutunun kenarında, öbür kutuya bakan nokta.
function exitPoint(c: Point, size: Point, toward: Point): Point {
  const dx = toward[0] - c[0];
  const dy = toward[1] - c[1];
  const sx = dx === 0 ? Infinity : size[0] / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : size[1] / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return [c[0] + dx * s, c[1] + dy * s];
}

export const cableNodes = (link: CableId): [NodeId, NodeId] => (link === 'kablo-a' ? ['s3', 'a'] : link === 'kablo-b' ? ['s4', 'b'] : linkEnds(link));

// Kablonun iki ucu kutuların kenarında; ilk nokta kablonun adındaki ilk cihazdadır.
export function cableEnds(link: CableId, v: StpView): readonly [Point, Point] {
  const [x, y] = cableNodes(link);
  return [exitPoint(center(v, x), sizeOf(v, x), center(v, y)), exitPoint(center(v, y), sizeOf(v, y), center(v, x))];
}

// Port rolünün işareti: kablonun switch ucundan biraz içeride.
export function badgePoint(link: CableId, sw: SwitchId, v: StpView, gap = 15): Point {
  const [x] = cableNodes(link);
  const [p, q] = cableEnds(link, v);
  const [from, to] = x === sw ? [p, q] : [q, p];
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  return [from[0] + ((to[0] - from[0]) / len) * gap, from[1] + ((to[1] - from[1]) / len) * gap];
}

// Gönderimin kablodaki yeri; paket rol işaretlerinin üstüne binmesin diye uçlardan içeride yürür.
export function hopPoint(hop: Hop, progress: number, v: StpView): Point {
  const [x] = cableNodes(hop.link);
  const [p, q] = cableEnds(hop.link, v);
  const [a, b] = x === hop.from ? [p, q] : [q, p];
  const t = 0.22 + 0.56 * progress;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
