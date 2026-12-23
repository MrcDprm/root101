import { describe, expect, it } from 'vitest';
import { bulguLabTexts } from '../src/i18n/bulgu-deney.ts';
import { raporlamaSceneTexts } from '../src/i18n/raporlama-sahne.ts';
import { ALL_PARAMS, bulguDef, frame, LESSON_STAGES, missing, NEEDED, outcomeOf, PARTS, STEPS, type Params } from '../src/lib/bulgu.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '24-raporlama';
const COURSE = 'sizma';
memTopicTests({
  name: 'Bulgu yazımı',
  folder: 'bulgu-yazimi',
  unit: UNIT,
  course: COURSE,
  scene: raporlamaSceneTexts,
  def: bulguDef,
  texts: bulguLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => STEPS,
  answers: {
    tr: ['kime ne yapacağını', 'Düzeltmeyi sınayan', 'karartılır', 'ayrı bir not'],
    en: ['does and to whom', 'checks the fix', 'blacked out', 'separate note'],
  },
});

const P = (yazim: Params['yazim'], okuyan: Params['okuyan']): Params => ({ yazim, okuyan });

describe('Bulgu yazımı değerleri', () => {
  it('eksik parçalar okuyana göre değişir; tam bulgu üçüne de yeter', () => {
    // Sıra: ham, teknik, tam; her biri yönetici, geliştirici, denetleyen.
    expect(ALL_PARAMS.map(missing)).toEqual([['onem', 'etki', 'oneri'], ['adim', 'oneri'], ['adim'], ['etki', 'oneri'], ['oneri'], [], [], [], []]);
    // Altı parçanın her biri en az bir okuyan için gereklidir.
    expect(new Set(Object.values(NEEDED).flat()).size).toBe(PARTS.length);
  });

  it('tablo, metin, sayaç ve olay aynı parçada aynı şeyi söyler', () => {
    for (const p of ALL_PARAMS)
      for (let k = 1; k <= STEPS; k++) {
        const f = frame({ id: 'x', show: 'calisma', p }, k / STEPS);
        const checked = NEEDED[p.okuyan].slice(0, Math.max(0, Math.min(3, k - 1)));
        const gone = missing(p);
        NEEDED[p.okuyan].forEach((x, i) => {
          const seen = checked.includes(x);
          expect(f.mmu.rows[i]![1]).toEqual(seen ? { key: `bulgu.durum.${gone.includes(x) ? 'yok' : 'var'}` } : '-');
          expect(f.memory.rows[i]!.cells[0]!.text).toEqual(seen ? { key: gone.includes(x) ? 'bulgu.bos' : `bulgu.metin.${x}` } : '');
        });
        expect(f.trace.stats[0]).toEqual({ key: 'bulgu.sayac', vars: { n: checked.filter((x) => !gone.includes(x)).length, k: checked.length } });
        if (k === STEPS) expect(f.trace.items.at(-1)!.mark).toBe(outcomeOf(p) === 'tamam' ? 'ok' : 'trap');
      }
  });

  it('adım metinleri ve çözümlü soru hesapla uyumlu', () => {
    const { front } = readLesson('bulgu-yazimi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.ham!.metin).toMatch(num(missing(P('ham', 'gelistirici')).length));
      expect(a.yonetici!.metin).toMatch(num(missing(P('teknik', 'yonetici')).length));
      const { soru, adimlar, cevap } = front[lang].cozumluSoru;
      const some = 9 + 6 - 2;
      for (const n of [24, 9, 6, 2, 15]) expect(soru).toMatch(num(n));
      for (const n of [some, 24 - some, 9 + 6, (9 + 6) * 15]) expect(adimlar.join(' ')).toMatch(num(n));
      for (const n of [24 - some, (9 + 6) * 15]) expect(cevap).toMatch(num(n));
    }
  });
});
