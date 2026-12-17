import { describe, expect, it } from 'vitest';
import { adresLabTexts } from '../src/i18n/adres-deney.ts';
import { ACCESSES, adresDef, ALL_PARAMS, LESSON_STAGES, ownerAt, REGIONS, regionOf, simulate, type Params } from '../src/lib/adres.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Mantıksal ve fiziksel adres',
  folder: 'adres-uzayi',
  def: adresDef,
  texts: adresLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['MMU', 'kendi alanının dışına', 'Yeni sürecin değerleri', 'başka yere taşıyabilir'],
    en: ['the MMU', 'inside its own area', 'values of the new process', 'move the process'],
  },
});

const P = (surec: Params['surec'], sinir: Params['sinir']): Params => ({ surec, sinir });
const row = (p: Params) => simulate(p).map((r) => (r.kind === 'tuzak' ? 'tuzak' : `${r.physical}${r.kind === 'ihlal' ? '!' : ''}`));

describe('Mantıksal ve fiziksel adres değerleri', () => {
  it('elle hesaplanan fiziksel adresler', () => {
    expect(row(P('P1', 'var'))).toEqual(['1520', '1850', 'tuzak']);
    expect(row(P('P2', 'var'))).toEqual(['2120', '2450', 'tuzak']);
    expect(row(P('P1', 'yok'))).toEqual(['1520', '1850', '2250!']);
    expect(row(P('P2', 'yok'))).toEqual(['2120', '2450', '2850!']);
  });

  it('fiziksel adres taban artı mantıksal adrestir; denetim açıkken sınırı aşan her adres tuzağa düşer ve süreç durur', () => {
    for (const p of ALL_PARAMS) {
      const r = regionOf(p.surec);
      const rs = simulate(p);
      rs.forEach((x, i) => {
        expect(x.access).toBe(ACCESSES[i]);
        if (x.kind === 'tuzak') {
          expect(p.sinir).toBe('var');
          expect(x.access.a).toBeGreaterThanOrEqual(r.size);
          expect(i).toBe(rs.length - 1);
        } else {
          // Taşıma uzaklıkları korur: iki erişimin fiziksel farkı mantıksal farkla aynıdır.
          expect(x.physical! - rs[0]!.physical!).toBe(x.access.a - rs[0]!.access.a);
          expect(x.physical).toBeGreaterThanOrEqual(r.start);
          expect(x.kind === 'ok').toBe(ownerAt(x.physical!) === r.owner);
          if (p.sinir === 'var') expect(x.access.a).toBeLessThan(r.size);
        }
      });
    }
    // Bölgeler üst üste binmez ve bellek sırasıyla dizilir.
    REGIONS.slice(1).forEach((x, i) => expect(x.start).toBe(REGIONS[i]!.start + REGIONS[i]!.size));
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('adres-uzayi');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of REGIONS.slice(1)) expect(a.kurulum!.metin).toMatch(num(x.start));
      const p1 = regionOf('P1');
      for (const v of [p1.start, p1.size, ...ACCESSES.map((x) => x.a)]) expect(a.kurulum!.metin).toMatch(num(v));
      const ok = (p: Params) => simulate(p).filter((x) => x.kind === 'ok').map((x) => x.physical!);
      for (const v of ok(P('P1', 'var'))) expect(a.p1!.metin).toMatch(num(v));
      for (const v of [regionOf('P2').start, regionOf('P2').size, ...ok(P('P2', 'var'))]) expect(a.p2!.metin).toMatch(num(v));
      expect(a.yok!.metin).toMatch(num(simulate(P('P1', 'yok')).at(-1)!.physical!));
    }
  });
});
