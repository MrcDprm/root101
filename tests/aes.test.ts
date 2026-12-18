import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { aesLabTexts } from '../src/i18n/aes-deney.ts';
import { aesDef, ALL_PARAMS, encryptBlock, expandKey, finalDiff, fromHex, LESSON_STAGES, PLAIN_A, PLAIN_B, ROUND_KEYS, SBOX, simulate, toHex, type Params } from '../src/lib/aes.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '15-simetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'AES',
  folder: 'aes',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: aesDef,
  texts: aesLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['10 tur', 'tek baytta kalırdı', 'başka sütunlara', '16 baytın hepsi'],
    en: ['10 rounds', 'stay in one byte', 'into other columns', 'All 16 bytes'],
  },
});

const P = (tur: Params['tur'], katman: Params['katman']): Params => ({ tur, katman });

describe('AES değerleri', () => {
  it('FIPS-197 örnekleri: S kutusu, anahtar genişletme ve şifreleme', () => {
    expect(new Set(SBOX).size).toBe(256);
    expect(SBOX[0x00]).toBe(0x63);
    expect(SBOX[0x53]).toBe(0xed);
    expect(toHex(ROUND_KEYS[10]!)).toBe('13111d7fe3944a17f307a78b4d2b30c5');
    expect(toHex(encryptBlock(PLAIN_A))).toBe('69c4e0d86a7b0430d8cdb78070b4c55a');
    expect(toHex(expandKey(fromHex('2b7e151628aed2a6abf7158809cf4f3c'))[10]!)).toBe('d014f9a8c9ee2589e13f0cc8b6630ca6');
    expect(PLAIN_A.filter((x, i) => x !== PLAIN_B[i])).toHaveLength(1);
  });

  it('farkın yayılması: iki tam tur 16 bayta yayar, katman atlanınca fark sıkışır', () => {
    expect(finalDiff(P(1, 'tam'))).toBe(4);
    for (const tur of [2, 3] as const) expect(finalDiff(P(tur, 'tam'))).toBe(16);
    for (const tur of [1, 2, 3] as const) {
      expect(finalDiff(P(tur, 'kaydirmasiz'))).toBe(4);
      expect(finalDiff(P(tur, 'karistirmasiz'))).toBe(1);
    }
  });

  it('atlanan katman durumu değiştirmez', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      s.forEach((x, i) => {
        if (x.skipped) expect(x.a).toEqual(s[i - 1]!.a);
      });
    }
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('aes', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.bir!.metin).toContain(`${finalDiff(P(1, 'tam'))}/16`);
      expect(a.iki!.metin).toContain(`${finalDiff(P(2, 'tam'))}/16`);
      expect(a.karistirmasiz!.metin).toContain(`${finalDiff(P(2, 'karistirmasiz'))}/16`);
      expect(a.kaydirmasiz!.metin).toContain(`${finalDiff(P(2, 'kaydirmasiz'))}/16`);
      expect(front[lang].cozumluSoru.cevap).toContain('16');
    }
  });
});
