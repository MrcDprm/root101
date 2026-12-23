import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Giriş sayfasına karşı üç parola saldırısı. Kaba kuvvet tek hesapta çok parola, püskürtme çok hesapta tek parola dener;
// sızan çiftlerde başka bir siteden çalınmış ad ve parolalar olduğu gibi denenir. Hesap kilidi bir hesaptaki yanlışları
// saydığı için yalnız birincisini durdurur. İkinci adım parolanın bulunmasını önlemez, ama parola tek başına yetmez.

export const ATTACKS = ['kaba', 'puskurtme', 'sizan'] as const;
export type Attack = (typeof ATTACKS)[number];
export const DEFENSES = ['yok', 'kilit', 'ikinci'] as const;
export type Defense = (typeof DEFENSES)[number];
export type Params = { readonly saldiri: Attack; readonly savunma: Defense };
export const ALL_PARAMS: readonly Params[] = ATTACKS.flatMap((saldiri) => DEFENSES.map((savunma) => ({ saldiri, savunma })));

// Şirketin altı hesabı. Ayşe ile Can aynı kolay parolayı seçmiş, Deniz parolasını başka bir sitede de kullanmış.
export const ACCOUNTS = [
  { ad: 'ali', parola: 'Bulut-4417' },
  { ad: 'ayse', parola: 'Yaz2026' },
  { ad: 'bora', parola: 'tR7kapi9' },
  { ad: 'can', parola: 'Yaz2026' },
  { ad: 'deniz', parola: 'kaplan99' },
  { ad: 'ece', parola: 'm9Zq21f' },
] as const;
export const LOCK_AFTER = 5;
export const VICTIM = 'deniz';
export const WORDS = ['123456', 'qwerty', 'deniz1', 'parola', 'sifre123', 'kaplan99'] as const;
export const SPRAY = ['123456', 'Yaz2026'] as const;
// Başka bir sitenin sızıntısı; dört kişiden yalnız biri aynı parolayı burada da kullanıyor.
export const LEAK = [
  ['ali', 'bulut12'],
  ['bora', 'bora1990'],
  ['deniz', 'kaplan99'],
  ['ece', 'ece4ever'],
] as const;

export type State = 'guvende' | 'girildi' | 'kilitli' | 'belli';
export type Result = 'yanlis' | 'girdi' | 'belli' | 'kilitlendi' | 'kilitli';
export interface Step {
  // Bu adımda denenen hesaplar ve parola; püskürtmede bir adım bir paroladır.
  readonly names: readonly string[];
  readonly parola: string;
  readonly result: Result;
  readonly wrong: Readonly<Record<string, number>>;
  readonly state: Readonly<Record<string, State>>;
  readonly tries: number;
}
export function simulate(p: Params): Step[] {
  const wrong: Record<string, number> = Object.fromEntries(ACCOUNTS.map((a) => [a.ad, 0]));
  const state: Record<string, State> = Object.fromEntries(ACCOUNTS.map((a) => [a.ad, 'guvende']));
  let tries = 0;
  const attempt = (ad: string, parola: string): Result => {
    tries++;
    // Kilitli hesapta doğru parola da reddedilir.
    if (state[ad] === 'kilitli') return 'kilitli';
    if (ACCOUNTS.find((a) => a.ad === ad)!.parola === parola) {
      state[ad] = p.savunma === 'ikinci' ? 'belli' : 'girildi';
      return p.savunma === 'ikinci' ? 'belli' : 'girdi';
    }
    wrong[ad]!++;
    if (p.savunma === 'kilit' && wrong[ad] === LOCK_AFTER) {
      state[ad] = 'kilitli';
      return 'kilitlendi';
    }
    return 'yanlis';
  };
  const rounds: (readonly [readonly string[], string])[] =
    p.saldiri === 'kaba' ? WORDS.map((w) => [[VICTIM], w]) : p.saldiri === 'puskurtme' ? SPRAY.map((w) => [ACCOUNTS.map((a) => a.ad), w]) : LEAK.map(([ad, w]) => [[ad], w]);
  return rounds.map(([names, parola]) => {
    const results = names.map((ad) => attempt(ad, parola));
    // Çok hesaplı adımda en önemli sonuç gösterilir: bir hesap bile açıldıysa odur.
    const result = results.find((r) => r === 'girdi' || r === 'belli') ?? results.at(-1)!;
    return { names, parola, result, wrong: { ...wrong }, state: { ...state }, tries };
  });
}
export const countOf = (p: Params, want: State) => Object.values(simulate(p).at(-1)!.state).filter((x) => x === want).length;
export type Outcome = 'girdi' | 'belli' | 'kilit';
export function outcomeOf(p: Params): Outcome {
  if (countOf(p, 'girildi') > 0) return 'girdi';
  return countOf(p, 'belli') > 0 ? 'belli' : 'kilit';
}

const P = (saldiri: Attack, savunma: Defense): Params => ({ saldiri, savunma });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('kaba', 'yok') },
  { id: 'kaba', show: 'calisma', p: P('kaba', 'yok') },
  { id: 'kilit', show: 'calisma', p: P('kaba', 'kilit') },
  { id: 'puskurtme', show: 'calisma', p: P('puskurtme', 'kilit') },
  { id: 'sizan', show: 'calisma', p: P('sizan', 'kilit') },
  { id: 'ikinci', show: 'calisma', p: P('sizan', 'ikinci') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const s = simulate(p);
  return { t: ACCOUNTS.length, h: VICTIM, l: LOCK_AFTER, w: WORDS.length, k: SPRAY.length, z: LEAK.length, d: s.at(-1)!.tries, n: countOf(p, 'girildi') + countOf(p, 'belli'), x: WORDS.at(-1)!, y: SPRAY.at(-1)! };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.saldiri}`, v), part(`hazir-${p.savunma}`, v)] };
  return { title: part('b-calisma'), body: [part(p.savunma === 'yok' ? `sonuc-${p.saldiri}` : `sonuc-${p.saldiri}-${p.savunma}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Açılan hesap kırmızı, yalnız parolası bulunan sarı, kilidin durdurduğu deneme yeşil; yanlış deneme renksiz.
export function markOf(x: Step): Mark {
  if (x.result === 'girdi') return 'trap';
  if (x.result === 'belli') return 'miss';
  return x.result === 'yanlis' ? null : 'ok';
}
const stateMark: Record<State, Mark> = { guvende: null, girildi: 'trap', kilitli: 'ok', belli: 'miss' };

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const curMark = cur === null ? null : (markOf(cur) ?? 'new');
  const o = outcomeOf(p);

  const field = (name: string, value: string, tone: 0 | 1 | 2) => ({ name: { key: `parola.alan.${name}` }, value, tone });
  const who = (names: readonly string[]) => (names.length > 1 ? field('hesaplar', `${names.length}`, 0) : field('hesap', names[0]!, 0));
  const first = s[0]!;
  const addr: MemFrame['addr'] =
    cur === null
      ? { title: { key: 'parola.baslik' }, op: { key: `parola.bekliyor.${p.saldiri}` }, fields: [who(first.names)], result: null, mark: null }
      : { title: { key: 'parola.baslik' }, op: { key: `parola.op.${p.saldiri}`, vars: { n: k, t: s.length } }, fields: [who(cur.names), field('parola', cur.parola, 1)], result: { key: `parola.sonuc.${cur.result}` }, mark: curMark };

  const stateOf = (ad: string): State => cur?.state[ad] ?? 'guvende';
  const touched = (ad: string) => cur?.names.includes(ad) ?? false;
  const cells = (text: (ad: string) => Txt, mark: boolean): MemCell[] =>
    ACCOUNTS.map(({ ad }) => {
      const st = stateOf(ad);
      return { w: 1, text: text(ad), owner: st === 'girildi' ? 3 : st === 'guvende' ? 1 : 2, mark: mark && (touched(ad) || done) ? stateMark[st] : null };
    });
  const row = ATTACKS.indexOf(p.saldiri);

  return {
    owners: ['0', 'hesap', 'korunan', 'saldirgan'],
    addr,
    mmu: {
      title: { key: 'parola.tablo' },
      cols: [{ key: 'parola.saldiri' }, { key: 'parola.hesap' }, { key: 'parola.parola' }],
      rows: ATTACKS.map((x): Txt[] => [{ key: `parola.ad.${x}` }, { key: `parola.kac.${x}.hesap` }, { key: `parola.kac.${x}.parola` }]),
      hit: cur === null ? null : row,
      mark: cur === null ? null : curMark,
      note: cur === null ? null : { key: `parola.not.${p.savunma}`, vars: { l: LOCK_AFTER } },
    },
    memory: {
      title: { key: 'parola.bellek' },
      rows: [
        { label: { key: 'parola.hesap' }, cells: cells((ad) => ad, true) },
        { label: { key: 'parola.yanlis' }, cells: cells((ad) => `${cur?.wrong[ad] ?? 0}`, false) },
        { label: { key: 'parola.halAd' }, cells: cells((ad) => ({ key: `parola.hal.${stateOf(ad)}` }), false) },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: p.saldiri === 'sizan' ? x.names[0]! : x.parola, mark: markOf(x) })),
      stats: cur === null ? [] : [{ key: 'parola.sayac', vars: { n: cur.tries } }],
    },
    time: k,
    event: cur === null ? null : { key: `parola.ev.${p.saldiri === 'puskurtme' ? 'cok' : 'tek'}.${cur.result}`, vars: { h: cur.names[0]!, w: cur.parola, n: Object.values(cur.state).filter((x) => x === 'girildi' || x === 'belli').length, t: ACCOUNTS.length, l: LOCK_AFTER } },
    summary: done ? { key: `parola.bitti.${o}`, vars: { n: vars(p).n } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (outcomeOf(p) === 'kilit' ? { key: 'kilit' } : { key: outcomeOf(p), vars: { n: vars(p).n } });

export const parolaSaldiriDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'saldiri', options: ATTACKS },
    { key: 'savunma', options: DEFENSES },
  ],
  cell: cellOf,
};
