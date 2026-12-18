import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { akisLabTexts } from '../src/i18n/akissifre-deney.ts';
import { akisDef, ALL_PARAMS, cipherBits, LESSON_STAGES, messageBits, periodOf, simulate, streamOf, type Params } from '../src/lib/akissifre.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '15-simetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Akış şifreleri',
  folder: 'akis-sifreleri',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: akisDef,
  texts: akisLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['akış üretip mesajla', '15 adımda', 'Başlangıç değerine', 'Aynı akış çıkar'],
    en: ['turns a short key into a stream', '15 steps', 'start value', 'The same stream comes out'],
  },
});

const P = (besleme: Params['besleme'], tohum: Params['tohum']): Params => ({ besleme, tohum });

describe('Akış şifreleri değerleri', () => {
  it('elle hesaplanan akışlar ve periyotlar', () => {
    expect(simulate(P('34', '1000')).slice(0, 4).map((s) => s.after)).toEqual(['0100', '0010', '1001', '1100']);
    expect(streamOf(P('34', '1000'))).toBe('0001001101011110');
    expect(streamOf(P('24', '1000'))).toBe('0001010001010001');
    expect(ALL_PARAMS.map(periodOf)).toEqual([15, 15, 6, 3]);
    expect(messageBits).toBe('0100111101001011');
  });

  it('en uzun periyotta sıfırdan farklı 15 durumun hepsi dolaşılır; periyot akışın tekrarıdır', () => {
    for (const tohum of ['1000', '0110'] as const) expect(new Set(simulate(P('34', tohum)).slice(0, 15).map((s) => s.after)).size).toBe(15);
    for (const p of ALL_PARAMS) {
      const a = streamOf(p);
      const t = periodOf(p);
      for (let i = t; i < a.length; i++) expect(a[i]).toBe(a[i - t]);
    }
  });

  it('şifreli bitler akışla XOR; aynı akışla tekrar XOR mesajı verir', () => {
    for (const p of ALL_PARAMS) {
      const a = streamOf(p);
      const c = cipherBits(p);
      expect([...c].map((b, i) => Number(b) ^ Number(a[i])).join('')).toBe(messageBits);
    }
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('akis-sifreleri', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.tam!.metin).toContain(streamOf(P('34', '1000')));
      expect(a.tam!.metin).toMatch(num(periodOf(P('34', '1000'))));
      expect(a.kisa!.metin).toContain(streamOf(P('24', '1000')));
      expect(a.kisa!.metin).toMatch(num(periodOf(P('24', '1000'))));
      expect(a.tohum!.metin).toMatch(num(periodOf(P('24', '0110'))));
      expect(front[lang].cozumluSoru.cevap).toContain(streamOf(P('34', '1000')).slice(0, 4));
      expect(front[lang].cozumluSoru.cevap).toContain(simulate(P('34', '1000'))[3]!.after);
    }
  });
});
