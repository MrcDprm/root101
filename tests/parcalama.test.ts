import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf, terminals } from '../src/lib/ag.ts';
import { cellBoxes, HEADER_NARROW, HEADER_WIDE, headerCells } from '../src/lib/baslik.ts';
import { encodeFrame, onesComplementSum } from '../src/lib/cerceve.ts';
import { barOf, datagramFrame, formatFragInput, fragment, fragTimeline, headerOf, MAX_FRAGMENTS, parseFragInput } from '../src/lib/hesap/parcalama.ts';

const value = (cells: ReturnType<typeof headerCells>, id: string) => cells.find((c) => c.id === id)?.value;

describe('fragment', () => {
  it('Kurose ve Ross örneği: 4000 baytlık datagram, MTU 1500, üç parça', () => {
    const { perFragment, parts } = fragment({ size: 4000, mtu: 1500 });
    expect(perFragment).toBe(1480);
    expect(parts.map((p) => [p.length, p.offset, p.more, p.totalLength])).toEqual([
      [1480, 0, true, 1500],
      [1480, 185, true, 1500],
      [1020, 370, false, 1040],
    ]);
  });

  it('veri 8 baytın katına yuvarlanır, parçalar boşluksuz ve örtüşmesiz birleşir, hiçbiri MTU’yu aşmaz', () => {
    for (const mtu of [68, 100, 576, 1006, 1500, 1501]) {
      for (const size of [28, 29, 600, 1500, 1501, 3000, 4000]) {
        const { parts } = fragment({ size, mtu });
        if (parts.length > 1) {
          for (const p of parts.slice(0, -1)) expect(p.length % 8).toBe(0);
          for (const p of parts) expect(p.totalLength).toBeLessThanOrEqual(mtu);
        }
        let next = 0;
        for (const p of parts) {
          expect(p.start).toBe(next);
          expect(p.offset * 8).toBe(p.start);
          next += p.length;
        }
        expect(next).toBe(size - 20);
        expect(parts.at(-1)?.more).toBe(false);
        expect(parts.slice(0, -1).every((p) => p.more)).toBe(true);
      }
    }
  });

  it('MTU yeterliyse parçalamaz', () => {
    expect(fragment({ size: 1500, mtu: 1500 }).parts).toHaveLength(1);
  });
});

describe('parseFragInput', () => {
  it('biçimlendirilmiş girdiyi geri okur, sınırları uygular', () => {
    expect(parseFragInput(formatFragInput({ size: 4000, mtu: 1500 }))).toEqual({ ok: true, value: { size: 4000, mtu: 1500 } });
    expect(parseFragInput('boy=4000')).toEqual({ ok: false, error: 'format' });
    expect(parseFragInput('boy=-1;mtu=1500')).toEqual({ ok: false, error: 'format' });
    expect(parseFragInput('boy=27;mtu=1500')).toEqual({ ok: false, error: 'boy' });
    expect(parseFragInput('boy=65536;mtu=1500')).toEqual({ ok: false, error: 'boy' });
    expect(parseFragInput('boy=4000;mtu=67')).toEqual({ ok: false, error: 'mtu' });
    expect(parseFragInput('boy=65535;mtu=1500')).toEqual({ ok: false, error: 'cok' });
  });

  it('en çok sekiz parçaya izin verir', () => {
    expect(MAX_FRAGMENTS).toBe(8);
    expect(parseFragInput(`boy=${20 + 1480 * 8};mtu=1500`).ok).toBe(true);
    expect(parseFragInput(`boy=${20 + 1480 * 8 + 1};mtu=1500`).ok).toBe(false);
  });
});

describe('parçaların IP başlığı', () => {
  it('başlık hücreleri parçanın alanlarını ve geçerli sağlama toplamını taşır', () => {
    const frame = datagramFrame({ more: true, offset: 185, length: 1480 });
    const cells = headerCells(frame, 0);
    expect(value(cells, 'version')).toBe('4');
    expect(value(cells, 'ihl')).toBe('5');
    expect(value(cells, 'totlen')).toBe('1500');
    expect(value(cells, 'id')).toBe('777');
    expect(value(cells, 'flags')).toBe('001');
    expect(value(cells, 'offset')).toBe('185');
    expect(value(cells, 'proto')).toBe('1 ICMP');
    expect(value(cells, 'src')).toBe('192.168.1.10');
    expect(value(cells, 'csum')).toMatch(/^0x[0-9a-f]{4}$/);
    expect(cells.reduce((s, c) => s + c.bits, 0)).toBe(160);
    expect(onesComplementSum(encodeFrame(frame).bytes.slice(0, 20))).toBe(0xffff);
  });
});

describe('fragTimeline', () => {
  const states = resolveStates(fragTimeline({ size: 4000, mtu: 1500 }));

  it('datagram, MTU, iki parça, son parça ve birleştirme adımları', () => {
    expect(fragTimeline({ size: 4000, mtu: 1500 }).steps.map((s) => s.id)).toEqual(['datagram', 'mtu', 'parca-1', 'parca-2', 'son', 'birlestirme']);
    expect(fragTimeline({ size: 1000, mtu: 1500 }).steps.map((s) => s.id)).toEqual(['datagram', 'sigar']);
  });

  it('her parçada değişen alanlar işaretlenir', () => {
    expect(headerOf(states[2] ?? {})?.changed.slice().sort()).toEqual(['csum', 'flags', 'totlen']);
    expect(headerOf(states[3] ?? {})?.changed.slice().sort()).toEqual(['csum', 'offset']);
    expect(headerOf(states[4] ?? {})?.changed.slice().sort()).toEqual(['csum', 'flags', 'offset', 'totlen']);
  });

  it('tablo, veri çubuğu ve tcpdump parça parça dolar', () => {
    expect(tableOf(states[4] ?? {})?.rows).toEqual([
      ['1', '1500', '1', '0', '0-1479'],
      ['2', '1500', '1', '185', '1480-2959'],
      ['3', '1040', '0', '370', '2960-3979'],
    ]);
    expect(barOf(states[3] ?? {})?.parts.map((p) => p.state)).toEqual(['done', 'current', 'planned']);
    expect(barOf(states[5] ?? {})?.parts.every((p) => p.state === 'joined')).toBe(true);
    const dump = terminals(states[4] ?? {})[0]?.lines ?? [];
    expect(dump).toContain('IP (tos 0x0, ttl 64, id 777, offset 1480, flags [+], proto ICMP (1), length 1500)');
    expect(dump).toContain('IP (tos 0x0, ttl 64, id 777, offset 2960, flags [none], proto ICMP (1), length 1040)');
    expect(dump[0]).toBe('$ ping -c 1 -M dont -s 3972 203.0.113.80');
  });
});

describe('başlık kutuları', () => {
  const cells = headerCells(datagramFrame({ more: false, offset: 0, length: 100 }), 0);

  it('masaüstünde 32 bitlik satırlar: beş satır, her adres tek kutu', () => {
    const boxes = cellBoxes(cells, HEADER_WIDE);
    expect(new Set(boxes.map((b) => b.rect.y)).size).toBe(5);
    expect(boxes.filter((b) => b.id === 'src')).toHaveLength(1);
  });

  it('telefonda 16 bitlik satırlar: adres iki satır yüksekliğinde tek kutu, ad ve değer birlikte', () => {
    const src = cellBoxes(cells, HEADER_NARROW).filter((b) => b.id === 'src');
    expect(src).toHaveLength(1);
    expect(src[0]?.rect.height).toBe(2 * HEADER_NARROW.rowHeight);
    expect(src[0]?.showName && src[0]?.showValue).toBe(true);
    expect((src[0]?.valueY ?? 0) - (src[0]?.nameY ?? 0)).toBeLessThan(HEADER_NARROW.rowHeight);
  });
});
