import { describe, expect, it } from 'vitest';
import { encodeFrame, fieldLine, FrameError, frameView, hexRows, LAYERS, type FrameSpec } from '../src/lib/cerceve.ts';

const request: FrameSpec = [
  { layer: 'eth', values: { dst: 'ff:ff:ff:ff:ff:ff', src: 'a4:83:e7:2c:10:5b', type: 0x0806 } },
  {
    layer: 'arp',
    values: { htype: 1, ptype: 0x0800, hlen: 6, plen: 4, opcode: 1, sha: 'a4:83:e7:2c:10:5b', spa: '192.168.1.10', tha: '00:00:00:00:00:00', tpa: '192.168.1.20' },
  },
];

const hex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ');

describe('encodeFrame', () => {
  it('ARP isteğini RFC 826 ve Ethernet II düzeninde baytlara çevirir', () => {
    const { bytes } = encodeFrame(request);
    expect(bytes).toHaveLength(42);
    expect(hex(bytes)).toBe(
      'ff ff ff ff ff ff a4 83 e7 2c 10 5b 08 06 ' +
        '00 01 08 00 06 04 00 01 a4 83 e7 2c 10 5b c0 a8 01 0a 00 00 00 00 00 00 c0 a8 01 14',
    );
  });

  it('her alanın bayt aralığını verir', () => {
    const { spans } = encodeFrame(request);
    expect(spans.find((s) => s.field === 'type')).toEqual({ layer: 0, field: 'type', start: 12, end: 14 });
    expect(spans.find((s) => s.field === 'tpa')).toEqual({ layer: 1, field: 'tpa', start: 38, end: 42 });
  });

  it('hatalı değerleri açık mesajla reddeder', () => {
    const withValue = (layer: number, key: string, v: string | number): FrameSpec =>
      request.map((l, i) => (i === layer ? { ...l, values: { ...l.values, [key]: v } } : l));
    expect(() => encodeFrame(withValue(0, 'dst', 'ff:ff:ff'))).toThrow(/geçersiz MAC/);
    expect(() => encodeFrame(withValue(0, 'src', 'zz:83:e7:2c:10:5b'))).toThrow(FrameError);
    expect(() => encodeFrame(withValue(1, 'spa', '192.168.1.300'))).toThrow(/geçersiz IPv4/);
    expect(() => encodeFrame(withValue(1, 'tpa', '192.168.1'))).toThrow(/geçersiz IPv4/);
    expect(() => encodeFrame(withValue(1, 'hlen', 256))).toThrow(/sığmayan/);
    expect(() => encodeFrame(withValue(1, 'opcode', -1))).toThrow(/sığmayan/);
    expect(() => encodeFrame(withValue(1, 'opcode', 1.5))).toThrow(/sığmayan/);
    expect(() => encodeFrame([{ layer: 'eth', values: { dst: 'ff:ff:ff:ff:ff:ff' } }])).toThrow(/değer eksik/);
    expect(() => encodeFrame([{ layer: 'xyz', values: {} }])).toThrow(/Bilinmeyen katman/);
  });
});

describe('fieldLine ve frameView', () => {
  it('Wireshark satırlarını üretir', () => {
    const [dst, , type] = LAYERS.eth?.fields ?? [];
    const opcode = LAYERS.arp?.fields.find((f) => f.key === 'opcode');
    expect(dst && fieldLine(dst, 'ff:ff:ff:ff:ff:ff')).toBe('Destination: Broadcast (ff:ff:ff:ff:ff:ff)');
    expect(type && fieldLine(type, 0x0806)).toBe('Type: ARP (0x0806)');
    expect(opcode && fieldLine(opcode, 2)).toBe('Opcode: reply (2)');
  });

  it('panel görünümünde katman başlıkları ve alan açıklamaları dile göre gelir', () => {
    const tr = frameView(request, 'tr');
    const en = frameView(request, 'en');
    expect(tr.layers.map((l) => l.title)).toEqual([
      'Ethernet II, Src: a4:83:e7:2c:10:5b, Dst: ff:ff:ff:ff:ff:ff',
      'Address Resolution Protocol (request)',
    ]);
    expect(tr.layers[1]?.fields).toHaveLength(9);
    expect(tr.layers[0]?.fields[0]?.note).not.toBe(en.layers[0]?.fields[0]?.note);
    expect(JSON.parse(JSON.stringify(tr))).toEqual(tr);
  });
});

describe('hexRows', () => {
  it('16 baytlık satırlara böler ve ofseti onaltılık yazar', () => {
    const rows = hexRows(encodeFrame(request).bytes);
    expect(rows.map((r) => r.offset)).toEqual(['0000', '0010', '0020']);
    expect(rows[2]?.cells).toHaveLength(10);
  });

  it('dar ekran için satır başına 8 bayt verir', () => {
    const rows = hexRows(encodeFrame(request).bytes, 8);
    expect(rows.map((r) => r.offset)).toEqual(['0000', '0008', '0010', '0018', '0020', '0028']);
    expect(rows[5]?.cells).toHaveLength(2);
  });
});
