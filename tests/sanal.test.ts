import { describe, expect, it } from 'vitest';
import { sanalLabTexts } from '../src/i18n/sanal-deney.ts';
import { ALL_PARAMS, FAULT_US, FRAMES, LESSON_STAGES, MEM_NS, OS_FRAMES, PAGES, sanalDef, SEQUENCES, simulate, stats, type Params } from '../src/lib/sanal.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Sanal bellek',
  folder: 'sanal-bellek',
  def: sanalDef,
  texts: sanalLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => SEQUENCES[p.dizi].length,
  answers: {
    tr: ['Geçerli biti sıfır', 'komut yeniden çalışır', 'binlerce erişim', '2 farklı sayfa'],
    en: ['valid bit zero', 'instruction reruns', 'thousands of accesses', '2 different pages'],
  },
});

const P = (dizi: Params['dizi'], disk: Params['disk']): Params => ({ dizi, disk });

describe('Sanal bellek değerleri', () => {
  it('elle hesaplanan hata sayıları ve ortalamalar', () => {
    expect(stats(P('yerel', 'hdd'))).toEqual({ faults: 2, n: 12, avg: 1333.5 });
    expect(stats(P('yerel', 'ssd'))).toEqual({ faults: 2, n: 12, avg: 16.83 });
    expect(stats(P('genis', 'hdd'))).toEqual({ faults: 6, n: 12, avg: 4000.1 });
    expect(stats(P('genis', 'ssd'))).toEqual({ faults: 6, n: 12, avg: 50.1 });
  });

  it('her farklı sayfa yalnız ilk kullanıldığında hata verir; sayfalar boş çerçevelere sırayla gelir', () => {
    for (const p of ALL_PARAMS) {
      const seen = new Set<number>();
      for (const x of simulate(p)) {
        expect(x.fault).toBe(!seen.has(x.page));
        if (x.fault) expect(x.frame).toBe(OS_FRAMES + seen.size);
        seen.add(x.page);
        expect(x.table[x.page]).toBe(x.frame);
        expect(x.frame).toBeLessThan(FRAMES);
        expect(x.us).toBe(x.fault ? FAULT_US[p.disk] : MEM_NS / 1000);
      }
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('sanal-bellek');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const v of [MEM_NS, FAULT_US.hdd / 1000, SEQUENCES.yerel.length]) expect(a.kurulum!.metin).toMatch(num(v));
      // Sayfa ve boş çerçeve sayısı ikisi de 6; hangisinin hangisi olduğu yanındaki sözcükten anlaşılır.
      const pages = lang === 'tr' ? `${PAGES} sayfası` : `${PAGES} pages`;
      const free = lang === 'tr' ? `${FRAMES - OS_FRAMES} boş çerçeve` : `${FRAMES - OS_FRAMES} free frames`;
      expect(a.kurulum!.metin).toContain(pages);
      expect(a.kurulum!.metin).toContain(free);
      expect(a.yerel!.metin).toMatch(num(stats(P('yerel', 'hdd')).avg, lang));
      expect(a.genis!.metin).toMatch(num(stats(P('genis', 'hdd')).avg, lang));
      expect(a.genis!.metin).toMatch(num(stats(P('genis', 'hdd')).faults));
      expect(a.ssd!.metin).toMatch(num(stats(P('genis', 'ssd')).avg, lang));
      expect(a.ssd!.metin).toMatch(num(FAULT_US.ssd / 1000, lang));
    }
  });
});
