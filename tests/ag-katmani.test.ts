import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf } from '../src/lib/ag.ts';
import { dvRound, dvTimeline, initialVectors, parseDvInput, untilStable } from '../src/lib/hesap/dv.ts';
import { addressKind, ipv4Timeline, isContiguous, octetSum, parseIpv4Input, prefixOfMask } from '../src/lib/hesap/ipv4.ts';

const ip = (s: string) => s.split('.').reduce((acc, n) => acc * 256 + Number(n), 0);

describe('IPv4 adresi', () => {
  it('sekizli basamak değerleri', () => {
    expect(octetSum(172)).toBe('128 + 32 + 8 + 4');
    expect(octetSum(0)).toBe('0');
  });

  it('maske art arda 1 olmalı, önek 1 sayısıdır', () => {
    for (let p = 0; p <= 32; p++) {
      const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
      expect(isContiguous(mask)).toBe(true);
      expect(prefixOfMask(mask)).toBe(p);
    }
    expect(isContiguous(ip('255.0.255.0'))).toBe(false);
    expect(isContiguous(ip('255.255.255.253'))).toBe(false);
  });

  it('adres türleri, daha belirli blok önce', () => {
    expect(addressKind(ip('172.16.5.9')).kind).toBe('ozel');
    expect(addressKind(ip('172.32.0.1')).kind).toBe('genel');
    expect(addressKind(ip('100.127.255.255')).kind).toBe('paylasimli');
    expect(addressKind(ip('100.128.0.0')).kind).toBe('genel');
    expect(addressKind(ip('127.0.0.1')).kind).toBe('geri-donus');
    expect(addressKind(ip('169.254.10.1')).kind).toBe('yerel-baglanti');
    expect(addressKind(ip('203.0.113.80')).kind).toBe('belge');
    expect(addressKind(ip('224.0.0.5')).kind).toBe('cok-noktaya');
    expect(addressKind(ip('250.1.1.1')).kind).toBe('ayrilmis');
    expect(addressKind(ip('255.255.255.255')).kind).toBe('yayin');
    expect(addressKind(ip('0.0.0.0')).kind).toBe('bu-ag');
  });

  it('girdi denetimi', () => {
    expect(parseIpv4Input('172.16.5.9 255.255.240.0').ok).toBe(true);
    expect(parseIpv4Input('172.16.5.9')).toEqual({ ok: false, error: 'format' });
    expect(parseIpv4Input('172.16.5.300 255.0.0.0')).toEqual({ ok: false, error: 'ip' });
    expect(parseIpv4Input('10.0.0.1 255.0.255.0')).toEqual({ ok: false, error: 'maske' });
    expect(parseIpv4Input('10.0.0.1 256.0.0.0')).toEqual({ ok: false, error: 'maske' });
  });

  it('adımlar: dört sekizli, maske, önek ve tür', () => {
    const timeline = ipv4Timeline({ ip: ip('172.16.5.9'), mask: ip('255.255.240.0') });
    expect(timeline.steps.map((s) => s.id)).toEqual(['adres', 'oktet-1', 'oktet-2', 'oktet-3', 'oktet-4', 'maske', 'onek', 'tur-ozel']);
    const last = resolveStates(timeline).at(-1) ?? {};
    expect(tableOf(last)?.rows.map((r) => r[2])).toEqual(['10101100', '00010000', '00000101', '00001001']);
  });
});

describe('distance vector', () => {
  it('Kurose şekil 5.6: x z yi y üzerinden 3 ile bulur', () => {
    const costs = { xy: 2, yz: 1, xz: 7 };
    const r = dvRound(costs, initialVectors(costs));
    expect(r.vectors.x.z).toEqual({ cost: 3, via: 'y' });
    expect(r.vectors.z.x).toEqual({ cost: 3, via: 'y' });
    expect(untilStable(costs, r.vectors)).toEqual([]);
  });

  it('oturan vektörler en kısa yollarla aynı', () => {
    for (const [xy, yz, xz] of [
      [4, 1, 50],
      [1, 1, 1],
      [99, 99, 1],
      [7, 3, 2],
    ] as const) {
      const costs = { xy, yz, xz };
      const settled = untilStable(costs, initialVectors(costs)).at(-1)?.vectors ?? initialVectors(costs);
      expect(settled.x.y.cost).toBe(Math.min(xy, xz + yz));
      expect(settled.x.z.cost).toBe(Math.min(xz, xy + yz));
      expect(settled.y.z.cost).toBe(Math.min(yz, xy + xz));
    }
  });

  it('kötü haber yavaş, iyi haber hızlı yayılır', () => {
    const bad = dvTimeline({ costs: { xy: 4, yz: 1, xz: 50 }, next: 60 });
    const good = dvTimeline({ costs: { xy: 4, yz: 1, xz: 50 }, next: 1 });
    expect(bad.steps.at(-1)?.id).toBe('kotu-haber');
    expect(good.steps.at(-1)?.id).toBe('son');
    // Adım kimlikleri tekrar etmez.
    for (const t of [bad, good]) expect(new Set(t.steps.map((s) => s.id)).size).toBe(t.steps.length);
    const last = resolveStates(bad).at(-1) ?? {};
    expect(tableOf(last)?.rows[1]).toEqual(['y', '51,z', '0', '1,z']);
  });

  it('girdi denetimi', () => {
    expect(parseDvInput('xy=4;yz=1;xz=50;yeni=60').ok).toBe(true);
    expect(parseDvInput('xy=4;yz=1;xz=50')).toEqual({ ok: false, error: 'format' });
    expect(parseDvInput('xy=0;yz=1;xz=50;yeni=60')).toEqual({ ok: false, error: 'maliyet' });
    expect(parseDvInput('xy=4;yz=1;xz=100;yeni=60')).toEqual({ ok: false, error: 'maliyet' });
    // Sonraki maliyet ilkiyle aynıysa değişiklik yoktur.
    expect(parseDvInput('xy=4;yz=1;xz=50;yeni=4')).toEqual({ ok: false, error: 'ayni' });
  });
});
