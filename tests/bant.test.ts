import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { fill } from '../src/i18n/ui.ts';
import { bantLabTexts } from '../src/i18n/bant-deney.ts';
import { BANT_PARTS } from '../src/components/sahneler/BantSahnesi.tsx';
import {
  ALL_PARAMS,
  BANT_DEFAULT,
  BANT_NARROW,
  BANT_WIDE,
  bitsText,
  experiment,
  FIBER_RATES,
  frameAt,
  lesson,
  linkAt,
  LINKS,
  pathLength,
  pathOf,
  pointAt,
  propagationMs,
  SAT_RATES,
  simulate,
  SIZE_BITS,
  SIZE_NAMES,
  STAGES,
  subPath,
  textWidth,
  timeTicks,
  type BantParams,
} from '../src/lib/bant.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const runs = ALL_PARAMS.map(simulate);

describe('Bant genişliği benzetimi', () => {
  it('yayılma gecikmesi yolun uzunluğu bölü sinyalin hızı: uydu 240 ms, fiber 10 ms', () => {
    expect(propagationMs('uydu')).toBe(240);
    expect(propagationMs('fiber')).toBe(10);
  });

  it('varsayılan ayarda süreler ve olayların sırası ders metnindeki gibi', () => {
    const r = simulate(BANT_DEFAULT);
    expect(r.bits).toBe(8_000_000);
    expect([r.links.uydu.trans, r.links.uydu.total, r.links.fiber.trans, r.links.fiber.total]).toEqual([160, 400, 800, 810]);
    expect(r.events.map((e) => `${e.link} ${e.kind} ${e.t}`)).toEqual(['fiber ilk 10', 'uydu son 160', 'uydu ilk 240', 'uydu bitti 400', 'fiber son 800', 'fiber bitti 810']);
    expect(r.winner).toBe('uydu');
    expect([r.links.uydu.throughput, Math.round(r.links.fiber.throughput * 10) / 10]).toEqual([20, 9.9]);
    expect([bitsText(r.links.uydu.bdp), bitsText(r.links.fiber.bdp)]).toEqual(['12 Mbit', '100 kbit']);
  });

  it('her ayarda iletim boy bölü hız, toplam iletim artı yayılma; etkin hız bağlantının hızından düşük', () => {
    for (const r of runs)
      for (const link of LINKS) {
        const l = r.links[link];
        expect(l.trans).toBeCloseTo(r.bits / (l.rate * 1e6) * 1000, 9);
        expect(l.total).toBeCloseTo(l.trans + l.prop, 9);
        expect(l.throughput).toBeLessThan(l.rate);
        expect(l.throughput).toBeCloseTo(r.bits / 1e6 / (l.total / 1000), 9);
        expect(l.bdp).toBeCloseTo(l.rate * 1e6 * (l.prop / 1000), 6);
      }
  });

  it('altı olay zaman sırasında, her bağlantıda son varış en sonda; kazanan toplamı küçük olan', () => {
    for (const r of runs) {
      expect(r.events).toHaveLength(6);
      r.events.forEach((e, i) => i > 0 && expect(e.t).toBeGreaterThanOrEqual(r.events[i - 1]!.t));
      for (const link of LINKS) {
        const own = r.events.filter((e) => e.link === link);
        expect(own.map((e) => e.kind).sort()).toEqual(['bitti', 'ilk', 'son']);
        expect(own[own.length - 1]?.kind).toBe('bitti');
      }
      expect(r.links[r.winner].total).toBeLessThan(r.links[r.winner === 'uydu' ? 'fiber' : 'uydu'].total);
    }
    // Küçük mesajda fiber, büyük mesajda ve fiber yavaşken uydu önde.
    expect(simulate({ ...BANT_DEFAULT, size: 'kucuk' }).winner).toBe('fiber');
    expect(simulate({ ...BANT_DEFAULT, size: 'buyuk' }).winner).toBe('uydu');
  });

  it('bağlantının anlık durumu: gönderilen ve alınan yalnız artar; yoldaki bit hiçbir an hız çarpı yayılmayı aşmaz', () => {
    for (const r of runs)
      for (const link of LINKS) {
        const l = r.links[link];
        let prev = linkAt(r, link, 0);
        expect(prev).toMatchObject({ sent: 0, received: 0, front: null, tail: null, inFlight: 0 });
        for (let k = 1; k <= 200; k++) {
          const t = (l.total * 1.05 * k) / 200;
          const s = linkAt(r, link, t);
          expect(s.sent).toBeGreaterThanOrEqual(prev.sent);
          expect(s.received).toBeGreaterThanOrEqual(prev.received);
          expect(s.received).toBeLessThanOrEqual(s.sent);
          expect(s.inFlight).toBeLessThanOrEqual(Math.min(r.bits, l.bdp) + 1e-6);
          if (s.front !== null && s.tail !== null) expect(s.tail).toBeLessThanOrEqual(s.front);
          prev = s;
        }
        expect(linkAt(r, link, l.total)).toMatchObject({ sent: 1, received: 1, front: null });
        // İletim bittiği anda ilk bit varmadıysa mesajın tamamı yoldadır.
        if (l.trans < l.prop) expect(linkAt(r, link, l.trans).inFlight).toBeCloseTo(r.bits, 3);
        else expect(linkAt(r, link, l.trans).inFlight).toBeCloseTo(l.bdp, 3);
      }
  });
});

describe('Bant genişliği dersi', () => {
  const { run, timeline } = lesson();
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/bant-genisligi/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('adımlar aşamalarla aynı; mdx her adımı ve her parçayı anlatır', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual([...STAGES]);
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of STAGES) expect(steps).toContain(`\n  ${s}:\n`);
      for (const p of BANT_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    const small = simulate({ ...BANT_DEFAULT, size: 'kucuk' });
    for (const text of [tr, en]) {
      for (const e of run.events) expect(text).toContain(`${e.t} ms`);
      expect(text).toContain(`${run.links.uydu.throughput} Mbit/s`);
      expect(text).toContain(bitsText(run.links.uydu.bdp));
      expect(text).toContain(bitsText(run.links.fiber.bdp));
      expect(text).toContain(`${small.links.fiber.total} ms`);
    }
    expect(tr).toContain('9,9 Mbit/s');
    expect(en).toContain('9.9 Mbit/s');
    expect(tr).toContain('241,6 ms');
    expect(en).toContain(`${small.links.uydu.total} ms`);
    // Çözümlü sorudaki eşitlik noktası: iki bağlantının toplam süresi aynı.
    const x = 2_875_000;
    expect(240 + x / 50_000).toBeCloseTo(10 + x / 10_000, 9);
    expect(run.links.uydu.total - 0).toBe(400);
  });

  it('olay adımlarında saat bir olaydan ötekine yalnız ileri gider; adım sonunda o olay gerçekleşmiş olur', () => {
    expect(frameAt(run, 0)).toMatchObject({ stage: 'kurulum', t: 0, done: 0 });
    let prev = frameAt(run, 0);
    for (let k = 1; k <= 140; k++) {
      const f = frameAt(run, (7 * k) / 140);
      expect(f.t).toBeGreaterThanOrEqual(prev.t);
      expect(f.done).toBeGreaterThanOrEqual(prev.done);
      prev = f;
    }
    run.events.forEach((e, i) => {
      const f = frameAt(run, i + 1);
      expect(f.t).toBe(e.t);
      expect(f.current).toBe(e);
      expect(f.done).toBe(i + 1);
    });
    // k. adım saatin k-1 ile k arasında oynar: ilk olay adımının yarısında 5 ms, ikincisinin yarısında 10 ile 160 arası.
    expect(frameAt(run, 0.5).t).toBe(5);
    expect(frameAt(run, 1.5).t).toBe(85);
    expect(frameAt(run, 7)).toMatchObject({ stage: 'sonuc', t: 810, done: 6, current: null });
  });
});

describe('Bant genişliği deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    expect(keysOf(bantLabTexts.en.steps)).toEqual(keysOf(bantLabTexts.tr.steps));
    expect(keysOf(bantLabTexts.en.controls)).toEqual(keysOf(bantLabTexts.tr.controls));
    expect(keysOf(bantLabTexts.en.scene)).toEqual(keysOf(bantLabTexts.tr.scene));
    expect(keysOf(bantLabTexts.en.controls.states)).toEqual(keysOf(bantLabTexts.tr.controls.states));
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const t of lab.texts) for (const part of [t.title, ...t.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const t of lab.texts) {
          const r = renderText(t, bantLabTexts[lang].steps, {}, bantLabTexts[lang].and);
          const wrongDecimal = lang === 'tr' ? /\d\.\d/ : /\d,\d/;
          for (const s of [r.baslik, localNumbers(r.metin, lang)]) if (/\{\w+\}/.test(s) || STYLE.test(s) || wrongDecimal.test(s)) problems.push(`${lang} ${JSON.stringify(p)}: ${s}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(bantLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metinler sonuca uyar: kazananın nedeni ve son bit çıktığında yoldakiler', () => {
    const body = (p: BantParams) => experiment(p).texts.flatMap((t) => t.body.map((b) => b.key));
    expect(body(BANT_DEFAULT)).toEqual(expect.arrayContaining(['kazanan-hiz', 'son-havada', 'son-dolu', 'ilk-suruyor', 'ilk-hepsi', 'bitti-once', 'bitti-sonra']));
    expect(body({ size: 'kucuk', sat: 50, fiber: 10 })).toContain('kazanan-gecikme');
    expect(body({ size: 'orta', sat: 50, fiber: 100 })).toContain('kazanan-ikisi');
    expect(body({ size: 'orta', sat: 100, fiber: 100 })).toContain('kazanan-esit');
    // Son bit çıktığında ilk bit varmadıysa mesajın tamamı yoldadır, vardıysa yol doludur; ilk bit vardığında A ya hala
    // gönderiyordur ya da çoktan bitirmiştir.
    for (const p of ALL_PARAMS) {
      const lab = experiment(p);
      lab.run.events.forEach((e, i) => {
        const keys = lab.texts[i + 1]!.body.map((b) => b.key);
        const l = lab.run.links[e.link];
        if (e.kind === 'son') expect(keys).toContain(l.trans < l.prop ? 'son-havada' : 'son-dolu');
        if (e.kind === 'ilk') expect(keys).toContain(l.trans > l.prop ? 'ilk-suruyor' : 'ilk-hepsi');
        if (e.kind === 'bitti') expect(keys).toContain(e.link === lab.run.winner ? 'bitti-once' : 'bitti-sonra');
      });
    }
    // Kazanan metinlerinin söylediği iddialar her ayarda doğru.
    for (const p of ALL_PARAMS) {
      const keys = body(p);
      if (keys.includes('kazanan-hiz')) expect(simulate({ ...p, size: 'kucuk' }).winner).toBe('fiber');
      if (keys.includes('kazanan-gecikme')) expect(simulate({ ...p, size: 'buyuk' }).winner).toBe('uydu');
      if (keys.includes('kazanan-ikisi') || keys.includes('kazanan-esit')) for (const size of ['kucuk', 'orta', 'buyuk'] as const) expect(simulate({ ...p, size }).winner).toBe('fiber');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint } = bantLabTexts[lang];
      const all = [hint, c.size, c.rate, c.aNow, c.linkNow, c.table, ...Object.values(c.cols), ...Object.values(c.states), ...Object.values(s.links), s.sent, s.received, s.chart, ...Object.values(s.lanes)];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
    expect(Object.values(SIZE_NAMES)).toEqual(['10 KB', '1 MB', '10 MB']);
    expect(SIZE_BITS.orta).toBe(8 * 1_000_000);
  });
});

describe('Bant genişliği sahnesi', () => {
  const VIEWS = [BANT_WIDE, BANT_NARROW];

  it('yol parçası yolun içinde kalır; uç noktaları doğru yerde', () => {
    for (const v of VIEWS)
      for (const link of LINKS) {
        const pts = pathOf(v, link);
        expect(pointAt(pts, 0)).toEqual(pts[0]);
        expect(pointAt(pts, 1)).toEqual(pts[pts.length - 1]);
        const part = subPath(pts, 0.2, 0.7);
        expect(pathLength(part)).toBeCloseTo(pathLength(pts) * 0.5, 6);
        if (link === 'uydu') expect(subPath(pts, 0.1, 0.9)).toContainEqual(v.sat);
      }
  });

  it('adlar ve çubuk yazıları sahneye sığar; bağlantı adları yolların çizgilerine değmez', () => {
    const problems: string[] = [];
    for (const v of VIEWS)
      for (const lang of LANGS) {
        const s = bantLabTexts[lang].scene;
        const widest = Math.max(...SAT_RATES.map((r) => textWidth(fill(s.linkLabel, { name: s.links.uydu, rate: r }), v.font - 2)));
        // Uydunun adı uydunun üstünde; yazının alt kenarı uydu gövdesinin üstünde kalır, genişliği sahneye sığar.
        if (v.sat[1] - 20 + 3 > v.sat[1] - 7 || v.sat[1] - 20 - v.font < 0 || widest > v.width - 12) problems.push(`${lang} ${v.width} uydu adı`);
        const fiberWidest = Math.max(...FIBER_RATES.map((r) => textWidth(fill(s.linkLabel, { name: s.links.fiber, rate: r }), v.font - 2)));
        if (fiberWidest > v.b[0] - v.a[0] - v.box[0] - 8) problems.push(`${lang} ${v.width} fiber adı`);
        for (const t of [s.sent, s.received]) if (textWidth(t, v.font - 3) > v.box[0] + 8) problems.push(`${lang} ${v.width} ${t}`);
        for (const t of Object.values(s.lanes)) if (textWidth(t, v.font - 3) > v.left - 12) problems.push(`${lang} ${v.width} ${t}`);
        if (textWidth(s.chart, v.font - 1) + textWidth('8010 ms', v.font - 2, true) + 12 > v.width) problems.push(`${lang} ${v.width} çizelge`);
      }
    expect(problems).toEqual([]);
  });

  it('satırlar sırayla aşağı iner; telefonda sahne kısa kalır; zaman ekseni bütün süreleri kapsar', () => {
    for (const v of VIEWS) {
      const ys = [v.sat[1], v.a[1] - v.box[1] / 2, v.fiberY, v.a[1] + v.box[1] / 2, v.barY, v.barY + 21, v.chartLabelY, v.heads[0], v.lanes[0], v.lanes[1], v.heads[1], v.lanes[2], v.lanes[3], v.axisY, v.axisY + 16];
      expect(ys.every((y, i) => i === 0 || y > (ys[i - 1] as number))).toBe(true);
      // Fiberin adının üst kenarı uydunun son şeridinin altında kalır.
      expect(v.heads[1] - 0.75 * (v.font - 1) - (v.lanes[1] + v.lane / 2)).toBeGreaterThanOrEqual(4);
      expect(v.axisY + 20).toBeLessThanOrEqual(v.height);
      expect(v.a[1]).toBe(v.b[1]);
    }
    expect(BANT_NARROW.height).toBeLessThanOrEqual(450);
    expect(BANT_NARROW.width).toBe(400);
    for (const r of runs) {
      const max = Math.max(r.links.uydu.total, r.links.fiber.total);
      const { top, step } = timeTicks(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(top / step).toBeGreaterThanOrEqual(4);
      expect(top / step).toBeLessThanOrEqual(7);
      expect([1, 2, 5].includes(step / 10 ** Math.floor(Math.log10(step)))).toBe(true);
    }
  });
});
