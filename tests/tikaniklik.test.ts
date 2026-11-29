import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf, terminals } from '../src/lib/ag.ts';
import {
  chartOf,
  congestionTimeline,
  formatCongestionInput,
  parseCongestionInput,
  ROUNDS,
  segments,
  trace,
} from '../src/lib/hesap/tikaniklik.ts';

const kurose = { threshold: 8, dupAck: 8, timeout: 16 };

describe('trace', () => {
  it('Kurose ve Ross Reno örneği: 1, 2, 4, 8 sonra doğrusal; 8. turda 3 ACK ile 9', () => {
    const cwnd = trace(kurose).map((r) => r.cwnd);
    expect(cwnd.slice(0, 9)).toEqual([1, 2, 4, 8, 9, 10, 11, 12, 9]);
    expect(trace(kurose)[8]?.ssthresh).toBe(6);
  });

  it('zaman aşımında cwnd 1 olur, ssthresh yarıya iner ve yavaş başlangıç yeniden başlar', () => {
    const r = trace(kurose);
    expect(r[15]?.cwnd).toBe(16);
    expect(r.slice(16).map((x) => [x.cwnd, x.ssthresh])).toEqual([
      [1, 8],
      [2, 8],
      [4, 8],
      [8, 8],
    ]);
  });

  it('yavaş başlangıç ssthresh değerini geçmez', () => {
    expect(trace({ threshold: 6, dupAck: 0, timeout: 0 }).map((r) => r.cwnd).slice(0, 6)).toEqual([1, 2, 4, 6, 7, 8]);
  });

  it('kurallar her girdide tutar', () => {
    for (let threshold = 2; threshold <= 32; threshold += 3) {
      for (const [dupAck, timeout] of [
        [0, 0],
        [5, 0],
        [0, 7],
        [4, 12],
        [17, 3],
      ] as const) {
        const r = trace({ threshold, dupAck, timeout });
        expect(r).toHaveLength(ROUNDS);
        r.slice(1).forEach((x, i) => {
          const prev = r[i]!;
          if (prev.event === 'uc-ack') expect([x.cwnd, x.ssthresh]).toEqual([Math.max(Math.floor(prev.cwnd / 2), 2) + 3, Math.max(Math.floor(prev.cwnd / 2), 2)]);
          else if (prev.event === 'zaman') expect([x.cwnd, x.ssthresh]).toEqual([1, Math.max(Math.floor(prev.cwnd / 2), 2)]);
          else if (prev.cwnd < prev.ssthresh) expect(x.cwnd).toBe(Math.min(prev.cwnd * 2, prev.ssthresh));
          else expect(x.cwnd).toBe(prev.cwnd + 1);
        });
      }
    }
  });
});

describe('parseCongestionInput', () => {
  it('biçimlendirilmiş girdiyi geri okur, sınırları uygular', () => {
    expect(parseCongestionInput(formatCongestionInput(kurose))).toEqual({ ok: true, value: kurose });
    expect(parseCongestionInput('esik=8')).toEqual({ ok: false, error: 'format' });
    expect(parseCongestionInput('esik=1;ack=0;zaman=0')).toEqual({ ok: false, error: 'esik' });
    expect(parseCongestionInput('esik=33;ack=0;zaman=0')).toEqual({ ok: false, error: 'esik' });
    expect(parseCongestionInput('esik=8;ack=20;zaman=0')).toEqual({ ok: false, error: 'tur' });
    expect(parseCongestionInput('esik=8;ack=8;zaman=12')).toEqual({ ok: false, error: 'yakin' });
    expect(parseCongestionInput('esik=8;ack=0;zaman=0').ok).toBe(true);
  });
});

describe('congestionTimeline', () => {
  const timeline = congestionTimeline(kurose);
  const states = resolveStates(timeline);

  it('evreler ve olaylar ayrı adımlardır', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual(['baslangic', 'yavas-1', 'kacinma-1', 'uc-ack-1', 'kacinma-2', 'zaman-1', 'yavas-2', 'ozet']);
    expect(segments(trace(kurose)).map((s) => [s.from, s.to])).toEqual([
      [1, 4],
      [4, 8],
      [8, 9],
      [9, 16],
      [16, 17],
      [17, 20],
    ]);
  });

  it('grafik adım adım ilerler, tablo ve ss çıktısı birlikte dolar', () => {
    expect(chartOf(states[0] ?? {})?.shown).toBe(1);
    expect(chartOf(states[3] ?? {})?.shown).toBe(9);
    expect(tableOf(states[3] ?? {})?.rows.at(-1)).toEqual(['8', 'uc-ack', '12 → 9', '6']);
    expect(terminals(states[3] ?? {})[0]?.lines.at(-1)).toContain('cwnd:9 ssthresh:6');
  });
});
