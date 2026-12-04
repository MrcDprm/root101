import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { ENCAP_LESSON, encapsulation, type EncapParams } from '../src/lib/kapsulleme.ts';

const last = (p: EncapParams) => {
  const run = encapsulation(p);
  const states = resolveStates(run.timeline);
  return { run, end: states[states.length - 1] ?? {}, states };
};

describe('kapsülleme deneyi', () => {
  it('ders protokollerinde boylar eski konudakiyle aynı: 133 bayt, Wireshark 129', () => {
    const { run } = last(ENCAP_LESSON);
    expect(run.stack.blocks.map((b) => [b.id, b.bytes])).toEqual([
      ['eth', 14],
      ['ip', 20],
      ['tcp', 20],
      ['http', 75],
      ['fcs', 4],
    ]);
    expect(run.vars.cerceve).toBe('133');
    expect(run.vars.wireshark).toBe('129');
    expect(encodeFrame(run.frames.cerceve ?? []).bytes).toHaveLength(129);
  });

  it.each([
    [{ app: 'dns', ip: 4 }, ['eth', 'ip', 'udp', 'dns', 'fcs'], [14, 20, 8, 29, 4], 75],
    [{ app: 'http', ip: 6 }, ['eth', 'ip6', 'tcp', 'http', 'fcs'], [14, 40, 20, 79, 4], 157],
    [{ app: 'dns', ip: 6 }, ['eth', 'ip6', 'udp', 'dns', 'fcs'], [14, 40, 8, 29, 4], 95],
  ] as const)('%o: bloklar ve toplam boy doğru', (p, ids, bytes, total) => {
    const { run } = last(p);
    expect(run.stack.blocks.map((b) => b.id)).toEqual(ids);
    expect(run.stack.blocks.map((b) => b.bytes)).toEqual(bytes);
    expect(run.stack.dataBlock).toBe(ids[3]);
    expect(run.vars.cerceve).toBe(String(total));
    expect(run.vars.wireshark).toBe(String(total - 4));
    expect(encodeFrame(run.frames.cerceve ?? []).bytes).toHaveLength(total - 4);
  });

  it('IP başlığı içerideki protokolü doğru numarayla gösterir, Ethernet türü IP sürümüne uyar', () => {
    for (const p of [ENCAP_LESSON, { app: 'dns', ip: 4 }, { app: 'http', ip: 6 }, { app: 'dns', ip: 6 }] as const) {
      const frame = encapsulation(p).frames.cerceve ?? [];
      const ip = frame[1]?.values ?? {};
      expect(p.ip === 6 ? ip.nh : ip.proto).toBe(p.app === 'dns' ? 17 : 6);
      expect(frame[0]?.values.type).toBe(p.ip === 6 ? 0x86dd : 0x0800);
      expect(encapsulation(p).vars.protoNo).toBe(p.app === 'dns' ? '17' : '6');
    }
  });

  it('Wireshark paneli seçilen protokolleri gösterir', () => {
    const titles = (p: EncapParams) => frameView(encapsulation(p).frames.cerceve ?? [], 'tr').layers.map((l) => l.title);
    const dns6 = titles({ app: 'dns', ip: 6 });
    expect(dns6[1]).toContain('Internet Protocol Version 6, Src: 2001:db8:1::10, Dst: 2001:db8:1::50');
    expect(dns6[2]).toContain('User Datagram Protocol, Src Port: 53211, Dst Port: 53');
    expect(dns6[3]).toBe('Domain Name System (query)');
    expect(titles(ENCAP_LESSON)[3]).toBe('Hypertext Transfer Protocol');
  });

  it('HTTP isteğindeki Host, IPv6 adresini köşeli parantez içinde yazar', () => {
    const frame = encapsulation({ app: 'http', ip: 6 }).frames.cerceve ?? [];
    expect(String(frame[3]?.values.text)).toContain('Host: [2001:db8:1::50]\r\n');
  });

  it('terminaller seçilen programları ve adresleri gösterir', () => {
    const { end } = last({ app: 'dns', ip: 6 });
    expect(end['terminal-istemci']?.title).toBe('dig');
    expect(String(end['terminal-istemci']?.text)).toContain('$ dig +qr +noedns +noadflag @2001:db8:1::50 example.com');
    expect(end['terminal-sunucu']?.title).toBe('dnsmasq');
    expect(String(end['terminal-sunucu']?.text)).toContain('query[A] example.com from 2001:db8:1::10');
    const http = last(ENCAP_LESSON).end;
    expect(String(http['terminal-sunucu']?.text)).toContain('192.168.1.10 - - [29/Nov/2026:18:04:11 +0300] "GET / HTTP/1.1" 200');
  });

  it('istemci terminalinde işaretli satır gönderilen isteğin ilk satırıdır', () => {
    for (const p of [ENCAP_LESSON, { app: 'dns', ip: 4 }] as const) {
      const step = last(p).states[0] ?? {};
      const term = step['terminal-istemci'] ?? {};
      const line = String(term.text).split('\n')[Number(term.highlight)];
      expect(line).toBe(p.app === 'dns' ? ';example.com.                  IN      A' : '> GET / HTTP/1.1');
    }
  });

  it('her adımda yalnızca o protokollerin blokları görünür', () => {
    const { states } = last({ app: 'dns', ip: 6 });
    const blocks = new Set(states.flatMap((s) => Object.values(s).filter((e) => e.kind === 'block').map((e) => String(e.block))));
    expect([...blocks].sort()).toEqual(['dns', 'eth', 'fcs', 'ip6', 'udp']);
  });
});
