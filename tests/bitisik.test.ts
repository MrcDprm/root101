import { describe, expect, it } from 'vitest';
import { bitisikLabTexts } from '../src/i18n/bitisik-deney.ts';
import { ALL_PARAMS, bitisikDef, choose, holesOf, INITIAL, LESSON_STAGES, MEMORY, REQUESTS, simulate, summary, type Params } from '../src/lib/bitisik.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Bitişik bellek',
  folder: 'bitisik-bellek',
  def: bitisikDef,
  texts: bitisikLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => REQUESTS.length,
  answers: {
    tr: ['tek bir boşluğun yetmemesi', 'en küçüğünü', 'zaman alır', 'en büyük boşluktan büyüktü'],
    en: ['no single hole', 'smallest of the holes', 'takes time', 'larger than the largest hole'],
  },
});

const P = (yontem: Params['yontem'], sikistirma: Params['sikistirma']): Params => ({ yontem, sikistirma });

describe('Bitişik bellek değerleri', () => {
  it('elle hesaplanan yerleşimler', () => {
    expect(holesOf(INITIAL)).toEqual([
      { start: 200, size: 150 },
      { start: 400, size: 50 },
      { start: 500, size: 100 },
    ]);
    const s = (p: Params) => summary(p);
    expect(s(P('ilk', 'yok'))).toMatchObject({ placed: ['D 200', 'E 290', 'G 400'], failed: ['F'], free: 130, largest: 100, freeAtFail: [170] });
    expect(s(P('en-iyi', 'yok'))).toMatchObject({ placed: ['D 500', 'E 400', 'F 200'], failed: ['G'], free: 50, largest: 30, freeAtFail: [50] });
    expect(s(P('en-kotu', 'yok'))).toMatchObject({ placed: ['D 200', 'E 500', 'G 290'], failed: ['F'], free: 130, largest: 60, freeAtFail: [170] });
    expect(s(P('ilk', 'var'))).toMatchObject({ placed: ['D 200', 'E 290', 'F 430', 'G 550'], failed: [], free: 10, moved: 100 });
    expect(s(P('en-iyi', 'var'))).toMatchObject({ failed: [], free: 10, moved: 230 });
    expect(s(P('en-kotu', 'var'))).toMatchObject({ failed: [], free: 10, moved: 140 });
  });

  it('yöntemler tanımlarına uyar; eşit boşluklardan adresi küçük olan seçilir', () => {
    const holes = [
      { start: 0, size: 60 },
      { start: 100, size: 200 },
      { start: 400, size: 120 },
      { start: 600, size: 200 },
    ];
    expect(choose(holes, 110, 'ilk')).toBe(1);
    expect(choose(holes, 110, 'en-iyi')).toBe(2);
    expect(choose(holes, 110, 'en-kotu')).toBe(1);
    expect(choose(holes, 300, 'ilk')).toBeNull();
  });

  it('bloklar hiçbir ayarda üst üste binmez, bellek dışına taşmaz; boş alan ile dolu alan belleği tamamlar', () => {
    for (const p of ALL_PARAMS)
      for (const step of simulate(p)) {
        const sorted = [...step.blocks].sort((a, b) => a.start - b.start);
        sorted.forEach((b, i) => {
          expect(b.start + b.size).toBeLessThanOrEqual(MEMORY);
          if (i > 0) expect(b.start).toBeGreaterThanOrEqual(sorted[i - 1]!.start + sorted[i - 1]!.size);
        });
        const used = step.blocks.reduce((a, b) => a + b.size, 0);
        expect(used + holesOf(step.blocks).reduce((a, h) => a + h.size, 0)).toBe(MEMORY);
        // Sığmayan istekte toplam boş alan yetiyorsa bu dış parçalanmadır; sıkıştırma açıkken böyle bir istek kalmaz.
        if (step.start === null) expect(p.sikistirma).toBe('yok');
      }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('bitisik-bellek');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const h of holesOf(INITIAL)) expect(a.kurulum!.metin).toMatch(num(h.size));
      for (const r of REQUESTS) expect(a.kurulum!.metin).toMatch(num(r.size));
      const check = (id: string, p: Params) => {
        const x = summary(p);
        for (const v of [...x.freeAtFail]) expect(a[id]!.metin, id).toMatch(num(v));
        return x;
      };
      // İsteğin yerleştiği adres, benzetimden.
      const at = (p: Params, name: string) => simulate(p).find((x) => x.req.name === name)!.start!;
      check('ilk', P('ilk', 'yok'));
      expect(a.ilk!.metin).toMatch(num(at(P('ilk', 'yok'), 'E')));
      expect(a.eniyi!.metin).toMatch(num(summary(P('en-iyi', 'yok')).largest));
      check('enkotu', P('en-kotu', 'yok'));
      const c = summary(P('ilk', 'var'));
      for (const v of [c.moved, c.free, at(P('ilk', 'var'), 'F'), at(P('ilk', 'var'), 'G')]) expect(a.sikistirma!.metin).toMatch(num(v));
    }
  });
});
