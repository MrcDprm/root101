import { describe, expect, it } from 'vitest';
import { encodeFrame, fieldLine, FrameError, frameView, hexRows, LAYERS, onesComplementSum, type FrameSpec } from '../src/lib/cerceve.ts';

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

// İstemciden sunucuya giden SYN: Ethernet, IPv4 ve MSS seçenekli TCP.
const syn: FrameSpec = [
  { layer: 'eth', values: { dst: 'c8:d3:ff:41:7a:02', src: 'a4:83:e7:2c:10:5b', type: 0x0800 } },
  { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x1c46, flagsfrag: 0x4000, ttl: 64, proto: 6, src: '192.168.1.10', dst: '203.0.113.80' } },
  { layer: 'tcp-mss', values: { sport: 51514, dport: 80, seq: 3912500000, ack: 0, flags: 0x002, win: 64240, urg: 0, opt: 0x020405b4 } },
];
const ack: FrameSpec = [
  syn[0] as FrameSpec[number],
  { ...(syn[1] as FrameSpec[number]), values: { ...syn[1]?.values, id: 0x1c47 } },
  { layer: 'tcp', values: { sport: 51514, dport: 80, seq: 3912500001, ack: 1062400001, flags: 0x010, win: 502, urg: 0 } },
];

const sum16 = (bytes: readonly number[]) => onesComplementSum(bytes);
const pseudo = (bytes: readonly number[]) => [...bytes.slice(26, 34), 0, 6, 0, bytes.length - 34];

describe('IPv4 ve TCP', () => {
  it('SYN 58, saf ACK 54 bayttır; uzunluk ve başlık uzunluğu hesaplanır', () => {
    const s = encodeFrame(syn);
    const a = encodeFrame(ack);
    expect(s.bytes).toHaveLength(58);
    expect(a.bytes).toHaveLength(54);
    expect(s.computed['1.totlen']).toBe(44);
    expect(a.computed['1.totlen']).toBe(40);
    expect(s.computed['2.offflags']).toBe(0x6002);
    expect(a.computed['2.offflags']).toBe(0x5010);
  });

  it('IP başlığının sözcükleri sağlama toplamıyla birlikte 0xffff eder', () => {
    for (const f of [syn, ack]) expect(sum16(encodeFrame(f).bytes.slice(14, 34))).toBe(0xffff);
  });

  it('TCP sağlama toplamı sahte başlıkla birlikte 0xffff eder; adres değişince bozulur', () => {
    for (const f of [syn, ack]) {
      const { bytes } = encodeFrame(f);
      expect(sum16([...pseudo(bytes), ...bytes.slice(34)])).toBe(0xffff);
      const wrong = [...bytes];
      wrong[29] = 11;
      expect(sum16([...pseudo(wrong), ...wrong.slice(34)])).not.toBe(0xffff);
    }
  });

  it('elle yazılan değer hesaplanan alanı ezmez', () => {
    const forged: FrameSpec = syn.map((l, i) => (i === 1 ? { ...l, values: { ...l.values, totlen: 9999, csum: 1 } } : l));
    expect(encodeFrame(forged).bytes).toEqual(encodeFrame(syn).bytes);
  });

  it('TCP önünde IP katmanı yoksa ya da bayrak geçersizse reddeder', () => {
    expect(() => encodeFrame([syn[0] as FrameSpec[number], syn[2] as FrameSpec[number]])).toThrow(/IP katmanı/);
    const bad: FrameSpec = syn.map((l, i) => (i === 2 ? { ...l, values: { ...l.values, flags: 0x400 } } : l));
    expect(() => encodeFrame(bad)).toThrow(/geçersiz bayrak/);
  });

  it('Wireshark satırları hesaplanan değerleri gösterir', () => {
    const view = frameView(syn, 'tr');
    expect(view.layers.map((l) => l.title)).toEqual([
      'Ethernet II, Src: a4:83:e7:2c:10:5b, Dst: c8:d3:ff:41:7a:02',
      'Internet Protocol Version 4, Src: 192.168.1.10, Dst: 203.0.113.80',
      'Transmission Control Protocol, Src Port: 51514, Dst Port: 80, Flags: SYN',
    ]);
    const lines = view.layers.flatMap((l) => l.fields.map((f) => f.line));
    expect(lines).toContain('Type: IPv4 (0x0800)');
    expect(lines).toContain('Version: 4, Header Length: 20 bytes');
    expect(lines).toContain('Total Length: 44');
    expect(lines).toContain("Flags: 0x2, Don't fragment, Fragment Offset: 0");
    expect(lines).toContain('Protocol: TCP (6)');
    expect(lines).toContain('Header Length: 24 bytes, Flags: 0x002 (SYN)');
    expect(lines).toContain('Options: Maximum segment size: 1460 bytes');
    expect(frameView(ack, 'en').layers[2]?.fields.find((f) => f.id === '2.offflags')?.line).toBe('Header Length: 20 bytes, Flags: 0x010 (ACK)');
  });
});
