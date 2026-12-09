import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { fill } from '../src/i18n/ui.ts';
import { analogLabTexts } from '../src/i18n/analog-deney.ts';
import { ANALOG_PARTS } from '../src/components/sahneler/AnalogSahnesi.tsx';
import {
  ALL_PARAMS,
  ANALOG_DEFAULT,
  ANALOG_NARROW,
  ANALOG_NODES,
  ANALOG_WIDE,
  ATTEN,
  BITS,
  codeFont,
  codesStaggered,
  DIGITAL_NODES,
  END_NODES,
  experiment,
  flipCount,
  frameAt,
  GAIN,
  lesson,
  levelCount,
  levelValue,
  LINE_V,
  measureRows,
  MID,
  NOISE_AMP,
  NOISES,
  nodeEdges,
  POINTS,
  RATES,
  segmentOf,
  simulate,
  STAGES,
  stepMv,
  SUB,
  textWidth,
  wrongSamples,
} from '../src/lib/analog.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const runs = ALL_PARAMS.map(simulate);

describe('Analog ve sayısal benzetimi', () => {
  it('varsayılan ayarda örnekler, seviyeler ve kodlar ders metnindeki gibi', () => {
    const r = simulate(ANALOG_DEFAULT);
    expect(r.samples.map((x) => Math.round(x * 1000))).toEqual([144, 509, 337, 712, -144, -509, -337, -712]);
    expect(r.levels).toEqual([4, 6, 5, 6, 3, 1, 2, 1]);
    expect(r.codes.join(' ')).toBe('100 110 101 110 011 001 010 001');
    expect(r.bits).toHaveLength(24);
    expect([r.digitalErr, r.analogErr, flipCount(r)]).toEqual([65, 116, 0]);
  });

  it('her ayarda örnek kendi seviyesinin içinde; yuvarlama hatası yarım seviyeyi aşmaz, kod seviyenin ikili yazılışı', () => {
    for (const r of runs) {
      const { bits, rate } = r.params;
      expect(r.samples).toHaveLength(rate);
      r.samples.forEach((x, i) => {
        const k = r.levels[i] as number;
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThan(levelCount(bits));
        expect(Math.abs((r.quantized[i] as number) - x) * 1000).toBeLessThanOrEqual(stepMv(bits) / 2 + 1e-6);
        // Değerler 1 mV'a yuvarlanır; 4 bitte seviye ortaları 0,5 mV'a düşer.
        expect(Math.abs((r.quantized[i] as number) - levelValue(k, bits))).toBeLessThanOrEqual(0.0005 + 1e-9);
        expect(parseInt(r.codes[i] as string, 2)).toBe(k);
        expect(r.codes[i]).toHaveLength(bits);
      });
      expect(r.bits.join('')).toBe(r.codes.join(''));
    }
  });

  it('analog yolda her parça sinyali yarıya indirir, gürültü ekler, yükselteç ikisini birlikte büyütür', () => {
    for (const r of runs) {
      const amp = NOISE_AMP[r.params.noise];
      expect(r.analog).toHaveLength(4);
      for (let s = 1; s <= 3; s++)
        (r.analog[s] as number[]).forEach((v, k) => {
          const clean = GAIN * ATTEN * ((r.analog[s - 1] as number[])[k] as number);
          expect(Math.abs(v - clean)).toBeLessThanOrEqual(GAIN * amp + 0.002);
        });
    }
  });

  it('sayısal yolda tekrarlayıcı bitin ortasındaki ölçümün işaretine bakar; zayıf gürültü hiçbir ayarda bit bozmaz', () => {
    for (const r of runs) {
      let cur = r.bits;
      for (const l of r.line) {
        expect(l.arrived).toHaveLength(cur.length * SUB);
        l.out.forEach((b, i) => expect(b).toBe((l.arrived[i * SUB + MID] as number) > 0 ? 1 : 0));
        expect(l.flipped).toEqual(l.out.flatMap((b, i) => (b !== cur[i] ? [i] : [])));
        l.arrived.forEach((v, k) => expect(Math.abs(v - (cur[Math.floor(k / SUB)] === 1 ? 1 : -1) * LINE_V * ATTEN)).toBeLessThanOrEqual(NOISE_AMP[r.params.noise] + 0.001));
        cur = l.out;
      }
      if (r.params.noise === 'zayif') expect(flipCount(r)).toBe(0);
      if (flipCount(r) === 0) expect(r.receivedLevels).toEqual(r.levels);
    }
    expect(runs.filter((r) => flipCount(r) > 0).length).toBeGreaterThan(0);
  });

  it('bozulmayan örnekte sayısal hata yalnız yuvarlamadır; güçlü gürültüde analog yol hep daha hatalı', () => {
    for (const r of runs) {
      const wrong = wrongSamples(r);
      r.samples.forEach((_, i) => {
        if (!wrong.includes(i)) expect(r.receivedValues[i]).toBe(r.quantized[i]);
      });
      if (r.params.noise === 'guclu') expect(r.analogErr).toBeGreaterThan(r.digitalErr);
    }
    // Zayıf gürültüde 2 bit ve 16 kHz'te yuvarlama baskın kalır; karsi-analog metni bu yüzden vardır.
    expect(runs.some((r) => r.analogErr < r.digitalErr)).toBe(true);
  });

  it('aynı ayar her seferinde aynı sonucu verir', () => {
    for (const p of ALL_PARAMS.slice(0, 6)) expect(simulate(p)).toEqual(simulate(p));
  });
});

describe('Analog ve sayısal dersi', () => {
  const { run, timeline } = lesson();
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/analog-sayisal/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('adımlar aşamalarla aynı; mdx her adımı ve her parçayı anlatır', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual([...STAGES]);
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of STAGES) expect(steps).toContain(`\n  ${s}:\n`);
      for (const p of ANALOG_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    const strong = simulate({ ...ANALOG_DEFAULT, noise: 'guclu' });
    const four = simulate({ ...ANALOG_DEFAULT, bits: 4 });
    for (const text of [tr, en]) {
      expect(text).toContain(run.codes.join(' '));
      for (const mv of [144, 509]) expect(text).toContain(`${mv} mV`);
      expect(text).toContain(`${run.digitalErr} mV`);
      expect(text).toContain(`${run.analogErr} mV`);
      expect(text).toContain(`${strong.analogErr} mV`);
      expect(text).toContain(`${strong.digitalErr} mV`);
      expect(text).toContain(`${four.digitalErr} mV`);
      expect(text).toContain(`${NOISE_AMP.zayif * 1000} mV`);
    }
    expect(flipCount(strong)).toBe(1);
    expect(tr).toContain('bir bit ters okunur');
    expect(en).toContain('one bit is read inverted');
  });

  it('saat ilerledikçe sahnedeki her şey yalnız artar; ilk adımda boş, son adımda her örnek karşılaştırılmış', () => {
    expect(frameAt(run, 0)).toMatchObject({ sampled: 0, quantized: 0, coded: 0, seg: 0, compared: 0 });
    let prev = frameAt(run, 0.001);
    for (let k = 1; k <= 140; k++) {
      const f = frameAt(run, (7 * k) / 140);
      for (const key of ['sampled', 'quantized', 'coded', 'seg', 'compared'] as const) expect(f[key]).toBeGreaterThanOrEqual(prev[key]);
      if (f.seg === prev.seg) expect(f.segAt).toBeGreaterThanOrEqual(prev.segAt - 1e-9);
      prev = f;
    }
    expect(frameAt(run, 7)).toMatchObject({ stage: 'karsilastir', sampled: 8, quantized: 8, coded: 8, seg: 3, segAt: 1, compared: 8 });
    // k. adım saatin k-1 ile k arasında oynar: örnekleme adımı yarıdayken örneklerin yarısı alınmış, nicemleme yarıdayken
    // örneklerin hepsi alınmış ve yarısı yuvarlanmış.
    expect(frameAt(run, 0.5)).toMatchObject({ stage: 'ornekleme', sampled: 4, quantized: 0 });
    expect(frameAt(run, 1.5)).toMatchObject({ stage: 'nicemleme', sampled: 8, quantized: 4, coded: 0 });
  });

  it('ölçüm tablosu alınan örnekler kadar satır verir; değerler aşama geldikçe dolar', () => {
    expect(measureRows(run, frameAt(run, 0))).toEqual([]);
    const half = measureRows(run, frameAt(run, 1));
    expect(half.map((r) => r.i)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(half.every((r) => r.level === null && r.code === null && r.digital === null)).toBe(true);
    const end = measureRows(run, frameAt(run, 7));
    expect(end[0]).toMatchObject({ i: 1, us: 0, mv: 144, level: 4, code: '100', digital: 125 });
    expect(end[1]?.us).toBe(125);
    expect(measureRows(simulate({ ...ANALOG_DEFAULT, rate: 16 }), frameAt(simulate({ ...ANALOG_DEFAULT, rate: 16 }), 1))[1]?.us).toBe(62.5);
  });
});

describe('Analog ve sayısal deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    expect(keysOf(analogLabTexts.en.steps)).toEqual(keysOf(analogLabTexts.tr.steps));
    expect(keysOf(analogLabTexts.en.controls)).toEqual(keysOf(analogLabTexts.tr.controls));
    expect(keysOf(analogLabTexts.en.scene)).toEqual(keysOf(analogLabTexts.tr.scene));
    for (const lang of LANGS) expect(keysOf(analogLabTexts[lang].controls.noiseNames)).toEqual([...NOISES].sort());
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
          const r = renderText(t, analogLabTexts[lang].steps, {}, analogLabTexts[lang].and);
          // Türkçede ondalık ayırıcı virgül, İngilizcede nokta.
          const wrongDecimal = lang === 'tr' ? /\d\.\d/ : /\d,\d/;
          for (const s of [r.baslik, localNumbers(r.metin, lang)]) if (/\{\w+\}/.test(s) || STYLE.test(s) || wrongDecimal.test(s)) problems.push(`${lang} ${JSON.stringify(p)}: ${s}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(analogLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metinler sonuca uyar: düşük örnekleme hızı, bozulan bit ve iki yönde karşılaştırma', () => {
    const body = (p: (typeof ALL_PARAMS)[number]) => experiment(p).texts.flatMap((t) => t.body.map((b) => b.key));
    for (const p of ALL_PARAMS) expect(body(p)).toContain(p.rate < 6 ? 'ornek-az' : 'ornek-yeter');
    expect(body({ bits: 2, rate: 16, noise: 'zayif' })).toContain('karsi-analog');
    expect(body(ANALOG_DEFAULT)).toContain('karsi-sayisal');
    expect(body({ bits: 3, rate: 16, noise: 'guclu' })).toEqual(expect.arrayContaining(['hat-bozuldu', 'karsi-bit']));
    expect(body({ bits: 3, rate: 8, noise: 'guclu' })).toContain('hat-bozuldu-tek');
    // Hatanın nedeni sonuca uyar: yanlış seviyeye düşen örnek varsa bitler de sayılır, yoksa yalnız yuvarlama.
    for (const p of ALL_PARAMS) {
      const wrong = wrongSamples(simulate(p)).length > 0;
      const keys = body(p);
      expect(keys).toContain(wrong ? 'karsi-neden-bit' : 'karsi-neden');
      expect(keys).not.toContain(wrong ? 'karsi-neden' : 'karsi-neden-bit');
      if (wrong) expect(keys).not.toContain('karsi-analog');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint } = analogLabTexts[lang];
      const all = [hint, c.bits, c.rate, c.noise, c.adcNow, c.lineNow, c.measure, c.empty, ...Object.values(c.noiseNames), ...Object.values(c.cols), s.analogRow, s.digitalRow, ...Object.values(s.ends), ...Object.values(s.plotA), ...Object.values(s.plotD)];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Analog ve sayısal sahnesi', () => {
  const VIEWS = [ANALOG_WIDE, ANALOG_NARROW];

  it('düğümler sahnenin içinde, birbirine değmez; hat parçaları görünecek kadar uzun', () => {
    for (const v of VIEWS) {
      for (const nodes of [ANALOG_NODES, DIGITAL_NODES]) {
        const edges = nodes.map((n) => nodeEdges(v, n));
        expect(edges[0]![0]).toBeGreaterThanOrEqual(4);
        expect(edges[3]![1]).toBeLessThanOrEqual(v.width - 4);
      }
      for (const row of ['analog', 'sayisal'] as const)
        for (let s = 1; s <= 3; s++) {
          const [a, b] = segmentOf(v, row, s);
          expect(b - a).toBeGreaterThanOrEqual(40);
        }
    }
  });

  it('uç cihaz adları kutulara, yol ve grafik adları sahneye sığar', () => {
    const problems: string[] = [];
    for (const v of VIEWS)
      for (const lang of LANGS) {
        const s = analogLabTexts[lang].scene;
        for (const n of END_NODES) if (textWidth(s.ends[n as keyof typeof s.ends], v.font - 1) > v.endBox[0] - 10) problems.push(`${lang} ${v.width} ${n}`);
        const titles = [s.analogRow, s.digitalRow, s.plotA.kaynak, s.plotA.son, s.plotD.ornek, s.plotD.son, fill(s.plotA.hat, { s: 3 }), fill(s.plotD.hat, { s: 3 })];
        for (const t of titles) if (textWidth(t, v.font - 1) > v.width - 12) problems.push(`${lang} ${v.width} ${t}`);
      }
    expect(problems).toEqual([]);
  });

  it('satırlar sırayla aşağı iner; kodlar en kalabalık ayarda da örnek aralığına sığar; telefonda sahne kısa kalır', () => {
    for (const v of VIEWS) {
      const ys = [v.analogLabelY, v.analogY, v.digitalLabelY, v.digitalY, v.plotALabelY, v.plotA[0], v.plotA[1], v.plotDLabelY, v.plotD[0], v.plotD[1], v.codeY];
      expect(ys.every((y, i) => i === 0 || y > (ys[i - 1] as number))).toBe(true);
      // Yolların düğümleri ve adları üst üste binmez.
      expect(v.analogY - v.endBox[1] / 2 - v.analogLabelY).toBeGreaterThanOrEqual(4);
      expect(v.digitalY - v.endBox[1] / 2 - v.digitalLabelY).toBeGreaterThanOrEqual(4);
      expect(v.digitalLabelY - v.font - (v.analogY + v.endBox[1] / 2)).toBeGreaterThanOrEqual(4);
      expect(v.codeY + 12).toBeLessThanOrEqual(v.height);
      for (const bits of BITS)
        for (const rate of RATES) {
          const room = (v.right - v.left) / rate;
          // Sığmayan kodlar iki sıraya dağılır; o zaman her kodun iki örnek aralığı yeri olur.
          const w = textWidth('0'.repeat(bits), codeFont(v), true);
          expect(w + 4).toBeLessThanOrEqual(codesStaggered(v, rate, bits) ? 2 * room : room);
        }
      expect(codeFont(v)).toBeGreaterThanOrEqual(9);
      expect(POINTS % 16).toBe(0);
    }
    expect(ANALOG_NARROW.height).toBeLessThanOrEqual(450);
    expect(ANALOG_NARROW.width).toBe(400);
  });
});
