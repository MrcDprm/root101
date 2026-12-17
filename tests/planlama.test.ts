import { describe, expect, it } from 'vitest';
import { average, busy, decimal, metrics, schedule, type Job, type Policy, type Schedule } from '../src/lib/planlama.ts';

// Ortak planlama benzetimi: ders kitaplarındaki örneklerin sonuçları ve her planın uyması gereken kurallar.
const J = (name: string, arrive: number, burst: number, prio?: number, level?: number): Job => ({ name, arrive, burst, prio, level });
const order = (s: Schedule) => s.cells.map((c) => (c.kind === 'gecis' ? '*' : c.job === null ? '-' : s.jobs[c.job]!.name)).join('');
const avgWait = (s: Schedule) => average(metrics(s).map((m) => m.waiting));
const SAME = [J('1', 0, 24), J('2', 0, 3), J('3', 0, 3)];

describe('Planlama benzetimi', () => {
  it('ders kitabı örnekleri', () => {
    expect(avgWait(schedule(SAME, { kind: 'fcfs' }))).toBe(17);
    expect(avgWait(schedule(SAME, { kind: 'rr', quantum: 4 }))).toBeCloseTo(17 / 3, 9);
    expect(order(schedule(SAME, { kind: 'rr', quantum: 4 }))).toBe('111122233311111111111111111111');
    expect(avgWait(schedule([J('1', 0, 6), J('2', 0, 8), J('3', 0, 7), J('4', 0, 3)], { kind: 'sjf' }))).toBe(7);
    expect(avgWait(schedule([J('1', 0, 8), J('2', 1, 4), J('3', 2, 9), J('4', 3, 5)], { kind: 'srtf' }))).toBe(6.5);
    const prio = [J('1', 0, 10, 3), J('2', 0, 1, 1), J('3', 0, 2, 4), J('4', 0, 1, 5), J('5', 0, 5, 2)];
    expect(avgWait(schedule(prio, { kind: 'prio', preempt: false, aging: 0 }))).toBe(8.2);
  });

  it('boşluk varsa işlemci boşta kalır, bağlam değişimi ayrı hücredir', () => {
    expect(order(schedule([J('A', 0, 2), J('B', 4, 1)], { kind: 'fcfs' }))).toBe('AA--B');
    expect(order(schedule([J('A', 0, 2), J('B', 0, 2)], { kind: 'rr', quantum: 1 }, 1))).toBe('A*B*A*B');
    expect(() => schedule([J('A', 0, 500)], { kind: 'fcfs' })).toThrow();
    // SRTF kalan süreye bakar: yarısı biten uzun A, yeni gelen C'den önce döner.
    expect(order(schedule([J('A', 0, 6), J('B', 3, 2), J('C', 4, 4)], { kind: 'srtf' }))).toBe('AAABBAAACCCC');
  });

  it('dilimi dolan iş, bekleyen yoksa kesilmeden yeni dilime geçer', () => {
    const kesme = (s: Schedule) => s.events.filter((e) => e.kind === 'kesme').map((e) => e.t);
    // 1 numaralı iş 4'te 2 ve 3 beklediği için kesilir; 10'dan sonra tek başınadır.
    expect(kesme(schedule(SAME, { kind: 'rr', quantum: 4 }))).toEqual([4]);
    expect(kesme(schedule([J('A', 0, 9)], { kind: 'mlq', quanta: [2, 3] }))).toEqual([]);
    // Geri beslemeli kuyrukta dilim dolunca iş yine iner; en alt düzeyde tek başınaysa kesilmez.
    const fb = schedule([J('A', 0, 9)], { kind: 'mlfq', quanta: [2, 3], boost: 0 });
    expect(fb.events.filter((e) => e.kind === 'dusme').map((e) => e.t)).toEqual([2]);
    expect(kesme(fb)).toEqual([]);
  });

  it('her yöntemde her iş gelişinden sonra, tam çalışma süresi kadar ve aynı anda tek iş çalışır', () => {
    const jobs = [J('A', 0, 5, 3, 1), J('B', 1, 3, 1, 0), J('C', 2, 1, 2, 0), J('D', 6, 4, 0, 1), J('E', 9, 2, 4, 0)];
    const policies: Policy[] = [
      { kind: 'fcfs' },
      { kind: 'sjf' },
      { kind: 'srtf' },
      { kind: 'rr', quantum: 2 },
      { kind: 'prio', preempt: false, aging: 0 },
      { kind: 'prio', preempt: true, aging: 2 },
      { kind: 'mlq', quanta: [2, 4] },
      { kind: 'mlfq', quanta: [1, 2, 4], boost: 6 },
    ];
    for (const policy of policies)
      for (const cost of [0, 1]) {
        const s = schedule(jobs, policy, cost);
        const tag = `${policy.kind} ${cost}`;
        jobs.forEach((j, i) => {
          const ticks = s.cells.flatMap((c, t) => (c.kind === 'is' && c.job === i ? [t] : []));
          expect(ticks.length, tag).toBe(j.burst);
          expect(ticks[0], tag).toBe(s.first[i]);
          expect(ticks[0]! >= j.arrive, tag).toBe(true);
          expect(ticks.at(-1)! + 1, tag).toBe(s.finish[i]);
        });
        // Bedelsiz geçişte iş bekliyorken işlemci boşta kalmaz.
        if (cost === 0) s.cells.forEach((c, t) => expect(c.kind === 'bos' && s.snaps[t + 1]!.queues.some((q) => q.length > 0), `${tag} ${t}`).toBe(false));
        expect(busy(s) + s.cells.filter((c) => c.kind !== 'is').length).toBe(s.end);
        expect(s.snaps).toHaveLength(s.cells.length + 1);
      }
  });

  it('sayılar dile göre yazılır', () => {
    expect(decimal(8.75, 'tr')).toBe('8,75');
    expect(decimal(8.75, 'en')).toBe('8.75');
    expect(decimal(17 / 3, 'tr')).toBe('5,67');
    expect(decimal(12, 'tr')).toBe('12');
  });
});
