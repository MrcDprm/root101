import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { dmzLabTexts } from '../src/i18n/dmz-deney.ts';
import { ALL_PARAMS, DB, dmzDef, frame, LESSON_STAGES, outcomeOf, PC, reachedInside, simulate, webOf, type Params } from '../src/lib/dmz.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'DMZ',
  folder: 'dmz',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: dmzDef,
  texts: dmzLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['İnternetten erişilmesi', 'duvar olmadığı', 'başka makinelere', 'gerekeni açmak'],
    en: ['reached from the internet', 'no firewall between', 'other machines', 'only what is needed'],
  },
});

const P = (yapi: Params['yapi'], kural: Params['kural']): Params => ({ yapi, kural });

describe('DMZ değerleri', () => {
  it('düz ağda ve geniş kurallı DMZ’de üç hizmete, dar kurallı DMZ’de yalnız DB 5432 portuna ulaşılır', () => {
    expect(ALL_PARAMS.map((p) => reachedInside(p).length)).toEqual([3, 3, 3, 1]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['hepsi', 'hepsi', 'hepsi', 'yalniz']);
    expect(reachedInside(P('dmz', 'dar')).map((x) => [x.attempt.target, x.attempt.port])).toEqual([['db', 5432]]);
    // Düz ağda iç duvarın kuralı hiçbir şeyi değiştirmez.
    expect(simulate(P('duz', 'dar'))).toEqual(simulate(P('duz', 'genis')));
    expect(webOf(P('duz', 'dar'))).toBe('10.0.0.10');
    expect(webOf(P('dmz', 'dar'))).toBe('172.16.0.10');
  });

  it('ulaşılan iç hizmet kırmızı, kapalı kalan yeşil; kararı veren kural satırı işaretli', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('dmz', 'dar')).trace.items.map((x) => x.mark)).toEqual(['ok', 'trap', 'ok', 'ok', 'trap']);
    expect(end(P('duz', 'genis')).trace.items.map((x) => x.mark)).toEqual(['ok', 'trap', 'trap', 'trap', 'trap']);
    expect(end(P('dmz', 'dar')).mmu.hit).toBe(2);
    expect(end(P('dmz', 'dar')).memory.rows[2]!.cells.map((c) => c.mark)).toEqual([null, 'ok', 'trap']);
    expect(simulate(P('dmz', 'dar'))[2]!.row).toBe(3);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('dmz', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.duz!.metin).toContain(webOf(P('duz', 'genis')));
      expect(a.genis!.metin).toContain(webOf(P('dmz', 'genis')));
      expect(a.dar!.metin).toContain('5432');
      expect(front[lang].cozumluSoru.cevap).toMatch(/4 .*1 /);
    }
    expect([PC, DB]).toEqual(['10.0.0.15', '10.0.0.20']);
  });
});
