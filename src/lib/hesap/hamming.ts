import type { StatePatch, Timeline } from '@root101/cekirdek';
import { flipBit, otherBit, parseBitPart, type InputEdit } from './duzenleme.ts';

// Hamming kodu: bitler 1'den numaralanır, 2'nin kuvveti olan konumlar 1, 2, 4, 8 eşlik bitidir, gerisine veri yazılır.
// p konumundaki eşlik biti, numarasının ikilisinde p biti 1 olan bütün konumları çift eşliğe tamamlar.
// Alıcı her grubu yeniden sayar; tek çıkan grupların numaraları toplamı, sendrom, bozulan bitin konumudur.

export const MIN_DATA = 4;
export const MAX_DATA = 11;

export interface HammingInput {
  readonly data: string;
  // Alıcıya giderken bozulan bitin konumu; 0 ise bit bozulmaz.
  readonly error: number;
}

export type HammingError = 'format' | 'uzunluk' | 'konum';
export type Parsed = { readonly ok: true; readonly value: HammingInput } | { readonly ok: false; readonly error: HammingError };

export const parityCount = (m: number): number => {
  let k = 0;
  while (2 ** k < m + k + 1) k++;
  return k;
};

export const isParity = (pos: number): boolean => (pos & (pos - 1)) === 0;

export function parseHammingInput(text: string): Parsed {
  const m = /^\s*([01]+)(?:\s+(\d{1,2}))?\s*$/.exec(text);
  if (!m) return { ok: false, error: 'format' };
  const data = m[1] ?? '';
  if (data.length < MIN_DATA || data.length > MAX_DATA) return { ok: false, error: 'uzunluk' };
  const error = Number(m[2] ?? 0);
  if (error > data.length + parityCount(data.length)) return { ok: false, error: 'konum' };
  return { ok: true, value: { data, error } };
}

// Konum p'nin kapsadığı konumlar: numarasında p biti olanlar.
export const covered = (p: number, n: number): number[] => Array.from({ length: n }, (_, i) => i + 1).filter((pos) => pos & p);

// Kod sözcüğü, konum 1 dizinin başındadır.
export function encode(data: string): string {
  const n = data.length + parityCount(data.length);
  const bits: number[] = [];
  let d = 0;
  for (let pos = 1; pos <= n; pos++) bits.push(isParity(pos) ? 0 : Number(data[d++]));
  for (let p = 1; p <= n; p *= 2) bits[p - 1] = covered(p, n).reduce((acc, pos) => acc ^ (bits[pos - 1] ?? 0), 0);
  return bits.join('');
}

// Alınan sözcükteki her grubun eşliği; tek olanların numaraları toplanınca bozulan konum çıkar.
export function syndrome(word: string): number {
  let s = 0;
  for (let p = 1; p <= word.length; p *= 2) if (covered(p, word.length).reduce((acc, pos) => acc ^ Number(word[pos - 1]), 0)) s += p;
  return s;
}

export const HAMMING_STEP_IDS = ['yerlesim', 'eslik', 'kod', 'hata', 'hatasiz', 'kontrol', 'duzelt', 'dogru'] as const;

const flip = (word: string, pos: number): string => word.slice(0, pos - 1) + (word[pos - 1] === '1' ? '0' : '1') + word.slice(pos);

export function hammingTimeline(i: HammingInput): Timeline {
  const m = i.data.length;
  const k = parityCount(m);
  const n = m + k;
  const code = encode(i.data);
  const received = i.error ? flip(code, i.error) : code;
  const parities = Array.from({ length: k }, (_, j) => 2 ** j);
  const all = Array.from({ length: n }, (_, j) => j + 1);
  const parityMarks = all.map((pos) => (isParity(pos) ? 'k' : '.')).join('');
  const groupMarks = (p: number, extra: string) => all.map((pos) => (pos === p ? 'k' : pos & p ? 'h' : (extra[pos - 1] ?? '.'))).join('');
  const errorMarks = all.map((pos) => (pos === i.error ? 'x' : '.')).join('');
  const rows: string[][] = parities.map((p) => [`p${p}`, covered(p, n).join(' '), '', '']);
  const table = () => ({ kind: 'table', json: JSON.stringify({ header: ['#', 'kapsam', 'eslik', 'kontrol'], rows: rows.map((r) => [...r]) }) });

  // Yerleşim: eşlik konumları henüz boştur, ? ile gösterilir.
  let d = 0;
  let partial = all.map((pos) => (isParity(pos) ? '?' : (i.data[d++] ?? '0'))).join('');
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'yerlesim',
      patch: {
        duzen: { kind: 'bitlayout', group: 0, numbered: true },
        'satir-kod': { kind: 'bits', key: 'kod', bits: partial, value: i.data, marks: parityMarks, order: 1 },
        degerler: {
          kind: 'vars',
          veri: i.data,
          m,
          k,
          n,
          eslikler: parities.join(', '),
          konum: 0,
          kapsam: '',
          bir: 0,
          deger: 0,
          kod: code,
          hata: i.error,
          alinan: received,
          sonuc: 0,
          sendrom: 0,
          tekler: '',
        },
      },
    },
  ];

  for (const p of parities) {
    const others = covered(p, n).filter((pos) => pos !== p);
    const ones = others.filter((pos) => code[pos - 1] === '1').length;
    const value = ones % 2;
    partial = partial.slice(0, p - 1) + String(value) + partial.slice(p);
    const row = rows[Math.log2(p)];
    if (row) row[2] = String(value);
    steps.push({
      id: `eslik-${p}`,
      duration: 900,
      patch: {
        'satir-kod': { bits: partial, marks: groupMarks(p, parityMarks.replace(/k/g, '.')) },
        tablo: table(),
        degerler: { konum: p, kapsam: others.join(', '), bir: ones, deger: value },
      },
    });
  }

  steps.push({ id: 'kod', patch: { 'satir-kod': { bits: code, value: code, marks: parityMarks } } });
  steps.push(
    i.error
      ? {
          id: 'hata',
          duration: 900,
          patch: { 'satir-alinan': { kind: 'bits', key: 'alinan', bits: received, value: received, marks: errorMarks, order: 2 } },
        }
      : { id: 'hatasiz', patch: { 'satir-alinan': { kind: 'bits', key: 'alinan', bits: received, value: received, order: 2 } } },
  );

  let s = 0;
  const odd: number[] = [];
  for (const p of parities) {
    const result = covered(p, n).reduce((acc, pos) => acc ^ Number(received[pos - 1]), 0);
    if (result) {
      s += p;
      odd.push(p);
    }
    const row = rows[Math.log2(p)];
    if (row) row[3] = String(result);
    steps.push({
      id: `kontrol-${p}`,
      duration: 900,
      patch: {
        'satir-alinan': { marks: groupMarks(p, errorMarks) },
        tablo: table(),
        degerler: { konum: p, kapsam: covered(p, n).join(', '), sonuc: result, sendrom: s, tekler: odd.length ? odd.join(' + ') : '0' },
      },
    });
  }

  if (s) {
    const fixed = flip(received, s);
    steps.push({
      id: 'duzelt',
      duration: 900,
      patch: {
        'satir-alinan': { marks: errorMarks },
        'satir-duzeltilen': { kind: 'bits', key: 'duzeltilen', bits: fixed, value: fixed, marks: all.map((pos) => (pos === s ? 'c' : '.')).join(''), order: 3 },
        formul: { kind: 'formula', text: `${odd.join(' + ')} = ${s}` },
      },
    });
  } else {
    steps.push({ id: 'dogru', patch: { 'satir-alinan': { marks: '' }, formul: { kind: 'formula', text: '{sendrom} = 0' } } });
  }
  return { initial: {}, steps };
}

export const formatHammingInput = (i: HammingInput): string => `${i.data}${i.error ? ` ${i.error}` : ''}`;

// Kod sözcüğündeki konum pos'a yazılan veri bitinin sırası: önündeki eşlik konumları çıkarılır.
const dataIndexOf = (pos: number): number => pos - 1 - (Math.floor(Math.log2(pos)) + 1);

// Sahneden değiştirme: kod sözcüğünde bir veri bitine tıklayınca o bit çevrilir ve eşlikler yeniden hesaplanır.
// Kod sözcüğünün ya da alınan sözcüğün herhangi bir biti yolda bozulabilir; aynı bite yeniden tıklayınca bozulma kalkar.
export function hammingEdits(text: string, part: string): InputEdit[] {
  const parsed = parseHammingInput(text);
  const p = parseBitPart(part);
  if (!parsed.ok || !p || (p.row !== 'kod' && p.row !== 'alinan')) return [];
  const i = parsed.value;
  const n = i.data.length + parityCount(i.data.length);
  const pos = p.index + 1;
  if (pos > n) return [];
  const out: InputEdit[] = [];
  if (p.row === 'kod' && !isParity(pos)) {
    const d = dataIndexOf(pos);
    out.push({ label: { key: 'veriBiti', vars: { yeni: otherBit(i.data[d] ?? '0') } }, input: formatHammingInput({ ...i, data: flipBit(i.data, d) }), focus: 'yerlesim' });
  }
  out.push(
    i.error === pos
      ? { label: { key: 'bozma' }, input: formatHammingInput({ ...i, error: 0 }), focus: 'hatasiz' }
      : { label: { key: 'boz' }, input: formatHammingInput({ ...i, error: pos }), focus: 'hata' },
  );
  return out;
}
