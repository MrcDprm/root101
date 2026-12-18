import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { klasikLabTexts } from '../src/i18n/klasik-deney.ts';
import { ALL_PARAMS, cipherOf, klasikDef, leaksOf, LESSON_STAGES, shifted, shiftOf, simulate, type Params } from '../src/lib/klasik.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '15-simetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Klasik şifreler',
  folder: 'klasik-sifreler',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: klasikDef,
  texts: klasikLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Yalnız 25', 'Aynı harf aynı harfe', 'anahtar uzunluğunun katı', 'İki tekrar'],
    en: ['Only 25', 'Equal letters map alike', 'multiple of the key length', 'Two repeats'],
  },
});

const P = (anahtar: Params['anahtar'], metin: Params['metin']): Params => ({ anahtar, metin });

describe('Klasik şifreler değerleri', () => {
  it('elle hesaplanan şifreli metinler', () => {
    expect(shiftOf('A')).toBe(0);
    expect(shiftOf('D')).toBe(3);
    expect(shifted('Z', 1)).toBe('A');
    expect(cipherOf(P('D', 'SALDIRIONDA'))).toBe('VDOGLULRQGD');
    expect(cipherOf(P('D', 'ANANAS'))).toBe('DQDQDV');
    expect(cipherOf(P('KOD', 'ANANAS'))).toBe('KBDXOV');
    expect(cipherOf(P('KOD', 'SALDIRIONDA'))).toBe('COONWUSCQNO');
    expect(cipherOf(P('LIMON', 'SALDIRIONDA'))).toBe('DIXRVCQABQL');
    expect(cipherOf(P('LIMON', 'ANANAS'))).toBe('LVMBND');
  });

  it('Sezar her tekrarı sızdırır; Vigenère yalnız aralığı anahtar uzunluğunun katı olanı', () => {
    expect(leaksOf(P('D', 'SALDIRIONDA'))).toBe(3);
    expect(leaksOf(P('KOD', 'SALDIRIONDA'))).toBe(2);
    expect(leaksOf(P('KOD', 'ANANAS'))).toBe(0);
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      for (let j = 0; j < s.length; j++)
        for (let i = 0; i < j; i++)
          if (s[i]!.p === s[j]!.p) expect(s[i]!.c === s[j]!.c, `${p.anahtar} ${i} ${j}`).toBe((j - i) % p.anahtar.length === 0);
    }
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('klasik-sifreler', UNIT, COURSE);
    const evet = [...'EVET'].map((h, i) => shifted(h, shiftOf('AB'[i % 2]!))).join('');
    expect(evet).toBe('EWEU');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.sezar!.metin).toContain(cipherOf(P('D', 'SALDIRIONDA')));
      expect(a.tekrar!.metin).toContain(cipherOf(P('D', 'ANANAS')));
      expect(a.vigenere!.metin).toContain(cipherOf(P('KOD', 'ANANAS')));
      expect(a.aralik!.metin).toContain(cipherOf(P('KOD', 'SALDIRIONDA')));
      expect(a.aralik!.metin).toMatch(num(9));
      expect(a.aralik!.metin).toMatch(num(6));
      expect(front[lang].cozumluSoru.cevap).toContain(evet);
    }
  });
});
