import { describe, expect, it } from 'vitest';
import { raporlamaSceneTexts } from '../src/i18n/raporlama-sahne.ts';
import { raporLabTexts } from '../src/i18n/rapor-deney.ts';
import { ALL_PARAMS, BUDGET, frame, LESSON_STAGES, outcomeOf, PAGES, raporDef, simulate, TOTAL, totalOf, WANTS, type Params } from '../src/lib/rapor.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '24-raporlama';
const COURSE = 'sizma';
memTopicTests({
  name: 'Rapor yapısı',
  folder: 'rapor-yapisi',
  unit: UNIT,
  course: COURSE,
  scene: raporlamaSceneTexts,
  def: raporDef,
  texts: raporLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['en önemli sonucuyla', 'güvenli sanılmasın', 'yetkili kişilere', 'Yeniden test'],
    en: ['most important result', 'taken as safe', 'authorised people', 'retest'],
  },
});

const P = (okuyan: Params['okuyan'], duzen: Params['duzen']): Params => ({ okuyan, duzen });
const last = (p: Params) => simulate(p).at(-1)!.read;

describe('Rapor yapısı değerleri', () => {
  it('bulgular öndeyken yalnız geliştirici aradığını bulur; özet önde ya da dizin varsa herkes', () => {
    // Sıra: yönetici, denetçi, geliştirici; her biri bulgular önde, özet önde, içindekiler.
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['birakti', 'buldu', 'buldu', 'birakti', 'buldu', 'buldu', 'buldu', 'buldu', 'buldu']);
    expect(ALL_PARAMS.map(last)).toEqual([5, 2, 3, 10, 5, 4, 40, 45, 41]);
    expect(TOTAL).toBe(60);
    expect(totalOf(P('denetci', 'dizin'))).toBe(61);
    // Pay ilk bölümde bitince okuyan sonraki bölümü hiç açmaz; aradığını bulunca da durur.
    const path = (p: Params) => simulate(p).map((x) => x.section ?? x.kind);
    expect(path(P('yonetici', 'bulgu'))).toEqual(['bulgular', 'sonuc']);
    expect(path(P('denetci', 'ozet'))).toEqual(['ozet', 'kapsam', 'sonuc']);
    expect(path(P('denetci', 'dizin'))).toEqual(['dizin', 'kapsam', 'sonuc']);
  });

  it('okunan sayfa payı aşmaz ve bütün kutularda aynıdır', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      s.forEach((x, i) => {
        expect(x.read).toBeLessThanOrEqual(BUDGET[p.okuyan]);
        const f = frame({ id: 'x', show: 'calisma', p }, (i + 1) / s.length);
        expect(f.addr.fields.map((y) => y.value)).toEqual([`${x.read}`, `${BUDGET[p.okuyan]}`]);
        expect(f.memory.rows[2]!.cells[0]!.text).toMatchObject({ vars: { r: x.read, b: BUDGET[p.okuyan] } });
        expect(f.trace.stats[0]).toEqual({ key: 'rapor.sayac', vars: { r: x.read, t: totalOf(p) } });
        // Sayfa satırının toplamı, sayaçtaki toplamla aynıdır.
        expect(f.memory.rows[1]!.cells.reduce((a, c) => a + Number(c.text), 0)).toBe(totalOf(p));
        expect(f.memory.rows[1]!.cells).toHaveLength(f.memory.rows[0]!.cells.length);
      });
      // Aranan bölüm yalnız bulunduğunda yeşildir.
      const cells = frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[0]!.cells;
      expect(cells.filter((c) => c.mark === 'ok').map((c) => c.text)).toEqual(outcomeOf(p) === 'buldu' ? [{ key: `rapor.bolum.${WANTS[p.okuyan]}` }] : []);
    }
  });

  it('adım metinleri ve çözümlü soru hesapla uyumlu', () => {
    const { front } = readLesson('rapor-yapisi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.baslik).toMatch(num(TOTAL));
      expect(a.kurulum!.metin).toMatch(num(BUDGET.yonetici));
      expect(a.bulgu!.metin).toMatch(num(PAGES.ozet));
      expect(a.ozet!.metin).toMatch(num(last(P('yonetici', 'ozet'))));
      for (const n of [last(P('gelistirici', 'bulgu')), last(P('gelistirici', 'ozet'))]) expect(a.gelistirici!.metin).toMatch(num(n));
      expect(a.dizin!.metin).toMatch(num(last(P('denetci', 'dizin'))));
      const { soru, adimlar, cevap } = front[lang].cozumluSoru;
      const all = 2 + 4 + 30 + 12;
      for (const n of [2, 4, 30, 12, 1]) expect(soru).toMatch(num(n));
      for (const n of [all, 2, all - 2]) {
        expect(adimlar.join(' ')).toMatch(num(n));
        expect(cevap).toMatch(num(n));
      }
    }
  });
});
