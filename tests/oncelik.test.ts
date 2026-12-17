import { describe, expect, it } from 'vitest';
import { oncelikLabTexts } from '../src/i18n/oncelik-deney.ts';
import { average, metrics, schedule } from '../src/lib/planlama.ts';
import { AGING_STEP, ALL_PARAMS, JOBS, LESSON_STAGES, LOW, oncelikDef, simulate, summary, type Params } from '../src/lib/oncelik.ts';
import { num, planTopicTests, readLesson } from './plan-ortak.ts';

planTopicTests({
  name: 'Öncelikli planlama',
  folder: 'oncelikli-planlama',
  def: oncelikDef,
  texts: oncelikLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  simulate,
  answers: {
    tr: ['hiç çalışamadan', 'önceliğini zamanla artırmak', 'tahmin edilen sonraki çalışma', 'Önceliği çalışan işten yüksekse'],
    en: ['without ever running', 'priority over time', 'predicted next burst', 'higher than the running'],
  },
});

const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const P = (kesme: Params['kesme'], yaslanma: Params['yaslanma']): Params => ({ kesme, yaslanma });

describe('Öncelikli planlamanın değerleri', () => {
  it('elle hesaplanan sıralar ve beklemeler', () => {
    const row = (p: Params) => {
      const x = summary(p);
      return [x.order.join(''), x.waits.join(','), x.waiting, x.preemptions, x.topAt];
    };
    expect(row(P('kesmez', 0))).toEqual(['ACDB', '0,9,2,2', 3.25, 0, null]);
    expect(row(P('kesmez', 2))).toEqual(['ACBD', '0,6,2,4', 3, 0, 6]);
    expect(row(P('kesen', 0))).toEqual(['ACDAB', '6,9,0,0', 3.75, 1, null]);
    expect(row(P('kesen', 2))).toEqual(['ACABD', '3,6,0,4', 3.25, 1, 6]);
  });

  it('kesen sürümde çalışan iş hiçbir zaman kuyruktakinden düşük öncelikli değildir; yaşlanma düşük öncelikli işin beklemesini kısaltır', () => {
    for (const yaslanma of [0, AGING_STEP] as const) {
      const s = simulate(P('kesen', yaslanma));
      s.cells.forEach((c, t) => {
        const snap = s.snaps[t]!;
        if (c.job === null) return;
        const waiting = s.snaps[t + 1]!.queues[0]!;
        for (const j of waiting) expect(snap.prio[c.job]! <= snap.prio[j]!, `${t}`).toBe(true);
      });
    }
    expect(summary(P('kesen', AGING_STEP)).waits[LOW]).toBeLessThan(summary(P('kesen', 0)).waits[LOW]!);
    expect(JOBS[LOW]!.name).toBe('B');
  });

  it('çözümlü sorunun değerleri benzetimle aynı', () => {
    const jobs = [
      { name: 'P1', arrive: 0, burst: 4, prio: 2 },
      { name: 'P2', arrive: 0, burst: 2, prio: 1 },
      { name: 'P3', arrive: 0, burst: 3, prio: 3 },
      { name: 'P4', arrive: 0, burst: 1, prio: 2 },
    ];
    const m = metrics(schedule(jobs, { kind: 'prio', preempt: false, aging: 0 }));
    expect(m.map((x) => x.waiting)).toEqual([2, 0, 7, 6]);
    expect(average(m.map((x) => x.waiting))).toBe(3.75);
  });

  it('adım metinlerindeki sıralar ve sayılar benzetimden gelir', () => {
    const { front } = readLesson('oncelikli-planlama');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const id of ['kesmez', 'kesen', 'yaslanma', 'kesmez-yaslanma']) {
        const x = summary(lessonP(id));
        expect(a[id]!.metin, id).toContain(x.order.join(' > '));
        expect(a[id]!.metin, id).toMatch(num(x.waits[LOW]!));
      }
      expect(a.kesen!.metin).toMatch(num(summary(lessonP('kesen')).waits[0]!));
      expect(a.yaslanma!.metin).toMatch(num(summary(lessonP('yaslanma')).topAt!));
      expect(a.yaslanma!.metin).toMatch(num(AGING_STEP));
      expect(a['kesmez-yaslanma']!.metin).toMatch(num(summary(lessonP('kesmez-yaslanma')).waiting, lang));
      for (const j of JOBS) expect(a.kurulum!.metin).toContain(`${j.name} ${j.prio}`);
    }
  });
});
