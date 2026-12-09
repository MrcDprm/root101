import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { agLabTexts } from '../src/i18n/agturleri-deney.ts';
import { AG_PARTS } from '../src/components/sahneler/AgSahnesi.tsx';
import {
  AG_NARROW,
  AG_WIDE,
  DEFAULT_TARGET,
  delayText,
  distanceText,
  experiment,
  FRAME,
  frameAt,
  frameOf,
  interactive,
  INTRO,
  KINDS,
  lesson,
  levelOpacity,
  PLACES,
  placeIn,
  placeWorld,
  ratioOf,
  RING,
  RING_R,
  routePoints,
  ROUTES,
  showText,
  segmentMs,
  simulate,
  SPOT,
  stepIds,
  stepView,
  TARGETS,
  textWidth,
  viewBoxOf,
  worldOf,
  zoomBetween,
  type Kind,
} from '../src/lib/agturleri.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const depth = (k: Kind) => KINDS.indexOf(k);

describe('Ağ türleri ölçekleri', () => {
  it('her ölçek bir dıştakinin içinde ve on kat küçük', () => {
    expect(frameOf('wan')).toEqual({ x: 0, y: 0, size: FRAME });
    for (let i = 1; i < KINDS.length; i++) {
      const inner = frameOf(KINDS[i] as Kind);
      const outer = frameOf(KINDS[i - 1] as Kind);
      expect(inner.size).toBeCloseTo(outer.size / 10, 9);
      expect(inner.x).toBeGreaterThanOrEqual(outer.x);
      expect(inner.y).toBeGreaterThanOrEqual(outer.y);
      expect(inner.x + inner.size).toBeLessThanOrEqual(outer.x + outer.size);
      expect(inner.y + inner.size).toBeLessThanOrEqual(outer.y + outer.size);
    }
  });

  it('bir yer kendi ölçeğinde yerel noktasına, dıştaki ölçekte içteki karenin içine düşer', () => {
    for (const [p, [kind, local]] of Object.entries(PLACES) as [keyof typeof PLACES, (typeof PLACES)[keyof typeof PLACES]][]) {
      const back = placeIn(kind, p);
      expect(back[0]).toBeCloseTo(local[0], 9);
      expect(back[1]).toBeCloseTo(local[1], 9);
      for (const k of KINDS) {
        const [x, y] = placeIn(k, p);
        // İçteki her yer dıştaki ölçeklerin karesinin içinde kalır.
        if (depth(k) <= depth(kind)) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(FRAME);
          expect(y).toBeLessThanOrEqual(FRAME);
        }
      }
    }
  });

  it('kamera bir ölçeğin karesindeyken yalnız o ölçek seçilebilir ve yazılı; içteki görünür ama yazısız, iki dıştaki görünmez', () => {
    for (const k of KINDS) {
      const cam = frameOf(k);
      for (const other of KINDS) {
        const r = ratioOf(other, cam);
        expect(interactive(r)).toBe(other === k);
        expect(showText(r)).toBe(other === k);
        if (depth(other) === depth(k) + 1) expect(levelOpacity(r)).toBe(1);
        if (depth(other) < depth(k)) expect(levelOpacity(r)).toBe(0);
      }
    }
  });

  it('yakınlaşma uçlarda iki kareye eşit, boyut arada tek yönlü değişir', () => {
    const a = frameOf('pan');
    const b = frameOf('wan');
    const start = zoomBetween(a, b, 0);
    const end = zoomBetween(a, b, 1);
    for (const key of ['x', 'y', 'size'] as const) {
      expect(start[key]).toBeCloseTo(a[key], 9);
      expect(end[key]).toBeCloseTo(b[key], 9);
    }
    let prev = start.size;
    for (let q = 0.05; q <= 1; q += 0.05) {
      const s = zoomBetween(a, b, q).size;
      expect(s).toBeGreaterThan(prev);
      prev = s;
    }
  });
});

describe('Ağ türleri yolları', () => {
  it('yol telefondan başlar, her ağ bir öncekinin bittiği yerden devam eder ve hedefte biter', () => {
    for (const t of TARGETS) {
      const route = ROUTES[t];
      expect(route[0]?.via[0]).toBe('telefon');
      route.forEach((s, i) => {
        if (i > 0) expect(s.via[0]).toBe(route[i - 1]?.via.at(-1));
        // Segmentin yerleri çizildiği ölçekte ya da onun içinde; ölçek ağın kendisinden küçük olamaz.
        for (const p of s.via) expect(depth(PLACES[p][0])).toBeGreaterThanOrEqual(depth(s.view));
        expect(depth(s.view)).toBeLessThanOrEqual(depth(s.kind));
      });
      expect(route.at(-1)?.place).toBe(t);
    }
  });

  it('şehir ağında paket halkanın yayını izler, halkanın içinden kestirme geçmez', () => {
    const city = ROUTES.frankfurt[1];
    expect(city?.kind).toBe('man');
    const ring = routePoints(city!).map((p) => {
      const f = frameOf('man');
      return [((p[0] - f.x) / f.size) * FRAME, ((p[1] - f.y) / f.size) * FRAME] as const;
    });
    // evCikis ile pop1 arası ve pop2 ile çıkış arası halkanın dışında; aradaki bütün noktalar halkanın üstünde.
    const onRing = ring.slice(1, -1).map(([x, y]) => Math.hypot(x - RING[0], y - RING[1]));
    expect(onRing.length).toBeGreaterThan(4);
    for (const r of onRing) expect(Math.abs(r - RING_R)).toBeLessThan(1);
  });

  it('hedefe göre geçilen ağlar', () => {
    const kinds = (t: (typeof TARGETS)[number]) => ROUTES[t].map((s) => s.kind);
    expect(kinds('kulaklik')).toEqual(['pan']);
    expect(kinds('yazici')).toEqual(['lan']);
    expect(kinds('okul')).toEqual(['lan', 'man', 'lan']);
    expect(kinds('ankara')).toEqual(['lan', 'man', 'wan', 'lan']);
    expect(kinds('frankfurt')).toEqual(['lan', 'man', 'wan', 'lan']);
    expect(ROUTES.yazici[0]?.techs).toEqual(['wifi', 'ethernet']);
  });

  it('uzunluk ve süre ders metnindeki sayılar', () => {
    const f = simulate('frankfurt');
    expect(distanceText(f.meters)).toBe('2524 km');
    expect(delayText(f.ms)).toBe('12.62 ms');
    const a = simulate('ankara');
    expect(distanceText(a.meters)).toBe('474 km');
    expect(delayText(a.ms)).toBe('2.37 ms');
    expect(f.route.map((s) => delayText(segmentMs(s)))).toEqual(['40 ns', '120 µs', '12.5 ms', '1 µs']);
    expect(a.route[2] && delayText(segmentMs(a.route[2]))).toBe('2.25 ms');
    // Havada sinyal fiberden hızlı: Bluetooth'ta 0,4 m, Wi-Fi ile 12 m artı 6 m Ethernet.
    expect(delayText(simulate('kulaklik').ms)).toBe('1 ns');
    expect(delayText(simulate('yazici').ms)).toBe('70 ns');
    for (const t of TARGETS) for (const s of ROUTES[t]) expect(s.air > 0).toBe(s.techs.includes('wifi') || s.techs.includes('bluetooth'));
  });

  it('uzunluk ve süre yazıları sınırlarda doğru birime geçer', () => {
    expect([distanceText(0.4), distanceText(999), distanceText(1000), distanceText(15_000), distanceText(99_999), distanceText(100_000)]).toEqual([
      '0.4 m',
      '999 m',
      '1 km',
      '15 km',
      '100 km',
      '100 km',
    ]);
    expect([delayText(0.000002), delayText(0.00099), delayText(0.001), delayText(0.12), delayText(1), delayText(12.5)]).toEqual([
      '2 ns',
      '990 ns',
      '1 µs',
      '120 µs',
      '1 ms',
      '12.5 ms',
    ]);
  });

  it('kamera adım sonunda adımın ölçeğinde; paket yalnız ileri gider ve adım sonunda segment tamamlanır', () => {
    for (const t of TARGETS) {
      const run = simulate(t);
      const n = stepIds(run).length;
      expect(n).toBe(INTRO.length + run.route.length + 1);
      for (let k = 0; k < n; k++) {
        const f = frameAt(run, k);
        expect(f.step).toBe(k);
        const want = frameOf(stepView(run, k));
        expect(f.camera.size).toBeCloseTo(want.size, 9);
        expect(f.camera.x).toBeCloseTo(want.x, 9);
        expect(f.done).toBe(Math.max(0, Math.min(run.route.length, k - INTRO.length + 1)));
      }
      let prev = frameAt(run, 0);
      for (let i = 1; i <= (n - 1) * 40; i++) {
        const f = frameAt(run, i / 40);
        expect(f.done).toBeGreaterThanOrEqual(prev.done);
        if (f.seg !== null && f.seg === prev.seg) expect(f.segAt).toBeGreaterThanOrEqual(prev.segAt);
        prev = f;
      }
      // Özet adımı bütün yolu gösteren ölçekte.
      const top = run.route.reduce((d, s) => Math.min(d, depth(s.view)), KINDS.length);
      expect(stepView(run, n - 1)).toBe(KINDS[top]);
    }
  });
});

describe('Ağ türleri dersi', () => {
  const { run, timeline } = lesson();
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/ag-turleri/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('ders varsayılan hedefle kurulur; mdx her adımı ve her parçayı anlatır', () => {
    expect(run.target).toBe(DEFAULT_TARGET);
    expect(timeline.steps.map((s) => s.id)).toEqual(stepIds(run));
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of stepIds(run)) expect(steps).toContain(`\n  ${s}:\n`);
      for (const p of AG_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('el yazısı metinler benzetimin sayılarını söyler', () => {
    const f = simulate('frankfurt');
    const a = simulate('ankara');
    const lang = { tr, en } as const;
    for (const l of LANGS) {
      const text = lang[l];
      for (const s of [distanceText(f.meters), delayText(f.ms), distanceText(a.meters), delayText(a.ms), ...f.route.slice(0, 3).map((s) => delayText(segmentMs(s)))])
        expect(text).toContain(localNumbers(s, l));
      expect(text).toContain(localNumbers('12.5 ms', l));
      expect(text).toContain(localNumbers('2.25 ms', l));
    }
  });
});

describe('Ağ türleri deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = agLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.places)).toEqual(keysOf(a.places));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    for (const k of ['pan', 'lan', 'man', 'wan', 'targets', 'rungs'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['cols', 'techs', 'owners'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
  });

  it('her hedefte her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const t of TARGETS) {
      const lab = experiment(t);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = agLabTexts[lang];
          const r = renderText(x, s.steps, s.places, s.and);
          const wrongDecimal = lang === 'tr' ? /\d\.\d/ : /\d,\d/;
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out) || wrongDecimal.test(out)) problems.push(`${lang} ${t}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(agLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metinler yola uyar: yerel kalan, şehirde kalan ve internete çıkan mesajın özeti', () => {
    const body = (t: (typeof TARGETS)[number]) => experiment(t).texts.flatMap((x) => x.body.map((b) => b.key));
    expect(body('kulaklik')).toEqual(expect.arrayContaining(['yol-pan', 'ozet-tek', 'ozet-yerel']));
    expect(body('yazici')).toEqual(expect.arrayContaining(['yol-lan-yazici', 'ozet-tek', 'ozet-yerel']));
    expect(body('okul')).toEqual(expect.arrayContaining(['yol-lan-ev', 'yol-man-okul', 'yol-lan-okul', 'ozet', 'ozet-sehir']));
    expect(body('frankfurt')).toEqual(expect.arrayContaining(['yol-lan-ev', 'yol-man', 'yol-wan', 'yol-lan-dc', 'ozet', 'ozet-internet']));
    for (const t of TARGETS) {
      const keys = body(t);
      // Paket hedefe varınca bir kez söylenir; yerel kalan mesaj internete çıkmış gibi anlatılmaz.
      expect(keys.filter((k) => k === 'yol-vardi')).toHaveLength(1);
      expect(keys.includes('ozet-internet')).toBe(ROUTES[t].some((s) => s.kind === 'wan'));
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint, places } = agLabTexts[lang];
      const all = [
        hint,
        c.target,
        c.targetNow,
        c.table,
        c.empty,
        ...Object.values(c.cols),
        ...Object.values(c.techs),
        ...Object.values(c.owners),
        s.target,
        ...Object.values(s.targets),
        ...Object.values(places),
        ...Object.values(s.rungs).flatMap((r) => [r.name, r.full, r.range, r.short]),
        ...(['pan', 'lan', 'man', 'wan'] as const).flatMap((k) => Object.values(s[k])),
      ];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Ağ türleri sahnesi', () => {
  const VIEWS = [AG_WIDE, AG_NARROW];

  it('görünüm ve kutular sahnenin içinde, birbirine değmez; telefonda sahne kısa kalır', () => {
    for (const v of VIEWS) {
      const [vw, vh] = v.viewSize;
      expect(v.view[0] + vw).toBeLessThanOrEqual(v.width);
      expect(v.view[1] + vh).toBeLessThanOrEqual(v.height);
      const boxes = [...v.rungs, v.target];
      for (const [x, y, w, h] of boxes) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(v.width);
        expect(y + h).toBeLessThanOrEqual(v.height);
        // Kutular görünümün üstüne binmez.
        const overlap = x < v.view[0] + vw && x + w > v.view[0] && y < v.view[1] + vh && y + h > v.view[1];
        expect(overlap).toBe(false);
      }
      boxes.forEach((a, i) =>
        boxes.slice(i + 1).forEach((b) => {
          const apart = a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1];
          expect(apart).toBe(true);
        }),
      );
    }
    expect(AG_NARROW.height).toBeLessThanOrEqual(290);
  });

  it('genişte görünüm kameranın karesidir; telefonda her ölçekte yerleri ve yazıları pencerenin içinde', () => {
    for (const k of KINDS) {
      const cam = frameOf(k);
      expect(viewBoxOf(cam, AG_WIDE)).toEqual({ x: cam.x, y: cam.y, width: cam.size, height: cam.size });
    }
    // Yazıların taban çizgisi, kendi karesinin yerel koordinatında; sahnedeki konumlarıyla aynı.
    const local = (p: keyof typeof PLACES) => PLACES[p][1];
    const labels: Record<(typeof KINDS)[number], (readonly [number, number])[]> = {
      pan: [[200, 362], [local('kulaklik')[0], local('kulaklik')[1] - 10]],
      lan: [[local('evCikis')[0] + 8, local('evCikis')[1] + 16], [SPOT.pan[0], SPOT.pan[1] + 30], [local('dizustu')[0], local('dizustu')[1] + 38]],
      man: [[local('cikis')[0], local('cikis')[1] + 8], [local('ev')[0], local('ev')[1] + 34], [local('okul')[0], local('okul')[1] - 18]],
      wan: [[local('istanbul')[0], local('istanbul')[1] + 40], [local('ankara')[0], local('ankara')[1] + 20], [local('frankfurt')[0], local('frankfurt')[1] - 22]],
    };
    const problems: string[] = [];
    for (const k of KINDS) {
      const cam = frameOf(k);
      const box = viewBoxOf(cam, AG_NARROW);
      const inside = ([x, y]: readonly [number, number], above: number, below: number) =>
        x >= box.x && x <= box.x + box.width && y - above >= box.y && y + below <= box.y + box.height;
      for (const p of Object.keys(PLACES) as (keyof typeof PLACES)[])
        if (PLACES[p][0] === k && !inside(placeWorld(p), (6 * cam.size) / FRAME, (6 * cam.size) / FRAME)) problems.push(`${k} ${p}`);
      for (const l of labels[k]) if (!inside(worldOf(k, l), (12 * cam.size) / FRAME, (4 * cam.size) / FRAME)) problems.push(`${k} yazı ${l.join(' ')}`);
    }
    expect(problems).toEqual([]);
  });

  it('basamak ve hedef yazıları kutularına sığar', () => {
    const problems: string[] = [];
    for (const v of VIEWS)
      for (const lang of LANGS) {
        const s = agLabTexts[lang].scene;
        KINDS.forEach((k, i) => {
          const [, , w] = v.rungs[i] as readonly number[];
          const r = s.rungs[k];
          const lines: [string, number][] = [
            [r.name, v.font + 2],
            [v.vertical ? r.range : r.short, v.font - 3],
          ];
          if (v.vertical) lines.push([r.full, v.font - 2]);
          for (const [text, font] of lines) if (10 + textWidth(text, font) > (w as number)) problems.push(`${lang} ${v.width} ${text}`);
        });
        const tw = v.target[2];
        for (const text of [s.target, ...Object.values(s.targets)]) if (10 + textWidth(text, v.font - 2) > tw) problems.push(`${lang} ${v.width} ${text}`);
      }
    expect(problems).toEqual([]);
  });

  it('yerler dünyada kendi ölçeğinin karesinin içinde', () => {
    for (const p of Object.keys(PLACES) as (keyof typeof PLACES)[]) {
      const f = frameOf(PLACES[p][0]);
      const [x, y] = placeWorld(p);
      expect(x).toBeGreaterThanOrEqual(f.x);
      expect(y).toBeGreaterThanOrEqual(f.y);
      expect(x).toBeLessThanOrEqual(f.x + f.size);
      expect(y).toBeLessThanOrEqual(f.y + f.size);
    }
  });
});
