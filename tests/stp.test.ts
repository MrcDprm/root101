import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import { stpLabTexts } from '../src/i18n/stp-deney.ts';
import {
  badgePoint,
  build,
  compareBridge,
  converge,
  COST,
  experiment,
  forwarding,
  lesson,
  LESSON_STEPS,
  linkEnds,
  LINKS,
  portId,
  portOn,
  PORTS,
  PRIORITIES,
  showSpanningTree,
  SPEEDS,
  STORM_WAVES,
  STP_LESSON,
  STP_NARROW,
  STP_WIDE,
  SWITCHES,
  type Hop,
  type LinkId,
  type Point,
  type Role,
  type StpParams,
  type SwitchId,
} from '../src/lib/stp.ts';

const STYLE = /[()"“”«»âÂ]/;
const NAMES = { a: 'A', b: 'B', s1: 'S1', s2: 'S2', s3: 'S3', s4: 'S4' };
const line = (h: Hop) => `${h.from}>${h.to}${h.copies > 1 ? `x${h.copies}` : ''} ${h.outcome}`;

// Deneyin bütün ayarları: 81 öncelik, 243 hız, kopuk kablo yok ya da beşinden biri.
function* allParams(stp = true): Generator<StpParams> {
  const prios = SWITCHES.reduce<Record<SwitchId, (typeof PRIORITIES)[number]>[]>((acc, s) => acc.flatMap((x) => PRIORITIES.map((v) => ({ ...x, [s]: v }))), [{} as Record<SwitchId, (typeof PRIORITIES)[number]>]);
  const speeds = LINKS.reduce<Record<LinkId, (typeof SPEEDS)[number]>[]>((acc, l) => acc.flatMap((x) => SPEEDS.map((v) => ({ ...x, [l]: v }))), [{} as Record<LinkId, (typeof SPEEDS)[number]>]);
  for (const priority of prios) for (const speed of speeds) for (const broken of [null, ...LINKS]) yield { priority, speed, broken, stp };
}

// 802.1D'nin sonucu, BPDU alışverişi olmadan: root en küçük Bridge ID, maliyetler en kısa yol, root port en ucuz
// komşu yönü, her kablonun designated ucu root'a daha yakın olan. Benzetim her ayarda bununla aynı olmalı.
function reference(p: StpParams): Record<SwitchId, Record<number, Role>> {
  const links = LINKS.filter((l) => l !== p.broken);
  const root = SWITCHES.reduce((a, b) => (compareBridge(p, a, b) <= 0 ? a : b));
  const dist: Record<string, number> = Object.fromEntries(SWITCHES.map((s) => [s, s === root ? 0 : Infinity]));
  for (let i = 0; i < SWITCHES.length; i++)
    for (const l of links) {
      const [a, b] = linkEnds(l);
      const c = COST[p.speed[l]];
      dist[a] = Math.min(dist[a] as number, (dist[b] as number) + c);
      dist[b] = Math.min(dist[b] as number, (dist[a] as number) + c);
    }
  const roles = Object.fromEntries(SWITCHES.map((s) => [s, Object.fromEntries(PORTS[s].map((x) => [x.n, x.link === p.broken ? 'disabled' : 'designated']))])) as Record<SwitchId, Record<number, Role>>;
  for (const s of SWITCHES) {
    if (s === root) continue;
    // Sıra: root'a maliyet, komşunun Bridge ID'si, komşunun port kimliği, kendi port kimliği.
    let best: { cost: number; nb: SwitchId; nbPort: number; own: number; n: number } | null = null;
    for (const l of links) {
      const [a, b] = linkEnds(l);
      if (a !== s && b !== s) continue;
      const nb = a === s ? b : a;
      const c = { cost: (dist[nb] as number) + COST[p.speed[l]], nb, nbPort: portId(portOn(nb, l)), own: portId(portOn(s, l)), n: portOn(s, l).n };
      if (!best || (c.cost - best.cost || compareBridge(p, c.nb, best.nb) || c.nbPort - best.nbPort || c.own - best.own) < 0) best = c;
    }
    if (best) roles[s][best.n] = 'root';
  }
  for (const l of links) {
    const [a, b] = linkEnds(l);
    const cmp = (dist[a] as number) - (dist[b] as number) || compareBridge(p, a, b) || portId(portOn(a, l)) - portId(portOn(b, l));
    const loser = cmp < 0 ? b : a;
    const port = portOn(loser, l).n;
    if (roles[loser][port] !== 'root') roles[loser][port] = 'blocked';
  }
  return roles;
}

describe('Spanning Tree dersi', () => {
  const { plan, timeline } = lesson();

  it('iki BPDU turunda ağaç kurulur: S1 root, S3 Gi0/3 ve S4 Gi0/2 bloklu', () => {
    expect(plan.waves.map((w) => w.kind)).toEqual(['bpdu', 'bpdu', 'roles', 'data', 'data', 'data', 'data', 'data']);
    expect(plan.waves[0]?.hops).toHaveLength(10);
    const { tree } = plan;
    expect(tree.root).toBe('s1');
    expect(tree.beliefs.s4).toMatchObject({ root: 's1', cost: 8 });
    expect(tree.beliefs.s4.rootPort?.peer).toBe('s2');
    expect(tree.roles.s3[3]).toBe('blocked');
    expect(tree.roles.s4[2]).toBe('blocked');
    expect(timeline.steps).toHaveLength(LESSON_STEPS.length);
  });

  it('ilk turdan sonra S4 root olarak S2yi sanır, ikinci turda S1i öğrenir', () => {
    expect(plan.waves[0]?.after.s4).toMatchObject({ root: 's2', cost: 4 });
    expect(plan.waves[1]?.after.s4).toMatchObject({ root: 's1', cost: 8 });
  });

  it("A'nın yayını ağaçtan gider, bloklu portlar onu atar, B tek kopya alır", () => {
    const data = plan.waves.filter((w) => w.kind === 'data').map((w) => w.hops.map(line));
    expect(data).toEqual([['a>s3 forward'], ['s3>s1 forward', 's3>s4 drop'], ['s1>s2 forward'], ['s2>s4 forward', 's2>s3 drop'], ['s4>b accept']]);
  });

  it('BPDU 802.3 çerçevesinde LLC ile gider ve Wireshark Root ID, maliyet ve port kimliğini gösterir', () => {
    const hop = plan.waves[1]?.hops.find((h) => h.from === 's2' && h.to === 's4') as Hop;
    const spec = plan.frames[hop.frame]!;
    const { bytes } = encodeFrame(spec);
    expect(bytes).toHaveLength(52);
    expect(bytes.slice(0, 6)).toEqual([0x01, 0x80, 0xc2, 0, 0, 0]);
    expect(bytes.slice(12, 17)).toEqual([0, 38, 0x42, 0x42, 0x03]);
    // Root ID 32768 + 1, S1'in MAC'i, maliyet 4, gönderen S2, port 0x8002.
    expect(bytes.slice(22, 24)).toEqual([0x80, 0x01]);
    expect(bytes.slice(30, 34)).toEqual([0, 0, 0, 4]);
    expect(bytes.slice(42, 44)).toEqual([0x80, 0x02]);
    const view = frameView(spec, 'tr');
    expect(view.layers.map((l) => l.title)).toEqual(['IEEE 802.3 Ethernet, Src: 00:1e:49:0a:22:02, Dst: 01:80:c2:00:00:00', 'Logical-Link Control, DSAP: Spanning Tree BPDU, SSAP: Spanning Tree BPDU', 'Spanning Tree Protocol']);
    const lines = view.layers.flatMap((l) => l.fields.map((f) => f.line));
    expect(lines).toContain('Length: 38');
    expect(lines).toContain('Root Bridge System ID: 00:1e:49:0a:11:00');
    expect(lines).toContain('Message Age: 1');
  });

  it('show spanning-tree çıktısı root portu, bloklu portu ve maliyeti gösterir', () => {
    const out = showSpanningTree(STP_LESSON, plan.tree, 's4');
    expect(out).toContain('             Cost        8');
    expect(out).toContain('Gi0/1               Root FWD 4         128.1    P2p');
    expect(out).toContain('Gi0/2               Altn BLK 4         128.2    P2p');
    expect(showSpanningTree(STP_LESSON, plan.tree, 's1')).toContain('             This bridge is the root');
    expect(showSpanningTree({ ...STP_LESSON, stp: false }, plan.tree, 's1')).toContain('No spanning tree instance exists.');
  });
});

describe('Spanning Tree benzetimi, bütün ayarlar', () => {
  it('BPDU alışverişinin sonucu her ayarda 802.1D kurallarıyla hesaplananla aynı', () => {
    const wrong: string[] = [];
    let n = 0;
    for (const p of allParams()) {
      n++;
      const tree = converge(p);
      const ref = reference(p);
      for (const s of SWITCHES)
        for (const port of PORTS[s]) {
          if (port.link === 'kablo-a' || port.link === 'kablo-b') continue;
          if (tree.roles[s][port.n] !== ref[s][port.n]) wrong.push(`${JSON.stringify(p)} ${s} ${port.name} ${tree.roles[s][port.n]} != ${ref[s][port.n]}`);
        }
      if (wrong.length > 3) break;
    }
    expect(wrong).toEqual([]);
    expect(n).toBe(81 * 243 * 6);
  }, 120_000);

  it("her switch'in tek root portu var, ağaçta döngü yok ve her BPDU turunda kanılar yalnızca iyileşir", () => {
    const problems: string[] = [];
    for (const p of allParams()) {
      const tree = converge(p);
      // Ağaç: iletim durumundaki switch kabloları tam olarak switch sayısı eksi bir.
      const forwardLinks = LINKS.filter((l) => l !== p.broken && linkEnds(l).every((s) => forwarding(p, tree, s, portOn(s, l))));
      if (forwardLinks.length !== SWITCHES.length - 1) problems.push(`${JSON.stringify(p)} ağaç ${forwardLinks.length}`);
      for (const s of SWITCHES) {
        const roots = PORTS[s].filter((x) => tree.roles[s][x.n] === 'root').length;
        if (roots !== (s === tree.root ? 0 : 1)) problems.push(`${JSON.stringify(p)} ${s} root port ${roots}`);
      }
      for (const r of tree.rounds)
        for (const s of SWITCHES) {
          const a = r.before[s];
          const b = r.after[s];
          if (compareBridge(p, b.root, a.root) > 0 || (b.root === a.root && b.cost > a.cost)) problems.push(`${JSON.stringify(p)} ${s} kötüleşti`);
        }
      if (problems.length > 3) break;
    }
    expect(problems).toEqual([]);
  }, 120_000);

  it('STP açıkken yayın her switche bir kez varır, B tek kopya alır; bloklu porttan çerçeve çıkmaz', () => {
    const problems: string[] = [];
    let i = 0;
    for (const p of allParams()) {
      if (i++ % 7 !== 0) continue;
      const run = build(p);
      const hops = run.waves.filter((w) => w.kind === 'data').flatMap((w) => w.hops);
      const arrived = hops.filter((h) => h.outcome === 'forward').map((h) => h.to);
      if ([...arrived].sort().join() !== ['s1', 's2', 's3', 's4'].join()) problems.push(`${JSON.stringify(p)} varış ${arrived.join()}`);
      if (hops.filter((h) => h.to === 'b').map((h) => h.copies).join() !== '1') problems.push(`${JSON.stringify(p)} B`);
      for (const h of hops) {
        if (h.from === 'a' || h.copies !== 1) continue;
        const sw = h.from as SwitchId;
        if (!forwarding(p, run.tree, sw, portOn(sw, h.link))) problems.push(`${JSON.stringify(p)} ${sw} bloklu porttan gönderdi`);
        const peer = h.to;
        if (peer === 'b') continue;
        const blocked = run.tree.roles[peer as SwitchId][portOn(peer as SwitchId, h.link).n] === 'blocked';
        if (blocked !== (h.outcome === 'drop')) problems.push(`${JSON.stringify(p)} ${peer} ${h.outcome}`);
      }
      if (problems.length > 3) break;
    }
    expect(problems).toEqual([]);
  }, 120_000);

  it('STP kapalıyken yayın fırtınası: kopyalar hiç bitmez, iki döngü varken çoğalır, B aynı yayını defalarca alır', () => {
    for (const broken of [null, ...LINKS]) {
      const run = build({ ...STP_LESSON, stp: false, broken });
      expect(run.waves).toHaveLength(STORM_WAVES);
      expect(run.rolesAt).toBeNull();
      const totals = run.waves.map((w) => w.hops.reduce((n, h) => n + h.copies, 0));
      // Tek döngüde iki kopya iki yönde döner ve sayı sabit kalır; iki döngü kesişince her turda artar.
      if (broken === null) expect(totals.at(-1)).toBeGreaterThan(totals[1] as number);
      else expect(totals.at(-1)).toBeGreaterThanOrEqual(2);
      expect(run.waves.flatMap((w) => w.hops).filter((h) => h.to === 'b').reduce((n, h) => n + h.copies, 0)).toBeGreaterThan(1);
    }
  });
});

describe('Spanning Tree deneyinin metinleri', () => {
  it('iki dilde aynı anahtarlar', () => {
    expect(Object.keys(stpLabTexts.en.steps).sort()).toEqual(Object.keys(stpLabTexts.tr.steps).sort());
    expect(Object.keys(stpLabTexts.en.controls).sort()).toEqual(Object.keys(stpLabTexts.tr.controls).sort());
    expect(Object.keys(stpLabTexts.en.scene).sort()).toEqual(Object.keys(stpLabTexts.tr.scene).sort());
  });

  it('ayarların bir kısmında her adımın metni iki dilde eksiksiz doluyor', () => {
    const problems: string[] = [];
    let i = 0;
    const samples = [...allParams(false)].filter((_, k) => k % 997 === 0);
    for (const p of [...allParams()].filter(() => i++ % 61 === 0).concat(samples)) {
      const lab = experiment(p);
      expect(lab.texts.length).toBe(lab.timeline.steps.length);
      for (const lang of ['tr', 'en'] as const)
        for (const t of lab.texts)
          for (const part of [t.title, ...t.body]) {
            const text = renderPart(part, stpLabTexts[lang].steps, NAMES, stpLabTexts[lang].and);
            if (/\{\w+\}|@/.test(text) || STYLE.test(text) || text === part.key) problems.push(`${lang} ${part.key}: ${text}`);
          }
      if (problems.length > 5) break;
    }
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120_000);

  it('ilk adım ayarları, roller adımı root ve bloklu portları, son adım sonucu söyler', () => {
    const p: StpParams = { ...STP_LESSON, priority: { ...STP_LESSON.priority, s4: 4096 }, broken: 's1-s3' };
    const lab = experiment(p);
    const render = (x: { key: string; vars?: Record<string, string | number> }) => renderPart(x, stpLabTexts.tr.steps, NAMES, stpLabTexts.tr.and);
    const body = (i: number) => (lab.texts[i]?.body ?? []).map(render).join(' ');
    expect(body(0)).toContain("S4 switch'inin önceliği 4096.");
    expect(body(0)).toContain('S1 ile S3 arasındaki kablo kopuk');
    const roles = lab.run.rolesAt as number;
    expect(body(roles + 1)).toContain('S4 en düşük önceliğe sahip, 4096; root odur');
    expect(body(roles + 1)).toContain('RSTP');
    expect(body(lab.texts.length - 1)).toContain('B onu tek kopya olarak aldı');
    const storm = experiment({ ...STP_LESSON, stp: false });
    const copies = storm.run.waves[2]?.hops.reduce((n, h) => n + h.copies, 0);
    expect(storm.texts.map((t) => render(t.title))).toContain(`Kablolarda ${copies} kopya`);
    expect((storm.texts.at(-1)?.body ?? []).map(render).join(' ')).toContain('yayın fırtınası');
  });

  it('eşit maliyette Bridge ID kararını söyler', () => {
    const lab = experiment(STP_LESSON);
    const text = lab.texts.flatMap((t) => t.body).map((x) => renderPart(x, stpLabTexts.tr.steps, NAMES, stpLabTexts.tr.and)).join(' ');
    expect(text).toContain("S4 için S2 ve S3 üzerinden giden yolların maliyeti eşit; Bridge ID'si küçük olan S2 seçilir.");
  });
});

describe('Spanning Tree şemasının yerleşimi', () => {
  it.each([
    ['geniş', STP_WIDE],
    ['dar', STP_NARROW],
  ] as const)('%s düzende kutular üst üste binmiyor, şemaya sığıyor ve rol işaretleri birbirine değmiyor', (_n, v) => {
    const box = (id: string, c: Point, size: Point) => ({ id, x: c[0] - size[0] / 2, y: c[1] - size[1] / 2, w: size[0], h: size[1] });
    const boxes = [...SWITCHES.map((s) => box(s, v.sw[s], v.swSize)), ...(['a', 'b'] as const).map((h) => box(h, v.host[h], v.hostSize))];
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(v.width);
      expect(b.y + b.h).toBeLessThanOrEqual(v.height);
    }
    const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => `${a.id}-${b.id}`));
    expect(overlaps).toEqual([]);
    const badges = SWITCHES.flatMap((s) => PORTS[s].filter((x) => x.link !== 'kablo-a' && x.link !== 'kablo-b').map((x) => ({ id: `${s}${x.name}`, at: badgePoint(x.link, s, v) })));
    const close = badges.flatMap((a, i) => badges.slice(i + 1).filter((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 22).map((b) => `${a.id}-${b.id}`));
    expect(close).toEqual([]);
  });
});
