import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { bitDiff, hexOf, hmacSha256, sha256, utf8 } from '../src/lib/sha256.ts';

describe('SHA-256 ve HMAC', () => {
  it('Node crypto ile aynı sonucu verir; boş, kısa, blok sınırındaki ve uzun girdilerde', () => {
    const inputs = ['', 'abc', '190 TL', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(1000), 'çğış'];
    for (const s of inputs) expect(hexOf(sha256(utf8(s)))).toBe(createHash('sha256').update(s).digest('hex'));
  });

  it('HMAC, kısa ve 64 bayttan uzun anahtarla Node crypto ile aynı', () => {
    for (const key of ['gizli-anahtar', 'k'.repeat(100)])
      for (const msg of ['190 TL', '']) expect(hexOf(hmacSha256(utf8(key), utf8(msg)))).toBe(createHmac('sha256', key).update(msg).digest('hex'));
  });

  it('bit farkı', () => {
    expect(bitDiff([0x5a], [0x62])).toBe(3);
    expect(bitDiff([0xff, 0x00], [0x00, 0x00])).toBe(8);
  });
});
