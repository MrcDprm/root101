import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView, onesComplementSum, type FrameSpec } from '../src/lib/cerceve.ts';

const ip = (src: string, dst: string) => ({ layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x2b11, flagsfrag: 0x4000, ttl: 64, proto: 17, src, dst } });
const query: FrameSpec = [
  { layer: 'eth', values: { dst: 'c8:d3:ff:41:7a:02', src: 'a4:83:e7:2c:10:5b', type: 0x0800 } },
  ip('192.168.1.10', '192.168.1.1'),
  { layer: 'udp', values: { sport: 53211, dport: 53 } },
  { layer: 'dns', values: { msg: 'query', id: 0x8f3a, flags: 0x0100, qd: 1, an: 0, ns: 0, ar: 0 } },
  { layer: 'dns-rr', values: { list: 'q:example.com:A' } },
];
const response: FrameSpec = [
  { layer: 'eth', values: { dst: 'a4:83:e7:2c:10:5b', src: 'c8:d3:ff:41:7a:02', type: 0x0800 } },
  ip('192.168.1.1', '192.168.1.10'),
  { layer: 'udp', values: { sport: 53, dport: 53211 } },
  { layer: 'dns', values: { msg: 'response', id: 0x8f3a, flags: 0x8180, qd: 1, an: 1, ns: 0, ar: 0 } },
  { layer: 'dns-rr', values: { list: 'q:example.com:A;a:example.com:A:300:203.0.113.10' } },
];

describe('DNS', () => {
  it('soru 29, cevap 45 bayt; tcpdump da bu uzunlukları yazar', () => {
    expect(encodeFrame(query).computed['2.length']).toBe(8 + 29);
    expect(encodeFrame(response).computed['2.length']).toBe(8 + 45);
  });

  it('ad, parça uzunluklarıyla kodlanır; cevaptaki ad c0 0c göstergesidir', () => {
    const { bytes } = encodeFrame(response);
    const dns = bytes.slice(42);
    expect(dns.slice(12, 25)).toEqual([7, ...'example'.split('').map((c) => c.charCodeAt(0)), 3, 99, 111, 109, 0]);
    expect(dns.slice(29, 31)).toEqual([0xc0, 0x0c]);
    expect(dns.slice(-4)).toEqual([203, 0, 113, 10]);
  });

  it('UDP sağlama toplamı doğru', () => {
    const { bytes } = encodeFrame(response);
    const udp = bytes.slice(34);
    expect(onesComplementSum([...bytes.slice(26, 34), 0, 17, 0, udp.length, ...udp])).toBe(0xffff);
  });

  it('Wireshark satırları', () => {
    const lines = frameView(response, 'tr').layers.flatMap((l) => [l.title, ...l.fields.map((f) => f.line)]);
    expect(lines).toContain('Domain Name System (response)');
    expect(lines).toContain('Flags: 0x8180 Standard query response, No error');
    expect(lines).toContain('example.com: type A, class IN, ttl 300, addr 203.0.113.10');
    expect(frameView(query, 'en').layers.at(-1)?.title).toBe('Queries');
  });

  it('hatalı kayıtları reddeder', () => {
    const withList = (list: string): FrameSpec => query.map((l, i) => (i === 4 ? { layer: 'dns-rr', values: { list } } : l));
    expect(() => encodeFrame(withList('q:example.com:MX'))).toThrow(/desteklenmeyen/);
    expect(() => encodeFrame(withList('q:exa mple.com:A'))).toThrow(/geçersiz alan adı/);
    expect(() => encodeFrame(withList('x:example.com:A'))).toThrow(/bilinmeyen kayıt/);
  });
});
