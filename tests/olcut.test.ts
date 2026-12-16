import { describe, expect, it } from 'vitest';
import { olcutLabTexts } from '../src/i18n/olcut-deney.ts';
import { ALL_PARAMS, LESSON_STAGES, olcutDef, QUANTUM, simulate, summary, type Params } from '../src/lib/olcut.ts';
import { num, planTopicTests, readLesson } from './plan-ortak.ts';

planTopicTests({
  name: 'Planlama ölçütleri',
  folder: 'planlama-olcutleri',
  def: olcutDef,
  texts: olcutLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  simulate,
  answers: {
    tr: ['Yanıt süresi', 'çalışma süresi çıkarılarak', 'yanıt süresini', 'kullanımı düşer'],
    en: ['Response time', 'minus burst', 'response time', 'utilization falls'],
  },
});

const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const P = (yontem: Params['yontem'], gecis: Params['gecis']): Params => ({ yontem, gecis });

describe('Planlama ölçütlerinin değerleri', () => {
  it('elle hesaplanan planlar ve ortalamalar', () => {
    const row = (p: Params) => {
      const x = summary(p);
      return [x.end, x.util, x.turnaround, x.waiting, x.response, x.switches];
    };
    expect(row(P('fcfs', 0))).toEqual([13, 100, 8.75, 5.5, 5.5, 3]);
    expect(row(P('sjf', 0))).toEqual([13, 100, 8, 4.75, 4.75, 3]);
    expect(row(P('rr', 0))).toEqual([13, 100, 7.75, 4.5, 1.75, 6]);
    expect(row(P('fcfs', 1))).toEqual([16, 81, 10.25, 7, 7, 3]);
    expect(row(P('rr', 1))).toEqual([19, 68, 12, 8.75, 3.5, 6]);
    expect(summary(P('fcfs', 0)).throughput).toBe(0.31);
    expect(QUANTUM).toBe(2);
  });

  it('round robin en iyi yanıtı verir ama bedelli geçişte en geç biten odur', () => {
    const r = (p: Params) => summary(p).response;
    expect(r(P('rr', 0))).toBeLessThan(Math.min(r(P('fcfs', 0)), r(P('sjf', 0))));
    expect(summary(P('rr', 1)).end).toBeGreaterThan(Math.max(summary(P('fcfs', 1)).end, summary(P('sjf', 1)).end));
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('planlama-olcutleri');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      const fcfs = summary(lessonP('fcfs'));
      expect(a.fcfs!.metin).toMatch(num(fcfs.end));
      expect(a.fcfs!.metin).toMatch(num(fcfs.util));
      expect(a.fcfs!.metin).toMatch(num(fcfs.throughput, lang));
      expect(a.fcfs!.metin).toMatch(num(fcfs.waiting, lang));
      expect(a.fcfs!.metin).toMatch(num(fcfs.turnaround, lang));
      const sjf = summary(lessonP('sjf'));
      expect(a.sjf!.metin).toMatch(num(sjf.waiting, lang));
      expect(a.sjf!.metin).toMatch(num(sjf.turnaround, lang));
      const rr = summary(lessonP('rr'));
      for (const x of [rr.response, rr.waiting, rr.turnaround]) expect(a.rr!.metin).toMatch(num(x, lang));
      expect(a.rr!.metin).toMatch(num(QUANTUM));
      const g = summary(lessonP('gecis'));
      for (const x of [g.switches, g.lost, g.end, g.util, g.turnaround]) expect(a.gecis!.metin).toMatch(num(x, lang));
      expect(lessonP('gecis').gecis).toBe(1);
    }
  });
});
