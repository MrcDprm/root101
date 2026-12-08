import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { modLabTexts } from '../src/i18n/modulasyon-deney.ts';
import { MOD_PARTS } from '../src/components/sahneler/ModulasyonSahnesi.tsx';
import {
  BAUD,
  bitErrors,
  bitRate,
  bitsPerSymbol,
  bitsText,
  carrierAt,
  constellation,
  decide,
  energy,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  MESSAGE,
  minDistance,
  MOD_NARROW,
  MOD_WIDE,
  NOISES,
  numText,
  pointOf,
  polarOf,
  rateText,
  SCHEMES,
  SIGMA,
  STAR_RANGE,
  symbolErrors,
  symbolsOf,
  textWidth,
  trials,
  TRIALS,
  UNIT_NOISE,
  waveAt,
  type ModLayout,
  type Params,
} from '../src/lib/modulasyon.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = SCHEMES.flatMap((s) => NOISES.map((noise) => ({ s, noise })));
const differ = (a: readonly (0 | 1)[], b: readonly (0 | 1)[]) => a.filter((x, i) => x !== b[i]).length;

describe('Modülasyonun benzetimi', () => {
  it('her yöntemin 2 üzeri k ayrı noktası var, ortalama enerji 1', () => {
    for (const s of SCHEMES) {
      const c = constellation(s);
      expect(c).toHaveLength(2 ** bitsPerSymbol(s));
      expect(new Set(c.map((x) => `${x.p.i.toFixed(6)} ${x.p.q.toFixed(6)}`)).size).toBe(c.length);
      expect(new Set(c.map((x) => bitsText(x.bits))).size).toBe(c.length);
      expect(energy(s)).toBeCloseTo(1, 12);
      // Bütün noktalar yıldız diyagramının içinde kalır.
      for (const x of c) expect(Math.max(Math.abs(x.p.i), Math.abs(x.p.q))).toBeLessThan(STAR_RANGE);
    }
    expect(SCHEMES.map(bitsPerSymbol)).toEqual([1, 1, 1, 2, 4]);
    expect(SCHEMES.map((s) => bitRate(s) / BAUD)).toEqual([1, 1, 1, 2, 4]);
  });

  it('en yakın iki nokta: BPSK 2, ASK, FSK ve QPSK kök 2, 16-QAM 2 bölü kök 10', () => {
    expect(minDistance('bpsk')).toBeCloseTo(2, 12);
    for (const s of ['ask', 'fsk', 'qpsk'] as const) expect(minDistance(s)).toBeCloseTo(Math.SQRT2, 12);
    expect(minDistance('qam16')).toBeCloseTo(2 / Math.sqrt(10), 12);
    expect(SCHEMES.map((s) => numText(minDistance(s)))).toEqual(['1.41', '1.41', '2', '1.41', '0.632']);
  });

  it('Gray kodu: en yakın komşu noktalar yalnız bir bitte ayrılır', () => {
    for (const s of ['qpsk', 'qam16'] as const) {
      const c = constellation(s);
      const d = minDistance(s);
      let pairs = 0;
      for (const a of c)
        for (const b of c)
          if (a !== b && Math.abs(Math.hypot(a.p.i - b.p.i, a.p.q - b.p.q) - d) < 1e-9) {
            pairs++;
            expect(differ(a.bits, b.bits), `${s} ${bitsText(a.bits)} ${bitsText(b.bits)}`).toBe(1);
          }
      // QPSK'da her noktanın 2, 16-QAM ızgarasında toplam 24 komşuluk var.
      expect(pairs / 2).toBe(s === 'qpsk' ? 4 : 24);
    }
  });

  it('QPSK noktaları 45, 135, 225 ve 315 derecede; ASK 0 sıfır genlikte, BPSK 0 ile 1 arasında 180 derece', () => {
    expect(constellation('qpsk').map((x) => Math.round(polarOf('qpsk', x.bits).deg)).sort((a, b) => a - b)).toEqual([45, 135, 225, 315]);
    expect(polarOf('ask', [0]).amp).toBe(0);
    expect(Math.abs(polarOf('bpsk', [1]).deg - polarOf('bpsk', [0]).deg)).toBeCloseTo(180, 9);
    for (const s of SCHEMES) for (const x of constellation(s)) expect(polarOf(s, x.bits).amp).toBeCloseTo(Math.hypot(x.p.i, x.p.q), 12);
  });

  it('alıcı en yakın noktayı seçer: gürültüsüz her nokta kendi bitleridir, sınırın iki yanı iki ayrı semboldür', () => {
    for (const s of SCHEMES) for (const x of constellation(s)) expect(decide(s, x.p)).toEqual(x.bits);
    const mid = (s: (typeof SCHEMES)[number], a: (0 | 1)[], b: (0 | 1)[], e: number) => {
      const p = pointOf(s, a);
      const q = pointOf(s, b);
      return { i: (p.i + q.i) / 2 + e * (q.i - p.i), q: (p.q + q.q) / 2 + e * (q.q - p.q) };
    };
    expect(decide('bpsk', mid('bpsk', [0], [1], -0.01))).toEqual([0]);
    expect(decide('bpsk', mid('bpsk', [0], [1], 0.01))).toEqual([1]);
    expect(decide('qam16', mid('qam16', [1, 1, 1, 1], [1, 0, 1, 1], -0.01))).toEqual([1, 1, 1, 1]);
    expect(decide('qam16', mid('qam16', [1, 1, 1, 1], [1, 0, 1, 1], 0.01))).toEqual([1, 0, 1, 1]);
  });

  it('dalga: mesaj sembollere bölünür; genlik, faz ve frekans sembolün noktasından gelir', () => {
    for (const s of SCHEMES) {
      const k = bitsPerSymbol(s);
      const sym = symbolsOf(s);
      expect(sym).toHaveLength(MESSAGE.length / k);
      expect(sym.flat()).toEqual([...MESSAGE]);
      for (let j = 0; j <= 800; j++) expect(Math.abs(waveAt(s, (j / 800) * MESSAGE.length))).toBeLessThanOrEqual(1 + 1e-12);
    }
    // Bitin ortası; her bitte taşıyıcının yerine bakılır.
    MESSAGE.forEach((b, n) => {
      for (const t of [n + 0.1, n + 0.37, n + 0.8]) {
        expect(waveAt('ask', t)).toBeCloseTo(b ? carrierAt(t) : 0, 12);
        expect(waveAt('bpsk', t)).toBeCloseTo(b ? carrierAt(t) : -carrierAt(t), 12);
        // FSK: 0 için bit başına bir dalga, 1 için iki dalga.
        expect(waveAt('fsk', t)).toBeCloseTo(Math.sin(2 * Math.PI * (b ? 2 : 1) * t), 12);
      }
    });
    // 16-QAM'de genlik noktanın merkeze uzaklığıyla orantılıdır.
    const peak = Math.max(...constellation('qam16').map((x) => Math.hypot(x.p.i, x.p.q)));
    symbolsOf('qam16').forEach((bits, n) => {
      const amp = Math.max(...Array.from({ length: 400 }, (_, j) => Math.abs(waveAt('qam16', n * 4 + (j / 400) * 4))));
      expect(amp).toBeCloseTo(polarOf('qam16', bits).amp / peak, 2);
    });
  });

  it('gürültü denemesi belirlenimlidir; alınan nokta gönderilen artı sigma çarpı birim gürültüdür', () => {
    for (const p of PARAMS) {
      const t = trials(p.s, p.noise);
      expect(t).toEqual(trials(p.s, p.noise));
      expect(t).toHaveLength(TRIALS);
      t.forEach((x, n) => {
        expect(x.bits).toHaveLength(bitsPerSymbol(p.s));
        expect(x.sent).toEqual(pointOf(p.s, x.bits));
        expect(x.got.i).toBeCloseTo(x.sent.i + SIGMA[p.noise] * UNIT_NOISE[n]!.i, 12);
        expect(x.got.q).toBeCloseTo(x.sent.q + SIGMA[p.noise] * UNIT_NOISE[n]!.q, 12);
        expect(x.decided).toEqual(decide(p.s, x.got));
        expect(x.bitErrors).toBe(differ(x.decided, x.bits));
      });
      if (p.noise === 'yok') expect(symbolErrors(t)).toBe(0);
    }
    // Gürültü arttıkça hata azalmaz.
    for (const s of SCHEMES) {
      const e = NOISES.map((n) => symbolErrors(trials(s, n)));
      for (let i = 1; i < e.length; i++) expect(e[i]).toBeGreaterThanOrEqual(e[i - 1]!);
    }
    // Ders adımının sonucu: orta gürültüde 16-QAM 16, QPSK 1, BPSK 0 sembolde yanılır.
    expect(['qam16', 'qpsk', 'bpsk'].map((s) => symbolErrors(trials(s as 'qpsk', 'orta')))).toEqual([16, 1, 0]);
    expect(bitErrors(trials('qam16', 'orta'))).toBe(17);
  });

  it('zaman çizelgesi: kurulumda dalga tamdır; her adımda imleç yalnız ileri gider ve adım sonunda varır', () => {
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

describe('Modülasyon dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/03-fiziksel/modulasyon/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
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
      for (const p of MOD_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni kendi aşamasının sayılarını söyler', () => {
    const at = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
    const g = at('gurultu');
    const expected: Record<string, string[]> = {
      kurulum: [bitsText(MESSAGE)],
      ask: [numText(minDistance('ask')), rateText(bitRate('ask'))],
      psk: [`${numText(minDistance('bpsk'))} `, '180'],
      qpsk: [rateText(bitRate('qpsk')), `${MESSAGE.length / 2} `, '45, 135, 225'],
      qam: [rateText(bitRate('qam16')), `${MESSAGE.length / 4} `],
      gurultu: [numText(minDistance(g.s))],
    };
    // Hata sayıları dile göre cümlenin içinde aranır.
    const se = symbolErrors(trials(g.s, g.noise));
    const qpsk = symbolErrors(trials('qpsk', g.noise));
    expect(stepsOf(tr).gurultu).toContain(`${TRIALS} sembolün ${se}'`);
    expect(stepsOf(tr).gurultu).toContain(`QPSK yalnız ${qpsk} sembolde`);
    expect(stepsOf(en).gurultu).toContain(`${se} of ${TRIALS} symbols`);
    expect(stepsOf(en).gurultu).toContain(`QPSK errs in only ${qpsk} symbol`);
    expect(symbolErrors(trials('bpsk', g.noise))).toBe(0);
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      const steps = stepsOf(text);
      for (const [id, values] of Object.entries(expected)) for (const v of values) expect(steps[id], `${id} ${v}`).toContain(v.replace('.', dec));
    }
  });

  it('çözümlü soru ve sorular benzetimin sonucunu söyler', () => {
    // 2400 baud ve 16-QAM: 9600 bit/s; 64-QAM 6 bit; QPSK'dan 16-QAM'e 2 ile 4 Mbit/s.
    expect(2400 * bitsPerSymbol('qam16')).toBe(9600);
    expect(Math.log2(64)).toBe(6);
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const)
      for (const s of ['9600', numText(minDistance('qpsk')), numText(minDistance('qam16')), rateText(bitRate('qpsk')), rateText(bitRate('qam16'))]) expect(text).toContain(s.replace('.', dec));
  });
});

describe('Modülasyon deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = modLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['schemes', 'short', 'noises'] as const) {
      expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
      expect(keysOf(a.scene[k])).toEqual([...(k === 'noises' ? NOISES : SCHEMES)].sort());
    }
    for (const k of ['noises', 'cols'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = modLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@|\|/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(modLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: hız, en yakın iki nokta ve hata sayısı', () => {
    const s = modLabTexts.tr;
    for (const p of PARAMS) {
      const [wave, noise] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(wave).toContain(rateText(bitRate(p.s)));
      expect(wave).toContain(`${bitsPerSymbol(p.s)} bit`);
      const t = trials(p.s, p.noise);
      const se = symbolErrors(t);
      expect(noise).toContain(numText(minDistance(p.s)));
      expect(noise.includes('hepsi doğru'), JSON.stringify(p)).toBe(se === 0);
      if (se > 0) {
        expect(noise).toContain(`${TRIALS} sembolün ${se} tanesi`);
        expect(noise).toContain(`${TRIALS * bitsPerSymbol(p.s)} bitin ${bitErrors(t)} biti`);
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = modLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Modülasyon sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const text = (name: string, x: number, y: number, s: string, font: number, anchor: 'start' | 'end' = 'start'): Box => {
    const w = textWidth(s, font);
    return { name, x: anchor === 'end' ? x - w : x, y: y - font * 0.8, w, h: font };
  };
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  // Sahnedeki kutular; ölçüler ModulasyonSahnesi.tsx ile aynıdır.
  const boxes = (v: ModLayout, lang: 'tr' | 'en'): Box[] => {
    const s = modLabTexts[lang].scene;
    const narrow = v.width < 500;
    const fs = v.font;
    const [x0, x1, y0, y1] = v.wave;
    const [cx, cy, R] = v.star;
    const [ix, iy, gap] = v.info;
    return [
      text('başlık', v.labelX, narrow ? 20 : 24, s.message.replace('{bits}', bitsText(MESSAGE)), fs),
      text('yöntem', v.width - 12, narrow ? 20 : 24, longest([s.carrier, ...Object.values(s.short)]), fs - 1, 'end'),
      { name: 'bitler', x: x0 - 2, y: v.bitsY - fs, w: x1 - x0 + 4, h: fs + 6 },
      { name: 'dalga', x: x0 - 2, y: y0, w: x1 - x0 + 4, h: y1 - y0 },
      { name: 'yıldız', x: cx - R - 4, y: cy - R - 4, w: 2 * R + 8, h: 2 * R + 8 },
      { name: 'bilgi', x: ix - 8, y: iy - fs - 6, w: v.width - 12 - ix + 8, h: 6 * gap + 6 },
    ];
  };

  it('başlık, bitler, dalga, yıldız diyagramı ve bilgi kutusu birbirine değmez; hepsi sahneye sığar', () => {
    const problems: string[] = [];
    for (const v of [MOD_WIDE, MOD_NARROW])
      for (const lang of LANGS) {
        const s = modLabTexts[lang].scene;
        const all = boxes(v, lang);
        for (const b of all) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++) if (overlap(all[i]!, all[j]!)) problems.push(`${lang} ${v.width} ${all[i]!.name} ile ${all[j]!.name}`);
        // Satır adları dalga kutusunun solunda kalır.
        for (const l of [s.bits, s.wave]) if (v.labelX + textWidth(l, v.font - 2) > v.wave[0] - 4) problems.push(`${lang} ${v.width} ${l} uzun`);
        // Bilgi kutusunun en uzun satırı kutuya sığar.
        const lines = [
          ...Object.values(s.schemes).map((x) => textWidth(x, v.font)),
          ...[s.carrierName, s.carrierInfo, s.carrierBits, s.perSymbol.replace('{k}', '4'), s.perSymbolOne, s.rate.replace('{rate}', '4 Mbit/s'), s.distance.replace('{d}', '0.632')].map((x) => textWidth(x, v.font - 1)),
          ...Object.values(s.noises).map((n) => textWidth(s.noise.replace('{noise}', n), v.font - 1)),
          textWidth(s.errors.replace('{n}', '64').replace('{se}', '33'), v.font),
        ];
        if (v.info[0] + Math.max(...lines) > v.width - 12) problems.push(`${lang} ${v.width} bilgi satırı uzun`);
        // Bilgi kutusunun altı satırı kutunun içindedir.
        if (v.info[1] + 5 * v.info[2] > v.info[1] - v.font - 6 + 6 * v.info[2] + 6) problems.push(`${lang} ${v.width} bilgi kutusu kısa`);
      }
    expect(problems).toEqual([]);
    expect(MOD_NARROW.height).toBeLessThanOrEqual(290);
  });
});
