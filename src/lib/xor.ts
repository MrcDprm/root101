import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// XOR ve tek kullanımlık şerit: şifreli bayt düz bayt ile anahtar baytının XOR'udur, C = P ⊕ K. Aynı anahtarla bir kez
// daha XOR alınca düz metin geri gelir, çünkü K ⊕ K = 0. Anahtar mesaj kadar uzun, rastgele ve yalnız bir kez
// kullanılırsa şifreli metin her düz metne eşit olasılıkla uyar ve kırılamaz. Anahtar kısa olursa saldırgan bütün
// anahtarları dener. Aynı anahtar iki mesajda kullanılırsa C1 ⊕ C2 = P1 ⊕ P2 olur; anahtar aradan çıkar.

export const MESSAGES = ['SALI', 'CUMA'] as const;
export const KEY_KINDS = ['tek', 'kisa'] as const;
export type KeyKind = (typeof KEY_KINDS)[number];
export const USES = ['bir', 'iki'] as const;
export type Use = (typeof USES)[number];
export type Params = { readonly anahtar: KeyKind; readonly kullanim: Use };
export const ALL_PARAMS: readonly Params[] = KEY_KINDS.flatMap((anahtar) => USES.map((kullanim) => ({ anahtar, kullanim })));

// Mesaj kadar uzun rastgele anahtar ve tek baytlık kısa anahtar; kısa anahtar her bayta tekrar uygulanır.
export const KEYS: Readonly<Record<KeyKind, readonly number[]>> = { tek: [0x3c, 0xa1, 0x5f, 0x92], kisa: [0x2a] };
export const LENGTH = 4;
export const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
export const bits = (b: number) => b.toString(2).padStart(8, '0');
export const bytesOf = (text: string) => [...text].map((c) => c.charCodeAt(0));
export const keyByte = (kind: KeyKind, i: number) => KEYS[kind][i % KEYS[kind].length]!;

export interface Step {
  // Kaçıncı mesaj: 0 SALI, 1 CUMA.
  readonly m: 0 | 1;
  readonly i: number;
  readonly p: number;
  readonly k: number;
  readonly c: number;
}
export function simulate(p: Params): Step[] {
  const count = p.kullanim === 'iki' ? 2 : 1;
  return MESSAGES.slice(0, count).flatMap((text, m) =>
    bytesOf(text).map((b, i): Step => {
      const k = keyByte(p.anahtar, i);
      return { m: m as 0 | 1, i, p: b, k, c: b ^ k };
    }),
  );
}
export const cipher = (p: Params, m: 0 | 1) => simulate(p).filter((s) => s.m === m).map((s) => s.c);
// Saldırganın elde ettiği: kırılamaz, iki mesajın XOR'u ya da bütün anahtarları deneyerek düz metin.
export type Outcome = 'gizli' | 'sizdi' | 'kaba';
export const outcomeOf = (p: Params): Outcome => (p.anahtar === 'kisa' ? 'kaba' : p.kullanim === 'iki' ? 'sizdi' : 'gizli');
export const KEY_SPACE = 256;
// İki şifreli metnin XOR'u; anahtar aynıysa düz metinlerin XOR'una eşittir.
export const mixOf = (p: Params) => cipher(p, 0).map((c, i) => c ^ (cipher(p, 1)[i] ?? 0));

const P = (anahtar: KeyKind, kullanim: Use): Params => ({ anahtar, kullanim });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('tek', 'bir') },
  { id: 'tek', show: 'calisma', p: P('tek', 'bir') },
  { id: 'iki', show: 'calisma', p: P('tek', 'iki') },
  { id: 'kisa', show: 'calisma', p: P('kisa', 'bir') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const hexes = (xs: readonly number[]) => xs.map(hex).join(' ');
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const key = hexes(p.anahtar === 'tek' ? KEYS.tek : [KEYS.kisa[0]!]);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.anahtar}`, { k: key }), part(`hazir-${p.kullanim}`)] };
  const o = outcomeOf(p);
  const body = [part('sonuc', { c: hexes(cipher(p, 0)) })];
  if (p.kullanim === 'iki') body.push(part('sonuc-iki', { d: hexes(cipher(p, 1)), x: hexes(mixOf(p)) }));
  body.push(part(`sonuc-${o}`, { n: KEY_SPACE }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const two = p.kullanim === 'iki';
  const shownOf = (m: 0 | 1) => shown.filter((x) => x.m === m);

  // Şu anki baytın bitleri: anahtar bitinin 1 olduğu yerde düz bit ters çevrilir.
  const bitRow = (b: number | null, owner: number, flipMark: boolean): MemCell[] =>
    [...(b === null ? '        ' : bits(b))].map((t, j) => ({ w: 1, text: t.trim(), owner: b === null ? null : owner, mark: flipMark && cur && bits(cur.k)[j] === '1' ? 'new' : null }));
  const mixRow: MemCell[] = Array.from({ length: LENGTH }, (_, i) => {
    const second = shownOf(1)[i];
    return second ? { w: 2, text: hex(shownOf(0)[i]!.c ^ second.c), owner: 0, mark: 'trap' } : { w: 2, text: '', owner: null, mark: null };
  });
  const row = (label: string, values: readonly (number | null)[]): Txt[] => [label, ...values.map((v) => (v === null ? '' : hex(v)))];
  const filled = (m: 0 | 1) => Array.from({ length: LENGTH }, (_, i) => shownOf(m)[i]?.c ?? null);
  const keyRow = Array.from({ length: LENGTH }, (_, i) => keyByte(p.anahtar, i));

  return {
    owners: ['0', 'duz', 'anahtar', 'sifreli'],
    addr: {
      title: { key: 'xor.baslik' },
      op: cur ? { key: 'xor.bayt', vars: { m: MESSAGES[cur.m], i: cur.i + 1, h: String.fromCharCode(cur.p) } } : { key: 'xor.bekliyor', vars: { m: MESSAGES.slice(0, two ? 2 : 1).join(', ') } },
      fields: cur
        ? [
            { name: 'P', value: hex(cur.p), tone: 0 },
            { name: 'K', value: hex(cur.k), tone: 1 },
            { name: 'C', value: hex(cur.c), tone: 2 },
          ]
        : [{ name: { key: 'xor.anahtar' }, value: p.anahtar === 'tek' ? hexes(KEYS.tek) : hex(KEYS.kisa[0]!), tone: 1 }],
      result: cur === null ? null : { key: 'xor.sonuc', vars: { c: hex(cur.c) } },
      mark: cur === null ? null : 'ok',
    },
    mmu: {
      title: { key: 'xor.tablo' },
      cols: [{ key: 'xor.sira' }, '1', '2', '3', '4'],
      rows: [row('K', keyRow), row('C1', filled(0)), ...(two ? [row('C2', filled(1))] : [])],
      hit: cur ? 1 + cur.m : null,
      mark: cur === null ? null : 'ok',
      note: cur === null ? null : { key: cur.m === 1 ? 'xor.notIki' : p.anahtar === 'kisa' ? 'xor.notKisa' : 'xor.notBir' },
    },
    memory: {
      title: cur ? { key: 'xor.bellek', vars: { h: String.fromCharCode(cur.p) } } : { key: 'xor.bellekBos' },
      rows: [
        { label: 'P', cells: bitRow(cur?.p ?? null, 1, false) },
        { label: 'K', cells: bitRow(cur?.k ?? null, 2, true) },
        { label: 'C', cells: bitRow(cur?.c ?? null, 3, true) },
        ...(two ? [{ label: 'C1 ⊕ C2', cells: mixRow }] : []),
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: hex(x.c), mark: x.m === 1 ? 'miss' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'xor.sayac', vars: { n: k } }],
    },
    time: k,
    event: cur === null ? null : { key: 'xor.ev', vars: { p: hex(cur.p), k: hex(cur.k), c: hex(cur.c) } },
    summary: done ? { key: `xor.bitti.${outcomeOf(p)}`, vars: { x: hexes(mixOf(p)), n: KEY_SPACE } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const xorDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'anahtar', options: KEY_KINDS },
    { key: 'kullanim', options: USES },
  ],
  cell: cellOf,
};
