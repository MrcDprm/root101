import { describe, expect, it } from 'vitest';
import { sayfalamaLabTexts } from '../src/i18n/sayfalama-deney.ts';
import { ACCESSES, ALL_PARAMS, binary, internal, LESSON_STAGES, PROCESS, sayfalamaDef, simulate, TABLES, translate, type Params } from '../src/lib/sayfalama.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Sayfalama',
  folder: 'sayfalama',
  def: sayfalamaDef,
  texts: sayfalamaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => ACCESSES.length,
  answers: {
    tr: ['ofseti', 'Dış parçalanmayı', 'küçülür, iç parçalanma büyür', 'sayfa 1'],
    en: ['offset', 'External', 'shrinks, internal fragmentation grows', 'page 1'],
  },
});

const P = (boyut: Params['boyut']): Params => ({ boyut, gosterim: 'onluk' });
const row = (p: Params) => simulate(p).map((x) => (x.frame === null ? 'tuzak' : `${x.physical}${x.waste ? '!' : ''}`));

describe('Sayfalama değerleri', () => {
  it('elle hesaplanan fiziksel adresler ve iç parçalanma', () => {
    expect(row(P('1024'))).toEqual(['5420', '2124', '7520', 'tuzak']);
    expect(row(P('2048'))).toEqual(['6444', '7244', '352', '1152!']);
    expect(internal(1024)).toBe(572);
    expect(internal(2048)).toBe(1596);
    // Çözümlü soru: sayfa 512, sayfa 1 çerçeve 3'te.
    expect(translate(700, 512, [6, 3]).physical).toBe(1724);
  });

  it('çeviri yalnız sayfa bitlerini değiştirir: fiziksel adresin alt bitleri ofsetin kendisidir', () => {
    for (const p of ALL_PARAMS) {
      const size = Number(p.boyut);
      for (const x of simulate(p)) {
        expect(x.page * size + x.offset).toBe(x.a);
        if (x.frame === null) expect(x.page).toBeGreaterThanOrEqual(TABLES[p.boyut].length);
        else {
          expect(x.physical! % size).toBe(x.offset);
          expect(Math.floor(x.physical! / size)).toBe(x.frame);
          expect(x.waste).toBe(x.a >= PROCESS);
        }
      }
      // Tablodaki çerçeveler birbirinden farklıdır ve süreç tabloya tam sığar.
      expect(new Set(TABLES[p.boyut]).size).toBe(TABLES[p.boyut].length);
      expect(TABLES[p.boyut].length).toBe(Math.ceil(PROCESS / size));
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('sayfalama');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const v of [PROCESS, 1024, ...TABLES['1024'], ...ACCESSES]) expect(a.kurulum!.metin).toMatch(num(v));
      for (const x of simulate(P('1024'))) if (x.physical !== null) expect(a.s1024!.metin).toMatch(num(x.physical));
      expect(a.s1024!.metin).toMatch(num(internal(1024)));
      for (const x of simulate(P('2048'))) expect(a.s2048!.metin).toMatch(num(x.physical!));
      expect(a.s2048!.metin).toMatch(num(internal(2048)));
      const x = simulate(P('1024'))[0]!;
      for (const s of [binary(x.a, 12), binary(x.offset, 10), binary(x.frame!, 3), binary(x.physical!, 13)]) expect(a.ikili!.metin).toContain(s);
    }
  });
});
