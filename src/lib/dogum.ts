import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { sha256, utf8 } from './sha256.ts';

// Doğum günü saldırısı: özetin yalnız ilk b biti kullanılırsa kaç denemede eşleşme bulunur. Çarpışma aramasında saldırgan
// 190 TL ve 990 TL mesajlarının sürümlerini sırayla özetler ve iki gruptan aynı özeti veren bir çift arar; her yeni özet
// karşı gruptaki bütün özetlerle karşılaştırıldığı için 2^(b/2) mertebesinde denemede bulur. Yalnız karşı grupla
// karşılaştırıldığından ortalama tam olarak karekök(π·2^b) civarındadır: 8 bitte 28, 12 bitte 113. İkinci öngörüntü
// aramasında hedef sabittir, imzalanmış 190 TL'nin özeti; her deneme yalnız ona karşılaştırılır ve ortalama 2^b deneme gerekir.

export const BITS = [8, 12] as const;
export type Bits = (typeof BITS)[number];
export const SEARCHES = ['carpisma', 'ikinci'] as const;
export type Search = (typeof SEARCHES)[number];
export type Params = { readonly cikti: Bits; readonly arama: Search };
export const ALL_PARAMS: readonly Params[] = BITS.flatMap((cikti) => SEARCHES.map((arama) => ({ cikti, arama })));

export const GOOD = '190 TL';
export const BAD = '990 TL';
export const TARGET = GOOD;
export const WINDOW = 8;
export const TRACE = 16;

// SHA-256'nın ilk b biti, b/4 haneli onaltılık olarak.
export const topBits = (m: string, b: Bits) => {
  const h = sha256(utf8(m));
  return (h[0]! * 256 + h[1]!) >> (16 - b);
};
export const hexBits = (x: number, b: Bits) => x.toString(16).padStart(b / 4, '0');
export const expectedTries = (p: Params) => (p.arama === 'carpisma' ? Math.round(Math.sqrt(Math.PI * 2 ** p.cikti)) : 2 ** p.cikti);

export type Group = 'iyi' | 'kotu';
export interface Step {
  readonly m: string;
  readonly group: Group;
  readonly h: number;
  // Eşleşilen mesaj: çarpışmada karşı gruptan ilk aynı özetli mesaj, ikinci ön görüntüde hedef.
  readonly match: string | null;
}
const cache = new Map<string, Step[]>();
export function simulate(p: Params): Step[] {
  const id = `${p.cikti}-${p.arama}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const out: Step[] = [];
  if (p.arama === 'carpisma') {
    const seen: Record<Group, Map<number, string>> = { iyi: new Map(), kotu: new Map() };
    for (let i = 1; out.length === 0 || out[out.length - 1]!.match === null; i++)
      for (const group of ['iyi', 'kotu'] as const) {
        const m = `${group === 'iyi' ? GOOD : BAD} #${i}`;
        const h = topBits(m, p.cikti);
        const match = seen[group === 'iyi' ? 'kotu' : 'iyi'].get(h) ?? null;
        out.push({ m, group, h, match });
        if (match !== null) break;
        if (!seen[group].has(h)) seen[group].set(h, m);
      }
  } else {
    const t = topBits(TARGET, p.cikti);
    for (let i = 1; out.length === 0 || out[out.length - 1]!.match === null; i++) {
      const m = `${BAD} #${i}`;
      const h = topBits(m, p.cikti);
      out.push({ m, group: 'kotu', h, match: h === t ? TARGET : null });
    }
  }
  cache.set(id, out);
  return out;
}
export const triesOf = (p: Params) => simulate(p).length;
export const foundOf = (p: Params) => simulate(p).at(-1)!;

const P = (cikti: Bits, arama: Search): Params => ({ cikti, arama });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P(8, 'carpisma') },
  { id: 'carpisma', show: 'calisma', p: P(8, 'carpisma') },
  { id: 'ikinci', show: 'calisma', p: P(8, 'ikinci') },
  { id: 'uzun-carpisma', show: 'calisma', p: P(12, 'carpisma') },
  { id: 'uzun-ikinci', show: 'calisma', p: P(12, 'ikinci') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const f = foundOf(p);
  return { b: p.cikti, d: 2 ** p.cikti, k: p.arama === 'carpisma' ? p.cikti / 2 : p.cikti, e: expectedTries(p), n: triesOf(p), m: f.m, m2: f.match ?? '', h: hexBits(f.h, p.cikti), t: hexBits(topBits(TARGET, p.cikti), p.cikti) };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.arama}`, v)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.arama}`, v), part(`sonuc-oran-${p.arama}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const hex = (h: number) => hexBits(h, p.cikti);
  const target = topBits(TARGET, p.cikti);
  const coll = p.arama === 'carpisma';
  const partner = done ? cur!.match : null;
  const markOf = (x: Step, i: number): Mark => (done && (i === k - 1 || x.m === partner) ? 'trap' : i === k - 1 ? 'new' : null);

  // Bir grubun son WINDOW özeti, geriye doğru taranır; eşleşilen eski mesaj pencerenin dışındaysa en başa sabitlenir.
  const rowOf = (group: Group): MemCell[] => {
    let win: number[] = [];
    for (let i = k - 1; i >= 0 && win.length < WINDOW; i--) if (s[i]!.group === group) win.unshift(i);
    const pin = partner === null ? -1 : s.findIndex((x, i) => i < k && x.group === group && x.m === partner);
    if (pin >= 0 && !win.includes(pin)) win = [pin, ...win.slice(1 - WINDOW)];
    const cells = win.map((i): MemCell => ({ w: 1, text: hex(s[i]!.h), owner: group === 'iyi' ? 1 : 2, mark: markOf(s[i]!, i) }));
    while (cells.length < WINDOW) cells.push({ w: 1, text: '', owner: null, mark: null });
    return cells;
  };
  const targetRow: MemCell[] = [{ w: 1, text: { key: 'dogum.hedefHucre', vars: { m: TARGET, h: hex(target) } }, owner: 1, mark: done ? 'trap' : null }];

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'dogum.baslik' };
    if (cur === null)
      return {
        title,
        op: { key: `dogum.ad.${p.arama}` },
        fields: [field({ key: 'dogum.cikti' }, `${p.cikti} bit`, 0), field({ key: 'dogum.beklenen' }, String(expectedTries(p)), 2)],
        result: null,
        mark: null,
      };
    return {
      title,
      op: cur.m,
      fields: [field({ key: 'dogum.ozet' }, hex(cur.h), 0), field({ key: coll ? 'dogum.karsi' : 'dogum.hedef' }, coll ? String(s.filter((x, i) => i < k - 1 && x.group !== cur.group).length) : hex(target), 2)],
      result: cur.match === null ? { key: 'dogum.sonucYok' } : { key: 'dogum.sonucVar', vars: { m: cur.match } },
      mark: cur.match === null ? 'new' : 'trap',
    };
  };
  const last = s.slice(Math.max(0, k - 3), k).reverse();
  const first = Math.max(0, k - TRACE);
  const trace = s.slice(first, k);

  return {
    owners: ['0', 'iyi', 'kotu'],
    addr: addr(),
    mmu: {
      title: { key: 'dogum.tablo' },
      cols: [{ key: 'dogum.mesaj' }, { key: 'dogum.ozet' }, { key: 'dogum.esles' }],
      rows: last.map((x): Txt[] => [x.m, hex(x.h), x.match ?? '-']),
      hit: done ? 0 : null,
      mark: done ? 'trap' : null,
      note: cur === null ? null : { key: `dogum.not.${p.arama}` },
    },
    memory: {
      title: { key: `dogum.bellek.${p.arama}` },
      rows: coll
        ? [
            { label: GOOD, cells: rowOf('iyi') },
            { label: BAD, cells: rowOf('kotu') },
          ]
        : [
            { label: { key: 'dogum.hedefSatir' }, cells: targetRow },
            { label: BAD, cells: rowOf('kotu') },
          ],
    },
    trace: {
      slots: TRACE,
      items: trace.map((x, j) => ({ text: hex(x.h), mark: markOf(x, first + j) })),
      stats: k === 0 ? [] : [{ key: 'dogum.sayac', vars: { n: k, e: expectedTries(p) } }],
    },
    time: k,
    event:
      cur === null
        ? null
        : cur.match === null
          ? { key: 'dogum.evYok', vars: { m: cur.m, h: hex(cur.h) } }
          : { key: `dogum.evVar.${p.arama}`, vars: { m: cur.m, m2: cur.match, h: hex(cur.h) } },
    summary: done ? { key: `dogum.bitti.${p.arama}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'deneme', vars: { n: triesOf(p) } });

export const dogumDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'cikti', options: BITS },
    { key: 'arama', options: SEARCHES },
  ],
  cell: cellOf,
};
