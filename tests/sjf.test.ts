import { describe, expect, it } from 'vitest';
import { sjfLabTexts } from '../src/i18n/sjf-deney.ts';
import { metrics } from '../src/lib/planlama.ts';
import { ALL_PARAMS, LESSON_STAGES, simulate, sjfDef, summary, type Params } from '../src/lib/sjf.ts';
import { num, planTopicTests, readLesson } from './plan-ortak.ts';

planTopicTests({
  name: 'FCFS ve SJF',
  folder: 'fcfs-sjf',
  def: sjfDef,
  texts: sjfLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  simulate,
  answers: {
    tr: ['kısa işlerin birikmesi', 'Ortalama bekleme', 'önceden bilinmez', 'çalışanı keser'],
    en: ['Short jobs piling up', 'Average waiting', 'not known in advance', 'shorter remaining time arrives'],
  },
});

const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const P = (yontem: Params['yontem'], gelis: Params['gelis']): Params => ({ yontem, gelis });

describe('FCFS ve SJF değerleri', () => {
  it('elle hesaplanan sıralar ve ortalamalar', () => {
    const row = (p: Params) => {
      const x = summary(p);
      return [x.order.join(''), x.waiting, x.turnaround, x.preemptions];
    };
    expect(row(P('fcfs', 'ayni'))).toEqual(['ABCD', 8.25, 12, 0]);
    expect(row(P('sjf', 'ayni'))).toEqual(['CDBA', 2.75, 6.5, 0]);
    expect(row(P('srtf', 'ayni'))).toEqual(['CDBA', 2.75, 6.5, 0]);
    expect(row(P('fcfs', 'farkli'))).toEqual(['ABCD', 6.75, 10.5, 0]);
    expect(row(P('sjf', 'farkli'))).toEqual(['ACDB', 5.5, 9.25, 0]);
    expect(row(P('srtf', 'farkli'))).toEqual(['ABCDBA', 2.5, 6.25, 2]);
  });

  it('aynı anda gelen işlerde SJF bütün sıralamalar içinde en küçük ortalama beklemeyi verir', () => {
    const bursts = simulate(P('fcfs', 'ayni')).jobs.map((j) => j.burst);
    const perms = (xs: number[]): number[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms(xs.filter((_, k) => k !== i)).map((r) => [x, ...r])));
    const waitOf = (order: number[]) => order.reduce((a, _, i) => a + order.slice(0, i).reduce((s, b) => s + b, 0), 0) / order.length;
    const best = Math.min(...perms(bursts).map(waitOf));
    expect(summary(P('sjf', 'ayni')).waiting).toBe(best);
    // SRTF'de her iş geldiği anda işlemciye çıkar.
    expect(metrics(simulate(P('srtf', 'farkli'))).map((m) => m.response)).toEqual([0, 0, 0, 0]);
  });

  it('adım metinlerindeki sıralar ve sayılar benzetimden gelir', () => {
    const { front } = readLesson('fcfs-sjf');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const id of ['konvoy', 'sjf', 'gec', 'srtf']) {
        const x = summary(lessonP(id));
        expect(a[id]!.metin, id).toContain(x.order.join(' > '));
        expect(a[id]!.metin, id).toMatch(num(x.waiting, lang));
      }
      expect(a.konvoy!.metin).toMatch(num(summary(lessonP('konvoy')).turnaround, lang));
      expect(a.konvoy!.metin).toMatch(num(metrics(simulate(lessonP('konvoy')))[2]!.waiting));
      expect(a.sjf!.metin).toMatch(num(summary(lessonP('sjf')).turnaround, lang));
      expect(a.sjf!.metin).toMatch(num(simulate(lessonP('sjf')).end));
    }
  });
});
