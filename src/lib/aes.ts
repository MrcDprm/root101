import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// AES: 128 bitlik blok 4 x 4 baytlık bir durum tablosudur. Önce tur anahtarı XOR'lanır, sonra her tur dört katmandan
// geçer: SubBytes her baytı S kutusundan geçirir, ShiftRows satırları kaydırır, MixColumns her sütunu karıştırır,
// AddRoundKey tur anahtarını ekler. Son turda MixColumns yoktur; AES-128 10, AES-192 12, AES-256 14 tur yapar. Burada
// ilk bir bitinde farklı iki düz metin yan yana şifrelenir ve kaç baytın farklı olduğu sayılır. İki tam turdan sonra
// 16 baytın hepsi değişir. ShiftRows atlanırsa fark tek sütunda kalır; MixColumns atlanırsa tek baytta kalır.
// Burada yalnız ilk turlar gösterilir; hepsi tam turdur, son turun özel hali bu konuda yoktur.

export const ROUNDS = [1, 2, 3] as const;
export type Rounds = (typeof ROUNDS)[number];
export const LAYERS = ['tam', 'kaydirmasiz', 'karistirmasiz'] as const;
export type Layer = (typeof LAYERS)[number];
export type Params = { readonly tur: Rounds; readonly katman: Layer };
export const ALL_PARAMS: readonly Params[] = ROUNDS.flatMap((tur) => LAYERS.map((katman) => ({ tur, katman })));

export const fromHex = (h: string) => (h.match(/../g) ?? []).map((x) => parseInt(x, 16));
export const toHex = (bs: readonly number[]) => bs.map((b) => b.toString(16).padStart(2, '0')).join('');
export const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');

// FIPS-197 C.1 örneğinin anahtarı ve düz metni; ikinci metin yalnız ilk baytın son bitinde farklıdır.
export const KEY = fromHex('000102030405060708090a0b0c0d0e0f');
export const PLAIN_A = fromHex('00112233445566778899aabbccddeeff');
export const PLAIN_B = [PLAIN_A[0]! ^ 1, ...PLAIN_A.slice(1)];

// GF(2^8) çarpımı, AES'in indirgeme çokterimlisi x^8 + x^4 + x^3 + x + 1 ile.
export function gmul(a: number, b: number): number {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}
// S kutusu: önce GF(2^8)'de çarpmaya göre ters, sonra sabit bir afin dönüşüm; tablo elle yazılmaz, hesaplanır.
export const SBOX: readonly number[] = Array.from({ length: 256 }, (_, x) => {
  const inv = x === 0 ? 0 : Array.from({ length: 256 }, (_, y) => y).find((y) => gmul(x, y) === 1)!;
  let s = inv;
  for (let i = 1; i <= 4; i++) s ^= ((inv << i) | (inv >> (8 - i))) & 0xff;
  return s ^ 0x63;
});

// Anahtar genişletme: 16 baytlık anahtardan 11 tur anahtarı.
export function expandKey(key: readonly number[]): number[][] {
  const w: number[][] = [];
  for (let i = 0; i < 4; i++) w.push(key.slice(4 * i, 4 * i + 4));
  let rcon = 1;
  for (let i = 4; i < 44; i++) {
    let t = [...w[i - 1]!];
    if (i % 4 === 0) {
      t = [SBOX[t[1]!]! ^ rcon, SBOX[t[2]!]!, SBOX[t[3]!]!, SBOX[t[0]!]!];
      rcon = gmul(rcon, 2);
    }
    w.push(t.map((b, j) => b ^ w[i - 4]![j]!));
  }
  return Array.from({ length: 11 }, (_, r) => w.slice(4 * r, 4 * r + 4).flat());
}
export const ROUND_KEYS = expandKey(KEY);

// Durum sütun sütun tutulur: bayt i, sütun floor(i / 4), satır i % 4.
export const subBytes = (s: readonly number[]) => s.map((b) => SBOX[b]!);
export const shiftRows = (s: readonly number[]) => s.map((_, i) => s[(((i >> 2) + (i & 3)) % 4) * 4 + (i & 3)]!);
export const mixColumns = (s: readonly number[]) =>
  s.map((_, i) => {
    const c = i & ~3;
    const r = i & 3;
    const a = (k: number) => s[c + ((r + k) % 4)]!;
    return gmul(a(0), 2) ^ gmul(a(1), 3) ^ a(2) ^ a(3);
  });
export const addRoundKey = (s: readonly number[], k: readonly number[]) => s.map((b, i) => b ^ k[i]!);

// Tam AES-128 şifrelemesi; benzetimin doğruluğu FIPS-197 örneğiyle sınanır.
export function encryptBlock(plain: readonly number[]): number[] {
  let s = addRoundKey(plain, ROUND_KEYS[0]!);
  for (let r = 1; r <= 10; r++) {
    s = shiftRows(subBytes(s));
    if (r < 10) s = mixColumns(s);
    s = addRoundKey(s, ROUND_KEYS[r]!);
  }
  return s;
}

export const OPS = ['ARK', 'SB', 'SR', 'MC'] as const;
export type Op = (typeof OPS)[number];
export interface Step {
  readonly round: number;
  readonly op: Op;
  readonly skipped: boolean;
  readonly a: readonly number[];
  readonly b: readonly number[];
  readonly diff: number;
}
const apply = (op: Op, s: readonly number[], round: number) =>
  op === 'SB' ? subBytes(s) : op === 'SR' ? shiftRows(s) : op === 'MC' ? mixColumns(s) : addRoundKey(s, ROUND_KEYS[round]!);
const skips = (layer: Layer, op: Op) => (layer === 'kaydirmasiz' && op === 'SR') || (layer === 'karistirmasiz' && op === 'MC');
export const diffOf = (a: readonly number[], b: readonly number[]) => a.filter((x, i) => x !== b[i]).length;

export function simulate(p: Params): Step[] {
  let a = addRoundKey(PLAIN_A, ROUND_KEYS[0]!);
  let b = addRoundKey(PLAIN_B, ROUND_KEYS[0]!);
  const out: Step[] = [{ round: 0, op: 'ARK', skipped: false, a, b, diff: diffOf(a, b) }];
  for (let round = 1; round <= p.tur; round++)
    for (const op of ['SB', 'SR', 'MC', 'ARK'] as const) {
      const skipped = skips(p.katman, op);
      if (!skipped) {
        a = apply(op, a, round);
        b = apply(op, b, round);
      }
      out.push({ round, op, skipped, a, b, diff: diffOf(a, b) });
    }
  return out;
}
export const finalDiff = (p: Params) => simulate(p).at(-1)!.diff;

const P = (tur: Rounds, katman: Layer): Params => ({ tur, katman });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P(2, 'tam') },
  { id: 'bir', show: 'calisma', p: P(1, 'tam') },
  { id: 'iki', show: 'calisma', p: P(2, 'tam') },
  { id: 'karistirmasiz', show: 'calisma', p: P(2, 'karistirmasiz') },
  { id: 'kaydirmasiz', show: 'calisma', p: P(2, 'kaydirmasiz') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { n: p.tur }), part(`hazir-${p.katman}`)] };
  const d = finalDiff(p);
  return { title: part('b-calisma'), body: [part(d === 1 ? 'sonuc-tek' : 'sonuc', { n: p.tur, d }), part(p.katman === 'tam' && p.tur === 1 ? 'sonuc-tam-bir' : `sonuc-${p.katman}`, { d })] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const prev = k > 1 ? s[k - 2]! : null;
  const a = cur ? cur.a : PLAIN_A;
  const b = cur ? cur.b : PLAIN_B;
  const grew = (i: number) => s[i]!.diff > (i > 0 ? s[i - 1]!.diff : 0);
  const mark = cur === null ? null : cur.skipped ? null : grew(k - 1) ? 'new' : 'ok';
  // Tur sonundaki fark; giriş satırı ilk anahtar eklemesinden sonraki farktır.
  const roundEnds = Array.from({ length: p.tur + 1 }, (_, r) => s.findLast((x) => x.round === r)!);

  return {
    owners: ['0', 'a', 'b', 'fark'],
    addr: {
      title: { key: 'aes.baslik' },
      op: cur ? { key: cur.round === 0 ? 'aes.giris' : 'aes.tur', vars: { n: cur.round, t: p.tur } } : { key: 'aes.bekliyor' },
      fields: cur
        ? [
            { name: { key: 'aes.katman' }, value: cur.op, tone: 0 },
            { name: { key: 'aes.fark' }, value: `${cur.diff}/16`, tone: 2 },
          ]
        : [{ name: { key: 'aes.anahtar' }, value: 'AES-128', tone: 1 }],
      result: cur === null ? null : { key: cur.skipped ? 'aes.atlandi' : `aes.ne.${cur.op}` },
      mark,
    },
    mmu: {
      title: { key: 'aes.tablo' },
      cols: [{ key: 'aes.asama' }, { key: 'aes.farkSutun' }],
      rows: roundEnds.map((x, r): Txt[] => [r === 0 ? { key: 'aes.girisSatir' } : { key: 'aes.turSatir', vars: { n: r } }, shown.includes(x) ? `${x.diff}/16` : '']),
      hit: cur ? cur.round : null,
      mark,
      note: p.katman === 'tam' ? { key: 'aes.notTam' } : { key: `aes.not.${p.katman}` },
    },
    memory: {
      title: { key: 'aes.bellek' },
      rows: [0, 1, 2, 3].map((r) => ({
        label: { key: 'aes.satir', vars: { r } },
        cells: [0, 1, 2, 3].map((c): MemCell => {
          const i = c * 4 + r;
          return { w: 1, text: hex(a[i]!), owner: a[i] === b[i] ? 0 : 3, mark: a[i] === b[i] ? null : prev && prev.a[i] === prev.b[i] && cur && !cur.skipped ? 'new' : 'trap' };
        }),
      })),
    },
    trace: {
      slots: 1 + 4 * Math.max(...ROUNDS),
      items: shown.map((x, i) => ({ text: x.op, mark: x.skipped ? null : grew(i) ? 'new' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'aes.sayac', vars: { d: cur!.diff } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.skipped ? 'aes.evAtla' : 'aes.ev', vars: { o: cur.op, d: cur.diff } },
    summary: done ? { key: 'aes.bitti', vars: { n: p.tur, d: finalDiff(p) } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'fark', vars: { d: finalDiff(p) } });

export const aesDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'tur', options: ROUNDS },
    { key: 'katman', options: LAYERS },
  ],
  cell: cellOf,
};
