import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf } from '../src/lib/ag.ts';
import { CODES, decode, levels, lineTimeline, longestFlat, longestRun, parseBits, signalOf, transitions } from '../src/lib/hesap/hatkodlama.ts';

describe('hat kodları', () => {
  it('NRZ-L, NRZI ve Manchester seviyeleri', () => {
    expect(levels('nrz', '0110')).toEqual([0, 0, 1, 1, 1, 1, 0, 0]);
    // NRZI düşük başlar, her 1'de seviye değişir.
    expect(levels('nrzi', '0110')).toEqual([0, 0, 1, 1, 0, 0, 0, 0]);
    // IEEE 802.3: 0 yüksekten düşüğe, 1 düşükten yükseğe.
    expect(levels('manchester', '01')).toEqual([1, 0, 0, 1]);
    expect(levels('saat', '01')).toEqual([1, 0, 1, 0]);
  });

  it('her kod çözülünce aynı bitler geri gelir, bütün 8 bitlik dizilerde', () => {
    for (let n = 0; n < 256; n++) {
      const bits = n.toString(2).padStart(8, '0');
      for (const code of CODES) expect(decode(code, levels(code, bits))).toBe(bits);
    }
  });

  it('Manchester her bitin ortasında geçiş yapar, en uzun düz bölüm bir bit', () => {
    for (const bits of ['0000', '1111', '0101', '01001110']) {
      const l = levels('manchester', bits);
      for (let i = 0; i < l.length; i += 2) expect(l[i]).not.toBe(l[i + 1]);
      expect(longestFlat('manchester', bits)).toBeLessThanOrEqual(1);
      expect(transitions('manchester', bits)).toBeGreaterThanOrEqual(bits.length);
    }
  });

  it('NRZ-L aynı bitlerde düz kalır, NRZI uzun sıfırlarda düz kalır', () => {
    expect(longestFlat('nrz', '01111100')).toBe(5);
    expect(longestFlat('nrzi', '11111111')).toBe(1);
    expect(longestFlat('nrzi', '10000001')).toBe(7);
    expect(transitions('nrz', '0000')).toBe(0);
    expect(transitions('nrzi', '1111')).toBe(4);
  });

  it('en uzun aynı bit dizisini bulur', () => {
    expect(longestRun('01001110')).toEqual({ bit: '1', start: 4, length: 3 });
    expect(longestRun('0000')).toEqual({ bit: '0', start: 0, length: 4 });
  });
});

describe('parseBits', () => {
  it('boşlukları yok sayar, sınırları uygular', () => {
    expect(parseBits(' 0100 1110 ')).toEqual({ ok: true, value: '01001110' });
    expect(parseBits('0102')).toEqual({ ok: false, error: 'format' });
    expect(parseBits('')).toEqual({ ok: false, error: 'format' });
    expect(parseBits('010')).toEqual({ ok: false, error: 'uzunluk' });
    expect(parseBits('0'.repeat(17))).toEqual({ ok: false, error: 'uzunluk' });
    expect(parseBits('1'.repeat(16)).ok).toBe(true);
  });
});

describe('lineTimeline', () => {
  const timeline = lineTimeline('01001110');
  const states = resolveStates(timeline);

  it('altı adım, dalgalar kendi adımında çizilir', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual(['bitler', 'nrz', 'nrz-sorun', 'nrzi', 'manchester', 'saat']);
    expect(signalOf(states[0] ?? {})?.waves).toEqual({ saat: 1, nrz: 0, nrzi: 0, manchester: 0 });
    expect(signalOf(states[1] ?? {})?.waves.nrz).toBe(1);
    expect(signalOf(states[4] ?? {})?.waves).toEqual({ saat: 1, nrz: 1, nrzi: 1, manchester: 1 });
  });

  it('NRZ sorunu adımında en uzun aynı bit dizisi işaretlenir, sonra kalkar', () => {
    expect(signalOf(states[2] ?? {})?.run).toEqual({ row: 'nrz', from: 4, to: 6 });
    expect(signalOf(states[3] ?? {})?.run).toBeNull();
  });

  it('karşılaştırma tablosu kod kod dolar', () => {
    expect(tableOf(states[4] ?? {})?.rows).toEqual([
      ['NRZ-L', String(transitions('nrz', '01001110')), '3'],
      ['NRZI', String(transitions('nrzi', '01001110')), String(longestFlat('nrzi', '01001110'))],
      ['Manchester', String(transitions('manchester', '01001110')), '1'],
    ]);
  });
});
