import { describe, expect, it } from 'vitest';
import { degistirmeLabTexts } from '../src/i18n/degistirme-deney.ts';
import { ALL_PARAMS, degistirmeDef, faultsOf, LESSON_STAGES, nextUse, REFS, simulate, victimOf, type Params } from '../src/lib/degistirme.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Sayfa değiştirme',
  folder: 'sayfa-degistirme',
  def: degistirmeDef,
  texts: degistirmeLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => REFS.length,
  answers: {
    tr: ['kullanılmayanı', 'Geleceği bilmeyi', 'hatasının da artması', 'yalnız 6 hata'],
    en: ['unused for the longest', 'know the future', 'more page faults', 'only 6 faults'],
  },
});

const P = (algoritma: Params['algoritma'], cerceve: Params['cerceve']): Params => ({ algoritma, cerceve });

describe('Sayfa değiştirme değerleri', () => {
  it('elle hesaplanan hata sayıları; FIFO Belady anomalisi gösterir, LRU ve OPT göstermez', () => {
    expect(faultsOf(P('fifo', '3'))).toBe(9);
    expect(faultsOf(P('fifo', '4'))).toBe(10);
    expect(faultsOf(P('lru', '3'))).toBe(10);
    expect(faultsOf(P('lru', '4'))).toBe(8);
    expect(faultsOf(P('opt', '3'))).toBe(7);
    expect(faultsOf(P('opt', '4'))).toBe(6);
    // 5 geldiğinde çıkan sayfa.
    const at5 = (p: Params) => simulate(p)[6]!.victim;
    expect(at5(P('fifo', '4'))).toBe(1);
    expect(at5(P('lru', '4'))).toBe(3);
    expect(at5(P('opt', '4'))).toBe(4);
    // OPT'de eşitlik: 3 geldiğinde 1 ve 2 bir daha hiç kullanılmaz; ilk çerçevedeki 1 çıkar, sonra 4 gelince 3 çıkar.
    expect(simulate(P('opt', '3'))[9]!.victim).toBe(1);
    expect(simulate(P('opt', '3'))[10]!.victim).toBe(3);
  });

  it('OPT her ayarda en az hatayı verir; bellekte aynı sayfa iki kez bulunmaz; isabette çerçeveler değişmez', () => {
    for (const p of ALL_PARAMS) {
      expect(faultsOf(p)).toBeGreaterThanOrEqual(faultsOf({ ...p, algoritma: 'opt' }));
      for (const x of simulate(p)) {
        const pages = x.after.filter((s) => s !== null).map((s) => s.page);
        expect(new Set(pages).size).toBe(pages.length);
        expect(x.after[x.frame]!.page).toBe(x.page);
        if (!x.fault) expect(x.after.map((s) => s?.page)).toEqual(x.before.map((s) => s?.page));
        if (x.victim !== null) expect(x.before[x.frame]!.page).toBe(x.victim);
      }
    }
  });

  it('çözümlü sorunun kurbanları', () => {
    // 7, 0, 1 sırayla gelmiş; son kullanım sırası 0, 1, 7. Şimdi 2 isteniyor, sonra 0, 3, 0, 4, 1 gelecek.
    const frames = [
      { page: 7, loaded: 0, used: 2 },
      { page: 0, loaded: 1, used: 0 },
      { page: 1, loaded: 2, used: 1 },
    ];
    expect(frames[victimOf(frames, 'fifo', 0)]!.page).toBe(7);
    expect(frames[victimOf(frames, 'lru', 0)]!.page).toBe(0);
    const refs = [2, 0, 3, 0, 4, 1];
    expect(frames[victimOf(frames, 'opt', 0, refs)]!.page).toBe(7);
    // Ters sırada da 7 çıkar; dersin dizisiyle bakılsaydı 0 ile 7 eşit kalır ve ilk çerçevedeki 0 çıkardı.
    const reversed = [...frames].reverse();
    expect(reversed[victimOf(reversed, 'opt', 0, refs)]!.page).toBe(7);
    expect(nextUse(0, 0, refs)).toBe(1);
    expect(nextUse(1, 0, refs)).toBe(5);
    expect(nextUse(99, 0)).toBe(Infinity);
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('sayfa-degistirme');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(REFS.join(', '));
      expect(a.fifo3!.metin).toMatch(num(faultsOf(P('fifo', '3'))));
      expect(a.fifo4!.metin).toMatch(num(faultsOf(P('fifo', '4'))));
      expect(a.lru!.metin).toMatch(num(faultsOf(P('lru', '4'))));
      expect(a.lru!.metin).toMatch(num(simulate(P('lru', '4'))[6]!.victim!));
      expect(a.opt!.metin).toMatch(num(faultsOf(P('opt', '4'))));
      expect(a.opt!.metin).toMatch(num(simulate(P('opt', '4'))[6]!.victim!));
    }
  });
});
