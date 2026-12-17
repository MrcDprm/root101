import { describe, expect, it } from 'vitest';
import { cfsLabTexts } from '../src/i18n/cfs-deney.ts';
import { ALL_PARAMS, BASE_WEIGHT, cfsDef, LATENCY, LESSON_STAGES, NEWCOMER, simulate, sliceOf, summary, tasksOf, WEIGHT, WINDOW, type Params } from '../src/lib/cfs.ts';
import { num, planTopicTests, readLesson } from './plan-ortak.ts';

planTopicTests({
  name: 'Linux CFS',
  folder: 'linux-cfs',
  def: cfsDef,
  texts: cfsLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  simulate,
  answers: {
    tr: ["vruntime'ı en küçük", 'daha az pay', 'kırmızı-siyah ağaç', 'Sıfırdan başlasaydı'],
    en: ['smallest vruntime', 'smaller share', 'red-black tree', 'Starting from zero'],
  },
});

const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const P = (nice: Params['nice'], yeni: Params['yeni']): Params => ({ nice, yeni });

describe('Linux CFS değerleri', () => {
  it('elle hesaplanan sıralar, çalışma süreleri ve paylar', () => {
    const row = (p: Params) => {
      const s = simulate(p);
      const x = summary(p);
      return [s.cells.map((c) => 'ABC'[c.job!]).join(''), x.ran.join(','), x.share.join(','), x.streak];
    };
    expect(row(P(0, 'min'))).toEqual(['AAABBBAAABBBAABBCCAABBCC', '10,10,4', '42,42,33', 0]);
    expect(row(P(0, 'sifir'))).toEqual(['AAABBBAAABBBCCCCCCAABBCC', '8,8,8', '33,33,67', 6]);
    expect(row(P(5, 'min'))[1]).toBe('13,4,7');
    expect(row(P(-5, 'min'))[1]).toBe('5,16,3');
    expect(summary(P(0, 'min')).vr).toEqual([10, 10, 10]);
  });

  it('vruntime ağırlıkla ters orantılı artar; seçilen iş o anda en küçük vruntime değerine sahiptir', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      s.cells.forEach((c, t) => {
        const before = s.snaps[t]!;
        const after = s.snaps[t + 1]!;
        const j = c.job!;
        expect(after.vr[j]).toBeCloseTo(before.vr[j]! + BASE_WEIGHT / WEIGHT[s.tasks[j]!.nice]!, 1);
        const picked = s.events.find((e) => e.t === t && e.kind === 'sec');
        if (picked) for (const k of after.queue) expect(after.vr[j]! - BASE_WEIGHT / WEIGHT[s.tasks[j]!.nice]!).toBeLessThanOrEqual(after.vr[k]! + 0.01);
      });
    }
    // Dilim hedef gecikmenin ağırlık oranındaki payıdır: 6 · 1024 / 2048 = 3, 6 · 3121 / 4145 ≈ 4,52 → 5,
    // 6 · 335 / 1359 ≈ 1,48 → 1; çok küçük bir pay 1 ms'nin altına inmez.
    expect(sliceOf(1024, 2048)).toBe(LATENCY / 2);
    expect(sliceOf(3121, 4145)).toBe(5);
    expect(sliceOf(335, 1359)).toBe(1);
    expect(sliceOf(15, 3000)).toBe(1);
    // nice 5'te B'nin aldığı her dilim 1 ms'dir, nice -5'te 5 ms.
    const slices = (p: Params) => {
      const s = simulate(p);
      return [...new Set(s.events.filter((e) => e.kind === 'sec' && e.job === 1).map((e) => e.value))];
    };
    expect(slices(P(5, 'min'))).toEqual([1]);
    expect(slices(P(-5, 'min'))).toContain(5);
  });

  it('nice değeri küçüldükçe ikinci işin payı büyür; sıfırdan başlayan yeni iş ötekileri bekletir', () => {
    const b = (nice: Params['nice']) => summary(P(nice, 'min')).share[1]!;
    expect(b(5)).toBeLessThan(b(0));
    expect(b(0)).toBeLessThan(b(-5));
    for (const nice of [0, 5] as const) expect(summary(P(nice, 'sifir')).streak).toBeGreaterThan(summary(P(nice, 'min')).streak);
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('linux-cfs');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      const at = (id: string) => summary(lessonP(id));
      const tasks = tasksOf(lessonP('kurulum'));
      expect(a.kurulum!.metin).toMatch(num(tasks[NEWCOMER]!.arrive));
      expect(a.kurulum!.metin).toMatch(num(LATENCY));
      expect(a.esit!.metin).toMatch(num(WINDOW));
      expect(a.esit!.metin).toMatch(num(at('esit').vr[0]!));
      expect(a.esit!.metin).toMatch(num(simulate(lessonP('esit')).events.find((e) => e.kind === 'gelis' && e.job === NEWCOMER)!.value!));
      for (const id of ['nice', 'eksi']) {
        const p = lessonP(id);
        expect(a[id]!.metin, id).toMatch(num(WEIGHT[p.nice]!));
        expect(a[id]!.metin, id).toMatch(num(Math.round((BASE_WEIGHT / WEIGHT[p.nice]!) * 100) / 100, lang));
        expect(a[id]!.metin, id).toMatch(num(at(id).ran[1]!));
        expect(a[id]!.metin, id).toMatch(num(at(id).share[1]!));
        expect(a[id]!.metin, id).toMatch(num(at(id).share[0]!));
      }
      expect(a.nice!.metin).toMatch(num(at('nice').ran[0]!));
      expect(a.sifir!.metin).toMatch(num(at('sifir').streak));
      expect(a.sifir!.metin).toMatch(num(at('sifir').share[NEWCOMER]!));
    }
  });
});
