import { describe, expect, it } from 'vitest';
import { tlbLabTexts } from '../src/i18n/tlb-deney.ts';
import { ALL_PARAMS, LESSON_STAGES, MEM_NS, PAGE_TABLE, SEQUENCES, simulate, stats, tlbDef, type Params } from '../src/lib/tlb.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'TLB',
  folder: 'tlb',
  def: tlbDef,
  texts: tlbLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => SEQUENCES[p.desen].length,
  answers: {
    tr: ["çift TLB'ye yazılır", 'aynı sayfaları', 'ASID', 'altı sayfa'],
    en: ['pair is cached', 'same few pages', 'ASID', 'six pages'],
  },
});

const P = (desen: Params['desen'], tlb: Params['tlb']): Params => ({ desen, tlb });
const hits = (p: Params) => simulate(p).map((x) => (x.hit ? 'H' : 'm')).join('');

describe('TLB değerleri', () => {
  it('elle hesaplanan isabetler ve ortalama süreler', () => {
    expect(hits(P('yerel', '2'))).toBe('mmHHmHHmHmmm');
    expect(hits(P('yerel', '4'))).toBe('mmHHmHHHHHHH');
    expect(hits(P('daginik', '2'))).toBe('mmmmmmmmmmmm');
    expect(hits(P('daginik', '4'))).toBe('mmmmHmmmmmmm');
    expect(stats(P('yerel', '2')).avg).toBe(158.33);
    expect(stats(P('yerel', '4')).avg).toBe(125);
    expect(stats(P('daginik', '4')).avg).toBe(191.67);
  });

  it('TLB kayıtları tablodaki çerçeveyle aynı; aynı sayfa iki kez yer almaz; ıskada en eski kayıt çıkar', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      s.forEach((x, t) => {
        expect(x.frame).toBe(PAGE_TABLE[x.page]);
        expect(x.ns).toBe(x.hit ? MEM_NS : 2 * MEM_NS);
        const live = x.tlb.filter((e) => e !== null);
        expect(new Set(live.map((e) => e.page)).size).toBe(live.length);
        for (const e of live) expect(e.frame).toBe(PAGE_TABLE[e.page]);
        expect(x.tlb[x.slot]!.page).toBe(x.page);
        if (x.evicted !== null) {
          const before = s[t - 1]!.tlb.filter((e) => e !== null);
          expect(Math.min(...before.map((e) => e.used))).toBe(before.find((e) => e.page === x.evicted)!.used);
        }
      });
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('tlb');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const v of [PAGE_TABLE.length, 2, MEM_NS, 2 * MEM_NS]) expect(a.kurulum!.metin).toMatch(num(v));
      const check = (id: string, p: Params) => {
        const x = stats(p);
        for (const v of [x.hits, x.n, x.avg]) expect(a[id]!.metin, id).toMatch(num(v, lang));
      };
      check('yerel2', P('yerel', '2'));
      check('yerel4', P('yerel', '4'));
      check('daginik4', P('daginik', '4'));
      expect(a.yerel2!.metin).toMatch(num(42));
      expect(a.yerel4!.metin).toMatch(num(75));
      // Dört kayıtta yalnız her sayfanın ilk erişimi ıskalar; metin de bunu söyler.
      const seen = new Set<number>();
      const firsts = SEQUENCES.yerel.map((x) => !seen.has(x) && !!seen.add(x));
      expect(simulate(P('yerel', '4')).map((x) => !x.hit)).toEqual(firsts);
      expect(a.yerel4!.metin).toContain(lang === 'tr' ? 'her sayfanın ilk erişimi ıska' : 'first access to each page misses');
    }
  });
});
