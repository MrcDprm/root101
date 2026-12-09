import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { gecikmeLabTexts } from '../src/i18n/gecikme-deney.ts';
import { GECIKME_PARTS } from '../src/components/sahneler/GecikmeSahnesi.tsx';
import {
  aheadOf,
  arrivedBy,
  CURVE_MAX,
  curvePoints,
  DELAYS,
  delaysOf,
  DISTANCES,
  experiment,
  frameAt,
  GECIKME_NARROW,
  GECIKME_WIDE,
  legendColumn,
  lengthOnWire,
  LESSON_PARAMS,
  LESSON_STAGES,
  lesson,
  LOADS,
  meanQueue,
  msText,
  PROC_MS,
  propOf,
  RATES,
  sendStart,
  spanOf,
  startOf,
  textWidth,
  totalOf,
  transOf,
  wireAt,
  type Params,
} from '../src/lib/gecikme.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = RATES.flatMap((rate) => DISTANCES.flatMap((km) => LOADS.map((load) => ({ rate, km, load }))));
const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('Dört gecikme', () => {
  it('dersin sayıları: işleme 0,02, kuyruk 3,6, iletim 1,2, yayılma 5, toplam 9,82 ms; paket hatta 240 km', () => {
    const d = delaysOf(LESSON_PARAMS);
    expect(d.isleme).toBe(0.02);
    expect(d.kuyruk).toBeCloseTo(3.6, 9);
    expect(d.iletim).toBeCloseTo(1.2, 9);
    expect(d.yayilma).toBe(5);
    expect(totalOf(LESSON_PARAMS)).toBeCloseTo(9.82, 9);
    expect(lengthOnWire(LESSON_PARAMS.rate)).toBeCloseTo(240, 9);
    expect(msText(totalOf(LESSON_PARAMS))).toBe('9.82 ms');
  });

  it('her gecikme yalnız kendi etkenine bağlı: iletim hıza, yayılma uzaklığa, kuyruk yoğunluk ve hıza', () => {
    for (const p of PARAMS) {
      const d = delaysOf(p);
      expect(d.isleme).toBe(PROC_MS);
      expect(close(d.iletim, 12000 / (p.rate * 1e6) * 1000)).toBe(true);
      expect(close(d.yayilma, (p.km / 200000) * 1000)).toBe(true);
      // Yoğunluk değerleri önde tam sayıda paket bırakır; ortalama kuyruk gecikmesi tam bu paketlerin iletimidir.
      expect(Number.isInteger(p.load / (100 - p.load))).toBe(true);
      expect(close(d.kuyruk, meanQueue(p.load, p.rate))).toBe(true);
      expect(close(d.kuyruk, aheadOf(p.load) * transOf(p.rate))).toBe(true);
      expect(close(totalOf(p), DELAYS.reduce((s, x) => s + d[x], 0))).toBe(true);
    }
    expect(LOADS.map(aheadOf)).toEqual([1, 3, 9]);
    expect(transOf(10)).toBe(transOf(10));
    expect(propOf(1000)).toBe(5);
  });

  it('gecikmeler sırayla gelir: her biri öncekinin bittiği yerde başlar', () => {
    for (const p of PARAMS) {
      const d = delaysOf(p);
      let s = 0;
      for (const x of DELAYS) {
        expect(close(startOf(p, x), s)).toBe(true);
        s += d[x];
      }
      expect(close(s, totalOf(p))).toBe(true);
    }
  });
});

describe('Hattaki paketler', () => {
  it('ilk bit iletim süresince paketin boyu kadar yol alır; son bit yayılma süresi sonra Y2 ye varır', () => {
    for (const p of PARAMS) {
      const trans = transOf(p.rate);
      const prop = propOf(p.km);
      expect(wireAt(p, 0)).toEqual({ front: 0, rear: 0 });
      expect(close(wireAt(p, trans).front, Math.min(1, lengthOnWire(p.rate) / p.km))).toBe(true);
      expect(wireAt(p, trans).rear).toBe(0);
      expect(wireAt(p, prop).front).toBe(1);
      expect(wireAt(p, trans + prop - 1e-6).rear).toBeLessThan(1);
      expect(wireAt(p, trans + prop).rear).toBe(1);
      const n = aheadOf(p.load);
      // Bizim paketimiz toplam gecikmenin sonunda varır.
      expect(close(arrivedBy(p, n), totalOf(p))).toBe(true);
      expect(close(sendStart(p, n), startOf(p, 'iletim'))).toBe(true);
    }
  });

  it('art arda basılan paketler hatta üst üste binmez; önce basılan hep öndedir', () => {
    for (const p of PARAMS) {
      const n = aheadOf(p.load);
      const end = totalOf(p);
      for (let i = 0; i <= 200; i++) {
        const t = (i / 200) * end;
        for (let k = 0; k < n; k++) {
          const a = wireAt(p, t - sendStart(p, k));
          const b = wireAt(p, t - sendStart(p, k + 1));
          expect(b.front).toBeLessThanOrEqual(a.rear + 1e-9);
        }
      }
    }
  });
});

describe('Gecikme zaman çizelgesi', () => {
  it('her gecikme adımı kendi gecikmesini oynar; saat adım içinde yalnız ileri akar; kurulumda paket henüz gelmemiştir', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).t).toBe(-1);
    for (const stages of [LESSON_STAGES, ...PARAMS.map((p) => experiment(p).stages)]) {
      for (let step = 1; step < stages.length; step++) {
        const [a, b] = spanOf(stages[step]!);
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const f = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(f.step).toBe(step);
          expect(f.t).toBeGreaterThanOrEqual(last);
          last = f.t;
        }
        expect(close(frameAt(stages, step).t, b)).toBe(true);
        expect(b).toBeGreaterThanOrEqual(a);
        // Gecikme adımı tam o gecikmenin başından sonuna oynar.
        const st = stages[step]!;
        if ((DELAYS as readonly string[]).includes(st.show)) {
          const d = st.show as (typeof DELAYS)[number];
          expect(close(a, startOf(st.p, d))).toBe(true);
          expect(close(b, startOf(st.p, d) + delaysOf(st.p)[d])).toBe(true);
        }
      }
      // Toplam ve yoğunluk adımlarında paket varmıştır.
      const end = totalOf(stages[stages.length - 1]!.p);
      expect(close(frameAt(stages, stages.length - 1).t, end)).toBe(true);
    }
  });

  it('yoğunluk eğrisi 0 dan başlar, 0,95 te 19 iletim süresine çıkar ve hep artar', () => {
    const pts = curvePoints();
    expect(pts[0]).toEqual([0, 0]);
    const [x, y] = pts[pts.length - 1]!;
    expect(x).toBe(CURVE_MAX);
    expect(y).toBeCloseTo(19, 9);
    for (let i = 1; i < pts.length; i++) expect(pts[i]![1]).toBeGreaterThan(pts[i - 1]![1]);
  });
});

describe('Gecikme türleri dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/gecikme-turleri/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('mdx her adımı ve her parçayı anlatır; sahnedeki gecikme adları parçaların adında geçer', () => {
    for (const [text, lang] of [
      [tr, 'tr'],
      [en, 'en'],
    ] as const) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of GECIKME_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      for (const d of DELAYS) {
        const block = parts.slice(parts.indexOf(`\n  gecikme-${d}:\n`));
        expect(block.split('\n')[2]).toContain(gecikmeLabTexts[lang].scene.delays[d]);
      }
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      for (const s of ['0.02 ms', '3.6 ms', '1.2 ms', '5 ms', '9.82 ms', '240 km', '1000 km', '10 Mbit/s']) expect(text).toContain(s.replace('.', dec));
    }
    // Çözümlü soru: 1500 bayt, 100 Mbit/s, 2500 km, önde 4 paket, işleme 0,02 ms.
    const trans = (1500 * 8) / 100e6 * 1000;
    expect(trans).toBeCloseTo(0.12, 9);
    expect(2500 / 200).toBe(12.5);
    expect(0.02 + 4 * trans + trans + 12.5).toBeCloseTo(13.12, 9);
    // Kendini sına: 1 Gbit/s iletim, 2000 km yayılma, yüzde 90 ve 95 yoğunluk.
    expect(transOf(1000)).toBeCloseTo(0.012, 9);
    expect(propOf(2000)).toBe(10);
    expect(0.9 / 0.1).toBeCloseTo(9, 9);
    expect(0.95 / 0.05).toBeCloseTo(19, 9);
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const)
      for (const s of ['0.12 ms', '0.48 ms', '12.5 ms', '13.12 ms', '0.012 ms', '10 ms']) expect(text).toContain(s.replace('.', dec));
  });
});

describe('Gecikme türleri deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = gecikmeLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    expect(keysOf(b.names)).toEqual(keysOf(a.names));
    for (const k of ['cols', 'depends'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(b.scene.delays)).toEqual(keysOf(a.scene.delays));
    expect(keysOf(a.names)).toEqual([...DELAYS].sort());
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const p of PARAMS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = gecikmeLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(gecikmeLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: süreler, paketin hattan uzun olup olmadığı ve en büyük pay', () => {
    for (const p of PARAMS) {
      const s = gecikmeLabTexts.tr;
      const [isleme, kuyruk, iletim, yayilma, toplam, yogunluk] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin);
      const d = delaysOf(p);
      expect(isleme).toContain(msText(d.isleme));
      expect(kuyruk).toContain(msText(d.kuyruk));
      expect(kuyruk).toContain(`önünde ${aheadOf(p.load)} paket`);
      expect(iletim).toContain(msText(d.iletim));
      if (lengthOnWire(p.rate) < p.km) expect(iletim).toContain(`${Math.round(lengthOnWire(p.rate) * 100) / 100} km yol`);
      else expect(iletim).toContain('hattan uzundur');
      expect(yayilma).toContain(msText(d.yayilma));
      expect(toplam).toContain(msText(totalOf(p)));
      const top = DELAYS.reduce((a, b) => (d[b] > d[a] ? b : a));
      expect(toplam).toContain(`En büyük pay ${s.names[top]} gecikmesinin`);
      expect(yogunluk).toContain(msText(meanQueue(p.load, p.rate)));
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint, names } = gecikmeLabTexts[lang];
      const all = [
        hint,
        ...Object.values(names),
        c.rate,
        c.km,
        c.load,
        c.kmUnit,
        c.loadUnit,
        c.now,
        c.table,
        ...Object.values(c.cols),
        ...Object.values(c.depends),
        ...Object.values(s.nodes),
        ...Object.values(s.delays),
        s.queue,
        s.link,
        s.checking,
        s.clock,
        s.done,
        s.total,
        s.axisX,
        s.axisY,
        s.marker,
      ];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Gecikme türleri sahnesi', () => {
  it('yönlendiriciler, kuyruk, hat, grafik ve çubuk sahneye sığar; yazılar yerlerine sığar; telefonda sahne kısa kalır', () => {
    const problems: string[] = [];
    for (const v of [GECIKME_WIDE, GECIKME_NARROW]) {
      const paper = v.bars[1] - 8;
      const r = (v.node / 22) * 16;
      // Soldan sağa: Y1, kuyruk, hat, Y2; aralarında boşluk kalır.
      if (!(v.y1 + r + 6 <= v.queue[0] && v.queue[1] + 6 <= v.link[0] && v.link[1] + 6 <= v.y2 - r && v.y2 + r + 6 <= v.width)) problems.push(`${v.width} sıra`);
      if (v.y1 - r - 4 - 20 < 0) problems.push(`${v.width} gelen paket`);
      // Düğüm adları başlık satırının altında, işleme yazısı ve hat yazısı kağıdın içinde kalır.
      if (v.y - v.node - 10 - v.font < 22 + 4) problems.push(`${v.width} düğüm adı başlığa değiyor`);
      if (v.y + v.node + 18 > paper || v.y + 26 > paper) problems.push(`${v.width} alt yazılar`);
      const [cx, cy, cw, ch] = v.chart;
      if (cx + cw > v.width || cy + ch + 28 > paper || cy - 8 - v.font < 0) problems.push(`${v.width} grafik`);
      if (v.bars[0] + v.bars[2] > v.width || v.bars[1] + v.bars[3] > v.height) problems.push(`${v.width} çubuklar`);
      // Göstergenin iki satırı çubuk kutusunun içinde kalır.
      if (v.bars[1] + 78 + 5 > v.bars[1] + v.bars[3]) problems.push(`${v.width} gösterge`);
      for (const lang of LANGS) {
        const s = gecikmeLabTexts[lang].scene;
        for (const p of PARAMS) {
          const rate = p.rate >= 1000 ? `${p.rate / 1000} Gbit/s` : `${p.rate} Mbit/s`;
          const link = s.link.replace('{km}', String(p.km)).replace('{rate}', rate);
          if (textWidth(link, v.font - 2) > v.link[1] - v.link[0]) problems.push(`${lang} ${v.width} ${link}`);
          // Gösterge: ad, boşluk ve süre kendi sütununa sığar.
          for (const d of DELAYS) {
            const w = 15 + textWidth(s.delays[d], v.font - 1) + 6 + textWidth(msText(delaysOf(p)[d]), v.font - 1);
            if (w > legendColumn(v) - 4) problems.push(`${lang} ${v.width} gösterge ${d}`);
          }
          // Üst satır: solda gecikmenin adı, sağda saat ya da vardı yazısı.
          const clock = `${msText(totalOf(p))}, ${s.done}`;
          for (const d of DELAYS) if (12 + textWidth(s.delays[d], v.font) + 16 + textWidth(clock, v.font) > v.width - 12) problems.push(`${lang} ${v.width} üst satır`);
        }
        if (textWidth(s.queue, v.font - 2) > v.queue[1] - v.queue[0]) problems.push(`${lang} ${v.width} kuyruk`);
        if (textWidth(s.axisY, v.font - 2) > v.width - v.chart[0]) problems.push(`${lang} ${v.width} eksen`);
        if (v.y1 - textWidth(s.checking, v.font - 2) / 2 < 0) problems.push(`${lang} ${v.width} inceleniyor`);
      }
    }
    expect(problems).toEqual([]);
    expect(GECIKME_NARROW.height).toBeLessThanOrEqual(290);
  });
});
