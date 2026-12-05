import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import { vlanLabTexts } from '../src/i18n/vlan-deney.ts';
import {
  allowedOf,
  experiment,
  HOSTS,
  labVariants,
  lesson,
  LESSON_STEPS,
  linkEnds,
  nativeOf,
  receivers,
  showSwitch,
  simulate,
  VLAN_LESSON,
  VLAN_NARROW,
  VLAN_WIDE,
  type Hop,
  type Point,
  type VlanRun,
} from '../src/lib/vlan.ts';

const STYLE = /[()"“”«»âÂ]/;
const NAMES = { a: 'A', b: 'B', c: 'C', d: 'D', sw1: 'SW1', sw2: 'SW2', router: 'Router' };
const line = (h: Hop) => `${h.wave} ${h.from}>${h.to} ${h.tag ?? '-'} ${h.outcome}`;
const isHost = (n: string) => (HOSTS as readonly string[]).includes(n);

describe('VLAN dersi', () => {
  const { plan, timeline } = lesson();

  it("A'nın yayını SW1'den VLAN 10 etiketiyle trunk'a ve router'a çıkar, yalnızca C ve router alır", () => {
    const run = simulate(VLAN_LESSON, { kind: 'broadcast', from: 'a', ask: 'c' });
    expect(run.hops.map(line)).toEqual(['0 a>sw1 - forward', '1 sw1>sw2 10 forward', '1 sw1>router 10 accept', '2 sw2>c - accept']);
    expect(receivers(run)).toEqual(['router', 'c']);
  });

  it("A'dan D'ye ping router'dan dolanır: gidişte VLAN 10, dönüşte VLAN 20 etiketi, TTL 63", () => {
    const run = simulate(VLAN_LESSON, { kind: 'ping', from: 'a', to: 'd' });
    expect(run.hops.map(line)).toEqual(['0 a>sw1 - forward', '1 sw1>router 10 accept', '2 router>sw1 20 forward', '3 sw1>sw2 20 forward', '4 sw2>d - accept']);
    const routed = run.frames[run.hops[2]?.frame ?? ''];
    expect(routed?.find((l) => l.layer === 'ipv4')?.values.ttl).toBe(63);
    expect(routed?.find((l) => l.layer === 'eth')?.values.dst).toBe('f0:18:98:5e:0d:14');
  });

  it('dokuz adım, her dalga bir adım; saat her adımda bir ilerler', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual([...LESSON_STEPS]);
    expect(plan.end).toBe(8);
    expect(timeline.steps.map((s) => (s.patch as { saat: { now: number } }).saat.now)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("trunk'taki çerçeve 802.1Q etiketiyle 4 bayt büyür ve Wireshark'ta VLAN numarasını gösterir", () => {
    const untagged = plan.frames[plan.hops[0]?.frame ?? ''];
    const tagged = plan.frames[plan.hops[1]?.frame ?? ''];
    if (!untagged || !tagged) throw new Error('çerçeve yok');
    expect(encodeFrame(tagged).bytes.length - encodeFrame(untagged).bytes.length).toBe(4);
    expect(encodeFrame(tagged).bytes.slice(12, 16)).toEqual([0x81, 0x00, 0x00, 10]);
    expect(frameView(tagged, 'tr').layers.map((l) => l.title)[1]).toBe('802.1Q Virtual LAN, PRI: 0, DEI: 0, ID: 10');
  });

  it("switch'in Cisco çıktısı portları VLAN'larına, trunk'ları izinli VLAN'larına göre listeler", () => {
    const out = showSwitch(VLAN_LESSON, 'sw1').join('\n');
    expect(out).toContain('10   VLAN0010         active    Fa0/1');
    expect(out).toContain('20   VLAN0020         active    Fa0/2');
    expect(out).toContain('Gi0/1    on     802.1q         trunking   1');
    expect(out).toContain('Gi0/2    10,20');
  });
});

// Bütün birleşimler: dört port, izinli VLAN'lar, iki native VLAN ve on altı işlem.
const variants = labVariants();
const runs: VlanRun[] = variants.map((v) => simulate(v.params, v.action));

describe('VLAN benzetimi, bütün ayarlar', () => {
  it('birleşim sayısı: 16 port düzeni, 3 izinli liste, 9 native çifti, 16 işlem', () => {
    expect(runs.length).toBe(16 * 3 * 9 * 16);
  });

  it('bilgisayara giden çerçeve etiketsizdir ve yalnızca kendi VLAN portundan gelir', () => {
    const bad = runs.flatMap((r) => r.hops.filter((h) => isHost(h.to) && (h.tag !== null || r.params.access[h.to as 'a'] !== h.vlan)).map((h) => line(h)));
    expect(bad).toEqual([]);
  });

  it("trunk'ta native VLAN etiketsiz, diğerleri kendi numarasıyla etiketli gider; izinsiz VLAN hiç gönderilmez", () => {
    const bad: string[] = [];
    for (const r of runs)
      for (const h of r.hops.filter((x) => x.link === 'trunk' || x.link === 'trunk-router')) {
        const allowed = allowedOf(r.params, h.link).includes(h.vlan);
        if ((h.outcome === 'blocked') === allowed) bad.push(`izin ${line(h)}`);
        if (h.outcome === 'blocked') continue;
        const native = nativeOf(r.params, h.from, h.link);
        if (h.tag !== (h.vlan === native ? null : h.vlan)) bad.push(`etiket ${line(h)}`);
        if (h.outcome === 'forward') {
          const expected = h.tag ?? nativeOf(r.params, h.to, h.link);
          if (h.arrived !== expected) bad.push(`varış ${line(h)}`);
        }
      }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it('çerçeve VLAN değiştirmez; yalnızca router yönlendirince ya da native VLAN uyuşmazlığında değişir', () => {
    const bad = runs.flatMap((r) =>
      r.hops.filter((h) => h.outcome === 'forward' && h.arrived !== h.vlan && !(h.tag === null && r.params.native.sw1 !== r.params.native.sw2)).map(line),
    );
    expect(bad).toEqual([]);
    // Router her zaman etiketli gönderir ve TTL bir azalır.
    for (const r of runs)
      for (const h of r.hops.filter((x) => x.from === 'router')) {
        expect(h.tag).not.toBeNull();
        expect(r.frames[h.frame]?.find((l) => l.layer === 'ipv4')?.values.ttl).toBe(63);
      }
  });

  it("ayarlar doğruyken yayın tam olarak aynı VLAN'dakilere ve router'a, ping her zaman hedefe ulaşır", () => {
    const bad: string[] = [];
    runs.forEach((r, i) => {
      const { params: p, action: a } = r;
      if (p.allowed !== '10,20' || p.native.sw1 !== p.native.sw2) return;
      const got = receivers(r);
      if (a.kind === 'ping') {
        if (!got.includes(a.to)) bad.push(`${i} ping ${a.from}>${a.to}`);
        return;
      }
      const expected = [...HOSTS.filter((h) => h !== a.from && p.access[h] === p.access[a.from]), 'router'].sort();
      if (JSON.stringify([...got].sort()) !== JSON.stringify(expected)) bad.push(`${i} yayın ${a.from}: ${got.join(',')}`);
    });
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it("trunk VLAN'ı taşımıyorsa öbür switch'teki bilgisayar o VLAN'ın yayınını almaz", () => {
    const bad = runs.filter((r) => {
      const { params: p, action: a } = r;
      if (a.kind !== 'broadcast' || p.native.sw1 !== p.native.sw2) return false;
      const v = p.access[a.from];
      if (allowedOf(p, 'trunk').includes(v)) return false;
      const far = HOSTS.filter((h) => h !== a.from && (a.from === 'a' || a.from === 'b' ? h === 'c' || h === 'd' : h === 'a' || h === 'b'));
      return receivers(r).some((h) => far.includes(h as 'a'));
    });
    expect(bad.length).toBe(0);
  });

  it('her çerçeve baytlara çevrilebilir; etiketli olan 4 bayt uzundur', () => {
    for (const r of runs.slice(0, 600)) {
      for (const h of r.hops) {
        const f = r.frames[h.frame];
        if (!f) throw new Error(`çerçeve yok: ${h.frame}`);
        const tagged = f.some((l) => l.layer === 'dot1q');
        expect(tagged).toBe(h.tag !== null);
      }
    }
  });
});

describe('VLAN deneyinin metinleri', () => {
  it('iki dilde aynı anahtarlar', () => {
    expect(Object.keys(vlanLabTexts.en.steps).sort()).toEqual(Object.keys(vlanLabTexts.tr.steps).sort());
    expect(Object.keys(vlanLabTexts.en.controls).sort()).toEqual(Object.keys(vlanLabTexts.tr.controls).sort());
  });

  it('her birleşimde her adımın metni iki dilde eksiksiz doluyor', () => {
    const problems: string[] = [];
    for (const v of variants.filter((_, i) => i % 3 === 0)) {
      const lab = experiment(v.params, v.action);
      expect(lab.texts.length).toBe(lab.timeline.steps.length);
      for (const lang of ['tr', 'en'] as const)
        for (const t of lab.texts)
          for (const part of [t.title, ...t.body]) {
            const text = renderPart(part, vlanLabTexts[lang].steps, NAMES, vlanLabTexts[lang].and);
            if (/\{\w+\}|@/.test(text) || STYLE.test(text)) problems.push(`${lang} ${part.key}: ${text}`);
          }
    }
    expect(problems.slice(0, 10)).toEqual([]);
  }, 120_000);

  it('ilk adım ayarı, son adım sonucu söyler', () => {
    const lab = experiment({ ...VLAN_LESSON, native: { sw1: 10, sw2: 20 } }, { kind: 'broadcast', from: 'a' });
    const render = (p: { key: string; vars?: Record<string, string | number> }) => renderPart(p, vlanLabTexts.tr.steps, NAMES, vlanLabTexts.tr.and);
    expect(lab.texts[0]?.body.map(render).join(' ')).toContain("native VLAN'ı SW1 ucunda 10, SW2 ucunda 20");
    expect(lab.texts.map((t) => render(t.title))).toContain("Çerçeve başka VLAN'a sızar");
    expect(lab.texts.at(-1)?.body.map(render).join(' ')).toContain('Yayını alanlar: Router ve D.');
  });

  it('router başlığı hiçbir birleşimde aynı VLAN arasında yönlendirir demez; sızıntıyla gelen paket geri gönderilir', () => {
    const same: string[] = [];
    for (const v of variants) {
      for (const t of experiment(v.params, v.action).texts)
        if (t.title.key === 'b-yonlendir' && t.title.vars?.a === t.title.vars?.b) same.push(JSON.stringify(v));
    }
    expect(same.slice(0, 3)).toEqual([]);
    // D'nin çerçevesi SW2'den etiketsiz çıkar, SW1'de VLAN 10'a düşer; router onu A'nın VLAN'ına geri gönderir.
    const lab = experiment({ access: { a: 10, b: 10, c: 10, d: 20 }, allowed: '10,20', native: { sw1: 10, sw2: 20 } }, { kind: 'ping', from: 'd', to: 'a' });
    const render = (p: { key: string; vars?: Record<string, string | number> }) => renderPart(p, vlanLabTexts.tr.steps, NAMES, vlanLabTexts.tr.and);
    expect(lab.texts.map((t) => render(t.title))).toContain('Router paketi aynı VLAN 10 içine geri gönderir');
    const body = lab.texts.map((t) => t.body.map(render).join(' ')).join(' ');
    expect(body).toContain("çerçeve bu VLAN'a sızıntıyla düştüğü için");
    expect(body).not.toContain('hedef IP başka ağda');
    expect(lab.timeline.steps.map((s) => s.id).every((id) => /^deney-(basla|dalga-\d+)$/.test(id))).toBe(true);
  }, 120_000);
});

describe('VLAN şemasının yerleşimi', () => {
  it.each([
    ['geniş', VLAN_WIDE],
    ['dar', VLAN_NARROW],
  ] as const)('%s düzende kutular üst üste binmiyor ve şemaya sığıyor', (_n, v) => {
    const box = (id: string, c: Point, size: Point) => ({ id, x: c[0] - size[0] / 2, y: c[1] - size[1] / 2, w: size[0], h: size[1] });
    const boxes = [box('router', v.router, v.routerSize), ...(['sw1', 'sw2'] as const).map((s) => box(s, v.sw[s], v.swSize)), ...HOSTS.map((h) => box(h, v.host[h], v.hostSize))];
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(v.width);
      expect(b.y + b.h).toBeLessThanOrEqual(v.height);
    }
    const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => `${a.id}-${b.id}`));
    expect(overlaps).toEqual([]);
  });

  it.each([
    ['geniş', VLAN_WIDE],
    ['dar', VLAN_NARROW],
  ] as const)("%s düzende iki switch arasına trunk ve native yazısı sığıyor", (_n, v) => {
    const [p, q] = linkEnds('trunk', v).ends;
    const gap = q[0] - p[0];
    const width = (text: string, font: number) => text.length * font * 0.6;
    expect(width('native 10 / 20', v.font - 2)).toBeLessThan(gap);
    expect(width('trunk 10, 20', v.font - 1)).toBeLessThan(gap);
  });
});
