import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { bitDiff, hexOf, sha256, utf8 } from './sha256.ts';

// Hash fonksiyonu her uzunluktaki girdiden sabit uzunlukta bir özet çıkarır. Burada 190 TL mesajı, bir biti değişmiş
// 990 TL ve rakamları yer değiştirmiş 910 TL ile karşılaştırılır. Sağlama toplamı baytları toplar: bir bitlik
// değişiklik özette de birkaç bit değiştirir, rakamların yeri değişince toplam aynı kalır ve iki mesaj çarpışır.
// SHA-256'da her değişiklik çıktı bitlerinin aşağı yukarı yarısını değiştirir; sahnede özetin ilk 4 baytı görünür.

export const FUNCS = ['saglama', 'sha256'] as const;
export type Func = (typeof FUNCS)[number];
export const CHANGES = ['bit', 'yer'] as const;
export type Change = (typeof CHANGES)[number];
export type Params = { readonly fonksiyon: Func; readonly degisiklik: Change };
export const ALL_PARAMS: readonly Params[] = FUNCS.flatMap((fonksiyon) => CHANGES.map((degisiklik) => ({ fonksiyon, degisiklik })));

export const ORIGINAL = '190 TL';
// 1 ile 9'un ASCII kodları 0x31 ve 0x39; yalnız bir bitleri farklı.
export const CHANGED: Readonly<Record<Change, string>> = { bit: '990 TL', yer: '910 TL' };
export const BYTES = 4;

// Sağlama toplamı: baytların toplamı, 4 bayt olarak.
export function checksum(s: string): number[] {
  const sum = utf8(s).reduce((a, b) => a + b, 0) >>> 0;
  return [sum >>> 24, (sum >>> 16) & 0xff, (sum >>> 8) & 0xff, sum & 0xff];
}
export const digestOf = (f: Func, s: string): number[] => (f === 'saglama' ? checksum(s) : sha256(utf8(s)).slice(0, BYTES));
export const pairOf = (p: Params) => [digestOf(p.fonksiyon, ORIGINAL), digestOf(p.fonksiyon, CHANGED[p.degisiklik])] as const;
export const byteDiffs = (p: Params) => {
  const [a, b] = pairOf(p);
  return a.map((x, i) => bitDiff([x], [b[i]!]));
};
export const bitsChanged = (p: Params) => byteDiffs(p).reduce((a, b) => a + b, 0);
// Tam 256 bitlik SHA-256 özetlerinde farklı bit sayısı.
export const fullBitsChanged = (c: Change) => bitDiff(sha256(utf8(ORIGINAL)), sha256(utf8(CHANGED[c])));

export type Step = { readonly kind: 'ozet1' } | { readonly kind: 'ozet2' } | { readonly kind: 'bayt'; readonly i: number };
export function simulate(_p: Params): Step[] {
  return [{ kind: 'ozet1' }, { kind: 'ozet2' }, ...Array.from({ length: BYTES }, (_, i): Step => ({ kind: 'bayt', i }))];
}
export type Outcome = 'fark' | 'carpisma';
export const outcomeOf = (p: Params): Outcome => (bitsChanged(p) === 0 ? 'carpisma' : 'fark');

const P = (fonksiyon: Func, degisiklik: Change): Params => ({ fonksiyon, degisiklik });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('saglama', 'bit') },
  { id: 'saglama', show: 'calisma', p: P('saglama', 'bit') },
  { id: 'carpisma', show: 'calisma', p: P('saglama', 'yer') },
  { id: 'cig', show: 'calisma', p: P('sha256', 'bit') },
  { id: 'yer', show: 'calisma', p: P('sha256', 'yer') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const [a, b] = pairOf(p);
  return { m: ORIGINAL, m2: CHANGED[p.degisiklik], h1: hexOf(a), h2: hexOf(b), n: bitsChanged(p), t: BYTES * 8, f: fullBitsChanged(p.degisiklik) };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.degisiklik}`, v), part(`hazir-${p.fonksiyon}`)] };
  const body = [part(`sonuc-${p.fonksiyon}-${outcomeOf(p)}`, v)];
  if (p.fonksiyon === 'sha256') body.push(part('sonuc-tam', v));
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
  const [a, b] = pairOf(p);
  const diffs = byteDiffs(p);
  const m2 = CHANGED[p.degisiklik];
  const has = (kind: Step['kind']) => shown.some((x) => x.kind === kind);
  const compared = shown.flatMap((x) => (x.kind === 'bayt' ? [x.i] : []));
  const seen = compared.reduce((n, i) => n + diffs[i]!, 0);
  const curByte = cur?.kind === 'bayt' ? cur.i : -1;
  // Çarpışma sonda bütün kutularda kırmızıdır: aynı kalan baytlar burada iyi değil, saldırganın işine yarar.
  const collision = done && outcomeOf(p) === 'carpisma';
  const hx = (x: number) => x.toString(16).padStart(2, '0');
  const fname: Txt = { key: `hash.ad.${p.fonksiyon}` };

  // Karşılaştırılan baytın işareti: şu anki mavi, farklıysa sarı, aynıysa yeşil; çarpışmada sonda hepsi kırmızı.
  const markOf = (i: number): Mark => (collision ? 'trap' : i === curByte && !done ? 'new' : compared.includes(i) && diffs[i]! > 0 ? 'miss' : null);
  const row = (bs: readonly number[], show: boolean, owner: number, marked: boolean): MemCell[] =>
    bs.map((x, i) => ({ w: 1, text: show ? hx(x) : '', owner: show ? owner : null, mark: show && marked ? markOf(i) : null }));
  const diffRow: MemCell[] = diffs.map((d, i) => ({ w: 1, text: compared.includes(i) ? String(d) : '', owner: compared.includes(i) ? 3 : null, mark: compared.includes(i) ? markOf(i) : null }));

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'hash.baslik' };
    if (cur === null) return { title, op: fname, fields: [field({ key: 'hash.mesaj' }, ORIGINAL, 0), field({ key: 'hash.ikinci' }, m2, 2)], result: null, mark: null };
    if (cur.kind === 'ozet1' || cur.kind === 'ozet2') {
      const [m, h] = cur.kind === 'ozet1' ? [ORIGINAL, a] : [m2, b];
      return { title, op: { key: 'hash.opOzet', vars: { m } }, fields: [field({ key: 'hash.mesaj' }, m, 0), field({ key: 'hash.ozet' }, hexOf(h), 2)], result: fname, mark: 'new' };
    }
    const d = diffs[cur.i]!;
    return {
      title,
      op: { key: 'hash.opBayt', vars: { i: cur.i + 1 } },
      fields: [field('1', hx(a[cur.i]!), 0), field('2', hx(b[cur.i]!), 1), field({ key: 'hash.farkAlan' }, String(d), 2)],
      result: { key: d === 0 ? 'hash.sonucAyni' : 'hash.sonucFark', vars: { b: d } },
      mark: collision ? 'trap' : d === 0 ? null : 'miss',
    };
  };
  const rows: Txt[][] = [];
  if (has('ozet1')) rows.push([ORIGINAL, hexOf(a), '-']);
  if (has('ozet2')) rows.push([m2, hexOf(b), compared.length > 0 ? String(seen) : '?']);
  const hitRow = cur?.kind === 'ozet1' ? 0 : cur === null ? null : 1;

  const chip = (x: Step): { text: Txt; mark: Mark } => {
    if (x.kind === 'ozet1') return { text: hexOf(a), mark: null };
    if (x.kind === 'ozet2') return { text: hexOf(b), mark: null };
    const d = diffs[x.i]!;
    return { text: String(d), mark: collision ? 'trap' : d === 0 ? null : 'miss' };
  };
  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.kind === 'ozet1') return { key: 'hash.evOzet', vars: { m: ORIGINAL, h: hexOf(a) } };
    if (cur.kind === 'ozet2') return { key: 'hash.evOzet', vars: { m: m2, h: hexOf(b) } };
    const d = diffs[cur.i]!;
    return { key: d === 0 ? 'hash.evAyni' : 'hash.evFark', vars: { i: cur.i + 1, x: hx(a[cur.i]!), y: hx(b[cur.i]!), b: d } };
  };

  return {
    owners: ['0', 'ilk', 'ikinci', 'fark'],
    addr: addr(),
    mmu: {
      title: { key: 'hash.tablo' },
      cols: [{ key: 'hash.mesaj' }, { key: 'hash.ozet' }, { key: 'hash.farkSutun' }],
      rows,
      hit: hitRow,
      mark: cur === null ? null : collision ? 'trap' : cur.kind === 'bayt' ? (diffs[cur.i]! > 0 ? 'miss' : null) : 'new',
      note: cur === null ? null : { key: `hash.not.${p.fonksiyon}` },
    },
    memory: {
      title: { key: 'hash.bellek' },
      rows: [
        { label: ORIGINAL, cells: row(a, has('ozet1'), 1, false) },
        { label: m2, cells: row(b, has('ozet2'), 2, true) },
        { label: { key: 'hash.farkSatir' }, cells: diffRow },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map(chip),
      stats: compared.length === 0 ? [] : [{ key: 'hash.sayac', vars: { n: seen, t: compared.length * 8 } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `hash.bitti.${outcomeOf(p)}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (outcomeOf(p) === 'carpisma' ? { key: 'carpisma' } : { key: 'fark', vars: { n: bitsChanged(p) } });

export const hashDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'fonksiyon', options: FUNCS },
    { key: 'degisiklik', options: CHANGES },
  ],
  cell: cellOf,
};
