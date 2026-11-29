import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf } from '../src/lib/ag.ts';
import { headerCells } from '../src/lib/baslik.ts';
import { crc32, ethernet, ethTimeline, MAX_BYTES, parseEthInput, utf8 } from '../src/lib/hesap/ethernet.ts';
import { barOf, headerOf } from '../src/lib/hesap/parcalama.ts';

describe('crc32', () => {
  it('bilinen deneme değeri: 123456789 için 0xcbf43926', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
  });

  it('tek bit değişince FCS değişir', () => {
    const a = utf8('Merhaba');
    const b = [...a];
    b[0] = (b[0] as number) ^ 1;
    expect(crc32(a)).not.toBe(crc32(b));
  });
});

describe('ethernet', () => {
  it('kısa veri 46 bayta doldurulur, en küçük çerçeve 64 bayt', () => {
    const r = ethernet('Merhaba');
    expect([r.data, r.padding, r.captured, r.frame]).toEqual([7, 39, 60, 64]);
  });

  it('Türkçe harfler UTF-8 ile iki bayttır', () => {
    expect(ethernet('dünya').data).toBe(6);
  });

  it('46 bayt ve üstünde dolgu yok', () => {
    expect(ethernet('x'.repeat(46)).padding).toBe(0);
    expect(ethernet('x'.repeat(100))).toMatchObject({ data: 100, padding: 0, frame: 118 });
  });

  it('girdi sınırları', () => {
    expect(parseEthInput('')).toEqual({ ok: false, error: 'bos' });
    expect(parseEthInput('ş'.repeat(MAX_BYTES / 2)).ok).toBe(true);
    expect(parseEthInput('ş'.repeat(MAX_BYTES / 2 + 1))).toEqual({ ok: false, error: 'uzun' });
  });
});

describe('ethTimeline', () => {
  const states = resolveStates(ethTimeline('Merhaba'));

  it('başlık alanları sırayla vurgulanır, tablo dolar', () => {
    expect(ethTimeline('Merhaba').steps.map((s) => s.id)).toEqual(['cerceve', 'hedef', 'kaynak', 'tur', 'veri', 'fcs', 'boyut']);
    expect([1, 2, 3].map((i) => headerOf(states[i] ?? {})?.changed)).toEqual([['dst'], ['src'], ['type']]);
    expect(tableOf(states.at(-1) ?? {})?.rows.at(-1)).toEqual(['toplam', '72']);
  });

  it('başlık hücreleri adresleri ve türü taşır', () => {
    const header = headerOf(states[0] ?? {});
    const cells = headerCells(header?.frame ?? [], 0);
    expect(cells.map((c) => [c.id, c.value])).toEqual([
      ['dst', '3c:52:82:1a:9e:07'],
      ['src', 'a4:83:e7:2c:10:5b'],
      ['type', '0x88b5'],
    ]);
  });

  it('çubuk veri, dolgu ve FCS bölümlerinden oluşur', () => {
    expect(barOf(states[4] ?? {})?.parts.map((p) => [p.label, p.state])).toEqual([
      ['7 B', 'current'],
      ['39 B', 'planned'],
      ['4 B', 'done'],
    ]);
  });
});
