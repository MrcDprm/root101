import { describe, expect, it } from 'vitest';
import { segmentLabTexts } from '../src/i18n/segment-deney.ts';
import { ACCESSES, ALL_PARAMS, LESSON_STAGES, MEMORY, PROCS, regions, segmentDef, SEGMENTS, simulate, TABLES, translate, type Params } from '../src/lib/segment.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Segmentasyon',
  folder: 'segmentasyon',
  def: segmentDef,
  texts: segmentLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Kesim numarası', 'farklı boyda', 'aynı tabana', 'aynı fiziksel yerdeydi'],
    en: ['segment number', 'differ in size', 'same base', 'one physical place'],
  },
});

const P = (surec: Params['surec'], koruma: Params['koruma']): Params => ({ surec, koruma });
const row = (p: Params) => simulate(p).map((x) => (x.physical === null ? x.kind : `${x.physical}${x.kind === 'paylasim' ? '!' : ''}`));

describe('Segmentasyon değerleri', () => {
  it('elle hesaplanan erişimler', () => {
    expect(row(P('P1', 'var'))).toEqual(['1700', '6500', 'izin']);
    expect(row(P('P1', 'yok'))).toEqual(['1700', '6500', '1500!', 'sinir']);
    expect(row(P('P2', 'var'))).toEqual(['1700', '4900', 'izin']);
    expect(row(P('P2', 'yok'))).toEqual(['1700', '4900', '1500!', '3650']);
  });

  it('kesimler üst üste binmez, bellekte kalır; kod iki süreçte aynı yerde; MMU sınırı izinden önce denetler', () => {
    const r = regions();
    r.slice(1).forEach((x, i) => expect(x.start).toBe(r[i]!.start + r[i]!.size));
    expect(r.at(-1)!.start + r.at(-1)!.size).toBe(MEMORY);
    expect(TABLES.P1.kod).toEqual(TABLES.P2.kod);
    for (const p of ALL_PARAMS)
      simulate(p).forEach((x, i) => {
        expect(x.access).toBe(ACCESSES[i]);
        const e = TABLES[p.surec][x.access.seg];
        if (x.physical !== null) expect(x.physical).toBe(e.base + x.access.d);
        expect(x.kind === 'sinir').toBe(x.access.d >= e.limit);
        if (x.kind === 'izin' || x.kind === 'paylasim') expect(x.kind === 'izin').toBe(p.koruma === 'var');
      });
    for (const proc of PROCS) expect(Object.keys(TABLES[proc])).toEqual([...SEGMENTS]);
    // Hem sınırı aşan hem izinsiz yazma: tuzağın nedeni sınırdır.
    expect(translate(P('P1', 'var'), { op: 'yaz', seg: 'kod', d: 1200 }).kind).toBe('sinir');
    expect(translate(P('P1', 'var'), { op: 'yaz', seg: 'kod', d: 999 }).kind).toBe('izin');
    expect(translate(P('P1', 'yok'), { op: 'yaz', seg: 'kod', d: 999 })).toMatchObject({ kind: 'paylasim', physical: 2399 });
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('segmentasyon');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const s of SEGMENTS) for (const v of [TABLES.P1[s].base, TABLES.P1[s].limit]) expect(a.kurulum!.metin).toMatch(num(v));
      for (const x of ACCESSES) expect(a.kurulum!.metin).toMatch(num(x.d));
      for (const x of simulate(P('P1', 'var'))) if (x.physical !== null) expect(a.p1!.metin).toMatch(num(x.physical));
      for (const x of simulate(P('P2', 'var'))) if (x.physical !== null) expect(a.p2!.metin).toMatch(num(x.physical));
      expect(a.p2!.metin).toMatch(num(TABLES.P2.veri.base));
      expect(a.yok!.metin).toMatch(num(simulate(P('P1', 'yok'))[2]!.physical!));
      expect(a.yok!.metin).toMatch(num(TABLES.P1.yigin.limit));
    }
  });
});
