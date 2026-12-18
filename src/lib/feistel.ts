import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Blok şifreler ve Feistel ağı: 8 bitlik blok iki 4 bitlik yarıya bölünür, sol L ve sağ R. Her turda sağ yarı tur
// anahtarıyla F fonksiyonundan geçer ve sonuç sol yarıyla XOR'lanır; sonra yarılar yer değiştirir. DES aynı yapıyı 64
// bitlik blokla ve 16 turla kullanır; son turda yarılar yer değiştirmez. Bu sayede çözme aynı devredir, yalnız tur
// anahtarları ters sırayla verilir. F'nin tersinir olması gerekmez: buradaki F tablosunda iki girdi aynı çıktıyı verir.

export const DIRS = ['sifrele', 'coz'] as const;
export type Dir = (typeof DIRS)[number];
export const ROUNDS = [1, 2, 4] as const;
export type Rounds = (typeof ROUNDS)[number];
export type Params = { readonly yon: Dir; readonly tur: Rounds };
export const ALL_PARAMS: readonly Params[] = DIRS.flatMap((yon) => ROUNDS.map((tur) => ({ yon, tur })));

// F'nin tablosu: 4 bit girer, 4 bit çıkar. 1 ile 3, 6 ile 13 aynı çıktıyı verir; tablo tersinir değildir.
export const SBOX = [0xc, 0x5, 0x6, 0x5, 0x9, 0x0, 0xa, 0xd, 0x3, 0xe, 0xf, 0x8, 0x4, 0xa, 0x1, 0x2] as const;
export const ROUND_KEYS = [0x9, 0xe, 0x3, 0x7] as const;
export const PLAIN = 0xb4;
export const F = (r: number, k: number) => SBOX[r ^ k]!;
export const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
export const nib = (b: number) => b.toString(2).padStart(4, '0');

export interface Round {
  readonly n: number;
  readonly k: number;
  readonly l: number;
  readonly r: number;
  readonly f: number;
  readonly nl: number;
  readonly nr: number;
  // Son turda yarılar yer değiştirmez.
  readonly last: boolean;
}
// Feistel ağı: verilen tur anahtarlarıyla bloğu işler; çözerken aynı işlev ters sıralı anahtarlarla çağrılır.
export function rounds(block: number, keys: readonly number[]): Round[] {
  let l = block >> 4;
  let r = block & 0xf;
  return keys.map((k, i) => {
    const f = F(r, k);
    const last = i === keys.length - 1;
    const [nl, nr] = last ? [l ^ f, r] : [r, l ^ f];
    const out: Round = { n: i + 1, k, l, r, f, nl, nr, last };
    l = nl;
    r = nr;
    return out;
  });
}
const joined = (x: Round) => (x.nl << 4) | x.nr;
export const keysOf = (p: Params) => {
  const ks = ROUND_KEYS.slice(0, p.tur);
  return p.yon === 'sifrele' ? ks : [...ks].reverse();
};
export const encrypt = (block: number, tur: Rounds) => joined(rounds(block, ROUND_KEYS.slice(0, tur)).at(-1)!);
export const decrypt = (block: number, tur: Rounds) => joined(rounds(block, [...ROUND_KEYS.slice(0, tur)].reverse()).at(-1)!);
export const inputOf = (p: Params) => (p.yon === 'sifrele' ? PLAIN : encrypt(PLAIN, p.tur));
export const simulate = (p: Params) => rounds(inputOf(p), keysOf(p));
export const outputOf = (p: Params) => joined(simulate(p).at(-1)!);

const P = (yon: Dir, tur: Rounds): Params => ({ yon, tur });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('sifrele', 4) },
  { id: 'bir', show: 'calisma', p: P('sifrele', 1) },
  { id: 'dort', show: 'calisma', p: P('sifrele', 4) },
  { id: 'coz', show: 'calisma', p: P('coz', 4) },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const keys = keysOf(p).map((k) => k.toString(16).toUpperCase()).join(', ');
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.yon}`, { x: hex(inputOf(p)), n: p.tur, k: keys }), part('hazir-f')] };
  const body = [part(`sonuc-${p.yon}`, { x: hex(inputOf(p)), y: hex(outputOf(p)), n: p.tur })];
  if (p.yon === 'sifrele' && p.tur === 1) body.push(part('sonuc-bir', { r: nib(PLAIN & 0xf) }));
  if (p.yon === 'coz') body.push(part('sonuc-ters', { k: keys }));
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
  const input = inputOf(p);
  const bitsOf = (v: number, owner: number, m: MemCell['mark']): MemCell[] => [...nib(v)].map((t) => ({ w: 1, text: t, owner, mark: m }));
  const blank = (): MemCell[] => Array.from({ length: 4 }, () => ({ w: 1, text: '', owner: null, mark: null }));
  const hidden = (): MemCell[] => Array.from({ length: 4 }, () => ({ w: 1, text: '', owner: null, mark: null, hidden: true }));
  const before = cur ? (cur.l << 4) | cur.r : input;

  return {
    owners: ['0', 'sol', 'sag', 'f'],
    addr: {
      title: { key: 'feistel.baslik' },
      op: cur ? { key: 'feistel.tur', vars: { n: cur.n, t: p.tur, k: cur.k.toString(16).toUpperCase() } } : { key: `feistel.bekliyor.${p.yon}`, vars: { x: hex(input) } },
      fields: cur
        ? [
            { name: 'L', value: nib(cur.l), tone: 0 },
            { name: 'R', value: nib(cur.r), tone: 1 },
            { name: 'F', value: nib(cur.f), tone: 2 },
          ]
        : [{ name: { key: 'feistel.girdi' }, value: hex(input), tone: 2 }],
      result: cur === null ? null : { key: cur.last ? 'feistel.sonucSon' : 'feistel.sonuc', vars: { x: hex(joined(cur)) } },
      mark: cur === null ? null : 'ok',
    },
    mmu: {
      title: { key: `feistel.tablo.${p.yon}` },
      cols: [{ key: 'feistel.turSutun' }, { key: 'feistel.anahtar' }, 'L', 'R'],
      rows: shown.map((x): Txt[] => [String(x.n), x.k.toString(16).toUpperCase(), nib(x.nl), nib(x.nr)]),
      hit: cur ? k - 1 : null,
      mark: cur === null ? null : 'ok',
      note: { key: 'feistel.not' },
    },
    memory: {
      title: { key: 'feistel.bellek', vars: { x: hex(before) } },
      rows: [
        { label: { key: 'feistel.once' }, cells: [...bitsOf(cur ? cur.l : input >> 4, 1, null), ...bitsOf(cur ? cur.r : input & 0xf, 2, cur ? 'new' : null)] },
        { label: 'F', cells: [...(cur ? bitsOf(cur.f, 3, 'new') : blank()), ...hidden()] },
        {
          label: { key: 'feistel.sonra' },
          cells: cur
            ? cur.last
              ? [...bitsOf(cur.nl, 1, 'ok'), ...bitsOf(cur.nr, 2, null)]
              : [...bitsOf(cur.nl, 2, null), ...bitsOf(cur.nr, 1, 'ok')]
            : [...blank(), ...blank()],
        },
      ],
    },
    trace: {
      slots: Math.max(...ROUNDS),
      items: shown.map((x) => ({ text: hex(joined(x)), mark: 'ok' })),
      stats: k === 0 ? [] : [{ key: 'feistel.sayac', vars: { n: k, t: p.tur } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.last ? 'feistel.evSon' : 'feistel.ev', vars: { r: nib(cur.r), k: cur.k.toString(16).toUpperCase(), f: nib(cur.f) } },
    summary: done ? { key: `feistel.bitti.${p.yon}`, vars: { y: hex(outputOf(p)) } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'cikti', vars: { y: hex(outputOf(p)) } });

export const feistelDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yon', options: DIRS },
    { key: 'tur', options: ROUNDS },
  ],
  cell: cellOf,
};
