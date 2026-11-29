import { describe, expect, it } from 'vitest';
import { encodeFrame, FrameError, frameView, onesComplementSum, type FrameSpec } from '../src/lib/cerceve.ts';

const discover: FrameSpec = [
  { layer: 'eth', values: { dst: 'ff:ff:ff:ff:ff:ff', src: 'a4:83:e7:2c:10:5b', type: 0x0800 } },
  { layer: 'ipv4', values: { verihl: 0x45, tos: 0x10, id: 0, flagsfrag: 0, ttl: 64, proto: 17, src: '0.0.0.0', dst: '255.255.255.255' } },
  { layer: 'udp', values: { sport: 68, dport: 67 } },
  {
    layer: 'dhcp',
    values: {
      msg: 'Discover',
      op: 1,
      htype: 1,
      hlen: 6,
      hops: 0,
      xid: 0x3903f326,
      secs: 0,
      flags: 0,
      ciaddr: '0.0.0.0',
      yiaddr: '0.0.0.0',
      siaddr: '0.0.0.0',
      giaddr: '0.0.0.0',
      chaddr: 'a4:83:e7:2c:10:5b',
      cookie: 0x63825363,
    },
  },
  { layer: 'dhcp-opt', values: { list: '53=1;55=1,3,6;255' } },
];

describe('UDP ve DHCP', () => {
  it('BOOTP sabit kısmı 236 bayt, sihirli sayıyla 240; seçenekler kod, uzunluk, değer', () => {
    const { bytes, spans } = encodeFrame(discover);
    const start = spans.find((s) => s.layer === 3 && s.field === 'op')?.start ?? 0;
    const cookie = spans.find((s) => s.layer === 3 && s.field === 'cookie');
    expect((cookie?.start ?? 0) - start).toBe(236);
    expect(bytes.slice(cookie?.end)).toEqual([53, 1, 1, 55, 3, 1, 3, 6, 255]);
    expect(bytes).toHaveLength(14 + 20 + 8 + 240 + 9);
  });

  it('UDP uzunluğu ve sağlama toplamı hesaplanır, sahte başlık protokol 17 ile', () => {
    const { bytes, computed } = encodeFrame(discover);
    expect(computed['2.length']).toBe(8 + 240 + 9);
    expect(computed['1.totlen']).toBe(20 + 8 + 240 + 9);
    const udp = bytes.slice(34);
    const pseudo = [...bytes.slice(26, 34), 0, 17, (udp.length >> 8) & 255, udp.length & 255];
    expect(onesComplementSum([...pseudo, ...udp])).toBe(0xffff);
    expect(onesComplementSum(bytes.slice(14, 34))).toBe(0xffff);
  });

  it('Wireshark satırları', () => {
    const view = frameView(discover, 'tr');
    expect(view.layers.map((l) => l.title)).toEqual([
      'Ethernet II, Src: a4:83:e7:2c:10:5b, Dst: ff:ff:ff:ff:ff:ff',
      'Internet Protocol Version 4, Src: 0.0.0.0, Dst: 255.255.255.255',
      'User Datagram Protocol, Src Port: 68, Dst Port: 67',
      'Dynamic Host Configuration Protocol (Discover)',
      'DHCP Options',
    ]);
    const lines = view.layers.flatMap((l) => l.fields.map((f) => f.line));
    expect(lines).toContain('Message type: Boot Request (1)');
    expect(lines).toContain('Hardware type: Ethernet (0x01)');
    expect(lines).toContain('Transaction ID: 0x3903f326');
    expect(lines).toContain('Bootp flags: 0x0000 (Unicast)');
    expect(lines).toContain('Server host name: not given');
    expect(lines).toContain('Magic cookie: DHCP (0x63825363)');
    expect(lines).toContain('Option: (53) DHCP Message Type (Discover)');
    expect(lines).toContain('Option: (55) Parameter Request List (1,3,6)');
    expect(lines).toContain('Option: (255) End');
    expect(lines).toContain('Protocol: UDP (17)');
  });

  it('hatalı seçenekleri reddeder', () => {
    const withList = (list: string): FrameSpec => discover.map((l, i) => (i === 4 ? { layer: 'dhcp-opt', values: { list } } : l));
    expect(() => encodeFrame(withList('53=9;255'))).toThrow(/mesaj türü/);
    expect(() => encodeFrame(withList('99=1;255'))).toThrow(/bilinmeyen seçenek/);
    expect(() => encodeFrame(withList('50=192.168.1.300;255'))).toThrow(FrameError);
    expect(() => encodeFrame(withList(''))).toThrow(/seçenek listesi/);
  });
});
