import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { ortamLabTexts } from '../src/i18n/ortam-deney.ts';
import { ORTAM_PARTS } from '../src/components/sahneler/OrtamSahnesi.tsx';
import {
  budgetOf,
  CHART_DECADES,
  curveOf,
  dbText,
  disturbed,
  DISTANCES,
  distText,
  experiment,
  frameAt,
  fspl,
  GUIDED,
  GUIDED_BUDGET,
  legendStarts,
  LESSON_STAGES,
  lesson,
  limitOf,
  lossOf,
  MEDIA,
  NOISES,
  ORTAM_NARROW,
  ORTAM_WIDE,
  reachedBy,
  repeaterSpots,
  repeatersOf,
  strengthAt,
  textWidth,
  WIRELESS_BUDGET,
  type Medium,
  type OrtamLayout,
  type Params,
} from '../src/lib/ortam.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = DISTANCES.flatMap((d) => NOISES.map((noise) => ({ d, noise })));

describe('Ortamların kaybı', () => {
  it('dersin sayıları: 100 m de bükümlü çift 20, koaks 6,5, fiber 0,04, kablosuz 80,1 dB', () => {
    expect(lossOf('utp', 100)).toBe(20);
    expect(lossOf('koaks', 100)).toBe(6.5);
    expect(lossOf('fiber', 100)).toBeCloseTo(0.04, 12);
    expect(dbText(lossOf('kablosuz', 100))).toBe('80.1 dB');
    expect(dbText(lossOf('utp', 1000))).toBe('200 dB');
    expect(dbText(lossOf('kablosuz', 1000))).toBe('100 dB');
  });

  it('boş uzay kaybı 2,4 GHz te 1 m de yaklaşık 40 dB; uzaklık 10 katına çıkınca 20 dB, iki katına çıkınca 6 dB artar', () => {
    expect(fspl(1)).toBeCloseTo(40.05, 2);
    for (const d of [1, 10, 100, 1000]) expect(fspl(10 * d) - fspl(d)).toBeCloseTo(20, 9);
    expect(fspl(200) - fspl(100)).toBeCloseTo(6.02, 2);
    // Kablolu ortamlarda kayıp uzaklıkla doğru orantılıdır.
    for (const m of GUIDED) expect(lossOf(m, 1000)).toBeCloseTo(10 * lossOf(m, 100), 9);
  });

  it('sınırlar: bükümlü çift 100 m, koaks 308 m, fiber 50 km, kablosuz açık alanda 1,25 km', () => {
    expect(WIRELESS_BUDGET).toBe(102);
    expect(GUIDED_BUDGET).toBe(20);
    expect(distText(limitOf('utp'))).toBe('100 m');
    expect(distText(limitOf('koaks'))).toBe('308 m');
    expect(distText(limitOf('fiber'))).toBe('50 km');
    expect(distText(limitOf('kablosuz'))).toBe('1.25 km');
    // Sınırda kayıp tam alıcının kaldırabildiği kadardır.
    for (const m of MEDIA) expect(lossOf(m, limitOf(m))).toBeCloseTo(budgetOf(m), 9);
  });

  it('tekrarlayıcılar yolu sınırı aşmayan parçalara böler; sınırdaki yol tekrarlayıcı istemez', () => {
    expect(DISTANCES.map((d) => repeatersOf('utp', d))).toEqual([0, 0, 4, 9, 99]);
    expect(DISTANCES.map((d) => repeatersOf('koaks', d))).toEqual([0, 0, 1, 3, 32]);
    expect(DISTANCES.map((d) => repeatersOf('fiber', d))).toEqual([0, 0, 0, 0, 0]);
    expect(DISTANCES.map((d) => repeatersOf('kablosuz', d))).toEqual([0, 0, 0, 0, 7]);
    for (const m of MEDIA)
      for (const d of DISTANCES) {
        const n = repeatersOf(m, d);
        // n tekrarlayıcıyla her parça sınırın içinde kalır, bir eksiğiyle kalmaz.
        expect(d / (n + 1)).toBeLessThanOrEqual(limitOf(m) + 1e-9);
        if (n > 0) expect(d / n).toBeGreaterThan(limitOf(m));
        const spots = repeaterSpots(m, d);
        expect(spots).toHaveLength(n);
        for (const s of spots) expect(s > 0 && s < 1).toBe(true);
      }
  });

  it('sinyal yolda zayıflar, tekrarlayıcıda yenilenir ve hiçbir yerde alıcının sınırının altına düşmez', () => {
    for (const m of MEDIA)
      for (const d of DISTANCES) {
        const spots = repeaterSpots(m, d);
        let last = Infinity;
        for (let i = 0; i <= 400; i++) {
          const frac = i / 400;
          const s = strengthAt(m, d, frac);
          expect(s).toBeGreaterThanOrEqual(-1e-9);
          expect(s).toBeLessThanOrEqual(1);
          // Güç yalnız bir tekrarlayıcıyı geçince artar.
          const passed = spots.some((p) => p > (i - 1) / 400 && p <= frac + 1e-9);
          if (!passed) expect(s).toBeLessThanOrEqual(last + 1e-9);
          last = s;
        }
        if (spots.length === 0) expect(strengthAt(m, d, 1)).toBeCloseTo(1 - lossOf(m, d) / budgetOf(m), 9);
        // Tekrarlayıcının hemen önünde güç sınıra inmiştir, hemen arkasında yenidir.
        for (const p of spots) {
          expect(strengthAt(m, d, p - 1e-9)).toBeLessThan(0.01);
          expect(strengthAt(m, d, p + 1e-9)).toBeGreaterThan(m === 'kablosuz' ? 0.5 : 0.99);
        }
      }
  });

  it('parazit: motor bakıra biner ama sinyali bozmaz; fırın yalnız kablosuzu bozar', () => {
    for (const noise of NOISES)
      for (const m of MEDIA) {
        const r = reachedBy(m, noise);
        expect(r.motor).toBe((noise === 'motor' || noise === 'ikisi') && (m === 'utp' || m === 'koaks'));
        expect(r.oven).toBe((noise === 'firin' || noise === 'ikisi') && m === 'kablosuz');
        expect(disturbed(m, noise)).toBe(r.oven);
      }
  });
});

describe('İletim ortamları zaman çizelgesi', () => {
  it('kurulumda sinyal yola çıkmamıştır; her adımda sinyal yalnız ileri gider ve adım sonunda varır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(0);
    for (const stages of [LESSON_STAGES, ...PARAMS.map((p) => experiment(p).stages)]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const f = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(f.step).toBe(step);
          expect(f.q).toBeGreaterThanOrEqual(last);
          last = f.q;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
    // Derste parazit adımı motorla fırını birlikte açar.
    expect(LESSON_STAGES.find((s) => s.id === 'parazit')?.p.noise).toBe('ikisi');
  });

  it('grafik eğrileri 1 m den 10 km ye çizilir; kablosuz düz, kablolular hep artar', () => {
    for (const m of MEDIA) {
      const pts = curveOf(m);
      expect(pts[0]![0]).toBe(0);
      expect(pts[pts.length - 1]![0]).toBe(CHART_DECADES);
      for (let i = 1; i < pts.length; i++) expect(pts[i]![1]).toBeGreaterThan(pts[i - 1]![1]);
    }
    const w = curveOf('kablosuz');
    const slope = (w[1]![1] - w[0]![1]) / (w[1]![0] - w[0]![0]);
    for (let i = 1; i < w.length; i++) expect((w[i]![1] - w[i - 1]![1]) / (w[i]![0] - w[i - 1]![0])).toBeCloseTo(slope, 6);
  });
});

describe('İletim ortamları dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/03-fiziksel/iletim-ortamlari/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  // Ön bilgideki adım metinleri, kimliğe göre.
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
      for (const p of ORTAM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni kendi ortamının sayılarını söyler', () => {
    const at = (m: Medium) => dbText(lossOf(m, 100));
    const expected: Record<string, string[]> = {
      utp: [at('utp'), distText(limitOf('utp'))],
      koaks: [at('koaks'), distText(limitOf('koaks'))],
      fiber: [at('fiber'), distText(limitOf('fiber'))],
      kablosuz: [at('kablosuz'), `${WIRELESS_BUDGET} dB`],
      zayiflama: [...MEDIA.map(at), dbText(lossOf('utp', 1000)), dbText(lossOf('kablosuz', 1000))],
    };
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      const steps = stepsOf(text);
      for (const [id, values] of Object.entries(expected)) for (const v of values) expect(steps[id], `${id} ${v}`).toContain(v.replace('.', dec));
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    const lessonValues = [
      dbText(lossOf('utp', 100)),
      dbText(lossOf('koaks', 100)),
      dbText(lossOf('fiber', 100)),
      dbText(lossOf('kablosuz', 100)),
      dbText(lossOf('utp', 1000)),
      dbText(lossOf('kablosuz', 1000)),
      distText(limitOf('koaks')),
      distText(limitOf('fiber')),
      `${WIRELESS_BUDGET} dB`,
    ];
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const)
      for (const s of lessonValues) expect(text).toContain(s.replace('.', dec));
    // Çözümlü soru: 2 km bükümlü çift 19 tekrarlayıcı ister, fiberde kayıp 0,8 dB.
    expect(repeatersOf('utp', 2000)).toBe(19);
    expect(lossOf('fiber', 2000)).toBeCloseTo(0.8, 12);
    for (const [text, s] of [
      [tr, '19 tekrarlayıcı'],
      [tr, '0,8 dB'],
      [en, '19 repeaters'],
      [en, '0.8 dB'],
    ] as const)
      expect(text).toContain(s);
    // Kendini sına: 10 m den 100 m ye 20 dB; 30 dB binde bir.
    expect(fspl(100) - fspl(10)).toBeCloseTo(20, 9);
    expect(Math.round(fspl(10))).toBe(60);
    expect(Math.round(fspl(100))).toBe(80);
    expect(10 ** (-30 / 10)).toBeCloseTo(0.001, 12);
    // Uzaklık sorusunun tek doğru cevabı vardır: 20 dB doğru, aynı kaybın güç oranı olan 100 kat seçeneklerde yoktur.
    const ratio = Math.round(10 ** ((fspl(100) - fspl(10)) / 10));
    expect(ratio).toBe(100);
    for (const [text, hundred] of [
      [tr, `${ratio} katına`],
      [en, 'hundredfold'],
    ] as const) {
      const front = parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as { sorular: { secenekler: string[]; dogru: number }[] };
      const q = front.sorular.find((x) => x.secenekler.includes('20 dB'))!;
      expect(q.secenekler[q.dogru]).toBe('20 dB');
      expect(q.secenekler.filter((o) => String(o).includes(hundred))).toEqual([]);
    }
  });
});

describe('İletim ortamları deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = ortamLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    expect(keysOf(b.names)).toEqual(keysOf(a.names));
    for (const k of ['lanes', 'short'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['noises', 'cols', 'carriers', 'guards'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.names)).toEqual([...MEDIA].sort());
    expect(keysOf(a.controls.noises)).toEqual([...NOISES].sort());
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
          const s = ortamLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(ortamLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: kayıp, tekrarlayıcı sayısı ve parazitin etkisi', () => {
    const s = ortamLabTexts.tr;
    for (const p of PARAMS) {
      const texts = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin);
      MEDIA.forEach((m, i) => {
        const t = texts[i]!;
        expect(t).toContain(`kayıp ${dbText(lossOf(m, p.d))}`);
        const n = repeatersOf(m, p.d);
        if (n === 0) expect(t).toContain('sinyal okunur');
        else if (m === 'kablosuz') expect(t).toContain(`${n} ara verici`);
        else expect(t).toContain(`${n} tekrarlayıcı`);
        expect(t.includes('Motorun gürültüsü')).toBe(reachedBy(m, p.noise).motor);
        expect(t.includes('Mikrodalga fırın')).toBe(reachedBy(m, p.noise).oven);
      });
      const [zayiflama, parazit] = texts.slice(4);
      for (const m of MEDIA) expect(zayiflama).toContain(dbText(lossOf(m, p.d)));
      expect(parazit!.includes('Bozulan yalnız kablosuz')).toBe(disturbed('kablosuz', p.noise));
      expect(parazit!.includes('kapalı')).toBe(p.noise === 'yok');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint, names } = ortamLabTexts[lang];
      const all = [
        hint,
        ...Object.values(names),
        c.dist,
        c.noise,
        c.now,
        c.table,
        ...Object.values(c.noises),
        ...Object.values(c.cols),
        ...Object.values(c.carriers),
        ...Object.values(c.guards),
        ...Object.values(s.lanes),
        ...Object.values(s.short),
        s.loss,
        s.ok,
        s.repeat,
        s.relay,
        s.noisy,
        s.motor,
        s.oven,
        s.off,
        s.dist,
        s.axisX,
        s.axisY,
        s.guided,
        s.wifi,
      ];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İletim ortamları sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // Yazının kutusu: taban çizgisinden yukarı yazı boyu, aşağı biraz.
  const text = (name: string, x: number, y: number, s: string, font: number, anchor: 'start' | 'end' = 'start'): Box => {
    const w = textWidth(s, font);
    return { name, x: anchor === 'end' ? x - w : x, y: y - font * 0.8, w, h: font };
  };
  const boxes = (v: OrtamLayout, lang: 'tr' | 'en'): Box[] => {
    const s = ortamLabTexts[lang].scene;
    const narrow = v.width < 500;
    const fs = v.font;
    const [c0, c1] = v.cable;
    const [mx, mw] = v.meter;
    const out: Box[] = [];
    // En uzun ölçer yazıları: en büyük kayıp ve en çok tekrarlayıcı.
    const longestLoss = s.loss.replace('{loss}', '2000 dB');
    const longestStatus = [s.repeat.replace('{n}', '99'), s.relay.replace('{n}', '7'), s.ok, s.noisy].reduce((a, b) => (b.length > a.length ? b : a));
    for (const m of MEDIA) {
      const y = v.lanes[m];
      out.push(text(`${m} adı`, c0, y - (narrow ? 13 : 14), s.lanes[m], fs - 1));
      out.push({ name: `${m} kesit`, x: v.iconX - v.iconR, y: y - v.iconR, w: 2 * v.iconR, h: 2 * v.iconR });
      // Kablonun gövdesi ya da antenler: en kalını koaks, en uzunu antenin direği.
      out.push({ name: `${m} kablo`, x: c0, y: y - 10, w: c1 - c0, h: 22 });
      out.push(text(`${m} kayıp`, mx, y - 10, longestLoss, fs - 2));
      out.push(text(`${m} durum`, mx, y + 18, longestStatus, fs - 2));
      out.push({ name: `${m} çubuk`, x: mx, y: y - 4, w: mw, h: 8 });
    }
    const src = v.source;
    out.push({ name: 'motor', x: v.motor[0] - src / 2, y: v.motor[1] - src / 2, w: src, h: src });
    out.push(text('motor yazısı', v.motor[0] + src / 2 + 6, v.motor[1] + 4, `${s.motor}, ${s.off}`, fs - 2));
    out.push({ name: 'fırın', x: v.oven[0] - src * 0.62, y: v.oven[1] - src * 0.4, w: src * 1.24, h: src * 0.8 });
    out.push(text('fırın yazısı', v.oven[0] + src * 0.62 + 6, v.oven[1] + 4, `${s.oven}, ${s.off}`, fs - 2));
    out.push(text('uzaklık', v.width - 12, narrow ? 20 : 24, s.dist.replace('{d}', '10 km'), fs, 'end'));
    return out;
  };

  it('şeritler, ölçerler, motor, fırın ve yazılar birbirine değmez; hepsi sahneye sığar', () => {
    const problems: string[] = [];
    for (const v of [ORTAM_WIDE, ORTAM_NARROW])
      for (const lang of LANGS) {
        const s = ortamLabTexts[lang].scene;
        const all = boxes(v, lang);
        for (const b of all) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (overlap(all[i]!, all[j]!)) problems.push(`${lang} ${v.width} ${all[i]!.name} ile ${all[j]!.name}`);
        // Şerit adı kablonun boyunu, ölçer yazıları ölçerin enini aşmaz.
        for (const m of MEDIA) if (textWidth(s.lanes[m], v.font - 1) > v.cable[1] - v.cable[0]) problems.push(`${lang} ${v.width} ${m} adı uzun`);
        // Grafik, eksen yazıları ve gösterge kağıda sığar.
        const [cx, cy, cw, ch] = v.chart;
        if (cx - 6 - textWidth('120', v.font - 3) < 0 || cx + cw > v.width) problems.push(`${lang} ${v.width} grafik eni`);
        const legendY = cy + ch + (v.width < 500 ? 44 : 52);
        if (legendY + 4 > v.height || cy + ch + 30 >= legendY - 10) problems.push(`${lang} ${v.width} gösterge yüksekliği`);
        const xs = legendStarts(v, MEDIA.map((m) => s.short[m]));
        if ((xs[3] as number) + 14 + textWidth(s.short.kablosuz, v.font - 1) > v.width) problems.push(`${lang} ${v.width} gösterge eni`);
        if (textWidth(s.wifi, v.font - 3) + 8 > cw || textWidth(s.guided, v.font - 3) + 8 > cw) problems.push(`${lang} ${v.width} sınır yazıları`);
        // Grafiğin üstündeki eksen adı uzaklık yazısına değmez.
        if (cx + textWidth(s.axisY, v.font - 2) > v.width - 12 - textWidth(s.dist.replace('{d}', '10 km'), v.font) && cy - 8 > (v.width < 500 ? 20 : 24) - v.font) problems.push(`${lang} ${v.width} eksen adı`);
      }
    expect(problems).toEqual([]);
    expect(ORTAM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
