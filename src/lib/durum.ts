import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Durum tutan güvenlik duvarı: iç ağdaki bilgisayar bir siteye 443 portundan bağlanır, sonra dışarıdaki saldırgan
// içeri bir paket yollar. Durum tutmayan duvar her paketi tek başına değerlendirir; sitenin cevapları geçebilsin diye
// 443 portundan gelen ACK bayraklı her pakete izin vermek zorundadır ve aynı kurala uyan sahte bir ACK de geçer. Durum
// tutan duvar dışarı açılan bağlantıyı tabloya yazar; içeri gelen paket ancak tablodaki bir bağlantıya aitse geçer.

export const KINDS = ['durumsuz', 'durumlu'] as const;
export type FirewallKind = (typeof KINDS)[number];
export const ATTACKS = ['ack', 'syn'] as const;
export type Attack = (typeof ATTACKS)[number];
export type Params = { readonly tur: FirewallKind; readonly saldiri: Attack };
export const ALL_PARAMS: readonly Params[] = KINDS.flatMap((tur) => ATTACKS.map((saldiri) => ({ tur, saldiri })));

export const CLIENT = '10.0.0.5';
export const CLIENT_PORT = 51000;
export const SITE = '203.0.113.10';
export const ATTACKER = '198.51.100.66';

export type Flag = 'syn' | 'synack' | 'ack' | 'veri';
export interface Packet {
  readonly out: boolean;
  readonly src: string;
  readonly sport: number;
  readonly dst: string;
  readonly dport: number;
  readonly flag: Flag;
  readonly attack: boolean;
}
const out = (flag: Flag): Packet => ({ out: true, src: CLIENT, sport: CLIENT_PORT, dst: SITE, dport: 443, flag, attack: false });
const reply = (flag: Flag): Packet => ({ out: false, src: SITE, sport: 443, dst: CLIENT, dport: CLIENT_PORT, flag, attack: false });
export const attackOf = (a: Attack): Packet =>
  a === 'ack'
    ? { out: false, src: ATTACKER, sport: 443, dst: CLIENT, dport: CLIENT_PORT, flag: 'ack', attack: true }
    : { out: false, src: ATTACKER, sport: 40000, dst: CLIENT, dport: 445, flag: 'syn', attack: true };
export const packetsOf = (p: Params): readonly Packet[] => [out('syn'), reply('synack'), out('ack'), reply('veri'), attackOf(p.saldiri)];
// SYN dışındaki her TCP paketi ACK bayrağı taşır.
const hasAck = (x: Packet) => x.flag !== 'syn';

// Durum tutmayan duvarın kuralları: dışarı her şey, içeri 443'ten gelen ACK bayraklı paketler; gerisi red.
export const STATELESS_RULES = 2;
export interface Step {
  readonly packet: Packet;
  readonly pass: boolean;
  // Durumsuzda tutan kuralın sırası, kural yoksa varsayılan satır; durumluda tablodaki kaydın sırası, yoksa null.
  readonly row: number | null;
  // Bu adımdan sonra durum tablosundaki bağlantı; yoksa null.
  readonly state: 'syn' | 'kuruldu' | null;
}
export function simulate(p: Params): Step[] {
  let state: Step['state'] = null;
  return packetsOf(p).map((x): Step => {
    if (p.tur === 'durumsuz') {
      const rule = x.out ? 0 : x.sport === 443 && hasAck(x) ? 1 : STATELESS_RULES;
      return { packet: x, pass: rule < STATELESS_RULES, row: rule, state: null };
    }
    // Durumlu: dışarı açılan bağlantı tabloya yazılır; içeri gelen ancak tablodaki bağlantının ters yönüyse geçer. İlk
    // cevap gelince bağlantı kurulmuş sayılır.
    if (x.out) {
      if (x.flag === 'syn') state = 'syn';
      return { packet: x, pass: true, row: 0, state };
    }
    const known = state !== null && x.src === SITE && x.sport === 443 && x.dport === CLIENT_PORT;
    if (known) state = 'kuruldu';
    return { packet: x, pass: known, row: known ? 0 : null, state };
  });
}
export const attackPasses = (p: Params) => simulate(p).at(-1)!.pass;
export type Outcome = 'gecti' | 'dustu';
export const outcomeOf = (p: Params): Outcome => (attackPasses(p) ? 'gecti' : 'dustu');

const P = (tur: FirewallKind, saldiri: Attack): Params => ({ tur, saldiri });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('durumsuz', 'syn') },
  { id: 'syn', show: 'calisma', p: P('durumsuz', 'syn') },
  { id: 'ack', show: 'calisma', p: P('durumsuz', 'ack') },
  { id: 'durum', show: 'calisma', p: P('durumlu', 'ack') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ c: CLIENT, k: CLIENT_PORT, s: SITE, a: ATTACKER });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars();
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.tur}`), part(`hazir-${p.saldiri}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.tur}-${p.saldiri}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Geçen meşru paket ve düşen saldırı yeşil, geçen saldırı kırmızı.
export const markOf = (x: Step): Mark => (x.packet.attack && x.pass ? 'trap' : 'ok');

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const owner = (x: Packet) => (x.attack ? 3 : x.out ? 1 : 2);
  const label = (x: Packet): Txt => ({ key: `durum.bayrak.${x.flag}` });
  const stateful = p.tur === 'durumlu';

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'durum.baslik' };
    if (cur === null) return { title, op: { key: 'durum.bekliyor' }, fields: [field({ key: 'durum.ic' }, CLIENT, 0)], result: null, mark: null };
    const x = cur.packet;
    const why = stateful ? (x.out && x.flag === 'syn' ? 'yeni' : cur.pass ? 'tabloda' : 'yok') : cur.row! < STATELESS_RULES ? `kural${cur.row! + 1}` : 'varsayilan';
    return {
      title,
      op: { key: `durum.op.${x.out ? 'giden' : 'gelen'}`, vars: { s: x.sport, d: x.dport } },
      fields: [field({ key: 'durum.kaynak' }, x.src, 0)],
      result: { key: `durum.sonuc.${why}` },
      mark: markOf(cur),
    };
  };

  // Durumsuzda kural listesi, durumluda bağlantı tablosu.
  const ruleRows: Txt[][] = [
    [{ key: 'durum.yon.disari' }, { key: 'durum.kosul.hepsi' }, { key: 'durum.izin' }],
    [{ key: 'durum.yon.iceri' }, { key: 'durum.kosul.ack' }, { key: 'durum.izin' }],
    ['*', '*', { key: 'durum.red' }],
  ];
  const state = cur?.state ?? null;
  const stateRows: Txt[][] = state === null ? [] : [[`:${CLIENT_PORT}`, SITE, { key: `durum.hal.${state}` }]];
  const hit = cur === null ? null : cur.row;

  const empty: MemCell = { w: 1, text: '', owner: null, mark: null };
  const row = (keep: (x: Step) => boolean): MemCell[] =>
    s.map((x, i) => (i < k && keep(x) ? { w: 1, text: label(x.packet), owner: owner(x.packet), mark: x === cur || markOf(x) === 'trap' ? markOf(x) : null } : empty));

  const event = (): Txt | null => {
    if (cur === null) return null;
    const x = cur.packet;
    const who = x.attack ? 'saldirgan' : x.out ? 'istemci' : 'site';
    return { key: `durum.ev.${who}.${cur.pass ? 'gecti' : 'dustu'}`, vars: { ...vars(), d: x.dport } };
  };

  return {
    owners: ['0', 'istemci', 'site', 'saldirgan'],
    addr: addr(),
    mmu: stateful
      ? {
          title: { key: 'durum.tabloDurum' },
          cols: [{ key: 'durum.icUc' }, { key: 'durum.disUc' }, { key: 'durum.halSutun' }],
          rows: stateRows,
          hit: hit === null || stateRows.length === 0 ? null : hit,
          mark: hit === null || stateRows.length === 0 ? null : markOf(cur!),
          note: { key: 'durum.not.durumlu' },
        }
      : {
          title: { key: 'durum.tabloKural' },
          cols: [{ key: 'durum.yonSutun' }, { key: 'durum.kosulSutun' }, { key: 'durum.eylem' }],
          rows: ruleRows,
          hit,
          mark: hit === null ? null : markOf(cur!),
          note: cur === null ? null : { key: 'durum.not.durumsuz' },
        },
    memory: {
      title: { key: 'durum.bellek' },
      rows: [
        { label: { key: 'durum.paket' }, cells: s.map((x, i) => (i < k ? { w: 1, text: label(x.packet), owner: owner(x.packet), mark: i === k - 1 ? 'new' : null } : empty)) },
        { label: { key: 'durum.gecen' }, cells: row((x) => x.pass) },
        { label: { key: 'durum.dusen' }, cells: row((x) => !x.pass) },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: { key: `durum.chip.${x.packet.flag}` }, mark: markOf(x) })),
      stats: k === 0 ? [] : [{ key: 'durum.sayac', vars: { n: shown.filter((x) => x.pass).length, t: k } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `durum.bitti.${p.tur}.${outcomeOf(p)}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const durumDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'tur', options: KINDS },
    { key: 'saldiri', options: ATTACKS },
  ],
  cell: cellOf,
};
