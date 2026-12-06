import type { Step, Timeline } from '@root101/cekirdek';
import { BGP_UPDATE, DATA, type FrameSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';

// BGP: altı otonom sistem, AS, ve bir önek. AS64500 203.0.113.0/24 önekinin sahibidir ve iki bölgesel sağlayıcıya
// bağlıdır; onlar da birbirinin eşi olan iki büyük sağlayıcıya. Kullanıcının ağı AS64505 iki büyük sağlayıcının
// müşterisidir. Benzetim BGP'yi eş zamanlı turlarla yürütür: her turda UPDATE ve WITHDRAW mesajları komşulara
// varır, her AS en iyi yolunu yeniden seçer ve değişen yolları komşularına duyurur. Yeni mesaj kalmayınca ağ yakınsar.
export type AsId = 'as1' | 'as2' | 'as3' | 'as4' | 'as5' | 'as6';
export type LinkId = 'as1-as2' | 'as1-as3' | 'as2-as4' | 'as3-as5' | 'as4-as5' | 'as4-as6' | 'as5-as6';
export type Relation = 'customer' | 'peer' | 'provider';
export type Prepend = 0 | 1 | 2 | 3;
export type HijackLen = 24 | 25;

export const ASES: readonly AsId[] = ['as1', 'as2', 'as3', 'as4', 'as5', 'as6'];
export const LINKS: readonly LinkId[] = ['as1-as2', 'as1-as3', 'as2-as4', 'as3-as5', 'as4-as5', 'as4-as6', 'as5-as6'];
export const PREPENDS: readonly Prepend[] = [0, 1, 2, 3];
// Belgelerde kullanılmak üzere ayrılmış AS numaraları, RFC 5398.
export const ASN: Readonly<Record<AsId, number>> = { as1: 64500, as2: 64501, as3: 64502, as4: 64503, as5: 64504, as6: 64505 };
export const ROUTER_ID: Readonly<Record<AsId, string>> = { as1: '10.255.0.1', as2: '10.255.0.2', as3: '10.255.0.3', as4: '10.255.0.4', as5: '10.255.0.5', as6: '10.255.0.6' };
export const OWNER: AsId = 'as1';
export const HOME: AsId = 'as6';
export const PREFIX = '203.0.113.0/24';
export const NARROW_PREFIX = '203.0.113.0/25';
export const TARGET_IP = '203.0.113.10';
export const USER_IP = '198.51.100.25';

// Transit bağlantılarında sağlayıcı olan uç; eşler arası bağlantıda sağlayıcı yoktur.
export const PROVIDER: Readonly<Record<LinkId, AsId | null>> = {
  'as1-as2': 'as2',
  'as1-as3': 'as3',
  'as2-as4': 'as4',
  'as3-as5': 'as5',
  'as4-as5': null,
  'as4-as6': 'as4',
  'as5-as6': 'as5',
};

export const linkEnds = (l: LinkId) => l.split('-') as [AsId, AsId];
export const linkOf = (x: AsId, y: AsId): LinkId | null =>
  LINKS.find((l) => {
    const [a, b] = linkEnds(l);
    return (a === x && b === y) || (a === y && b === x);
  }) ?? null;
export const neighborsOf = (x: AsId): AsId[] =>
  LINKS.flatMap((l) => {
    const [a, b] = linkEnds(l);
    return a === x ? [b] : b === x ? [a] : [];
  });

// Komşunun bu AS'e göre rolü: müşterim, eşim ya da sağlayıcım.
export function relation(me: AsId, nb: AsId): Relation {
  const pr = PROVIDER[linkOf(me, nb) as LinkId];
  return pr === null ? 'peer' : pr === nb ? 'provider' : 'customer';
}

// Gao ve Rexford'un kuralı: müşteriden gelen yol para kazandırır, eşten gelen bedavadır, sağlayıcıdan gelen para
// ödetir. LOCAL_PREF bu sırayı yazar; kişi bir komşuyu tercih ederse ondan gelen yollar hepsinin önüne geçer.
export const DEFAULT_LP: Readonly<Record<Relation, number>> = { customer: 200, peer: 100, provider: 50 };
export const PREFERRED_LP = 300;

export interface Hijack {
  readonly by: AsId;
  readonly len: HijackLen;
}

export interface BgpParams {
  // Her AS'in LOCAL_PREF ile öne aldığı komşu; null ise ilişkinin varsayılan değeri geçerlidir.
  readonly prefer: Readonly<Record<AsId, AsId | null>>;
  // Önek sahibinin iki sağlayıcısına gönderdiği duyuruya kendi numarasını kaç kez daha eklediği.
  readonly prepend: Readonly<Record<'as2' | 'as3', Prepend>>;
  // Ağ yakınsadıktan sonra kopan bağlantı.
  readonly broken: LinkId | null;
  // Ağ yakınsadıktan sonra başkasının önekini duyuran AS.
  readonly hijack: Hijack | null;
}

export const NO_PREFER: Readonly<Record<AsId, AsId | null>> = { as1: null, as2: null, as3: null, as4: null, as5: null, as6: null };
export const BGP_LESSON: BgpParams = { prefer: NO_PREFER, prepend: { as2: 0, as3: 0 }, broken: null, hijack: null };

// Deneyde tercih seçilebilen AS'ler: iki büyük sağlayıcı ve kullanıcının ağı. Önek sahibi ve bölgesel sağlayıcılar
// için tek yol olduğundan tercih bir şey değiştirmez.
export const PREFER_ASES: readonly AsId[] = ['as4', 'as5', 'as6'];
export const HIJACKERS: readonly AsId[] = ASES.filter((a) => a !== OWNER);

// İki eş birbirinin yolunu tercih ederse eş zamanlı turlarda ikisi de durmadan yol değiştirir: biri öbürünün yolunu
// seçince ona duyurmayı bırakır, öbürü de aynısını yapar. Bu yüzden yeni seçim, karşı tarafın seçimini varsayılana döndürür.
export function withPrefer(p: BgpParams, me: AsId, nb: AsId | null): BgpParams {
  const prefer = { ...p.prefer, [me]: nb };
  if (nb && relation(me, nb) === 'peer' && prefer[nb] === me) prefer[nb] = null;
  return { ...p, prefer };
}

export const lpOf = (p: BgpParams, me: AsId, nb: AsId) => (p.prefer[me] === nb ? PREFERRED_LP : DEFAULT_LP[relation(me, nb)]);

// Tablodaki bir yol. from null ise AS öneki kendisi duyurur; path komşudan geldiği gibidir, ilk numara komşunun.
export interface Route {
  readonly from: AsId | null;
  readonly path: readonly number[];
  readonly lp: number;
}
// Bir önek için bilinen yollar, en iyisi başta.
export interface Entry {
  readonly prefix: string;
  readonly routes: readonly Route[];
}
export type Table = readonly Entry[];
export type Tables = Readonly<Record<AsId, Table>>;

// BGP'nin seçim sırası, burada geçen kısmıyla: kendi duyurduğu önek, en yüksek LOCAL_PREF, en kısa AS_PATH,
// en küçük router kimliği.
export function compareRoutes(a: Route, b: Route): number {
  if (a.from === null || b.from === null) return a.from === null ? (b.from === null ? 0 : -1) : 1;
  return b.lp - a.lp || a.path.length - b.path.length || ASES.indexOf(a.from) - ASES.indexOf(b.from);
}

export type Reason = 'own' | 'lp' | 'length' | 'router-id';
// Kazanan yolun öbürünü hangi adımda geçtiği.
export function reasonOf(best: Route, other: Route): Reason {
  if (best.from === null) return 'own';
  if (best.lp !== other.lp) return 'lp';
  if (best.path.length !== other.path.length) return 'length';
  return 'router-id';
}

export const prefixLen = (prefix: string) => Number(prefix.split('/')[1]);
export const bestOf = (t: Table, prefix: string): Route | null => t.find((e) => e.prefix === prefix)?.routes[0] ?? null;
// Hedef adres için en uzun önek eşleşmesi: iki önek de 203.0.113.10'u kapsar, dar olan önce gelir.
export const lookup = (t: Table): { prefix: string; route: Route } | null => {
  const e = [...t].filter((x) => x.routes.length > 0).sort((x, y) => prefixLen(y.prefix) - prefixLen(x.prefix))[0];
  return e ? { prefix: e.prefix, route: e.routes[0] as Route } : null;
};

export type MessageKind = 'update' | 'withdraw';
export interface Message {
  readonly from: AsId;
  readonly to: AsId;
  readonly kind: MessageKind;
  readonly prefix: string;
  readonly path: readonly number[];
}

interface State {
  // Komşulardan gelen yollar: önek, komşu, yol.
  readonly ribIn: Record<AsId, Map<string, Map<AsId, readonly number[]>>>;
  readonly own: Record<AsId, Set<string>>;
  // Komşulara en son duyurulan yollar: komşu, önek, yol.
  readonly out: Record<AsId, Map<AsId, Map<string, string>>>;
  readonly up: Set<LinkId>;
}

const pathKey = (path: readonly number[]) => path.join(' ');

function tableOf(p: BgpParams, st: State, me: AsId): Table {
  const prefixes = [...new Set([...st.own[me], ...st.ribIn[me].keys()])].sort((x, y) => prefixLen(x) - prefixLen(y));
  return prefixes
    .map((prefix) => {
      const routes: Route[] = [];
      if (st.own[me].has(prefix)) routes.push({ from: null, path: [], lp: PREFERRED_LP });
      for (const [nb, path] of st.ribIn[me].get(prefix) ?? []) routes.push({ from: nb, path, lp: lpOf(p, me, nb) });
      return { prefix, routes: routes.sort(compareRoutes) };
    })
    .filter((e) => e.routes.length > 0);
}

const tablesOf = (p: BgpParams, st: State): Tables => Object.fromEntries(ASES.map((a) => [a, tableOf(p, st, a)])) as Record<AsId, Table>;

// Dışa duyurma kuralı: kendi öneki ve müşteriden öğrenilen yol herkese, eşten ya da sağlayıcıdan öğrenilen yol
// yalnızca müşterilere gider. Yol geldiği komşuya geri gönderilmez.
export function exportable(me: AsId, route: Route, nb: AsId): boolean {
  if (route.from === nb) return false;
  if (route.from === null || relation(me, route.from) === 'customer') return true;
  return relation(me, nb) === 'customer';
}

// Komşuya gönderilen yol: AS kendi numarasını başa ekler; önek sahibi istenirse numarasını birkaç kez daha ekler.
export function pathFor(p: BgpParams, me: AsId, route: Route, nb: AsId): number[] {
  const extra = route.from === null && me === OWNER && (nb === 'as2' || nb === 'as3') ? p.prepend[nb] : 0;
  return [...Array.from({ length: 1 + extra }, () => ASN[me]), ...route.path];
}

function advertise(p: BgpParams, st: State): Message[] {
  const out: Message[] = [];
  for (const me of ASES) {
    const table = tableOf(p, st, me);
    for (const nb of neighborsOf(me)) {
      if (!st.up.has(linkOf(me, nb) as LinkId)) continue;
      const sent = st.out[me].get(nb) ?? new Map<string, string>();
      st.out[me].set(nb, sent);
      const prefixes = [...new Set([...table.map((e) => e.prefix), ...sent.keys()])].sort((x, y) => prefixLen(x) - prefixLen(y));
      for (const prefix of prefixes) {
        const best = bestOf(table, prefix);
        const path = best && exportable(me, best, nb) ? pathFor(p, me, best, nb) : null;
        const prev = sent.get(prefix);
        if (path === null) {
          if (prev !== undefined) {
            sent.delete(prefix);
            out.push({ from: me, to: nb, kind: 'withdraw', prefix, path: [] });
          }
        } else if (pathKey(path) !== prev) {
          sent.set(prefix, pathKey(path));
          out.push({ from: me, to: nb, kind: 'update', prefix, path });
        }
      }
    }
  }
  return out;
}

export interface Loop {
  readonly at: AsId;
  readonly from: AsId;
}

// Mesajlar varır. Yolunda kendi numarasını gören AS duyuruyu döngü sayıp atar ve o komşudan gelen eski yolu da siler.
function deliver(st: State, msgs: readonly Message[]): Loop[] {
  const loops: Loop[] = [];
  for (const m of msgs) {
    const rib = st.ribIn[m.to].get(m.prefix) ?? new Map<AsId, readonly number[]>();
    st.ribIn[m.to].set(m.prefix, rib);
    if (m.kind === 'withdraw') rib.delete(m.from);
    else if (m.path.includes(ASN[m.to])) {
      rib.delete(m.from);
      loops.push({ at: m.to, from: m.from });
    } else rib.set(m.from, m.path);
    if (rib.size === 0) st.ribIn[m.to].delete(m.prefix);
  }
  return loops;
}

export type Phase = 'start' | 'break' | 'hijack';
export type WaveKind = 'update' | 'break' | 'select' | 'data';
export interface Hop {
  readonly from: AsId;
  readonly to: AsId;
  readonly link: LinkId;
  readonly kind: MessageKind | 'data';
  readonly prefix: string;
  readonly path: readonly number[];
  readonly frame: string;
}
export interface Wave {
  readonly kind: WaveKind;
  readonly phase: Phase;
  // Evredeki sırası, 1'den başlar.
  readonly round: number;
  readonly hops: readonly Hop[];
  readonly before: Tables;
  readonly after: Tables;
  readonly loops: readonly Loop[];
  // Bu dalgadan sonra yeni mesaj kalmadı.
  readonly settled: boolean;
}

export interface BgpRun {
  readonly params: BgpParams;
  readonly waves: readonly Wave[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  // Ping'in AS'ler üzerindeki yolu; ilk AS kullanıcının ağı, son AS paketin vardığı yer.
  readonly route: readonly AsId[];
  readonly final: Tables;
}

const MAX_ROUNDS = 20;

// Bağlantıların adresleri: n. bağlantı 10.0.n.0/30, adındaki ilk AS .1, ikincisi .2 alır.
export const linkIp = (l: LinkId, as: AsId) => `10.0.${LINKS.indexOf(l) + 1}.${linkEnds(l)[0] === as ? 1 : 2}`;
export const linkMac = (l: LinkId, as: AsId) => `00:1b:54:${(ASES.indexOf(as) + 1).toString(16).padStart(2, '0')}:${(LINKS.indexOf(l) + 1).toString(16).padStart(2, '0')}:01`;
// TCP oturumu: bağlantının adındaki ilk AS 179 numaralı portta dinler, öbürü geçici bir porttan bağlanır.
const tcpPorts = (l: LinkId, from: AsId) => {
  const eph = 50000 + LINKS.indexOf(l) * 113;
  return linkEnds(l)[0] === from ? { sport: 179, dport: eph } : { sport: eph, dport: 179 };
};

export function updateFrame(m: Message): FrameSpec {
  const l = linkOf(m.from, m.to) as LinkId;
  const update = m.kind === 'update';
  return [
    { layer: 'eth', values: { dst: linkMac(l, m.to), src: linkMac(l, m.from), type: 0x0800 } },
    // eBGP komşuları doğrudan bağlıdır; paket TTL 1 ile gider, başka bir router'dan geçemez.
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0xc0, id: 0x2a00 + LINKS.indexOf(l), flagsfrag: 0x4000, ttl: 1, proto: 6, src: linkIp(l, m.from), dst: linkIp(l, m.to) } },
    { layer: 'tcp', values: { ...tcpPorts(l, m.from), seq: 1402200000 + ASN[m.from], ack: 2215500000 + ASN[m.to], flags: 0x018, win: 16384, urg: 0 } },
    {
      layer: BGP_UPDATE,
      values: update
        ? { withdrawn: '', path: pathKey(m.path), nexthop: linkIp(l, m.from), nlri: m.prefix }
        : { withdrawn: m.prefix, path: '', nexthop: '', nlri: '' },
    },
  ];
}

export function pingFrame(from: AsId, to: AsId, hop: number): FrameSpec {
  const l = linkOf(from, to) as LinkId;
  return [
    { layer: 'eth', values: { dst: linkMac(l, to), src: linkMac(l, from), type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x41d2, flagsfrag: 0x4000, ttl: 63 - hop, proto: 1, src: USER_IP, dst: TARGET_IP } },
    { layer: 'icmp', values: { type: 8, code: 0, rest: 0x00170001 } },
    { layer: DATA, values: { length: 56 } },
  ];
}

export function build(p: BgpParams, prefix = 'f'): BgpRun {
  const st: State = {
    ribIn: Object.fromEntries(ASES.map((a) => [a, new Map()])) as State['ribIn'],
    own: Object.fromEntries(ASES.map((a) => [a, new Set<string>()])) as State['own'],
    out: Object.fromEntries(ASES.map((a) => [a, new Map()])) as State['out'],
    up: new Set(LINKS),
  };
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

  const rounds = (phase: Phase) => {
    let msgs = advertise(p, st);
    let round = 0;
    while (msgs.length > 0) {
      if (++round > MAX_ROUNDS) throw new Error('BGP yakınsamadı');
      const before = tablesOf(p, st);
      const hops = msgs.map((m): Hop => ({ ...m, link: linkOf(m.from, m.to) as LinkId, frame: refOf(`${m.from}>${m.to}:${m.kind}:${m.prefix}:${pathKey(m.path)}`, () => updateFrame(m)) }));
      const loops = deliver(st, msgs);
      msgs = advertise(p, st);
      waves.push({ kind: 'update', phase, round, hops, before, after: tablesOf(p, st), loops, settled: msgs.length === 0 });
    }
  };

  st.own[OWNER].add(PREFIX);
  rounds('start');

  if (p.broken) {
    const [a, b] = linkEnds(p.broken);
    const before = tablesOf(p, st);
    // Oturum düşer: iki uç birbirinden öğrendiği yolları siler ve o komşuya duyurduklarını unutur.
    st.up.delete(p.broken);
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const) {
      for (const [pre, rib] of [...st.ribIn[x]]) {
        rib.delete(y);
        if (rib.size === 0) st.ribIn[x].delete(pre);
      }
      st.out[x].delete(y);
    }
    waves.push({ kind: 'break', phase: 'break', round: 0, hops: [], before, after: tablesOf(p, st), loops: [], settled: false });
    rounds('break');
  }

  if (p.hijack) {
    st.own[p.hijack.by].add(p.hijack.len === 24 ? PREFIX : NARROW_PREFIX);
    rounds('hijack');
  }

  const final = tablesOf(p, st);
  waves.push({ kind: 'select', phase: 'start', round: 0, hops: [], before: final, after: final, loops: [], settled: true });

  // Ping: her AS hedef adres için en uzun önek eşleşmesinin en iyi yolunun komşusuna gönderir.
  const route: AsId[] = [HOME];
  for (;;) {
    const at = route.at(-1) as AsId;
    const hit = lookup(final[at]);
    if (!hit) throw new Error(`${at} için yol yok`);
    if (hit.route.from === null) break;
    if (route.includes(hit.route.from)) throw new Error('Ping döngüye girdi');
    route.push(hit.route.from);
  }
  if (route.length === 1) waves.push({ kind: 'data', phase: 'start', round: 1, hops: [], before: final, after: final, loops: [], settled: true });
  for (let i = 1; i < route.length; i++) {
    const from = route[i - 1] as AsId;
    const to = route[i] as AsId;
    const hit = lookup(final[from]) as { prefix: string };
    const hop: Hop = { from, to, link: linkOf(from, to) as LinkId, kind: 'data', prefix: hit.prefix, path: [], frame: refOf(`ping${i}`, () => pingFrame(from, to, i - 1)) };
    waves.push({ kind: 'data', phase: 'start', round: i, hops: [hop], before: final, after: final, loops: [], settled: true });
  }
  return { params: p, waves, frames, route, final };
}

// Sahnenin oynattığı gönderimler: dalga i saatte [i, i + 1] aralığında oynar.
export interface PlacedHop extends Hop {
  readonly index: number;
  readonly at: number;
}

export interface BgpPlan {
  readonly params: BgpParams;
  readonly hops: readonly PlacedHop[];
  readonly waves: readonly Wave[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly route: readonly AsId[];
  readonly initial: Tables;
}

export function plan(run: BgpRun): BgpPlan {
  const hops: PlacedHop[] = [];
  run.waves.forEach((w, at) => w.hops.forEach((h) => hops.push({ ...h, index: hops.length, at })));
  return { params: run.params, hops, waves: run.waves, frames: run.frames, route: run.route, initial: run.waves[0]?.before ?? run.final };
}

export function waveAt(now: number): { wave: number; progress: number } {
  if (now <= 0) return { wave: -1, progress: 0 };
  const wave = Math.ceil(now) - 1;
  return { wave, progress: now - wave };
}

// Saatte AS'lerin tabloları: mesajlar varınca yeni yol görünür.
export function tablesAt(pl: BgpPlan, now: number): Tables {
  const { wave, progress } = waveAt(now);
  const w = pl.waves[wave];
  if (!w) return wave < 0 ? pl.initial : (pl.waves.at(-1)?.after ?? pl.initial);
  return progress >= 1 ? w.after : w.before;
}

// Saatte kopuk görünen bağlantı: kopma dalgası başladıktan sonra.
export function brokenAt(pl: BgpPlan, now: number): LinkId | null {
  const at = pl.waves.findIndex((w) => w.kind === 'break');
  if (at < 0) return null;
  const { wave } = waveAt(now);
  return wave >= at ? pl.params.broken : null;
}

// Ping'in o ana dek ulaştığı AS'ler.
export function pingReached(pl: BgpPlan, now: number): readonly AsId[] {
  const { wave, progress } = waveAt(now);
  const first = pl.waves.findIndex((w) => w.kind === 'data');
  if (first < 0 || wave < first) return [];
  const done = wave - first + (progress >= 1 ? 1 : 0);
  return pl.route.slice(0, Math.min(pl.route.length, done + 1));
}

export const STEP_MS = 1500;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export const LESSON_STEPS = ['kurulum', 'sahip-duyurur', 'bolge-duyurur', 'yakinsama', 'secim', 'ping-cikar', 'ping-iletir', 'ping-varir'] as const;

export function lesson() {
  const pl = plan(build(BGP_LESSON, 'ders-'));
  if (pl.waves.length !== LESSON_STEPS.length - 1) throw new Error(`Dersin dalga sayısı adımlarla uyuşmuyor: ${pl.waves.length}`);
  return { plan: pl, timeline: clockTimeline(LESSON_STEPS) };
}

// Deneyin adım metinleri. Anahtarlar src/i18n/bgp-deney.ts'tedir; @ ile başlayan değerler AS adıdır.
const dev = (id: AsId) => `@${id}`;
const list = (ids: readonly string[]) => ids.join('|');
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function startText(p: BgpParams): LabText {
  const body: TextPart[] = [part('basla', { owner: dev(OWNER), home: dev(HOME), prefix: PREFIX })];
  for (const a of ASES) {
    const nb = p.prefer[a];
    if (nb) body.push(part('ayar-tercih', { as: dev(a), nb: dev(nb), lp: PREFERRED_LP }));
  }
  for (const nb of ['as2', 'as3'] as const) if (p.prepend[nb] > 0) body.push(part('ayar-uzatma', { owner: dev(OWNER), nb: dev(nb), n: p.prepend[nb] }));
  if (p.broken) {
    const [a, b] = linkEnds(p.broken);
    body.push(part('ayar-kopma', { a: dev(a), b: dev(b) }));
  }
  if (p.hijack) body.push(part('ayar-ele-gecirme', { h: dev(p.hijack.by), prefix: p.hijack.len === 24 ? PREFIX : NARROW_PREFIX }));
  return { title: part('b-basla'), body };
}

// Bir AS'in tablosunun dalgadaki değişimi: ilk yol, yeni yol, yolsuz kalma ya da gelen yolu tabloya ekleyip eskisini koruma.
function changeText(p: BgpParams, w: Wave, a: AsId, prefix: string, heardFrom: readonly AsId[]): TextPart[] {
  const out: TextPart[] = [];
  const before = bestOf(w.before[a], prefix);
  const after = bestOf(w.after[a], prefix);
  if (after === null) {
    if (before !== null) out.push(part('yol-yok', { as: dev(a), prefix }));
    return out;
  }
  const same = before !== null && before.from === after.from && pathKey(before.path) === pathKey(after.path);
  const fromVars = (r: Route) => ({ as: dev(a), nb: dev(r.from as AsId), path: pathKey(r.path), lp: r.lp, prefix });
  // Bu dalgada gelip tabloya giren ama seçilmeyen yollar; skip, cümlesi zaten kurulmuş yolun komşusudur.
  const kept = (skip: AsId | null) =>
    heardFrom.flatMap((nb) => {
      if (nb === after.from || nb === skip) return [];
      const r = w.after[a].find((e) => e.prefix === prefix)?.routes.find((x) => x.from === nb);
      return r ? [part(`korur-${reasonOf(after, r)}`, { as: dev(a), nb: dev(nb), lp: after.lp, newlp: r.lp, n: after.path.length, m: r.path.length })] : [];
    });
  if (!same) {
    if (after.from === null) return out;
    if (before === null) out.push(part('ilk-yol', fromVars(after)));
    else {
      const old = w.after[a].find((e) => e.prefix === prefix)?.routes.find((r) => r.from === before.from);
      if (!old) out.push(part('eski-gitti', fromVars(after)));
      else if (before.from === after.from) out.push(part('yol-degisti', fromVars(after)));
      else out.push(part(`yeni-${reasonOf(after, old)}`, { ...fromVars(after), old: dev(old.from as AsId), oldlp: old.lp, n: after.path.length, m: old.path.length }));
    }
    out.push(...kept(before?.from ?? null));
    // Eşten ya da sağlayıcıdan öğrenilen yol yalnızca müşterilere gider.
    const blocked = neighborsOf(a).filter((x) => x !== after.from && !exportable(a, after, x));
    if (blocked.length > 0) out.push(part('politika', { as: dev(a), nbs: list(blocked.map(dev)) }));
    return out;
  }
  // En iyi yol değişmedi; yeni gelen yol tabloya girdi ama kazanamadı.
  out.push(...kept(null));
  return out;
}

function updateText(p: BgpParams, w: Wave): LabText {
  const body: TextPart[] = [];
  if (w.phase === 'hijack' && w.round === 1 && p.hijack) body.push(part('ele-gecirme', { h: dev(p.hijack.by), prefix: p.hijack.len === 24 ? PREFIX : NARROW_PREFIX, owner: dev(OWNER) }));
  // Gönderen, tür, önek ve yol aynıysa komşular tek cümlede toplanır.
  const groups = new Map<string, Hop[]>();
  for (const h of w.hops) {
    const key = `${h.from}|${h.kind}|${h.prefix}|${pathKey(h.path)}`;
    groups.set(key, [...(groups.get(key) ?? []), h]);
  }
  for (const hs of groups.values()) {
    const h = hs[0] as Hop;
    const nbs = list(hs.map((x) => dev(x.to)));
    body.push(h.kind === 'update' ? part('duyurur', { as: dev(h.from), nbs, prefix: h.prefix, path: pathKey(h.path) }) : part('geri-ceker', { as: dev(h.from), nbs, prefix: h.prefix }));
  }
  for (const l of w.loops) body.push(part('dongu', { as: dev(l.at), nb: dev(l.from) }));
  const receivers = ASES.filter((a) => w.hops.some((h) => h.to === a));
  for (const a of receivers) {
    const prefixes = [...new Set(w.hops.filter((h) => h.to === a).map((h) => h.prefix))];
    for (const prefix of prefixes) {
      const heard = w.hops.filter((h) => h.to === a && h.prefix === prefix && h.kind === 'update' && !w.loops.some((l) => l.at === a && l.from === h.from)).map((h) => h.from);
      body.push(...changeText(p, w, a, prefix, heard));
    }
  }
  if (w.settled) body.push(part('yakinsadi'));
  const title =
    w.phase === 'hijack' && w.round === 1 && p.hijack ? part('b-ele-gecirme', { h: dev(p.hijack.by) }) : w.phase === 'break' && w.hops.some((h) => h.kind === 'withdraw') ? part('b-geri-cekme', { n: w.round }) : part('b-tur', { n: w.round });
  return { title, body };
}

function breakText(p: BgpParams, w: Wave): LabText {
  const [a, b] = linkEnds(p.broken as LinkId);
  const body: TextPart[] = [part('kopma', { a: dev(a), b: dev(b) })];
  for (const x of [a, b]) body.push(...changeText(p, w, x, PREFIX, []));
  return { title: part('b-kopma', { a: dev(a), b: dev(b) }), body };
}

function selectText(run: BgpRun): LabText {
  const t = run.final[HOME];
  const body: TextPart[] = [];
  const hit = lookup(t);
  if (hit && hit.route.from === null) {
    body.push(part('secim-kendi', { as: dev(HOME) }));
    return { title: part('b-secim', { as: dev(HOME) }), body };
  }
  const entry = t.find((e) => e.prefix === PREFIX);
  for (const r of entry?.routes ?? []) body.push(part(r.from === null ? 'secim-kendi-yol' : 'secim-yol', { nb: r.from ? dev(r.from) : '', path: pathKey(r.path), lp: r.lp }));
  const [best, second] = entry?.routes ?? [];
  if (best && second) {
    const why = reasonOf(best, second);
    body.push(part(`secim-${why}`, { nb: best.from ? dev(best.from) : '', lp: best.lp, oldlp: second.lp, n: best.path.length, m: second.path.length }));
  } else if (best) body.push(part('secim-tek', { nb: dev(best.from as AsId) }));
  if (hit && hit.prefix !== PREFIX) body.push(part('secim-dar', { prefix: hit.prefix, nb: dev(hit.route.from as AsId) }));
  return { title: part('b-secim', { as: dev(HOME) }), body };
}

function dataText(run: BgpRun, w: Wave, last: boolean): LabText {
  const body: TextPart[] = [];
  const h = w.hops[0];
  const end = run.route.at(-1) as AsId;
  if (w.round === 1) body.push(part('ping', { as: dev(HOME), ip: TARGET_IP }));
  if (h) body.push(part('paket', { from: dev(h.from), to: dev(h.to), prefix: h.prefix, ip: TARGET_IP }));
  if (last) {
    if (run.route.length === 1) body.push(part('yerinde', { as: dev(HOME), owner: dev(OWNER) }));
    else if (end === OWNER) body.push(part('varir', { to: dev(end), ip: TARGET_IP }));
    else body.push(part('kacirildi', { to: dev(end), owner: dev(OWNER) }));
  }
  let title: TextPart;
  // Öneki kullanıcının ağı ele geçirdiyse paket hiç yola çıkmaz.
  if (!h) title = part('b-yerinde', { as: dev(HOME) });
  else if (!last) title = part('b-paket', { from: dev(h.from), to: dev(h.to) });
  else title = end === OWNER ? part('b-varir', { to: dev(end) }) : part('b-kacirildi', { to: dev(end) });
  return { title, body };
}

export interface BgpLab {
  readonly run: BgpRun;
  readonly plan: BgpPlan;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

export function experiment(p: BgpParams, prefix = 'deney-'): BgpLab {
  const run = build(p, prefix);
  const ids = [`${prefix}basla`, ...run.waves.map((_, i) => `${prefix}dalga-${i + 1}`)];
  const last = run.waves.length - 1;
  const texts = [
    startText(p),
    ...run.waves.map((w, i) => (w.kind === 'update' ? updateText(p, w) : w.kind === 'break' ? breakText(p, w) : w.kind === 'select' ? selectText(run) : dataText(run, w, i === last))),
  ];
  return { run, plan: plan(run), timeline: clockTimeline(ids), texts };
}

export const sameParams = (a: BgpParams, b: BgpParams) =>
  a.broken === b.broken &&
  a.prepend.as2 === b.prepend.as2 &&
  a.prepend.as3 === b.prepend.as3 &&
  a.hijack?.by === b.hijack?.by &&
  a.hijack?.len === b.hijack?.len &&
  ASES.every((x) => a.prefer[x] === b.prefer[x]);

// Cisco show ip bgp çıktısı; tablo o anki haliyle.
export function showIpBgp(table: Table, me: AsId, up: (l: LinkId) => boolean): string[] {
  const lines = [
    `AS${ASN[me]}# show ip bgp`,
    `BGP table version is ${table.reduce((n, e) => n + e.routes.length, 1)}, local router ID is ${ROUTER_ID[me]}`,
    'Status codes: * valid, > best',
    'Origin codes: i - IGP',
    '',
    '     Network            Next Hop         LocPrf Path',
  ];
  if (table.length === 0) return [...lines, '', '% No BGP routes yet'];
  for (const e of table)
    e.routes.forEach((r, i) => {
      const mark = i === 0 ? '*>' : '* ';
      const net = (i === 0 ? e.prefix : '').padEnd(18);
      const hop = (r.from ? linkIp(linkOf(me, r.from) as LinkId, r.from) : '0.0.0.0').padEnd(16);
      const lp = String(r.from ? r.lp : '').padStart(6);
      lines.push(` ${mark}  ${net} ${hop} ${lp} ${[...r.path.map(String), 'i'].join(' ')}`);
    });
  const down = LINKS.filter((l) => !up(l) && linkEnds(l).includes(me));
  for (const l of down) {
    const other = linkEnds(l).find((x) => x !== me) as AsId;
    lines.push('', `%BGP-5-ADJCHANGE: neighbor ${linkIp(l, other)} Down Interface flap`);
  }
  return lines;
}

// Şemanın yerleşimi: üstte birbirinin eşi iki büyük sağlayıcı, ortada kullanıcının ağı, altta bölgesel sağlayıcılar
// ve en altta önek sahibi. Sağlayıcı müşterisinin üstündedir. Haritanın altında seçili AS'in BGP tablosu durur: başlık,
// sütun adları ve en fazla iki önek ile dört yol, yani altı satır. AS_PATH uzatmayla yedi numaraya çıktığı için son sütundadır.
export const TABLE_ROWS = 8;
export type Point = readonly [number, number];
export interface BgpView {
  readonly width: number;
  readonly height: number;
  readonly node: Readonly<Record<AsId, Point>>;
  readonly box: Point;
  readonly tableTop: number;
  readonly rowHeight: number;
  readonly font: number;
  // Tablo sütunlarının x değeri: en iyi yol işareti, komşu, LOCAL_PREF ve AS_PATH.
  readonly cols: { readonly mark: number; readonly nb: number; readonly lp: number; readonly path: number };
}

export const BGP_WIDE: BgpView = {
  width: 600,
  height: 364 + TABLE_ROWS * 20 + 8,
  node: { as4: [150, 46], as5: [450, 46], as6: [300, 136], as2: [150, 226], as3: [450, 226], as1: [300, 316] },
  box: [150, 54],
  tableTop: 364,
  rowHeight: 20,
  font: 13,
  cols: { mark: 24, nb: 44, lp: 132, path: 182 },
};

export const BGP_NARROW: BgpView = {
  width: 400,
  height: 344 + TABLE_ROWS * 19 + 8,
  node: { as4: [96, 42], as5: [304, 42], as6: [200, 128], as2: [96, 214], as3: [304, 214], as1: [200, 300] },
  box: [128, 50],
  tableTop: 344,
  rowHeight: 19,
  font: 12,
  cols: { mark: 10, nb: 26, lp: 96, path: 130 },
};

// Kutunun kenarında, öbür kutuya bakan nokta.
function exitPoint(c: Point, size: Point, toward: Point): Point {
  const dx = toward[0] - c[0];
  const dy = toward[1] - c[1];
  const sx = dx === 0 ? Infinity : size[0] / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : size[1] / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return [c[0] + dx * s, c[1] + dy * s];
}

// Bağlantının iki ucu kutuların kenarında; ilk nokta adındaki ilk AS'tedir.
export function linkPoints(l: LinkId, v: BgpView): readonly [Point, Point] {
  const [a, b] = linkEnds(l);
  return [exitPoint(v.node[a], v.box, v.node[b]), exitPoint(v.node[b], v.box, v.node[a])];
}

// Mesajın bağlantıdaki yeri; iki yönde giden mesajlar üst üste binmesin diye çizginin iki yanına ayrılır.
export function hopPoint(hop: Hop, progress: number, v: BgpView): Point {
  const [p, q] = linkPoints(hop.link, v);
  const [a, b] = linkEnds(hop.link)[0] === hop.from ? [p, q] : [q, p];
  const t = 0.18 + 0.64 * progress;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const side = linkEnds(hop.link)[0] === hop.from ? 1 : -1;
  const off = 9 * side;
  return [a[0] + (b[0] - a[0]) * t + ((b[1] - a[1]) / len) * off, a[1] + (b[1] - a[1]) * t - ((b[0] - a[0]) / len) * off];
}
