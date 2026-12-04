import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { DATA, encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { encapsulation } from '../src/lib/kapsulleme.ts';
import { osi, osiFrame, OSI_LESSON, type OsiParams } from '../src/lib/osi.ts';
import { labVariants, sameLab, stackLever, type StackLab } from '../src/lib/yigin-deney.ts';

const end = (p: OsiParams) => {
  const run = osi(p);
  const states = resolveStates(run.timeline);
  return { run, states, last: states[states.length - 1] ?? {} };
};

// Panelde bir katmanın satırları, alan kimliğiyle: tcp.dport gibi.
const lines = (p: OsiParams, layer: number) => {
  const view = frameView(osiFrame(p), 'tr').layers[layer];
  return Object.fromEntries((view?.fields ?? []).map((f) => [f.id.split('.')[1], f.line]));
};
const changed = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]);

describe('OSI modeli', () => {
  it('ders HTTPS ve IPv4: TLS kaydı isteğin 17 bayt fazlası ve 5 baytlık başlık', () => {
    const { run } = end(OSI_LESSON);
    expect(run.stack.layers).toEqual(['uygulama', 'sunum', 'oturum', 'tasima', 'ag', 'bag', 'fiziksel']);
    expect(run.stack.blocks.map((b) => [b.id, b.bytes, b.layer])).toEqual([
      ['eth', 14, 'bag'],
      ['ip', 20, 'ag'],
      ['tcp', 20, 'tasima'],
      ['tls', 97, 'sunum'],
      ['http', 75, 'uygulama'],
      ['fcs', 4, 'bag'],
    ]);
    expect(run.vars.kayit).toBe('97');
    expect(run.vars.sifreli).toBe('92');
    expect(run.vars.wireshark).toBe('151');
    expect(run.vars.cerceve).toBe('155');
    expect(encodeFrame(run.frames.cerceve ?? []).bytes).toHaveLength(151);
  });

  it('TLS kapalıyken istek kapsüllemedeki HTTP isteğiyle aynı boyda ve sunum katmanı blok eklemez', () => {
    const { run } = end({ tls: false, ip: 4 });
    expect(run.stack.blocks.map((b) => b.id)).toEqual(['eth', 'ip', 'tcp', 'http', 'fcs']);
    expect(run.stack.blocks.find((b) => b.id === 'http')?.bytes).toBe(encapsulation({ app: 'http', ip: 4 }).stack.blocks.find((b) => b.id === 'http')?.bytes);
    expect(run.vars.wireshark).toBe('129');
  });

  it('Wireshark TLS kaydını gösterir, HTTP isteğini göstermez', () => {
    const view = frameView(osiFrame(OSI_LESSON), 'tr');
    expect(view.layers.map((l) => l.title)).toEqual([
      expect.stringContaining('Ethernet II'),
      expect.stringContaining('Internet Protocol Version 4'),
      expect.stringContaining('Transmission Control Protocol'),
      'Transport Layer Security, TLSv1.3 Record Layer: Application Data Protocol: Hypertext Transfer Protocol',
      'Encrypted Application Data',
    ]);
    expect(view.layers[3]?.fields.map((f) => f.line)).toEqual(['Opaque Type: Application Data (23)', 'Version: TLS 1.2 (0x0303)', 'Length: 92']);
    expect(view.layers[4]?.fields).toHaveLength(1);
    expect(view.layers[4]?.fields[0]?.line).toMatch(/^Data: [0-9a-f]{24}…$/);
    // Şifreli baytların içinde isteğin metni geçmez.
    const text = String.fromCharCode(...view.bytes);
    expect(text).not.toContain('GET /');
    expect(text).not.toContain('Host:');
    expect(frameView(osiFrame({ tls: false, ip: 4 }), 'tr').layers[3]?.fields[0]?.line).toBe('GET / HTTP/1.1\\r\\n');
  });

  it('ham baytlı verinin satırı yalnızca veri 12 bayttan uzunsa üç noktayla biter', () => {
    const line = (n: number) =>
      frameView([{ layer: DATA, values: { bytes: Array.from({ length: n }, (_, i) => i + 1).join(','), field: 'Data' } }], 'tr').layers[0]?.fields[0]?.line;
    expect(line(8)).toBe('Data: 0102030405060708');
    expect(line(12)).toBe('Data: 0102030405060708090a0b0c');
    expect(line(13)).toBe('Data: 0102030405060708090a0b0c…');
  });

  it('şifreli baytlar her derlemede aynı ve tek bir değerin tekrarı değil', () => {
    const a = encodeFrame(osiFrame(OSI_LESSON)).bytes.slice(59);
    expect(encodeFrame(osiFrame(OSI_LESSON)).bytes.slice(59)).toEqual(a);
    expect(new Set(a).size).toBeGreaterThan(40);
  });

  // OSI'nin asıl fikri: bir katman değişince diğerleri aynı kalır; yalnızca hesaplanan uzunluk ve sağlama toplamları değişir.
  it('TLS kapanınca Ethernet aynı kalır, IP ve TCP başlıklarında yalnızca uzunluk, sağlama toplamı ve hedef port değişir', () => {
    const on = OSI_LESSON;
    const off = { ...OSI_LESSON, tls: false };
    expect(changed(lines(on, 0), lines(off, 0))).toEqual([]);
    expect(changed(lines(on, 1), lines(off, 1))).toEqual(['totlen', 'csum']);
    expect(changed(lines(on, 2), lines(off, 2))).toEqual(['dport', 'csum']);
    expect(lines(on, 2).dport).toContain('443');
    expect(lines(off, 2).dport).toContain('80');
  });

  it('IPv6 kullanılınca TLS kaydının yapısı aynı kalır, Ethernet türü 0x86dd olur', () => {
    const v6 = { ...OSI_LESSON, ip: 6 } as const;
    expect(Object.keys(lines(v6, 3))).toEqual(Object.keys(lines(OSI_LESSON, 3)));
    expect(changed(lines(OSI_LESSON, 0), lines(v6, 0))).toEqual(['type']);
    expect(osi(v6).stack.blocks.map((b) => [b.id, b.bytes])).toEqual([
      ['eth', 14],
      ['ip6', 40],
      ['tcp', 20],
      ['tls', 101],
      ['http', 79],
      ['fcs', 4],
    ]);
  });

  it('terminaller: HTTPS isteği curl --http1.1 ile, işaretli satır GET satırı', () => {
    for (const tls of [true, false]) {
      const { run, states } = end({ tls, ip: 4 });
      const sent = states[0]?.['terminal-istemci'];
      const text = String(sent?.text).split('\n');
      expect(text[Number(sent?.highlight)]).toBe('> GET / HTTP/1.1');
      expect(text[0]).toBe(tls ? '$ curl -v --http1.1 --cacert ca.pem https://192.168.1.50/' : '$ curl -v http://192.168.1.50/');
      expect(text.some((l) => l.includes('TLSv1.3'))).toBe(tls);
      expect(run.vars.url).toBe(`${tls ? 'https' : 'http'}://192.168.1.50/`);
    }
    expect(String(end({ tls: true, ip: 6 }).states[0]?.['terminal-istemci']?.text)).toContain('https://[2001:db8:1::50]/');
  });

  it('adımlar: TLS varsa sunumda HTTP isteği TLS kaydına döner, alıcıda geri HTTP isteği olur', () => {
    const { run, states, last } = end(OSI_LESSON);
    const ids = run.timeline.steps.map((s) => s.id);
    expect(ids).toHaveLength(14);
    const blocksAt = (id: string) =>
      Object.values(states[ids.indexOf(id)] ?? {})
        .filter((e) => e.kind === 'block')
        .map((e) => `${String(e.block)}:${String(e.state)}`);
    expect(blocksAt('uygulama')).toEqual(['http:new']);
    expect(blocksAt('sunum')).toEqual(['tls:new']);
    expect(blocksAt('oturum')).toEqual(['tls:normal']);
    expect(blocksAt('alici-sunum')).toEqual(['tls:read']);
    expect(Object.values(last).filter((e) => e.kind === 'block').map((e) => `${String(e.block)}:${String(e.state)}`)).toEqual(['http:read']);
  });

  it('TLS yoksa sunum ve oturum adımlarının kimliği farklı, diğerleri aynı', () => {
    const a = osi(OSI_LESSON).timeline.steps.map((s) => s.id);
    const b = osi({ ...OSI_LESSON, tls: false }).timeline.steps.map((s) => s.id);
    expect(a.filter((id, i) => id !== b[i])).toEqual(['sunum', 'oturum', 'alici-oturum', 'alici-sunum']);
    expect(b.filter((id) => id.endsWith('-duz'))).toEqual(['sunum-duz', 'oturum-duz', 'alici-oturum-duz', 'alici-sunum-duz']);
  });
});

describe('yığın deneyinin kaldıraçları', () => {
  const lesson: StackLab = { model: 'osi', params: OSI_LESSON };

  it('OSI: sunum katmanında TLS, ağ katmanında IP sürümü değişir; diğer katmanlarda düğme yok', () => {
    expect(stackLever(lesson, 'sunum')).toEqual({ label: 'osiToHttp', next: { model: 'osi', params: { tls: false, ip: 4 } } });
    expect(stackLever({ model: 'osi', params: { tls: false, ip: 6 } }, 'sunum')?.label).toBe('osiToHttps');
    expect(stackLever(lesson, 'ag')).toEqual({ label: 'encapToIpv6', next: { model: 'osi', params: { tls: true, ip: 6 } } });
    expect(['uygulama', 'oturum', 'tasima', 'bag', 'fiziksel', undefined].map((l) => stackLever(lesson, l))).toEqual([null, null, null, null, null, null]);
  });

  it('kapsülleme: uygulama ve taşımada protokol, ağda IP sürümü; sunum katmanı yok', () => {
    const encap: StackLab = { model: 'kapsulleme', params: { app: 'http', ip: 4 } };
    expect(stackLever(encap, 'tasima')).toEqual({ label: 'encapToDns', next: { model: 'kapsulleme', params: { app: 'dns', ip: 4 } } });
    expect(stackLever(encap, 'ag')?.label).toBe('encapToIpv6');
    expect(stackLever(encap, 'sunum')).toBeNull();
  });

  it('ders ve deney karşılaştırması, bütün birleşimler', () => {
    expect(sameLab(lesson, { model: 'osi', params: { ip: 4, tls: true } })).toBe(true);
    expect(sameLab(lesson, { model: 'osi', params: { tls: false, ip: 4 } })).toBe(false);
    expect(sameLab(lesson, { model: 'kapsulleme', params: { app: 'http', ip: 4 } })).toBe(false);
    expect(labVariants(lesson)).toHaveLength(4);
    expect(labVariants(lesson).filter((l) => sameLab(l, lesson))).toHaveLength(1);
  });
});
