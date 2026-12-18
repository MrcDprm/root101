import { describe, expect, it } from 'vitest';
import { fsSceneTexts } from '../src/i18n/dosya-sahne.ts';
import { diskLabTexts } from '../src/i18n/disk-deney.ts';
import { ALL_PARAMS, BEST, diskDef, HEAD, LESSON_STAGES, MAX, QUEUE, seekOf, simulate, sstfOrder, totalOf, type Params } from '../src/lib/disk.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '13-dosya-sistemi';
memTopicTests({
  name: 'Disk planlama',
  folder: 'disk-planlama',
  unit: UNIT,
  scene: fsSceneTexts,
  def: diskDef,
  texts: diskLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Arama süresi', 'Uzaktaki istekler', 'Yalnız bir yönde', 'LOOK'],
    en: ['Seek time', 'Far requests', 'one direction only', 'LOOK'],
  },
});

const P = (algoritma: Params['algoritma'], yon: Params['yon']): Params => ({ algoritma, yon });

describe('Disk planlama değerleri', () => {
  it('elle hesaplanan toplamlar', () => {
    expect(totalOf(P('fcfs', 'asagi'))).toBe(640);
    expect(totalOf(P('sstf', 'asagi'))).toBe(236);
    expect(totalOf(P('scan', 'asagi'))).toBe(236);
    expect(totalOf(P('scan', 'yukari'))).toBe(331);
    expect(totalOf(P('cscan', 'asagi'))).toBe(386);
    expect(totalOf(P('cscan', 'yukari'))).toBe(382);
    expect(totalOf(P('look', 'asagi'))).toBe(208);
    expect(totalOf(P('look', 'yukari'))).toBe(299);
    expect(BEST).toBe(208);
    // FCFS ve SSTF yönü kullanmaz.
    for (const a of ['fcfs', 'sstf'] as const) expect(simulate(P(a, 'yukari'))).toEqual(simulate(P(a, 'asagi')));
  });

  it('her ayarda her istek bir kez karşılanır; uç ve dönüş istek sayılmaz; hareket ardışık', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      expect(s.filter((m) => m.kind === 'istek').map((m) => m.to).sort((a, b) => a - b)).toEqual([...QUEUE].sort((a, b) => a - b));
      expect(s[0]!.from).toBe(HEAD);
      s.forEach((m, i) => {
        if (i > 0) expect(m.from).toBe(s[i - 1]!.to);
        expect(m.dist).toBe(Math.abs(m.to - m.from));
        if (m.kind !== 'istek') expect([0, MAX]).toContain(m.to);
      });
    }
    // SCAN uca gider, LOOK gitmez; C-SCAN bir kez öbür uca döner.
    expect(simulate(P('scan', 'asagi')).some((m) => m.kind === 'uc' && m.to === 0)).toBe(true);
    expect(simulate(P('look', 'asagi')).some((m) => m.kind !== 'istek')).toBe(false);
    expect(simulate(P('cscan', 'yukari')).filter((m) => m.kind === 'donus')).toEqual([{ from: MAX, to: 0, kind: 'donus', dist: MAX }]);
  });

  it('SSTF sırası ve çözümlü soru', () => {
    expect(sstfOrder(HEAD, QUEUE)).toEqual([65, 67, 37, 14, 98, 122, 124, 183]);
    expect(seekOf(50, [10, 90, 30])).toBe(180);
    expect(sstfOrder(50, [10, 90, 30])).toEqual([30, 10, 90]);
    expect(seekOf(50, sstfOrder(50, [10, 90, 30]))).toBe(120);
    // Eşitlikte küçük silindir.
    expect(sstfOrder(50, [60, 40])).toEqual([40, 60]);
    const { front } = readLesson('disk-planlama', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      expect(front[lang].cozumluSoru.cevap).toMatch(num(180));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(120));
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('disk-planlama', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(QUEUE.join(', '));
      expect(a.kurulum!.metin).toMatch(num(HEAD));
      for (const st of LESSON_STAGES.slice(1)) expect(a[st.id]!.metin, st.id).toMatch(num(totalOf(st.p)));
      expect(a.cscan!.metin).toMatch(num(simulate(P('cscan', 'yukari')).find((m) => m.kind === 'donus')!.dist));
    }
  });
});
