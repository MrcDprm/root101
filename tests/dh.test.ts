import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { dhLabTexts } from '../src/i18n/dh-deney.ts';
import { A, aliKey, ALL_PARAMS, B, boraKey, dhDef, E, eveWithAli, eveWithBora, GEN, LESSON_STAGES, outcomeOf, PRIME, SECRETS, simulate, type Params } from '../src/lib/dh.ts';
import { modPow } from '../src/lib/rsa.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '16-asimetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Diffie-Hellman',
  folder: 'diffie-hellman',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: dhDef,
  texts: dhLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['A ve B', 'ayrık logaritma', 'ayrı anahtar', 'imzayla'],
    en: ['A and B', 'discrete log', 'Separate keys', 'signatures'],
  },
});

const P = (saldirgan: Params['saldirgan'], dogrulama: Params['dogrulama']): Params => ({ saldirgan, dogrulama });

describe('Diffie-Hellman değerleri', () => {
  it('elle hesaplanan değerler', () => {
    expect([A, B, E]).toEqual([8, 19, 11]);
    expect([aliKey(P('dinler', 'yok')), boraKey(P('dinler', 'yok'))]).toEqual([2, 2]);
    expect([eveWithAli(), eveWithBora()]).toEqual([9, 10]);
    expect([modPow(5, 3, 23), modPow(5, 7, 23), modPow(17, 3, 23), modPow(10, 7, 23)]).toEqual([10, 17, 14, 14]);
  });

  it('dinlenince iki taraf aynı anahtarı bulur; araya girilince her taraf saldırganla anahtar kurar', () => {
    const g = (x: number) => modPow(GEN, x, PRIME);
    for (const dogrulama of ['yok', 'imza'] as const) {
      const p = P('dinler', dogrulama);
      expect(aliKey(p)).toBe(boraKey(p));
      expect(aliKey(p)).toBe(g(SECRETS.a * SECRETS.b));
    }
    const m = P('araya', 'yok');
    expect(aliKey(m)).toBe(eveWithAli());
    expect(boraKey(m)).toBe(eveWithBora());
    expect(aliKey(m)).not.toBe(boraKey(m));
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['gizli', 'gizli', 'elegecti', 'fark']);
    // İmza denetimi sahte değeri yakalayınca değişim kesilir; ortak anahtar hesaplanmaz.
    expect(simulate(P('araya', 'imza')).map((s) => s.kind)).toEqual(['aliA', 'gonderA', 'red']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('diffie-hellman', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [A, B, aliKey(P('dinler', 'yok'))]) expect(a.dinler!.metin).toMatch(num(x));
      for (const x of [E, eveWithAli(), eveWithBora()]) expect(a.araya!.metin).toMatch(num(x));
      expect(a.imza!.metin).toMatch(num(E));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(modPow(10, 7, 23)));
    }
  });
});
