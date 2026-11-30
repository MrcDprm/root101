import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView, onesComplementSum } from '../src/lib/cerceve.ts';
import { topics } from '../icerik/index.ts';

describe('ICMP', () => {
  const topic = topics.find((t) => t.slug === 'icmp-traceroute');
  const frames = topic && topic.kind === 'sira' ? (topic.frames ?? {}) : {};

  it('Time Exceeded eski paketi içinde taşır, sağlama toplamı tutar', () => {
    const frame = frames['zaman-asimi'];
    if (!frame) throw new Error('çerçeve yok');
    const { bytes } = encodeFrame(frame);
    // Ethernet 14, dış IP 20, ICMP 8, eski IP 20, eski UDP 8, eski veri 32.
    expect(bytes.length).toBe(14 + 20 + 8 + 20 + 8 + 32);
    const icmp = bytes.slice(34);
    expect(icmp[0]).toBe(11);
    expect(onesComplementSum(icmp)).toBe(0xffff);
    // Eski paketin Total Length alanı kendi uzunluğunu, 60'ı gösterir.
    expect((bytes[44] ?? 0) * 256 + (bytes[45] ?? 0)).toBe(60);
  });

  it('Wireshark satırı türün adını yazar', () => {
    const frame = frames['port-ic'];
    if (!frame) throw new Error('çerçeve yok');
    const icmp = frameView(frame, 'tr').layers[2];
    expect(icmp?.fields[0]?.line).toBe('Type: Destination unreachable (3)');
  });
});
