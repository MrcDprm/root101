import { describe, expect, it } from 'vitest';
import { rrLabTexts } from '../src/i18n/rr-deney.ts';
import { average, metrics, schedule } from '../src/lib/planlama.ts';
import { ALL_PARAMS, JOBS, LESSON_STAGES, rrDef, run, simulate, summary, type Params } from '../src/lib/rr.ts';
import { num, planTopicTests, readLesson } from './plan-ortak.ts';

planTopicTests({
  name: 'Round robin',
  folder: 'round-robin',
  def: rrDef,
  texts: rrLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  simulate,
  answers: {
    tr: ['FCFS', 'Bağlam değişimleri', 'Zamanlayıcı kesmesi', 'yüzde 80 kadarı'],
    en: ['FCFS', 'Context switches eat', 'A timer interrupt', 'About 80 percent'],
  },
});

const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const P = (dilim: Params['dilim'], gecis: Params['gecis']): Params => ({ dilim, gecis });

describe('Round robin değerleri', () => {
  it('elle hesaplanan bitiş, geçiş ve ortalamalar', () => {
    const row = (p: Params) => {
      const x = summary(p);
      return [x.end, x.util, x.switches, x.response, x.turnaround];
    };
    expect(row(P(1, 0))).toEqual([14, 100, 13, 1, 9]);
    expect(row(P(2, 0))).toEqual([14, 100, 7, 2, 9.5]);
    expect(row(P(4, 0))).toEqual([14, 100, 4, 4, 9.5]);
    expect(row(P(8, 0))).toEqual([14, 100, 3, 5.5, 9]);
    expect(row(P(1, 1))).toEqual([27, 52, 13, 2.75, 17.75]);
    expect(row(P(4, 1))).toEqual([18, 78, 4, 5.5, 12]);
  });

  it('dilim en uzun işten uzunsa plan FCFS ile aynı; dilim kısaldıkça yanıt iyileşir, geçiş artar', () => {
    for (const gecis of [0, 1] as const) expect(simulate(P(8, gecis)).cells).toEqual(schedule(JOBS, { kind: 'fcfs' }, gecis).cells);
    const xs = [1, 2, 4, 8].map((d) => summary(P(d as Params['dilim'], 0)));
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]!.response).toBeGreaterThanOrEqual(xs[i - 1]!.response);
      expect(xs[i]!.switches).toBeLessThanOrEqual(xs[i - 1]!.switches);
    }
  });

  it('çözümlü sorunun değerleri benzetimle aynı', () => {
    const s = run(
      [
        { name: 'P1', arrive: 0, burst: 5 },
        { name: 'P2', arrive: 0, burst: 3 },
        { name: 'P3', arrive: 0, burst: 1 },
      ],
      2,
      0,
    );
    const m = metrics(s);
    expect(s.finish).toEqual([9, 8, 5]);
    expect(m.map((x) => x.waiting)).toEqual([4, 5, 4]);
    expect(average(m.map((x) => x.response))).toBe(2);
    expect(s.switches).toBe(5);
    // Çözümlü sorunun cevabındaki sayılar bu benzetimden ve aynı işlerin SJF planından gelir.
    const sjf = schedule(s.jobs, { kind: 'sjf' });
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const { front } = readLesson('round-robin');
    for (const lang of ['tr', 'en'] as const) {
      const c = (front[lang] as unknown as { cozumluSoru: { cevap: string } }).cozumluSoru.cevap;
      expect(c, lang).toMatch(num(r2(average(m.map((x) => x.waiting))), lang));
      expect(c, lang).toMatch(num(average(m.map((x) => x.response)), lang));
      expect(c, lang).toMatch(num(s.switches, lang));
      expect(c, lang).toMatch(num(r2(average(metrics(sjf).map((x) => x.waiting))), lang));
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('round-robin');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      const at = (id: string) => summary(lessonP(id));
      expect(a.kurulum!.metin).toMatch(num(lessonP('kurulum').dilim));
      for (const x of [at('dilim').end, at('dilim').switches, at('dilim').response, at('dilim').turnaround]) expect(a.dilim!.metin).toMatch(num(x, lang));
      for (const x of [at('kucuk').response, at('kucuk').switches, at('kucuk').end]) expect(a.kucuk!.metin).toMatch(num(x, lang));
      expect(a.buyuk!.metin).toMatch(num(at('buyuk').response, lang));
      expect(at('buyuk').switches).toBe(JOBS.length - 1);
      for (const x of [at('bedel').switches, at('bedel').end, at('bedel').util]) expect(a.bedel!.metin).toMatch(num(x, lang));
      for (const x of [at('denge').switches, at('denge').end, at('denge').util]) expect(a.denge!.metin).toMatch(num(x, lang));
    }
  });
});
