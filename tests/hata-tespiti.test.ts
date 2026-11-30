import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { bitRows, groups } from '../src/components/sahneler/BitIzgarasi.tsx';
import { tableOf } from '../src/lib/ag.ts';
import { addWords, checksumTimeline, internetChecksum, parseChecksumInput, wordsOf } from '../src/lib/hesap/checksum.ts';
import { crcDivide, crcOf, crcTimeline, parseCrcInput } from '../src/lib/hesap/crc.ts';
import { encode, hammingTimeline, parseHammingInput, syndrome } from '../src/lib/hesap/hamming.ts';

const flip = (w: string, i: number) => w.slice(0, i) + (w[i] === '1' ? '0' : '1') + w.slice(i + 1);

describe('Internet checksum', () => {
  it('RFC 1071 örneği: 00 01 f2 03 f4 f5 f6 f7 toplamı ddf2', () => {
    const words = [0x0001, 0xf203, 0xf4f5, 0xf6f7];
    let sum = 0;
    for (const w of words) sum = addWords(sum, w).sum;
    expect(sum).toBe(0xddf2);
    expect(internetChecksum(words)).toBe(0x220d);
  });

  it('tek bayt sıfırla tamamlanır, alıcının toplamı ffff olur', () => {
    expect(wordsOf('kablo')).toEqual([0x6b61, 0x626c, 0x6f00]);
    const states = resolveStates(checksumTimeline('kablo'));
    const last = bitRows(states.at(-1) ?? {}).find((r) => r.key === 'alici');
    expect(last?.bits).toBe('1'.repeat(16));
  });

  it('elde taşınca adım tasma olur', () => {
    expect(checksumTimeline('kablo').steps.map((s) => s.id)).toEqual(['veri', 'eslik', 'tek-hata', 'cift-hata', 'ilk', 'topla-2', 'tasma-3', 'tumleyen', 'kontrol']);
    expect(checksumTimeline('A').steps.map((s) => s.id)).toEqual(['veri', 'eslik', 'tek-hata', 'cift-hata', 'ilk', 'tumleyen', 'kontrol']);
  });

  it('girdi denetimi', () => {
    expect(parseChecksumInput('')).toEqual({ ok: false, error: 'bos' });
    expect(parseChecksumInput('123456789')).toEqual({ ok: false, error: 'uzun' });
    expect(parseChecksumInput('çerçeve').ok).toBe(false);
    expect(parseChecksumInput('Ağ').ok).toBe(true);
  });
});

describe('CRC', () => {
  it('Kurose örneği: D 101110, G 1001, R 011', () => {
    expect(crcOf({ data: '101110', gen: '1001' })).toBe('011');
  });

  it('gönderilen bitlerin kalanı sıfır, tek bit bozulunca sıfır değil', () => {
    let seed = 3;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let k = 0; k < 300; k++) {
      const data = Array.from({ length: 4 + rnd(7) }, () => String(rnd(2))).join('');
      // Son biti de 1 olan üreteç, tek bit hatalarının hepsini yakalar.
      const gen = `1${Array.from({ length: 1 + rnd(4) }, () => String(rnd(2))).join('')}1`;
      const sent = data + crcOf({ data, gen });
      expect(crcDivide(sent, gen).remainder).toBe('0'.repeat(gen.length - 1));
      expect(crcDivide(flip(sent, rnd(sent.length)), gen).remainder).not.toBe('0'.repeat(gen.length - 1));
    }
  });

  it('her XOR adımı bir satır ekler', () => {
    const timeline = crcTimeline({ data: '101110', gen: '1001' });
    expect(timeline.steps.map((s) => s.id)).toEqual(['veri', 'sifir', 'xor-1', 'xor-2', 'xor-3', 'xor-4', 'kalan', 'gonder', 'kontrol']);
    const last = resolveStates(timeline).at(-1) ?? {};
    expect(tableOf(last)?.rows.map((r) => r[1])).toEqual(['1', '3', '5', '6']);
  });

  it('girdi denetimi', () => {
    expect(parseCrcInput('101110 1001').ok).toBe(true);
    expect(parseCrcInput('101110')).toEqual({ ok: false, error: 'format' });
    expect(parseCrcInput('101 1001')).toEqual({ ok: false, error: 'veri' });
    expect(parseCrcInput('10111010101 1001')).toEqual({ ok: false, error: 'veri' });
    expect(parseCrcInput('101110 11')).toEqual({ ok: false, error: 'uretec' });
    expect(parseCrcInput('101110 0101')).toEqual({ ok: false, error: 'bas' });
  });
});

describe('Hamming kodu', () => {
  it('1011 verisi 0110011 olur', () => {
    expect(encode('1011')).toBe('0110011');
  });

  it('her uzunlukta tek bit hatasının sendromu bozulan konum', () => {
    for (let m = 4; m <= 11; m++) {
      const data = Array.from({ length: m }, (_, i) => String((i * 7 + m) % 3 === 0 ? 1 : 0)).join('');
      const code = encode(data);
      expect(syndrome(code)).toBe(0);
      for (let pos = 1; pos <= code.length; pos++) expect(syndrome(flip(code, pos - 1))).toBe(pos);
    }
  });

  it('adımlar: her eşlik grubu, hata ve düzeltme', () => {
    expect(hammingTimeline({ data: '1011', error: 6 }).steps.map((s) => s.id)).toEqual([
      'yerlesim',
      'eslik-1',
      'eslik-2',
      'eslik-4',
      'kod',
      'hata',
      'kontrol-1',
      'kontrol-2',
      'kontrol-4',
      'duzelt',
    ]);
    const last = resolveStates(hammingTimeline({ data: '1011', error: 6 })).at(-1) ?? {};
    expect(bitRows(last).find((r) => r.key === 'duzeltilen')?.bits).toBe('0110011');
    expect(hammingTimeline({ data: '1011', error: 0 }).steps.at(-1)?.id).toBe('dogru');
  });

  it('girdi denetimi', () => {
    expect(parseHammingInput('1011 6')).toEqual({ ok: true, value: { data: '1011', error: 6 } });
    expect(parseHammingInput('1011')).toEqual({ ok: true, value: { data: '1011', error: 0 } });
    expect(parseHammingInput('10a1 2')).toEqual({ ok: false, error: 'format' });
    expect(parseHammingInput('101 2')).toEqual({ ok: false, error: 'uzunluk' });
    expect(parseHammingInput('1011 8')).toEqual({ ok: false, error: 'konum' });
    expect(parseHammingInput('10110100111 15').ok).toBe(true);
  });
});

describe('bit ızgarası grupları', () => {
  it('grup 0 tek grup, 8 sekizli', () => {
    expect(groups(5, 0)).toEqual([[0, 1, 2, 3, 4]]);
    expect(groups(16, 8).map((g) => g.length)).toEqual([8, 8]);
  });
});

import { FLAG, parseStuffInput, stuff, stuffTimeline, unstuff } from '../src/lib/hesap/bitdolgu.ts';

describe('bit doldurma', () => {
  it('Tanenbaum örneği', () => {
    expect(stuff('011011111111111111110010').bits).toBe('011011111011111011111010010');
  });

  it('doldurulmuş veride bayrak deseni çıkmaz, alıcı veriyi geri alır', () => {
    for (let n = 0; n < 2 ** 12; n++) {
      const data = n.toString(2).padStart(12, '0');
      const { bits } = stuff(data);
      expect(bits.includes('111111')).toBe(false);
      expect(unstuff(bits)).toBe(data);
    }
    expect(FLAG).toBe('01111110');
  });

  it('adımlar ve girdi denetimi', () => {
    expect(stuffTimeline('01011010').steps.map((s) => s.id)).toEqual(['veri', 'dolgusuz', 'bayrak', 'alici']);
    expect(stuffTimeline('01111110').steps.map((s) => s.id)).toEqual(['veri', 'ekleme-1', 'bayrak', 'alici']);
    expect(parseStuffInput('0101 1010').ok).toBe(true);
    expect(parseStuffInput('0102')).toEqual({ ok: false, error: 'format' });
    expect(parseStuffInput('010')).toEqual({ ok: false, error: 'uzunluk' });
  });
});
