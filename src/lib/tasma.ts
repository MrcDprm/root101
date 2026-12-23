import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Yığında tampon taşması. 32 bitlik bir programın çerçevesi dört baytlık sözcüklerle gösterilir: 16 baytlık tampon,
// hemen üstünde eski taban adresi ve fonksiyonun dönüş adresi. Okuma, tamponun boyuna bakmazsa fazla baytlar üstteki
// sözcüklere yazılır. Kanarya, tampon ile dönüş adresi arasına konan rastgele bir sözcüktür ve dönmeden önce denetlenir.
// Sınır denetimi ise tampona sığandan fazlasını hiç okumaz. Girdi yalnız A harfleridir; amaç neyin ezildiğini görmektir.

export const GUARDS = ['yok', 'kanarya', 'sinir'] as const;
export type Guard = (typeof GUARDS)[number];
export const INPUTS = ['kisa', 'uzun'] as const;
export type Input = (typeof INPUTS)[number];
export type Params = { readonly koruma: Guard; readonly girdi: Input };
export const ALL_PARAMS: readonly Params[] = GUARDS.flatMap((koruma) => INPUTS.map((girdi) => ({ koruma, girdi })));

export const WORD = 4;
export const BUFFER = 16;
export const LIMIT = 64;
export const TEXT: Record<Input, string> = { kisa: 'merhaba!', uzun: 'A'.repeat(28) };
export const RETURN = '080491f2';
export const BASE = 'ffffd0c8';
export const CALLER = 'f7fa4000';
// Kanaryanın bellekteki ilk baytı sıfırdır; metin kopyalayan işlevler sıfır baytını geçemez.
export const CANARY = 'e3f1a900';

export type Slot = 'tampon' | 'kanarya' | 'taban' | 'donus' | 'cagiran';
// Çerçeve hep yedi sözcük gösterir: kanarya yoksa en üstte çağıranın çerçevesinden bir sözcük görünür.
export const layoutOf = (p: Params): readonly Slot[] =>
  p.koruma === 'kanarya' ? ['tampon', 'tampon', 'tampon', 'tampon', 'kanarya', 'taban', 'donus'] : ['tampon', 'tampon', 'tampon', 'tampon', 'taban', 'donus', 'cagiran'];
const initial: Record<Slot, string> = { tampon: '', kanarya: CANARY, taban: BASE, donus: RETURN, cagiran: CALLER };
// Dört harfin sözcük olarak okunuşu; x86'da ilk bayt en düşük bayttır.
export const wordOf = (four: string) => [...four].reverse().map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');

export type Kind = 'cagri' | 'yaz' | 'denetle' | 'don';
export interface Step {
  readonly kind: Kind;
  // Yazılan sözcüğün yeri; yazma dışındaki adımlarda null.
  readonly at: number | null;
  // Bu adımdan sonra her yere yazılmış dört harf; null yazılmamış demektir.
  readonly words: readonly (string | null)[];
}
// Gerçekten kopyalanan bayt sayısı: sınır denetimi tamponun boyunu, ötekiler 64 baytlık yanlış sınırı kullanır.
export const copied = (p: Params) => Math.min(TEXT[p.girdi].length, p.koruma === 'sinir' ? BUFFER : LIMIT);
export function simulate(p: Params): Step[] {
  const words: (string | null)[] = layoutOf(p).map(() => null);
  const steps: Step[] = [{ kind: 'cagri', at: null, words: [...words] }];
  const text = TEXT[p.girdi].slice(0, copied(p));
  for (let i = 0; i * WORD < text.length; i++) {
    words[i] = text.slice(i * WORD, (i + 1) * WORD);
    steps.push({ kind: 'yaz', at: i, words: [...words] });
  }
  steps.push({ kind: p.koruma === 'kanarya' ? 'denetle' : 'don', at: null, words: [...words] });
  return steps;
}
// Bir yerin son değeri: yazıldıysa o harflerin sözcük hali, yazılmadıysa ilk değeri.
export const valueAt = (p: Params, slot: Slot) => {
  const i = layoutOf(p).indexOf(slot);
  const w = i < 0 ? null : simulate(p).at(-1)!.words[i]!;
  return w === null ? initial[slot] : wordOf(w);
};
export type Outcome = 'normal' | 'ezildi' | 'durdu' | 'kesildi';
export function outcomeOf(p: Params): Outcome {
  if (p.koruma === 'kanarya' && valueAt(p, 'kanarya') !== CANARY) return 'durdu';
  if (valueAt(p, 'donus') !== RETURN) return 'ezildi';
  return copied(p) < TEXT[p.girdi].length ? 'kesildi' : 'normal';
}

const P = (koruma: Guard, girdi: Input): Params => ({ koruma, girdi });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'kisa') },
  { id: 'kisa', show: 'calisma', p: P('yok', 'kisa') },
  { id: 'uzun', show: 'calisma', p: P('yok', 'uzun') },
  { id: 'kanarya', show: 'calisma', p: P('kanarya', 'uzun') },
  { id: 'sinir', show: 'calisma', p: P('sinir', 'uzun') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ b: BUFFER, m: LIMIT, n: TEXT[p.girdi].length, k: copied(p), r: RETURN, y: valueAt(p, 'donus'), c: CANARY, z: valueAt(p, 'kanarya'), t: BUFFER + 2 * WORD });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.koruma}`, v), part(`hazir-${p.girdi}`, v)] };
  const o = outcomeOf(p);
  return { title: part('b-calisma'), body: [part(`sonuc-${o}`, v), ...(o === 'normal' && p.koruma !== 'yok' ? [part(`sonuc-normal-${p.koruma}`, v)] : [])] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Tampona yazma normal; kanaryanın ya da taban adresinin ezilmesi sarı, dönüş adresinin ezilmesi kırmızı.
const slotMark: Record<Slot, Mark> = { tampon: null, kanarya: 'miss', taban: 'miss', donus: 'trap', cagiran: 'miss' };
export function markOf(x: Step, p: Params): Mark {
  if (x.kind === 'yaz') return slotMark[layoutOf(p)[x.at!]!];
  if (x.kind === 'cagri') return null;
  return outcomeOf(p) === 'ezildi' ? 'trap' : 'ok';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const slots = layoutOf(p);
  const words = cur?.words ?? slots.map(() => null);
  const outcome = outcomeOf(p);
  const value = (slot: Slot) => {
    const w = words[slots.indexOf(slot)] ?? null;
    return w === null ? initial[slot] : wordOf(w);
  };
  const written = words.filter((w) => w !== null).length * WORD;

  const field = (name: Txt, v: string, tone: 0 | 1 | 2) => ({ name, value: v, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'tasma.baslik' };
    const limit = p.koruma === 'sinir' ? BUFFER : LIMIT;
    if (cur === null || cur.kind === 'cagri')
      return { title, op: { key: cur === null ? 'tasma.bekliyor' : 'tasma.op.cagri' }, fields: [field({ key: 'tasma.gelen' }, `${TEXT[p.girdi].length}`, 0), field({ key: 'tasma.izin' }, `${limit}`, 2)], result: cur === null ? null : { key: 'tasma.sonuc.cagri' }, mark: curMark };
    if (cur.kind === 'yaz') {
      const slot = slots[cur.at!]!;
      return { title, op: { key: 'tasma.op.yaz', vars: { n: written } }, fields: [field({ key: 'tasma.harf' }, cur.words[cur.at!]!, 0), field({ key: 'tasma.yer' }, `+${cur.at! * WORD}`, 1)], result: { key: `tasma.sonuc.${slot}` }, mark: curMark };
    }
    if (cur.kind === 'denetle')
      return { title, op: { key: 'tasma.op.denetle' }, fields: [field({ key: 'tasma.kanarya' }, value('kanarya'), 1)], result: { key: `tasma.sonuc.${outcome === 'durdu' ? 'durdu' : 'saglam'}` }, mark: curMark };
    return { title, op: { key: 'tasma.op.don' }, fields: [field({ key: 'tasma.donus' }, value('donus'), 2)], result: { key: `tasma.sonuc.${outcome === 'ezildi' ? 'yanlis' : 'dogru'}` }, mark: curMark };
  };

  const state = (changed: boolean): Txt => ({ key: `tasma.hal.${changed ? 'ezildi' : 'saglam'}` });
  const rows: Txt[][] = [
    [{ key: 'tasma.tampon' }, { key: 'tasma.bayt', vars: { n: BUFFER } }, { key: 'tasma.dolu', vars: { n: Math.min(written, BUFFER) } }],
    ...(p.koruma === 'kanarya' ? [[{ key: 'tasma.kanarya' }, value('kanarya'), state(value('kanarya') !== CANARY)] as Txt[]] : []),
    [{ key: 'tasma.taban' }, value('taban'), state(value('taban') !== BASE)],
    [{ key: 'tasma.donus' }, value('donus'), state(value('donus') !== RETURN)],
  ];
  const rowOf = (slot: Slot) => (slot === 'tampon' ? 0 : slot === 'kanarya' ? 1 : slot === 'cagiran' ? null : rows.length - (slot === 'donus' ? 1 : 2));
  const hit = cur === null || cur.kind === 'cagri' ? null : cur.kind === 'yaz' ? rowOf(slots[cur.at!]!) : cur.kind === 'denetle' ? 1 : rows.length - 1;

  const cells: MemCell[] = slots.map((slot, i) => {
    const w = words[i]!;
    const now = cur?.at === i;
    const mark: Mark = w === null ? null : now ? (slotMark[slot] ?? 'new') : done && outcome !== 'normal' ? slotMark[slot] : null;
    return { w: 1, text: w ?? initial[slot], owner: w !== null ? 3 : slot === 'tampon' ? null : slot === 'kanarya' ? 2 : 1, mark };
  });

  return {
    owners: ['0', 'program', 'kanarya', 'girdi'],
    addr: addr(),
    mmu: {
      title: { key: 'tasma.tablo' },
      cols: [{ key: 'tasma.bolge' }, { key: 'tasma.deger' }, { key: 'tasma.durum' }],
      rows,
      hit,
      // Denetim taşmayı yakalamış olsa da ezilen kanaryanın satırı sarı kalır; yeşil olan programın durmasıdır.
      mark: hit === null ? null : cur?.kind === 'denetle' && outcome === 'durdu' ? 'miss' : curMark,
      note: null,
    },
    memory: {
      title: { key: 'tasma.bellek' },
      rows: [
        { label: { key: 'tasma.adres' }, cells: slots.map((_, i) => ({ w: 1, text: `+${i * WORD}`, owner: null, mark: null })) },
        { label: { key: 'tasma.icerik' }, cells },
        { label: { key: 'tasma.bolge' }, cells: [
          { w: 4, text: { key: 'tasma.tampon' }, owner: null, mark: null },
          ...slots.slice(4).map((slot): MemCell => ({ w: 1, text: { key: `tasma.kisa.${slot}` }, owner: null, mark: null })),
        ] },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: x.kind === 'yaz' ? `+${x.at! * WORD}` : { key: `tasma.chip.${x.kind}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: `tasma.sayac.${p.koruma}`, vars: { n: written, b: BUFFER } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.kind === 'yaz' ? `tasma.ev.yaz.${slots[cur.at!]!}` : cur.kind === 'cagri' ? 'tasma.ev.cagri' : `tasma.ev.${cur.kind}.${outcome}`, vars: { b: BUFFER, y: value('donus') } },
    summary: done ? { key: `tasma.bitti.${outcome}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const tasmaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'koruma', options: GUARDS },
    { key: 'girdi', options: INPUTS },
  ],
  cell: cellOf,
};
