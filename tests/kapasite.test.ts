import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { capLabTexts } from '../src/i18n/kapasite-deney.ts';
import { CAP_PARTS } from '../src/components/sahneler/KapasiteSahnesi.tsx';
import {
  BAND_HZ,
  bandText,
  BANDS,
  CAP_NARROW,
  CAP_WIDE,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  LEVELS,
  levelAt,
  maxLevels,
  noiseHalf,
  NOISE,
  nyquist,
  rateText,
  reachable,
  sampleAt,
  SAMPLES,
  separable,
  shannon,
  snrRatio,
  SNRS,
  SYMBOLS,
  symbolLevel,
  textWidth,
  type CapLayout,
  type Params,
} from '../src/lib/kapasite.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = BANDS.flatMap((band) => SNRS.flatMap((snr) => LEVELS.map((m) => ({ band, snr, m }))));

describe('Kanal kapasitesinin benzetimi', () => {
  it('Nyquist: B hertz saniyede 2B sembol, M seviye log2 M bit taşır', () => {
    expect(nyquist(3000, 2)).toBe(6000);
    expect(nyquist(3000, 16)).toBe(24000);
    expect(nyquist(3000, 64)).toBe(36000);
    expect(nyquist(4000, 8)).toBe(24000);
    for (const band of BANDS) for (const m of LEVELS) expect(nyquist(BAND_HZ[band], m)).toBeCloseTo(2 * BAND_HZ[band] * Math.log2(m), 6);
  });

  it('Shannon: B log2 1 artı SNR; desibel 10 log10 orandır', () => {
    expect(snrRatio(30)).toBeCloseTo(1000, 9);
    expect(snrRatio(20)).toBeCloseTo(100, 9);
    expect(shannon(3000, 30)).toBeCloseTo(3000 * Math.log2(1001), 6);
    expect(rateText(shannon(3000, 30))).toBe('29.9 kbit/s');
    expect(shannon(3000, 'yok')).toBe(Infinity);
    // Bant iki katına çıkınca kapasite iki katına çıkar.
    for (const snr of SNRS) if (snr !== 'yok') expect(shannon(6000, snr)).toBeCloseTo(2 * shannon(3000, snr), 6);
  });

  it('ayırt edilen en çok seviye kök 1 artı SNR; orada Nyquist hızı Shannon sınırına eşittir', () => {
    for (const snr of SNRS) {
      if (snr === 'yok') continue;
      const m = maxLevels(snr);
      expect(m).toBeCloseTo(Math.sqrt(1 + snrRatio(snr)), 12);
      expect(nyquist(3000, m)).toBeCloseTo(shannon(3000, snr), 6);
      for (const lv of LEVELS) expect(separable(lv, snr)).toBe(nyquist(3000, lv) <= shannon(3000, snr) + 1e-6);
    }
    expect(Math.floor(maxLevels(30))).toBe(31);
    expect(separable(16, 30)).toBe(true);
    expect(separable(64, 30)).toBe(false);
    for (const m of LEVELS) expect(separable(m, 'yok')).toBe(true);
  });

  it('gürültü bantları ayırt edilen sınırda tam değer; daha az seviyede arada boşluk kalır', () => {
    for (const snr of SNRS) {
      if (snr === 'yok') {
        expect(noiseHalf(snr)).toBe(0);
        continue;
      }
      const h = noiseHalf(snr);
      const mmax = maxLevels(snr);
      // Komşu iki seviyenin arası tam iki bant yarı genişliği.
      expect(levelAt(mmax, 1) - levelAt(mmax, 0)).toBeCloseTo(2 * h, 12);
      for (const m of LEVELS) expect(levelAt(m, 1) - levelAt(m, 0) >= 2 * h - 1e-12).toBe(separable(m, snr));
    }
  });

  it('ulaşılabilen hız Nyquist hızı ile Shannon sınırının küçüğüdür', () => {
    for (const p of PARAMS) {
      const b = BAND_HZ[p.band];
      const r = reachable(b, p.m, p.snr);
      expect(r).toBe(Math.min(nyquist(b, p.m), shannon(b, p.snr)));
      expect(r).toBeLessThanOrEqual(nyquist(b, p.m));
      if (p.snr === 'yok') expect(r).toBe(nyquist(b, p.m));
    }
    expect(reachable(3000, 64, 30)).toBeCloseTo(shannon(3000, 30), 6);
    expect(reachable(3000, 16, 30)).toBe(24000);
  });

  it('sinyal: her sembol bir seviyededir; gürültüsüz örnek tam seviyede, gürültülü örnek seviyeye bandın yarısı ölçeğinde gürültü ekler', () => {
    for (const m of LEVELS)
      for (let n = 0; n < SYMBOLS; n++) {
        const k = symbolLevel(m, n);
        expect(Number.isInteger(k) && k >= 0 && k < m).toBe(true);
        for (let j = 0; j < SAMPLES; j++) {
          expect(sampleAt(m, 'yok', n, j)).toBe(levelAt(m, k));
          expect(sampleAt(m, 30, n, j) - levelAt(m, k)).toBeCloseTo(0.5 * noiseHalf(30) * NOISE[n * SAMPLES + j]!, 12);
        }
      }
    expect(levelAt(16, 0)).toBe(-1);
    expect(levelAt(16, 15)).toBe(1);
  });

  it('metin biçimleri: bit/s, kbit/s, Mbit/s ve bant', () => {
    expect([rateText(500), rateText(6000), rateText(133164229)]).toEqual(['500 bit/s', '6 kbit/s', '133 Mbit/s']);
    expect(BANDS.map((b) => bandText(BAND_HZ[b]))).toEqual(['3 kHz', '1 MHz', '20 MHz']);
  });

  it('zaman çizelgesi: kurulumda sinyal tamdır; her adımda yalnız ileri gider ve adım sonunda varır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, ...PARAMS.map((p) => experiment(p).stages)]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          expect(fr.q).toBeGreaterThanOrEqual(last);
          last = fr.q;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('Kanal kapasitesi dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/03-fiziksel/kanal-kapasitesi/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  const stepsOf = (text: string): Record<string, string> => {
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
    const parsed = parse(front) as { adimlar: Record<string, { metin: string }> };
    return Object.fromEntries(Object.entries(parsed.adimlar).map(([k, v]) => [k, v.metin]));
  };

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of CAP_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni kendi aşamasının sayılarını söyler', () => {
    const at = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
    const b = (id: string) => BAND_HZ[at(id).band];
    const expected: Record<string, string[]> = {
      kurulum: [bandText(b('kurulum'))],
      nyquist: [`${2 * b('nyquist')} `, rateText(nyquist(b('nyquist'), at('nyquist').m))],
      seviye: [`${at('seviye').m}`, `${Math.log2(at('seviye').m)} bit`, rateText(nyquist(b('seviye'), at('seviye').m))],
      gurultu: [`${at('gurultu').snr} dB`, `${snrRatio(30)} `, `${Math.floor(maxLevels(at('gurultu').snr))} `, `${at('gurultu').m} `],
      shannon: [rateText(shannon(b('shannon'), at('shannon').snr)), rateText(nyquist(b('shannon'), at('shannon').m))],
      sinir: [`${at('sinir').m} `, rateText(nyquist(b('sinir'), at('sinir').m)), rateText(reachable(b('sinir'), at('sinir').m, at('sinir').snr))],
    };
    expect(separable(at('gurultu').m, at('gurultu').snr)).toBe(true);
    expect(separable(at('sinir').m, at('sinir').snr)).toBe(false);
    for (const [text, lang] of [
      [tr, 'tr'],
      [en, 'en'],
    ] as const) {
      const steps = stepsOf(text);
      for (const [id, values] of Object.entries(expected)) for (const v of values) expect(steps[id], `${id} ${v}`).toContain(localNumbers(v, lang));
    }
  });

  it('çözümlü soru ve sorular benzetimin sonucunu söyler', () => {
    // 3000 Hz ve 30 dB: 29,9 kbit/s, yaklaşık 32 seviye; 4 kHz ve 8 seviye 24 kbit/s; 20 dB 100 kat; 64 seviye 36 kbit/s.
    expect(Math.round(Math.log2(maxLevels(30)) * 2) / 2).toBe(5);
    expect(nyquist(4000, 8)).toBe(24000);
    for (const [text, lang] of [
      [tr, 'tr'],
      [en, 'en'],
    ] as const) {
      for (const s of [rateText(nyquist(4000, 8)), rateText(nyquist(3000, 64)), '9.97', `${snrRatio(20)}`]) expect(text).toContain(localNumbers(s, lang));
      // Çözümlü sorunun kendi adımları: Shannon sınırı ve gereken seviye sayısı.
      const front = parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as { cozumluSoru: { adimlar: string[]; cevap: string } };
      const levels = 2 ** Math.round(Math.log2(maxLevels(30)));
      expect(front.cozumluSoru.adimlar[1]).toContain(localNumbers(rateText(shannon(3000, 30)), lang));
      expect(front.cozumluSoru.adimlar[2]).toContain(`${levels} `);
      expect(front.cozumluSoru.cevap).toContain(`${levels} `);
    }
  });
});

describe('Kanal kapasitesi deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = capLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    expect(keysOf(a.scene.bands)).toEqual([...BANDS].sort());
    for (const k of ['bands', 'snrs', 'cols'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.controls.snrs)).toEqual(SNRS.map(String).sort());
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
          const s = capLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@|\||Infinity|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(capLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: Nyquist hızı, seviyelerin ayrılıp ayrılmadığı ve ulaşılabilen hız', () => {
    const s = capLabTexts.tr;
    for (const p of PARAMS) {
      const b = BAND_HZ[p.band];
      const [ny, sh] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(ny).toContain(rateText(nyquist(b, p.m)));
      expect(ny.includes('ayrı kalır')).toBe(p.snr !== 'yok' && separable(p.m, p.snr));
      expect(ny.includes('karışır')).toBe(p.snr !== 'yok' && !separable(p.m, p.snr));
      if (p.snr === 'yok') expect(sh).toContain('Shannon sınırı yoktur');
      else {
        expect(sh).toContain(rateText(shannon(b, p.snr)));
        expect(sh).toContain(rateText(reachable(b, p.m, p.snr)));
        expect(sh.includes('aşar')).toBe(nyquist(b, p.m) > shannon(b, p.snr));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = capLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kanal kapasitesi sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const text = (name: string, x: number, y: number, s: string, font: number, anchor: 'start' | 'end' = 'start'): Box => {
    const w = textWidth(s, font);
    return { name, x: anchor === 'end' ? x - w : x, y: y - font * 0.8, w, h: font };
  };
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  // Sahnedeki kutular; ölçüler KapasiteSahnesi.tsx ile aynıdır.
  const boxes = (v: CapLayout, lang: 'tr' | 'en'): Box[] => {
    const s = capLabTexts[lang].scene;
    const narrow = v.width < 500;
    const fs = v.font;
    const [sx0, sx1, sy0, sy1] = v.signal;
    const [cx0, cx1, cy0, cy1] = v.chart;
    const [iy, gap] = v.info;
    return [
      text('başlık', v.labelX, narrow ? 20 : 24, longest(BANDS.map((b) => `${s.bands[b]}, ${bandText(BAND_HZ[b])}`)), fs),
      text('gürültü', v.width - 12, narrow ? 20 : 24, longest([s.noNoise, s.snr.replace('{db}', '40')]), fs - 1, 'end'),
      { name: 'seviyeler', x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 },
      { name: 'grafik', x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0 },
      { name: 'bilgi', x: v.labelX - 4, y: iy - fs - 6, w: v.width - 8 - (v.labelX - 4), h: 4 * gap + 6 },
    ];
  };

  it('başlık, seviyeler, grafik ve bilgi kutusu birbirine değmez; yazılar sığar', () => {
    const problems: string[] = [];
    for (const v of [CAP_WIDE, CAP_NARROW])
      for (const lang of LANGS) {
        const s = capLabTexts[lang].scene;
        const fs = v.font;
        const narrow = v.width < 500;
        const all = boxes(v, lang);
        for (const b of all) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++) if (overlap(all[i]!, all[j]!)) problems.push(`${lang} ${v.width} ${all[i]!.name} ile ${all[j]!.name}`);
        // Bilgi satırları, renk çizgisinden sonra, kutuya sığar.
        const lines = [
          s.bandNoise.replace('{b}', '20 MHz').replace('{db}', '40').replace('{ratio}', '10000'),
          s.nyq.replace('{m}', '64').replace('{r}', '36 kbit/s'),
          s.sh.replace('{r}', '266 Mbit/s'),
          s.reach.replace('{r}', '266 Mbit/s'),
        ];
        // Satırlar birbirine binmez.
        if (v.info[1] < fs + 3) problems.push(`${lang} ${v.width} bilgi satırları sık`);
        const start = v.labelX + 2 + (narrow ? 14 : 18) + 4;
        for (const l of lines) if (start + textWidth(l, fs) > v.width - 12) problems.push(`${lang} ${v.width} ${l} sığmaz`);
        // Grafiğin eksen yazıları birbirine değmez.
        const [cx0, , , , cleanW] = v.chart;
        const gx0 = cx0 + (narrow ? 22 : 28);
        const gx1 = v.chart[1] - cleanW - 4;
        if (gx0 + textWidth(s.axisY, fs - 4) + 6 > gx1 - textWidth(s.axisX, fs - 4)) problems.push(`${lang} ${v.width} eksen yazıları`);
        if (textWidth(s.clean, fs - 4) > cleanW) problems.push(`${lang} ${v.width} gürültüsüz sütun dar`);
      }
    expect(problems).toEqual([]);
    expect(CAP_NARROW.height).toBeLessThanOrEqual(290);
  });
});
