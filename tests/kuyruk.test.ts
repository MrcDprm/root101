import { describe, expect, it } from 'vitest';
import { kuyrukLabTexts } from '../src/i18n/kuyruk-deney.ts';
import { schedule } from '../src/lib/planlama.ts';
import { ALL_PARAMS, BATCH, BOOST, jobsOf, kuyrukDef, LESSON_STAGES, QUANTA, simulate, STARTS, summary, type Params } from '../src/lib/kuyruk.ts';
import { num, planTopicTests, readLesson } from './plan-ortak.ts';

planTopicTests({
  name: 'Çok düzeyli kuyruk',
  folder: 'cok-duzeyli-kuyruk',
  def: kuyrukDef,
  texts: kuyrukLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  simulate,
  answers: {
    tr: ['bekleyen iş kalmayınca', 'Dilimini sonuna kadar', 'açlık', 'üst kuyrukta kalır'],
    en: ['no job is waiting in the upper', 'used its whole slice', 'starving', 'stays in the top queue'],
  },
});

const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const P = (yapi: Params['yapi'], gelis: Params['gelis']): Params => ({ yapi, gelis });

describe('Çok düzeyli kuyruğun değerleri', () => {
  it('elle hesaplanan sıralar ve beklemeler', () => {
    const row = (p: Params) => {
      const x = summary(p);
      return [x.order.join(' '), x.batchWait, x.shortWait, x.downAt, x.upAt];
    };
    expect(row(P('sabit', 'seyrek'))).toEqual(['U K1 U K2 K3', 3, 0, null, null]);
    expect(row(P('sabit', 'sik'))).toEqual(['U K1 K2 K3 U', 9, 0, null, null]);
    expect(row(P('geri', 'sik'))).toEqual(['U K1 K2 K3 U', 9, 1, 3, null]);
    expect(row(P('yukseltme', 'sik'))).toEqual(['U K1 U K2 K3', 3, 3, 3, 4]);
    expect(row(P('geri', 'seyrek'))).toEqual(['U K1 U K2 K3', 3, 0.33, 3, null]);
  });

  it('alt kuyruktaki iş, üst kuyrukta iş varken hiç çalışmaz', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      s.cells.forEach((c, t) => {
        if (c.job === null) return;
        const before = s.snaps[t]!;
        const level = before.run === c.job ? before.level[c.job]! : s.snaps[t + 1]!.level[c.job]!;
        // Yükseltme anında herkes üste çıkar; o adımda kural yeni düzeylerle denetlenir.
        if (level > 0) expect(s.snaps[t + 1]!.queues[0]!.length, `${p.yapi} ${p.gelis} ${t}`).toBe(0);
      });
    }
  });

  it('çözümlü soru: 10 ms süren iş 2, 4 ve 4 ms çalışıp en alt kuyrukta biter; 1 ms süren iş hiç inmez', () => {
    const s = schedule([{ name: 'X', arrive: 0, burst: 10 }], { kind: 'mlfq', quanta: [2, 4, 8], boost: 0 });
    expect(s.events.filter((e) => e.kind === 'dusme').map((e) => [e.t, e.value])).toEqual([
      [2, 1],
      [6, 2],
    ]);
    expect(s.snaps.at(-1)!.level[0]).toBe(2);
    expect(schedule([{ name: 'Y', arrive: 0, burst: 1 }], { kind: 'mlfq', quanta: [2, 4, 8], boost: 0 }).events.some((e) => e.kind === 'dusme')).toBe(false);
  });

  it('adım metinlerindeki sıralar ve sayılar benzetimden gelir', () => {
    const { front } = readLesson('cok-duzeyli-kuyruk');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const id of ['sabit', 'aclik', 'yukseltme']) expect(a[id]!.metin, id).toContain(summary(lessonP(id)).order.join(' > '));
      for (const id of ['sabit', 'aclik', 'geri', 'yukseltme']) expect(a[id]!.metin, id).toMatch(num(summary(lessonP(id)).batchWait));
      expect(a.geri!.metin).toMatch(num(summary(lessonP('geri')).downAt!));
      expect(a.yukseltme!.metin).toMatch(num(summary(lessonP('yukseltme')).upAt!));
      expect(a.yukseltme!.metin).toMatch(num(BOOST));
      expect(a.yukseltme!.metin).toMatch(num(summary(lessonP('yukseltme')).shortWait));
      for (const q of QUANTA) expect(a.kurulum!.metin).toMatch(num(q));
      for (const t of STARTS.seyrek) expect(a.kurulum!.metin).toMatch(num(t));
      for (const t of STARTS.sik) expect(a.aclik!.metin).toMatch(num(t));
      expect(a.kurulum!.metin).toMatch(num(jobsOf('sik')[BATCH]!.burst));
    }
  });
});
