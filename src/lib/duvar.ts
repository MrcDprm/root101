import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Paket süzen güvenlik duvarı: web sunucusunun önündeki duvar gelen her paketi kural listesinde yukarıdan aşağı arar ve
// ilk tutan kuralı uygular; hiçbiri tutmazsa varsayılan eylem uygulanır. Dört paket gelir: dışarıdan web isteği,
// yöneticiden SSH, dışarıdan SSH ve dışarıdan uzak masaüstü. Kural sırası ters olursa herkese SSH yasağı yöneticinin
// iznini gölgeler; varsayılan eylem izin olursa hiçbir kuralın anmadığı uzak masaüstü açık kalır.

export const ORDERS = ['dogru', 'ters'] as const;
export type Order = (typeof ORDERS)[number];
export const DEFAULTS = ['red', 'izin'] as const;
export type Action = (typeof DEFAULTS)[number];
export type Params = { readonly sira: Order; readonly varsayilan: Action };
export const ALL_PARAMS: readonly Params[] = ORDERS.flatMap((sira) => DEFAULTS.map((varsayilan) => ({ sira, varsayilan })));

export const WEB = '10.0.0.10';
export const ADMIN = '192.168.1.5';
export const OUTSIDE = '85.10.1.7';

export type Source = 'dis' | 'yonetici';
export interface Packet {
  readonly from: Source;
  readonly port: number;
  // Duvarın bu pakete vermesi gereken karar.
  readonly want: boolean;
}
export const PACKETS: readonly Packet[] = [
  { from: 'dis', port: 443, want: true },
  { from: 'yonetici', port: 22, want: true },
  { from: 'dis', port: 22, want: false },
  { from: 'dis', port: 3389, want: false },
];
export const addressOf = (s: Source) => (s === 'dis' ? OUTSIDE : ADMIN);

export interface Rule {
  // null her kaynağa uyar.
  readonly src: string | null;
  readonly port: number;
  readonly action: Action;
}
const WEB_RULE: Rule = { src: null, port: 443, action: 'izin' };
const ADMIN_RULE: Rule = { src: ADMIN, port: 22, action: 'izin' };
const SSH_BAN: Rule = { src: null, port: 22, action: 'red' };
export const rulesOf = (p: Params): readonly Rule[] => (p.sira === 'dogru' ? [WEB_RULE, ADMIN_RULE, SSH_BAN] : [WEB_RULE, SSH_BAN, ADMIN_RULE]);
const matches = (r: Rule, x: Packet) => (r.src === null || r.src === addressOf(x.from)) && r.port === x.port;

export interface Step {
  readonly packet: Packet;
  // Tutan kuralın sırası; hiçbiri tutmazsa kural sayısı, yani varsayılan satır.
  readonly rule: number;
  readonly pass: boolean;
}
export function simulate(p: Params): Step[] {
  const rules = rulesOf(p);
  return PACKETS.map((packet) => {
    const i = rules.findIndex((r) => matches(r, packet));
    const action = i < 0 ? p.varsayilan : rules[i]!.action;
    return { packet, rule: i < 0 ? rules.length : i, pass: action === 'izin' };
  });
}
// Geçmemesi gerekirken geçen ve geçmesi gerekirken düşen paketler.
export const openings = (p: Params) => simulate(p).filter((x) => x.pass && !x.packet.want);
export const blocked = (p: Params) => simulate(p).filter((x) => !x.pass && x.packet.want);
export type Outcome = 'dogru' | 'engel' | 'acik' | 'ikisi';
export function outcomeOf(p: Params): Outcome {
  const o = openings(p).length > 0;
  const b = blocked(p).length > 0;
  return o && b ? 'ikisi' : o ? 'acik' : b ? 'engel' : 'dogru';
}

const P = (sira: Order, varsayilan: Action): Params => ({ sira, varsayilan });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('dogru', 'red') },
  { id: 'dogru', show: 'calisma', p: P('dogru', 'red') },
  { id: 'ters', show: 'calisma', p: P('ters', 'red') },
  { id: 'acik', show: 'calisma', p: P('dogru', 'izin') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ w: WEB, a: ADMIN, d: OUTSIDE });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars();
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.sira}`, v), part(`hazir-${p.varsayilan}`)] };
  const body = [part(`sonuc-${outcomeOf(p)}`, v)];
  if (p.sira === 'ters') body.push(part('sonuc-golge'));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Doğru karar yeşil; geçmemesi gerekirken geçen kırmızı, geçmesi gerekirken düşen sarı.
export const markOf = (x: Step): Mark => (x.pass === x.packet.want ? 'ok' : x.pass ? 'trap' : 'miss');

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const rules = rulesOf(p);
  const owner = (x: Packet) => (x.from === 'dis' ? 1 : 2);
  const label = (x: Packet): Txt => ({ key: `duvar.paket.${x.from}`, vars: { p: x.port } });

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'duvar.baslik' };
    if (cur === null) return { title, op: { key: 'duvar.bekliyor' }, fields: [field({ key: 'duvar.hedef' }, WEB, 0)], result: null, mark: null };
    const x = cur.packet;
    const result = cur.pass === x.want ? (cur.pass ? 'gecti' : 'dustu') : cur.pass ? 'acik' : 'engel';
    return {
      title,
      op: `${addressOf(x.from)} → :${x.port}`,
      // Tutan kuralın sırası; varsayılan satır yıldızla gösterilir. Eylem sonuçta yazar.
      fields: [field({ key: 'duvar.kural' }, cur.rule < rules.length ? String(cur.rule + 1) : '*', 0), field('port', String(x.port), 2)],
      result: { key: `duvar.sonuc.${result}` },
      mark: markOf(cur),
    };
  };

  const ruleRows: Txt[][] = [...rules.map((r): Txt[] => [r.src ?? '*', String(r.port), { key: `duvar.eylemAdi.${r.action}` }]), ['*', '*', { key: `duvar.eylemAdi.${p.varsayilan}` }]];
  // Her paket kendi sütununda: geldiğinde üst satırda, karardan sonra geçen ya da düşen satırında.
  const empty: MemCell = { w: 1, text: '', owner: null, mark: null };
  const row = (keep: (x: Step) => boolean): MemCell[] =>
    PACKETS.map((_, i) => {
      const x = shown[i];
      return x !== undefined && keep(x) ? { w: 1, text: label(x.packet), owner: owner(x.packet), mark: x === cur || x.pass !== x.packet.want ? markOf(x) : null } : empty;
    });

  const event = (): Txt | null => {
    if (cur === null) return null;
    const v = { s: addressOf(cur.packet.from), p: cur.packet.port, k: cur.rule + 1 };
    return cur.rule < rules.length ? { key: `duvar.ev.kural.${rules[cur.rule]!.action}`, vars: v } : { key: `duvar.ev.varsayilan.${p.varsayilan}`, vars: v };
  };

  return {
    owners: ['0', 'dis', 'yonetici'],
    addr: addr(),
    mmu: {
      title: { key: 'duvar.tablo' },
      cols: [{ key: 'duvar.kaynak' }, 'port', { key: 'duvar.eylem' }],
      rows: ruleRows,
      hit: cur === null ? null : cur.rule,
      mark: cur === null ? null : markOf(cur),
      note: cur === null ? null : { key: `duvar.not.${p.varsayilan}` },
    },
    memory: {
      title: { key: 'duvar.bellek' },
      rows: [
        { label: { key: 'duvar.gelen' }, cells: PACKETS.map((x, i) => (i < k ? { w: 1, text: label(x), owner: owner(x), mark: i === k - 1 ? 'new' : null } : empty)) },
        { label: { key: 'duvar.gecen' }, cells: row((x) => x.pass) },
        { label: { key: 'duvar.dusen' }, cells: row((x) => !x.pass) },
      ],
    },
    trace: {
      slots: PACKETS.length,
      items: shown.map((x) => ({ text: `:${x.packet.port}`, mark: markOf(x) })),
      stats: k === 0 ? [] : [{ key: 'duvar.sayac', vars: { n: shown.filter((x) => x.pass !== x.packet.want).length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `duvar.bitti.${outcomeOf(p)}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const duvarDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'sira', options: ORDERS },
    { key: 'varsayilan', options: DEFAULTS },
  ],
  cell: cellOf,
};
