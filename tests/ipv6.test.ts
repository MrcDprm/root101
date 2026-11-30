import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView, onesComplementSum, type FrameSpec } from '../src/lib/cerceve.ts';
import { headerCells } from '../src/lib/baslik.ts';
import { compressIpv6, expandIpv6, groupsToBytes, parseIpv6 } from '../src/lib/ipv6.ts';

describe('IPv6 adres yazımı', () => {
  it('RFC 5952 örnekleri', () => {
    const c = (t: string) => compressIpv6(parseIpv6(t) ?? []);
    expect(c('2001:0db8:0000:0000:0000:0000:0000:0001')).toBe('2001:db8::1');
    // Tek bir sıfır grubu :: yapılmaz.
    expect(c('2001:db8:0:1:1:1:1:1')).toBe('2001:db8:0:1:1:1:1:1');
    // Eşit uzunlukta iki dizi varsa soldaki kısalır.
    expect(c('2001:db8:0:0:1:0:0:1')).toBe('2001:db8::1:0:0:1');
    // Daha uzun dizi kısalır.
    expect(c('2001:0:0:1:0:0:0:1')).toBe('2001:0:0:1::1');
    expect(c('0:0:0:0:0:0:0:1')).toBe('::1');
    expect(c('::')).toBe('::');
    expect(c('FE80::A')).toBe('fe80::a');
  });

  it('geçersiz yazımlar', () => {
    for (const t of ['2001:db8::1::2', '2001:db8:1', '12345::1', 'g::1', '1:2:3:4:5:6:7:8:9', '2001:db8:::1']) expect(parseIpv6(t)).toBeNull();
    expect(expandIpv6(parseIpv6('2001:db8::1') ?? [])).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
  });
});

describe('IPv6 başlığı', () => {
  const SRC = '2001:db8:aaaa:1::10';
  const DST = '2001:db8:bbbb::53';
  const frame: FrameSpec = [
    { layer: 'ipv6', values: { vtcfl: 0x60000000, nh: 17, hlim: 64, src: SRC, dst: DST } },
    { layer: 'udp', values: { sport: 53211, dport: 53 } },
    { layer: 'data', values: { text: 'merhaba' } },
  ];

  it('başlık 40 bayt, Payload Length yalnızca yükü sayar', () => {
    const { bytes, computed } = encodeFrame(frame);
    expect(bytes.length).toBe(40 + 8 + 7);
    expect(computed['0.plen']).toBe(15);
  });

  it('UDP sağlama toplamı IPv6 sözde başlığıyla tutar', () => {
    const { bytes } = encodeFrame(frame);
    const segment = bytes.slice(40);
    const pseudo = [...groupsToBytes(parseIpv6(SRC) ?? []), ...groupsToBytes(parseIpv6(DST) ?? []), 0, 0, 0, segment.length, 0, 0, 0, 17];
    // Alıcının hesabı: sağlama toplamı dahil her şey toplanınca bütün bitler 1 çıkar.
    expect(onesComplementSum([...pseudo, ...segment])).toBe(0xffff);
  });

  it('başlık kutuları ve Wireshark satırları adresi kısa yazar', () => {
    const cells = headerCells(frame, 0);
    expect(cells.map((c) => [c.id, c.bits])).toEqual([
      ['version', 4],
      ['tc', 8],
      ['fl', 20],
      ['plen', 16],
      ['nh', 8],
      ['hlim', 8],
      ['src', 128],
      ['dst', 128],
    ]);
    expect(cells.find((c) => c.id === 'src')?.value).toBe(SRC);
    const view = frameView(frame, 'tr');
    expect(view.layers[0]?.fields.map((f) => f.line)).toContain(`Destination Address: ${DST}`);
  });
});

import { ipv6Kind, ipv6Timeline, parseIpv6Input } from '../src/lib/hesap/ipv6adres.ts';
import { ipv6HeaderTimeline, parseIpv6HeaderInput } from '../src/lib/hesap/ipv6baslik.ts';

describe('IPv6 adresi konusu', () => {
  it('adres türleri, daha belirli blok önce', () => {
    const k = (t: string) => ipv6Kind(parseIpv6(t) ?? []).kind;
    expect(k('2001:db8::1')).toBe('belge');
    expect(k('2a00:1450:4017:80b::200e')).toBe('genel');
    expect(k('fe80::1')).toBe('yerel-baglanti');
    expect(k('fd12:3456::1')).toBe('yerel-tekil');
    expect(k('ff02::1')).toBe('cok-noktaya');
    expect(k('::1')).toBe('geri-donus');
    expect(k('::')).toBe('belirsiz');
    expect(k('4000::1')).toBe('diger');
  });

  it('adımlar: kısaltılacak dizi yoksa kisaltma-yok', () => {
    const ids = (t: string) => ipv6Timeline(parseIpv6(t) ?? []).steps.map((s) => s.id);
    expect(ids('2001:0db8:0000:0000:0008:0800:200c:417a')).toEqual(['adres', 'sifirlar', 'kisaltma', 'onek', 'tur-belge']);
    expect(ids('2001:db8:0:1:1:1:1:1')[2]).toBe('kisaltma-yok');
    expect(parseIpv6Input('2001:db8::1::2')).toEqual({ ok: false, error: 'format' });
  });
});

describe('IPv6 başlığı konusu', () => {
  it('sekiz alan sırayla, son adım karşılaştırma', () => {
    expect(ipv6HeaderTimeline('Merhaba').steps.map((s) => s.id)).toEqual(['paket', 'surum', 'trafik', 'akis', 'uzunluk', 'sonraki', 'atlama', 'adresler', 'karsilastirma']);
    expect(parseIpv6HeaderInput('')).toEqual({ ok: false, error: 'bos' });
    expect(parseIpv6HeaderInput('ğ'.repeat(101))).toEqual({ ok: false, error: 'uzun' });
  });
});
