import type { StatePatch, Timeline } from '@root101/cekirdek';
import { flipBit, otherBit, parseBitPart, type InputEdit } from './duzenleme.ts';

// CRC: gönderilecek D bitlerinin sonuna r sıfır eklenir ve sonuç, r+1 bitlik G üretecine
// elde ve borç olmadan, yani XOR ile bölünür. Bölümden kalan r bit, R, verinin sonuna eklenip gönderilir.
// Alıcı gelen D ve R'yi aynı G'ye böler; kalan sıfır değilse iletimde bit bozulmuştur.
// Girdinin isteğe bağlı üçüncü parçası, gönderilen bitlerden yolda bozulanın 1'den başlayan konumudur.

export const MIN_DATA = 4;
export const MAX_DATA = 10;
export const MIN_GEN = 3;
export const MAX_GEN = 6;

export interface CrcInput {
  readonly data: string;
  readonly gen: string;
  // Yolda bozulan bitin konumu; 0 ya da verilmemişse bit bozulmaz.
  readonly error?: number;
}

export type CrcError = 'format' | 'veri' | 'uretec' | 'bas' | 'konum';
export type Parsed = { readonly ok: true; readonly value: CrcInput } | { readonly ok: false; readonly error: CrcError };

export function parseCrcInput(text: string): Parsed {
  const m = /^\s*([01]+)\s+([01]+)(?:\s+(\d{1,2}))?\s*$/.exec(text);
  if (!m) return { ok: false, error: 'format' };
  const data = m[1] ?? '';
  const gen = m[2] ?? '';
  if (data.length < MIN_DATA || data.length > MAX_DATA) return { ok: false, error: 'veri' };
  if (gen.length < MIN_GEN || gen.length > MAX_GEN) return { ok: false, error: 'uretec' };
  // Üretecin ilk biti 1 olmalı; yoksa derecesi bir eksik olur ve kalan r bite sığmaz.
  if (gen[0] !== '1') return { ok: false, error: 'bas' };
  const error = Number(m[3] ?? 0);
  if (error > data.length + gen.length - 1) return { ok: false, error: 'konum' };
  return { ok: true, value: { data, gen, error } };
}

export const formatCrcInput = (i: CrcInput): string => `${i.data} ${i.gen}${i.error ? ` ${i.error}` : ''}`;

const xorAt = (bits: string, gen: string, at: number): string =>
  bits
    .split('')
    .map((b, i) => (i >= at && i < at + gen.length ? String(Number(b) ^ Number(gen[i - at])) : b))
    .join('');

export interface XorStep {
  readonly at: number;
  readonly before: string;
  readonly after: string;
}

// Uzun bölme: soldan sağa, 1 olan her bitin altına üreteç yazılıp XOR yapılır.
export function crcDivide(bits: string, gen: string): { readonly steps: XorStep[]; readonly remainder: string } {
  const r = gen.length - 1;
  const steps: XorStep[] = [];
  let cur = bits;
  for (let at = 0; at + r < bits.length; at++) {
    if (cur[at] !== '1') continue;
    const after = xorAt(cur, gen, at);
    steps.push({ at, before: cur, after });
    cur = after;
  }
  return { steps, remainder: cur.slice(bits.length - r) };
}

export const crcOf = (i: CrcInput): string => crcDivide(i.data + '0'.repeat(i.gen.length - 1), i.gen).remainder;

// Son adım üçünden biridir: bozulma yoksa kontrol, bozulma alıcının kalanında görülürse yakalandi, görülmezse kacti.
export const CRC_STEP_IDS = ['veri', 'sifir', 'xor', 'kalan', 'gonder', 'bozulma', 'kontrol', 'yakalandi', 'kacti'] as const;

// Bitlerin işaretleri: işi biten baştaki bitler soluk, kalanın yeri kontrol rengiyle.
const marksFor = (length: number, done: number, tail: number): string => 'd'.repeat(done) + '.'.repeat(length - done - tail) + 'k'.repeat(tail);

export function crcTimeline(i: CrcInput): Timeline {
  const r = i.gen.length - 1;
  const padded = i.data + '0'.repeat(r);
  const { steps: xors, remainder } = crcDivide(padded, i.gen);
  const sent = i.data + remainder;
  const error = i.error ?? 0;
  const received = error ? flipBit(sent, error - 1) : sent;
  const check = crcDivide(received, i.gen).remainder;
  const rows: string[][] = [];
  const base = {
    kind: 'vars',
    veri: i.data,
    uretec: i.gen,
    r,
    d: i.data.length,
    bolunen: padded,
    xor: xors.length,
    sira: 0,
    konum: 0,
    once: '',
    sonra: '',
    kalan: remainder,
    gonderilen: sent,
    alinan: received,
    bozuk: error,
    alici: check,
  };
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'veri',
      patch: {
        duzen: { kind: 'bitlayout', group: 0 },
        'satir-ust': { kind: 'bits', key: 'veri', bits: i.data, value: i.data, order: 1 },
        'satir-uretec': { kind: 'bits', key: 'uretec', bits: i.gen, value: i.gen, order: 2 },
        degerler: base,
      },
    },
    {
      id: 'sifir',
      duration: 900,
      patch: {
        'satir-ust': { key: 'bolunen', bits: padded, value: padded, marks: marksFor(padded.length, 0, r) },
        'satir-uretec': null,
      },
    },
  ];
  xors.forEach((x, k) => {
    rows.push([String(k + 1), String(x.at + 1), x.after.slice(x.at, x.at + i.gen.length)]);
    steps.push({
      id: `xor-${k + 1}`,
      duration: 900,
      patch: {
        'satir-ust': { key: 'ara', bits: x.before, value: x.before, marks: marksFor(padded.length, x.at, 0) },
        'satir-uretec': { kind: 'bits', key: 'uretec', bits: i.gen, value: i.gen, offset: x.at, marks: 'h'.repeat(i.gen.length), order: 2 },
        'satir-sonuc': { kind: 'bits', key: 'sonuc', bits: x.after, value: x.after, marks: marksFor(padded.length, x.at + 1, 0), order: 3 },
        tablo: { kind: 'table', json: JSON.stringify({ header: ['#', 'konum', 'sonuc'], rows }) },
        degerler: { sira: k + 1, konum: x.at + 1, once: x.before.slice(x.at, x.at + i.gen.length), sonra: x.after.slice(x.at, x.at + i.gen.length) },
      },
    });
  });
  const last = xors.at(-1)?.after ?? padded;
  steps.push(
    {
      id: 'kalan',
      patch: {
        'satir-ust': { key: 'ara', bits: last, value: last, marks: marksFor(padded.length, i.data.length, r) },
        'satir-uretec': null,
        'satir-sonuc': null,
        'satir-kalan': { kind: 'bits', key: 'kalan', bits: remainder, value: remainder, offset: i.data.length, marks: 'k'.repeat(r), order: 3 },
      },
    },
    {
      id: 'gonder',
      duration: 900,
      patch: {
        'satir-ust': { key: 'gonderilen', bits: sent, value: sent, marks: marksFor(sent.length, 0, r) },
        'satir-kalan': null,
        formul: { kind: 'formula', text: `${i.data} ${'0'.repeat(r)} XOR ${remainder} = ${sent}` },
      },
    },
  );
  if (error) {
    steps.push({
      id: 'bozulma',
      duration: 900,
      patch: {
        'satir-alinan': { kind: 'bits', key: 'alinan', bits: received, value: received, marks: '.'.repeat(error - 1) + 'x' + '.'.repeat(sent.length - error), order: 1.5 },
      },
    });
  }
  steps.push({
    id: !error ? 'kontrol' : check.includes('1') ? 'yakalandi' : 'kacti',
    duration: 900,
    patch: {
      'satir-uretec': { kind: 'bits', key: 'uretec', bits: i.gen, value: i.gen, order: 2 },
      'satir-kalan': { kind: 'bits', key: 'alici', bits: check, value: check, offset: i.data.length, marks: 'k'.repeat(r), order: 3 },
      formul: { text: `${received} mod ${i.gen} = ${check}` },
    },
  });
  return { initial: {}, steps };
}

// Sahneden değiştirme: verinin ve üretecin bitleri çevrilir, gönderilen ya da alınan bitlerden biri yolda bozulur.
// Üretecin ilk biti değiştirilemez, 1 olmak zorundadır. Bölünenin veri kısmı veriyle aynı bitlerdir.
export function crcEdits(text: string, part: string): InputEdit[] {
  const parsed = parseCrcInput(text);
  const p = parseBitPart(part);
  if (!parsed.ok || !p) return [];
  const i = parsed.value;
  const flipData = (index: number): InputEdit[] => {
    const b = i.data[index];
    return b === undefined ? [] : [{ label: { key: 'cevir', vars: { yeni: otherBit(b) } }, input: formatCrcInput({ ...i, data: flipBit(i.data, index) }), focus: 'veri' }];
  };
  switch (p.row) {
    case 'veri':
    case 'bolunen':
      return flipData(p.index);
    case 'uretec': {
      const b = i.gen[p.index];
      if (b === undefined || p.index === 0) return [];
      return [{ label: { key: 'cevir', vars: { yeni: otherBit(b) } }, input: formatCrcInput({ ...i, gen: flipBit(i.gen, p.index) }), focus: 'veri' }];
    }
    case 'gonderilen':
    case 'alinan': {
      const pos = p.index + 1;
      if (pos > i.data.length + i.gen.length - 1) return [];
      return i.error === pos
        ? [{ label: { key: 'bozma' }, input: formatCrcInput({ ...i, error: 0 }), focus: 'kontrol' }]
        : [{ label: { key: 'boz' }, input: formatCrcInput({ ...i, error: pos }), focus: 'bozulma' }];
    }
    default:
      return [];
  }
}
