import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { modulerLabTexts } from '../src/i18n/moduler-deney.ts';
import { ALL_PARAMS, gcd, inverse, LESSON_STAGES, modulerDef, orderOf, outcomeOf, residues, simulate, type Params } from '../src/lib/moduler.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '16-asimetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Modüler aritmetik',
  folder: 'moduler-aritmetik',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: modulerDef,
  texts: modulerLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['2, bölümden kalan', 'hepsini dolaştı', 'ortak böleni 3', '1, her a'],
    en: ['2, the remainder', 'visited every residue', 'share the divisor 3', '1, for every'],
  },
});

const P = (modul: Params['modul'], taban: Params['taban']): Params => ({ modul, taban });

describe('Modüler aritmetik değerleri', () => {
  it('elle hesaplanan kalanlar', () => {
    expect(residues(P(11, 2))).toEqual([2, 4, 8, 5, 10, 9, 7, 3, 6, 1]);
    expect(residues(P(11, 3)).slice(0, 5)).toEqual([3, 9, 5, 4, 1]);
    expect(residues(P(15, 2)).slice(0, 4)).toEqual([2, 4, 8, 1]);
    expect(residues(P(15, 3)).slice(0, 4)).toEqual([3, 9, 12, 6]);
    expect(5 ** 13 % 11).toBe(4);
  });

  it('kalan her adımda önceki kalanın tabanla çarpımının kalanıdır; Fermat asal modülde son kuvveti 1 yapar', () => {
    for (const p of ALL_PARAMS) {
      let x = 1;
      for (const s of simulate(p)) {
        expect(s.prev).toBe(x);
        x = (x * p.taban) % p.modul;
        expect(s.r).toBe(x);
      }
    }
    for (const taban of [2, 3] as const) expect(residues(P(11, taban)).at(-1)).toBe(1);
  });

  it('döngü ve ters', () => {
    expect([orderOf(P(11, 2)), orderOf(P(11, 3)), orderOf(P(15, 2)), orderOf(P(15, 3))]).toEqual([10, 5, 4, null]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['uretec', 'alt', 'alt', 'donmez']);
    // Ters yalnız ortak bölen yoksa vardır; kuvvetin 1'e dönmesiyle aynı koşul.
    for (const p of ALL_PARAMS) expect(inverse(p.taban, p.modul) !== null).toBe(gcd(p.taban, p.modul) === 1);
    expect([inverse(2, 11), inverse(3, 11), inverse(2, 15), inverse(3, 15)]).toEqual([6, 4, 8, null]);
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('moduler-aritmetik', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.uretec!.metin).toContain(residues(P(11, 2)).join(', '));
      expect(a.alt!.metin).toContain(residues(P(11, 3)).slice(0, orderOf(P(11, 3))!).join(', '));
      expect(a.alt!.metin).toMatch(num(orderOf(P(11, 3))!));
      expect(a.bilesik!.metin).toContain(residues(P(15, 2)).slice(0, orderOf(P(15, 2))!).join(', '));
      expect(a.bilesik!.metin).toMatch(num(inverse(2, 15)!));
      expect(a.ortak!.metin).toContain(residues(P(15, 3)).slice(0, 4).join(', '));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(5 ** 13 % 11));
    }
  });
});
