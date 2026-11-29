import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf, terminals } from '../src/lib/ag.ts';
import { borrowedBits, parseSubnetInput, subnets, subnetTimeline } from '../src/lib/hesap/altaglar.ts';
import { maskOf } from '../src/lib/hesap/cidr.ts';
import { firstDifference, longestMatch, parseDestination, ROUTES, routeTimeline } from '../src/lib/hesap/yonlendirme.ts';

const ip = (s: string) => s.split('.').reduce((acc, n) => acc * 256 + Number(n), 0);

describe('en uzun önek eşleşmesi', () => {
  it('örnek hedefler doğru satıra gider', () => {
    expect(longestMatch(ip('10.20.30.77')).dev).toBe('eth3');
    expect(longestMatch(ip('10.20.99.1')).dev).toBe('eth2');
    expect(longestMatch(ip('10.1.2.3')).dev).toBe('eth1');
    expect(longestMatch(ip('192.168.1.40')).dev).toBe('eth4');
    expect(longestMatch(ip('8.8.8.8')).dev).toBe('eth0');
  });

  it('rastgele adreslerde kaba kuvvetle aynı sonucu verir', () => {
    let s = 7;
    const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648);
    for (let k = 0; k < 2000; k++) {
      // Adreslerin yarısı tablodaki ağların içinden seçilir ki eşleşmeler de denensin.
      const base = ROUTES[k % ROUTES.length]!;
      const dest = k % 2 ? rnd() * 2 : (base.net + (rnd() % 2 ** (32 - base.prefix))) >>> 0;
      const brute = ROUTES.filter((r) => ((dest & maskOf(r.prefix)) >>> 0) === r.net).sort((a, b) => b.prefix - a.prefix)[0];
      expect(longestMatch(dest >>> 0)).toBe(brute);
    }
  });

  it('ilk farklı biti verir', () => {
    expect(firstDifference(ip('10.21.0.0'), ROUTES[2]!)).toBe(15);
    expect(firstDifference(ip('10.20.0.1'), ROUTES[2]!)).toBe(-1);
  });

  it('girdi denetimi', () => {
    expect(parseDestination(' 10.20.30.77 ')).toEqual({ ok: true, value: ip('10.20.30.77') });
    expect(parseDestination('10.20.30')).toEqual({ ok: false, error: 'format' });
    expect(parseDestination('10.20.30.300')).toEqual({ ok: false, error: 'ip' });
  });

  it('adımlar her satırı dener ve sonunda en uzun eşleşmeyi seçer', () => {
    const timeline = routeTimeline(ip('10.20.30.77'));
    expect(timeline.steps.map((s) => s.id)).toEqual(['hedef', 'varsayilan', 'esit-2', 'esit-3', 'esit-4', 'farkli-5', 'secim-dogrudan']);
    const last = resolveStates(timeline).at(-1) ?? {};
    expect(tableOf(last)?.rows.map((r) => r[3])).toEqual(['esit', 'esit', 'esit', 'secildi', 'farkli']);
    expect(terminals(last)[0]?.lines.at(-1)).toBe('10.20.30.77 dev eth3 src 10.20.30.1 uid 0');
    expect(routeTimeline(ip('8.8.8.8')).steps.at(-1)?.id).toBe('secim-yonlendir');
  });
});

describe('alt ağlara bölme', () => {
  it('192.168.10.0/24 dört parçaya: /26, 64 adres arayla', () => {
    const list = subnets({ net: ip('192.168.10.0'), prefix: 24, count: 4 });
    expect(list.map((s) => [s.net, s.prefix, s.broadcast])).toEqual([
      [ip('192.168.10.0'), 26, ip('192.168.10.63')],
      [ip('192.168.10.64'), 26, ip('192.168.10.127')],
      [ip('192.168.10.128'), 26, ip('192.168.10.191')],
      [ip('192.168.10.192'), 26, ip('192.168.10.255')],
    ]);
  });

  it('alt ağlar boşluksuz ve örtüşmesiz dizilir, hepsi asıl ağın içindedir', () => {
    for (const [prefix, count] of [
      [8, 8],
      [16, 3],
      [24, 5],
      [27, 2],
    ] as const) {
      const net = prefix === 8 ? ip('10.0.0.0') : prefix === 16 ? ip('172.16.0.0') : ip('192.168.1.0');
      const list = subnets({ net, prefix, count });
      expect(list[0]?.net).toBe(net);
      list.slice(1).forEach((s, i) => expect(s.net).toBe((list[i]?.broadcast ?? 0) + 1));
      for (const s of list) expect(((s.net & maskOf(prefix)) >>> 0) === net).toBe(true);
      expect(list[0]?.prefix).toBe(prefix + borrowedBits(count));
    }
  });

  it('girdi denetimi', () => {
    expect(parseSubnetInput('192.168.10.0/24 4').ok).toBe(true);
    expect(parseSubnetInput('192.168.10.0/24')).toEqual({ ok: false, error: 'format' });
    expect(parseSubnetInput('192.168.10.300/24 4')).toEqual({ ok: false, error: 'ip' });
    expect(parseSubnetInput('192.168.10.0/31 2')).toEqual({ ok: false, error: 'prefix' });
    expect(parseSubnetInput('192.168.10.5/24 4')).toEqual({ ok: false, error: 'ag' });
    expect(parseSubnetInput('192.168.10.0/24 9')).toEqual({ ok: false, error: 'sayi' });
    expect(parseSubnetInput('192.168.10.0/24 1')).toEqual({ ok: false, error: 'sayi' });
    expect(parseSubnetInput('192.168.10.0/29 4')).toEqual({ ok: false, error: 'kucuk' });
  });

  it('adımlar ve tablo', () => {
    const timeline = subnetTimeline({ net: ip('192.168.10.0'), prefix: 24, count: 3 });
    expect(timeline.steps.map((s) => s.id)).toEqual(['ag', 'odunc', 'alt-1', 'alt-2', 'alt-3', 'ozet']);
    const last = resolveStates(timeline).at(-1) ?? {};
    expect(tableOf(last)?.rows.at(-1)).toEqual(['3', '192.168.10.128/26', '192.168.10.191']);
    expect(subnetTimeline({ net: ip('192.168.10.0'), prefix: 24, count: 4 }).steps.at(-1)?.id).toBe('ozet-tam');
  });
});
