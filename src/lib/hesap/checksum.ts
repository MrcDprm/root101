import type { StatePatch, Timeline } from '@root101/cekirdek';
import { parseBitPart, type InputEdit } from './duzenleme.ts';

// Eşlik ve Internet checksum, aynı metin üzerinde.
// Çift eşlik: verideki 1'lerin sayısı çift olsun diye sona bir bit eklenir. Tek bit bozulursa sayı tekleşir ve
// hata görülür; iki bit bozulursa sayı yine çift kalır ve hata görülmez.
// Internet checksum, RFC 1071: veri 16 bitlik kelimelere bölünür, kelimeler toplanır, 16 biti aşan elde
// toplamın başına geri eklenir ve sonucun bütün bitleri ters çevrilir. Alıcının toplamı bütün bitleri 1 çıkmalıdır.

export const MAX_BYTES = 8;

export type ChecksumError = 'bos' | 'uzun';
export type Parsed = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: ChecksumError };

const utf8 = (text: string): number[] => [...new TextEncoder().encode(text)];

export function parseChecksumInput(text: string): Parsed {
  if (text.length === 0) return { ok: false, error: 'bos' };
  if (utf8(text).length > MAX_BYTES) return { ok: false, error: 'uzun' };
  return { ok: true, value: text };
}

// Tek sayıda bayt varsa son kelime sıfır baytla tamamlanır.
export function wordsOf(text: string): number[] {
  const bytes = utf8(text);
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += 2) out.push(((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0));
  return out;
}

// Toplama birin tümleyeni kuralıyla: 16 biti aşan elde en sağa eklenir.
export const addWords = (a: number, b: number): { readonly sum: number; readonly carry: boolean } => {
  const s = a + b;
  return s > 0xffff ? { sum: (s & 0xffff) + 1, carry: true } : { sum: s, carry: false };
};

export function internetChecksum(words: readonly number[]): number {
  let sum = 0;
  for (const w of words) sum = addWords(sum, w).sum;
  return ~sum & 0xffff;
}

export const ones = (bits: string): number => [...bits].filter((b) => b === '1').length;

export const CHECKSUM_STEP_IDS = ['veri', 'eslik', 'tek-hata', 'cift-hata', 'ilk', 'topla', 'tasma', 'tumleyen', 'kontrol'] as const;

const bin16 = (n: number) => n.toString(2).padStart(16, '0');
const hex16 = (n: number) => `0x${n.toString(16).padStart(4, '0')}`;
const flipAt = (bits: string, at: readonly number[]) => [...bits].map((b, i) => (at.includes(i) ? (b === '1' ? '0' : '1') : b)).join('');
const marksAt = (length: number, at: readonly number[], mark: string) => Array.from({ length }, (_, i) => (at.includes(i) ? mark : '.')).join('');

// Bozulan bitler ilk kelimededir; tek hatada 3. bit, çift hatada 3. ve 12. bit.
export const FLIP_ONE = [2] as const;
export const FLIP_TWO = [2, 11] as const;

export function checksumTimeline(text: string): Timeline {
  const words = wordsOf(text);
  const bytes = utf8(text);
  const all = words.map(bin16).join('');
  const count = ones(all);
  const parity = count % 2;
  const wordRows = (extra: StatePatch = {}): StatePatch =>
    Object.fromEntries([
      ...words.map((w, i) => [`satir-k${i + 1}`, { kind: 'bits', key: `kelime-${i + 1}`, bits: bin16(w), value: hex16(w), marks: '', order: i + 1 }]),
      ...Object.entries(extra),
    ]);
  const first = bin16(words[0] ?? 0);
  const one = flipAt(first, FLIP_ONE);
  const two = flipAt(first, FLIP_TWO);

  const sums: { word: number; before: number; sum: number; carry: boolean }[] = [];
  let sum = words[0] ?? 0;
  for (const w of words.slice(1)) {
    const r = addWords(sum, w);
    sums.push({ word: w, before: sum, sum: r.sum, carry: r.carry });
    sum = r.sum;
  }
  const checksum = ~sum & 0xffff;
  const tableRows: string[][] = [['1', hex16(words[0] ?? 0), hex16(words[0] ?? 0)]];
  const table = () => ({ kind: 'table', json: JSON.stringify({ header: ['#', 'deger', 'toplam'], rows: tableRows.map((r) => [...r]) }) });

  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'veri',
      patch: {
        duzen: { kind: 'bitlayout', group: 8 },
        ...wordRows(),
        degerler: {
          kind: 'vars',
          metin: text,
          bayt: bytes.length,
          kelime: words.length,
          bit: all.length,
          dolgu: bytes.length % 2,
          bir: count,
          eslik: parity,
          yeni: 0,
          sira: 1,
          deger: hex16(words[0] ?? 0),
          once: '',
          toplam: hex16(words[0] ?? 0),
          checksum: hex16(checksum),
          sonuc: hex16(0xffff),
        },
      },
    },
    {
      id: 'eslik',
      duration: 900,
      patch: { 'satir-eslik': { kind: 'bits', key: 'eslik', bits: String(parity), value: String(parity), marks: 'k', order: 9 } },
    },
    {
      id: 'tek-hata',
      duration: 900,
      patch: { 'satir-k1': { bits: one, marks: marksAt(16, FLIP_ONE, 'x') }, degerler: { yeni: count + (ones(one) - ones(first)) } },
    },
    {
      id: 'cift-hata',
      duration: 900,
      patch: { 'satir-k1': { bits: two, marks: marksAt(16, FLIP_TWO, 'x') }, degerler: { yeni: count + (ones(two) - ones(first)) } },
    },
    {
      id: 'ilk',
      patch: {
        'satir-k1': { bits: first, marks: 'h'.repeat(16) },
        'satir-eslik': null,
        'satir-toplam': { kind: 'bits', key: 'toplam', bits: first, value: hex16(words[0] ?? 0), order: 9 },
        tablo: table(),
      },
    },
  ];

  sums.forEach((s, k) => {
    const index = k + 2;
    tableRows.push([String(index), hex16(s.word), hex16(s.sum)]);
    steps.push({
      id: `${s.carry ? 'tasma' : 'topla'}-${index}`,
      duration: 900,
      patch: {
        [`satir-k${index - 1}`]: { marks: '' },
        [`satir-k${index}`]: { marks: 'h'.repeat(16) },
        'satir-toplam': { bits: bin16(s.sum), value: hex16(s.sum), marks: s.carry ? '.'.repeat(15) + 'c' : '' },
        tablo: table(),
        degerler: { sira: index, deger: hex16(s.word), once: hex16(s.before), toplam: hex16(s.sum) },
      },
    });
  });

  steps.push(
    {
      id: 'tumleyen',
      duration: 900,
      patch: {
        [`satir-k${words.length}`]: { marks: '' },
        'satir-toplam': { marks: '' },
        'satir-checksum': { kind: 'bits', key: 'checksum', bits: bin16(checksum), value: hex16(checksum), marks: 'k'.repeat(16), order: 10 },
        formul: { kind: 'formula', text: `~${hex16(sum)} = ${hex16(checksum)}` },
      },
    },
    {
      id: 'kontrol',
      duration: 900,
      patch: {
        'satir-toplam': null,
        'satir-alici': { kind: 'bits', key: 'alici', bits: bin16(addWords(sum, checksum).sum), value: hex16(addWords(sum, checksum).sum), order: 11 },
        formul: { text: `${hex16(sum)} + ${hex16(checksum)} = ${hex16(addWords(sum, checksum).sum)}` },
      },
    },
  );
  return { initial: {}, steps };
}

// Sahneden değiştirme: bir kelimenin bitine tıklayınca o bitin baytı, yani metindeki harf değişir.
// Yalnızca tek baytlık ASCII harfleri değişir ve yeni bayt da görünür bir ASCII harfi olmalıdır; boşluk ve
// denetim karakterleri kutuya yazılamaz. Tek sayıda baytta son kelimeye eklenen dolgu baytı metinden gelmez.
export function checksumEdits(text: string, part: string): InputEdit[] {
  const parsed = parseChecksumInput(text);
  const p = parseBitPart(part);
  const m = p ? /^kelime-(\d+)$/.exec(p.row) : null;
  if (!parsed.ok || !p || !m || p.index > 15) return [];
  const byte = (Number(m[1]) - 1) * 2 + (p.index < 8 ? 0 : 1);
  const chars = [...text];
  let at = 0;
  for (let c = 0; c < chars.length; c++) {
    const ch = chars[c] ?? '';
    const size = utf8(ch).length;
    if (byte < at + size) {
      const code = ch.charCodeAt(0);
      const next = code ^ (1 << (7 - (p.index % 8)));
      if (size !== 1 || code < 0x21 || code > 0x7e || next < 0x21 || next > 0x7e) return [];
      const yeni = String.fromCharCode(next);
      chars[c] = yeni;
      return [{ label: { key: 'harf', vars: { eski: ch, yeni } }, input: chars.join(''), focus: 'veri' }];
    }
    at += size;
  }
  return [];
}
