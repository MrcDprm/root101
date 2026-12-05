import { describe, expect, it } from 'vitest';
import { bStartOf, clipTime, collisions, csma, CSMA_LESSON, CSMA_VARIANTS, events, frameBits, intersect, JAM, SLOT, simulate, story, type CsmaRun, type Station } from '../src/lib/csma.ts';

const label = (p: (typeof CSMA_VARIANTS)[number]) => `${p.length} m, ${p.frame} B, k ${p.pick.join('-')}`;
const runs = CSMA_VARIANTS.map((p) => [label(p), simulate(p)] as const);
const other = (s: Station): Station => (s === 'a' ? 'b' : 'a');

// Öbür gönderenin sinyali t anında istasyonun yanında mı: başlangıcından tau sonra gelir, bitişinden tau sonra biter.
const heard = (run: CsmaRun, s: Station, t: number) => run.transmissions.some((tx) => tx.station === other(s) && tx.start + run.tau <= t && t < tx.end + run.tau);

describe('CSMA/CD benzetimi, ders', () => {
  const run = simulate(CSMA_LESSON);

  it("2500 m kabloda tau 125 bit süresi; B, A'nın sinyali varmadan 10 bit süresi önce gönderir", () => {
    expect(run.tau).toBe(125);
    expect(bStartOf(2500)).toBe(115);
    expect(run.transmissions.slice(0, 2).map((t) => [t.station, t.start])).toEqual([
      ['a', 0],
      ['b', 115],
    ]);
  });

  it('B çakışmayı 125, A 240 bit süresinde duyar; ikisi de 32 bit jam gönderir', () => {
    const [a, b] = run.transmissions;
    expect([b?.detect, b?.end]).toEqual([125, 157]);
    expect([a?.detect, a?.end]).toEqual([240, 272]);
    expect(a?.corrupted && b?.corrupted).toBe(true);
  });

  it("A 0 seçer ama B'nin jam sinyali geçene kadar bekler; B 1 seçer ve A gönderirken erteler", () => {
    expect(run.backoffs.map((b) => [b.station, b.k, b.ready])).toEqual([
      ['a', 0, 272],
      ['b', 1, 157 + SLOT],
    ]);
    expect(run.defers).toEqual([
      { station: 'a', ready: 272, start: 282 },
      { station: 'b', ready: 669, start: 919 },
    ]);
    expect(run.transmissions.slice(2).map((t) => [t.station, t.start, t.end, t.detect, t.corrupted])).toEqual([
      ['a', 282, 794, null, false],
      ['b', 919, 1431, null, false],
    ]);
  });

  it('sekiz adım, her biri saati bir sonraki olaya götürür', () => {
    expect(story(run).steps).toEqual([
      { id: 'dinle', now: 0 },
      { id: 'b-dinler', now: 115 },
      { id: 'b-algilar', now: 157 },
      { id: 'a-algilar', now: 272 },
      { id: 'geri-cekilme', now: 282 },
      { id: 'ilk-basari', now: 856.5 },
      { id: 'erteler', now: 919 },
      { id: 'son-gonderim', now: run.end },
    ]);
    expect(csma(CSMA_LESSON).vars).toMatchObject({ carpismaYeri: '2400', aAlgilar: '240', enAz: '250', enAzBayt: '32', k1a: '0', k1b: '1' });
  });

  it('çakışma bölgesi sinyallerin 120. bit süresinde kablonun 2400. metresinde karşılaştığı yerden başlar', () => {
    const [first] = collisions(run);
    const top = first?.reduce((p, q) => (q[1] < p[1] ? q : p));
    expect(top?.[0]).toBeCloseTo(2400);
    expect(top?.[1]).toBeCloseTo(120);
  });

  it("olaylar zaman sırasıyla; C bozuk sinyali, B'nin sinyali ortaya varınca almaya başlar", () => {
    const list = events(run).map((e) => `${e.t} ${e.who} ${e.kind}`);
    expect(list.slice(0, 7)).toEqual(['0 a start', '115 b start', '125 b detect', '157 b stop', '157 b backoff', '177.5 c garbled', '240 a detect']);
  });
});

describe.each(runs)('CSMA/CD benzetimi, %s', (_name, run) => {
  const bits = frameBits(run.params.frame);

  it('kimse öbürünün sinyalini duyarken göndermeye başlamaz', () => {
    expect(run.transmissions.filter((tx) => heard(run, tx.station, tx.start))).toEqual([]);
  });

  it('çakışma, öbürünün sinyali gönderen hala gönderirken ona vardığında duyulur', () => {
    for (const tx of run.transmissions) {
      // Öbürünün sinyali gönderenin yanında [başlangıç + tau, bitiş + tau) aralığında vardır.
      const arrivals = run.transmissions
        .filter((o) => o.station === other(tx.station))
        .flatMap((o) => {
          const t = Math.max(tx.start, o.start + run.tau);
          return t < o.end + run.tau && t < tx.start + bits ? [t] : [];
        });
      const expected = arrivals.length > 0 ? Math.min(...arrivals) : null;
      expect(tx.detect).toBe(expected);
      expect(tx.end).toBe(tx.detect === null ? tx.start + bits : tx.detect + JAM);
    }
  });

  it('geri çekilme: ilk çakışmada k ayardaki seçim, bekleme k kere 512 bit süresi', () => {
    for (const b of run.backoffs) {
      if (b.round === 1) expect(b.k).toBe(run.params.pick[b.station === 'a' ? 0 : 1]);
      expect(b.k).toBeLessThanOrEqual(2 ** b.round - 1);
      expect(b.ready).toBe(b.from + b.k * SLOT);
    }
  });

  it("A'nın çerçevesi yalnızca A çakışmayı duymadan önce susarsa kaybolur; geri kalan her çerçeve C'ye ulaşır", () => {
    const aLost = bits <= bStartOf(run.params.length) + run.tau;
    const finals = (['a', 'b'] as const).map((s) => run.transmissions.filter((t) => t.station === s).at(-1));
    expect(finals[0]?.corrupted).toBe(aLost);
    expect(finals[1]?.corrupted).toBe(false);
    expect(finals.every((t) => t?.detect === null)).toBe(true);
  });

  it("önce gönderen adımında C ilk başarılı çerçeveyi eksiksiz almıştır", () => {
    const step = story(run).steps.find((s) => s.id === 'ilk-basari');
    if (!step) return;
    const first = run.transmissions.filter((t) => !t.corrupted && t.detect === null).sort((p, q) => p.start - q.start)[0];
    const received = events(run).filter((e) => e.kind === 'received' && e.t <= step.now);
    expect(received.map((e) => e.t)).toEqual([(first?.end ?? 0) + run.tau / 2]);
  });

  it('adımların saati artar ve son adım şemanın sonundadır', () => {
    const steps = story(run).steps;
    expect(steps.every((s, i) => i === 0 || s.now > (steps[i - 1]?.now ?? 0))).toBe(true);
    expect(steps.at(-1)?.now).toBe(run.end);
  });
});

describe('uzay-zaman şemasının çokgenleri', () => {
  it('iki karenin kesişimi ortak bölgedir, ayrık karelerin kesişimi boştur', () => {
    const square = (x: number, y: number) => [[x, y], [x + 2, y], [x + 2, y + 2], [x, y + 2]] as [number, number][];
    const both = intersect(square(0, 0), square(1, 1));
    expect(both.map(([x, y]) => `${x},${y}`).sort()).toEqual(['1,1', '1,2', '2,1', '2,2']);
    expect(intersect(square(0, 0), square(5, 5))).toEqual([]);
  });

  it('şerit saatte kesilir, saatten sonrası çizilmez', () => {
    const clipped = clipTime([[0, 0], [10, 10], [10, 20], [0, 10]], 5);
    expect(Math.max(...clipped.map((p) => p[1]))).toBe(5);
    expect(clipped).toContainEqual([5, 5]);
  });
});
