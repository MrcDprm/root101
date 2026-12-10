import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { riskLabTexts } from '../src/i18n/risk-deney.ts';
import { chipW, DOT_R, RISK_PARTS, spread } from '../src/components/sahneler/RiskSahnesi.tsx';
import {
  bandOf,
  CONTROL,
  decisionOf,
  DEFAULTS,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  residual,
  risk,
  RISK_NARROW,
  RISK_WIDE,
  SCENARIOS,
  SCORES,
  textWidth,
  THRESHOLDS,
  type Params,
  type RiskLayout,
  type Score,
} from '../src/lib/risk.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin ayarlarından bir örneklem: her senaryo her puanda, önlem açık ve kapalı, her eşik; diğer senaryolar varsayılan.
const PARAMS: Params[] = SCENARIOS.flatMap((s) =>
  SCORES.flatMap((l) =>
    SCORES.flatMap((i) =>
      [true, false].flatMap((on) =>
        THRESHOLDS.map((threshold) => ({ ratings: { ...DEFAULTS.ratings, [s]: { l, i } }, controls: { ...DEFAULTS.controls, [s]: on }, threshold })),
      ),
    ),
  ),
);

describe('Risk benzetimi', () => {
  it('risk olasılık çarpı etkidir; bantlar 1-4, 5-9, 10-16 ve 20-25', () => {
    expect(risk({ l: 4, i: 5 })).toBe(20);
    expect([1, 4, 5, 9, 10, 16, 20, 25].map(bandOf)).toEqual(['dusuk', 'dusuk', 'orta', 'orta', 'yuksek', 'yuksek', 'kritik', 'kritik']);
    // 1-5 puanların çarpımı 17, 18 ve 19 olamaz; bant sınırları boşluk bırakmaz.
    const products = new Set(SCORES.flatMap((l) => SCORES.map((i) => l * i)));
    for (const x of [17, 18, 19]) expect(products.has(x)).toBe(false);
  });

  it('elle hesaplanan kalan riskler: fidye 6, oltalama 4, sel 4; eşik 6 ile hepsi kabul', () => {
    expect(residual('fidye', DEFAULTS)).toEqual({ l: 2, i: 3 });
    expect(residual('oltalama', DEFAULTS)).toEqual({ l: 1, i: 4 });
    expect(residual('sel', DEFAULTS)).toEqual({ l: 2, i: 2 });
    expect(SCENARIOS.map((s) => risk(DEFAULTS.ratings[s]))).toEqual([20, 16, 10]);
    expect(SCENARIOS.map((s) => risk(residual(s, DEFAULTS)))).toEqual([6, 4, 4]);
    expect(SCENARIOS.map((s) => decisionOf(s, DEFAULTS))).toEqual(['kabul', 'kabul', 'kabul']);
    expect(decisionOf('fidye', { ...DEFAULTS, threshold: 4 })).toBe('azalt');
  });

  it('önlem puanı 1in altına indirmez, kapalıyken puanı değiştirmez, hiçbir puanı artırmaz', () => {
    for (const p of PARAMS)
      for (const s of SCENARIOS) {
        const r = p.ratings[s];
        const x = residual(s, p);
        expect(x.l).toBeGreaterThanOrEqual(1);
        expect(x.i).toBeGreaterThanOrEqual(1);
        expect(x.l).toBeLessThanOrEqual(r.l);
        expect(x.i).toBeLessThanOrEqual(r.i);
        if (!p.controls[s]) expect(x).toEqual(r);
        else expect(x).toEqual({ l: Math.max(1, r.l - CONTROL[s].dl), i: Math.max(1, r.i - CONTROL[s].di) });
      }
    expect(residual('oltalama', { ...DEFAULTS, ratings: { ...DEFAULTS.ratings, oltalama: { l: 1 as Score, i: 3 as Score } } })).toEqual({ l: 1, i: 3 });
  });

  it('ders: kurulumda önlem yok; önlem ve karar adımlarında varsayılan önlemler açık', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'tehdit', 'zafiyet', 'risk', 'matris', 'onlem', 'karar']);
    for (const s of LESSON_STAGES.slice(0, 5)) expect(Object.values(s.p.controls).every((x) => !x)).toBe(true);
    for (const s of LESSON_STAGES.slice(5)) expect(s.p).toEqual(DEFAULTS);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda varır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment(DEFAULTS).stages]) {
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

describe('Risk dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/guvenlik/14-guvenlik-temelleri/tehdit-zafiyet-risk/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; cozumluSoru: { adimlar: string[]; cevap: string }; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of RISK_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimin puanlarını söyler', () => {
    const [f, o, s] = SCENARIOS.map((x) => DEFAULTS.ratings[x]);
    const [rf, ro, rs] = SCENARIOS.map((x) => residual(x, DEFAULTS));
    for (const text of [tr, en]) {
      const st = front(text).adimlar;
      expect(st.risk!.metin).toContain(`${f!.l}`);
      expect(st.risk!.metin).toContain(`${risk(f!)}`);
      for (const v of [`${o!.l}`, `${risk(o!)}`, `${s!.l}`, `${s!.i}`, `${risk(s!)}`]) expect(st.matris!.metin).toContain(v);
      for (const v of [`${rf!.l}`, `${rf!.i}`, `${risk(rf!)}`, `${ro!.l}`, `${risk(ro!)}`, `${rs!.i}`, `${risk(rs!)}`]) expect(st.onlem!.metin).toContain(v);
      expect(st.karar!.metin).toContain(`${DEFAULTS.threshold}`);
    }
  });

  it('çözümlü soru: 12, yalnız trafik sınırıyla 8, yalnız yedekle 6, ikisiyle 4; eşik 6', () => {
    const r = (l: number, i: number) => l * i;
    expect([r(3, 4), r(2, 4), r(3, 2), r(2, 2)]).toEqual([12, 8, 6, 4]);
    expect(bandOf(12)).toBe('yuksek');
    expect(bandOf(4)).toBe('dusuk');
    for (const text of [tr, en]) {
      const q = front(text).cozumluSoru;
      for (const [k, v] of [
        [0, '12'],
        [1, '8'],
        [2, '6'],
        [3, '4'],
      ] as const)
        expect(q.adimlar[k]).toContain(v);
    }
  });

  it('sorularda doğru cevap: zafiyet, 12 yüksek, olasılık, yok saymak', () => {
    expect(bandOf(3 * 4)).toBe('yuksek');
    for (const [text, answers] of [
      [tr, ['Zafiyet', '12, yüksek', 'Olasılığı', 'yok saymak']],
      [en, ['Vulnerability', '12, high', 'The likelihood', 'Ignore it']],
    ] as const) {
      const qs = front(text).sorular;
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
    // İki adımlı doğrulama yalnız olasılığı düşürür.
    expect(CONTROL.oltalama).toEqual({ dl: 3, di: 0 });
  });
});

describe('Risk deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = riskLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['threats', 'vulns', 'controls', 'bands', 'decisions', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['decisions', 'cols'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = riskLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(riskLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: risk, kalan risk ve karar', () => {
    const s = riskLabTexts.tr;
    for (const p of PARAMS) {
      const [m, o, k] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string, string];
      SCENARIOS.forEach((sc, n) => {
        expect(m).toContain(`${n + 1}. ${s.names[sc]}: olasılık ${p.ratings[sc].l}, etki ${p.ratings[sc].i}; risk ${risk(p.ratings[sc])}, ${s.names[`b-${bandOf(risk(p.ratings[sc]))}`]}.`);
        expect(o).toContain(`kalan risk ${risk(residual(sc, p))}`);
        expect(k).toContain(`${n + 1}. senaryonun kalan riski ${risk(residual(sc, p))}, eşik ${p.threshold}; ${decisionOf(sc, p) === 'kabul' ? 'kabul edilir' : 'eşiği aştığı için'}`);
      });
      // Değişmeyen puan için yerine cümlesi kurulmaz.
      expect(/(\d+) yerine \1 /.test(o)).toBe(false);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = riskLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Risk sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));

  it('başlık, kartlar, matris, eksenler, bant anahtarı ve alt satır birbirine değmez; yazılar sığar', () => {
    const problems: string[] = [];
    for (const v of [RISK_WIDE, RISK_NARROW] as RiskLayout[])
      for (const lang of LANGS) {
        const s = riskLabTexts[lang].scene;
        const fs = v.font;
        const narrow = v.width < 500;
        const [cx0, cx1, cy0, ch, cgap] = v.cards;
        const [mx0, my0, cell] = v.matrix;
        const side = 5 * cell;
        const axis = fs - 2;
        const th = textWidth(s.threshold.replace('{t}', '12'), fs - 1);
        const foot = longest(Object.values(s.foot).map((x) => x.replace('{t}', '12').replace('{k}', '3').replace('{a}', '3')));
        const legendTop = my0 + side + 2 * axis + (narrow ? 16 : 22);
        const legendRow = axis + (narrow ? 5 : 8);
        const boxes: Box[] = [
          { name: 'varlık', x: v.labelX, y: v.headY - fs, w: textWidth(s.asset, fs), h: fs },
          { name: 'eşik', x: v.width - v.labelX - th - 4, y: v.headY - fs, w: th + 8, h: fs + 6 },
          ...SCENARIOS.map((sc, n) => ({ name: `kart ${sc}`, x: cx0, y: cy0 + n * (ch + cgap), w: cx1 - cx0, h: ch })),
          { name: 'matris', x: mx0, y: my0, w: side, h: side + 2 * axis + 6 },
          // Dönük eksen yazısı ve sayılar matrisin solunda, sayıların sağ ucu mx0 - 4'te.
          { name: 'olasılık ekseni', x: mx0 - axis - 8 - axis / 2 - 2, y: my0, w: axis + 8 + axis / 2 + 1, h: side },
          { name: 'bant anahtarı', x: mx0, y: legendTop - axis, w: side, h: legendRow + axis },
          { name: 'alt satır', x: v.labelX, y: v.footY - fs, w: textWidth(foot, fs), h: fs },
        ];
        for (const b of boxes) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]!, boxes[j]!)) problems.push(`${lang} ${v.width} ${boxes[i]!.name} ile ${boxes[j]!.name}`);
        // Kartın ilk satırı: numara, tehdit, karar etiketi ve puan yan yana sığar.
        const score = textWidth('20 → 20', fs);
        const chip = Math.max(...Object.values(s.decisions).map((d) => chipW(d, fs)));
        for (const sc of SCENARIOS) {
          if ((narrow ? 22 : 28) + textWidth(s.threats[sc], fs) + 6 + chip + 8 + score + 8 > cx1 - cx0) problems.push(`${lang} ${v.width} ${sc} ilk satır sığmaz`);
          for (const line of [s.vuln.replace('{v}', s.vulns[sc]), s.control.replace('{c}', s.controls[sc]), s.noControl])
            if (8 + textWidth(line, fs - 1) > cx1 - cx0 - 6) problems.push(`${lang} ${v.width} ${line} sığmaz`);
        }
        // Kartın üç satırı kartın içinde kalır.
        const lineH = fs + (narrow ? 4 : 7);
        if (fs + 6 + 2 * lineH + 4 > ch) problems.push(`${lang} ${v.width} kart kısa`);
        // Bant anahtarında iki sütun: her yazı kendi yarısına sığar.
        for (const b of Object.values(s.bands)) if (axis + 4 + textWidth(b, axis) > side / 2 - 4) problems.push(`${lang} ${v.width} ${b} anahtar sığmaz`);
        if (textWidth(s.axisL, axis) > side) problems.push(`${lang} ${v.width} olasılık ekseni yazısı`);
      }
    expect(problems).toEqual([]);
    expect(RISK_NARROW.height).toBeLessThanOrEqual(290);
  });

  it('aynı hücredeki noktalar birbirine değmez ve hücreden taşmaz', () => {
    for (let n = 1; n <= 3; n++) {
      const all = SCENARIOS.slice(0, n);
      const spots = all.map((s) => spread(s, all, () => ({ l: 3, i: 3 })));
      for (const q of spots) {
        expect(Math.abs(q.dx) + DOT_R).toBeLessThanOrEqual(0.5);
        expect(Math.abs(q.dy) + DOT_R).toBeLessThanOrEqual(0.45);
      }
      for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++) expect(Math.hypot(spots[a]!.dx - spots[b]!.dx, spots[a]!.dy - spots[b]!.dy)).toBeGreaterThanOrEqual(2 * DOT_R);
    }
    // Ayrı hücrelerdeki noktalar hücre ortasındadır.
    expect(spread('fidye', SCENARIOS, (s) => ({ l: 1, i: SCENARIOS.indexOf(s) + 1 }))).toEqual({ dx: 0, dy: 0 });
  });
});
