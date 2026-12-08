import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { seriLabTexts } from '../src/i18n/seri-deney.ts';
import { SERI_PARTS } from '../src/components/sahneler/SeriSahnesi.tsx';
import {
  bitOf,
  BYTES,
  byteName,
  CLOCKS,
  experiment,
  FAST_SERIAL,
  frameAt,
  bitRateText,
  freqText,
  LENGTHS,
  LESSON_LENGTH,
  LESSON_STAGES,
  lesson,
  maxOffsetNs,
  maxParallelHz,
  offsetNs,
  parallelNs,
  readParallel,
  rowY,
  SERI_NARROW,
  SERI_WIDE,
  serialNs,
  serialRowY,
  shiftedWires,
  shiftOf,
  textWidth,
  tickNs,
  timeText,
  WIRE_SHARE,
  WIRES,
  wrongBits,
  type Params,
  type SeriLayout,
} from '../src/lib/seri.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = CLOCKS.flatMap((f) => LENGTHS.map((L) => ({ f, L })));

describe('Seri ve paralel iletimin benzetimi', () => {
  it('mesaj OK: O 0x4F, K 0x4B; seri yol paralelin 8 katı sürer', () => {
    expect(BYTES).toEqual([0x4f, 0x4b]);
    expect(BYTES.map(byteName)).toEqual(['O', 'K']);
    for (const f of [...CLOCKS, FAST_SERIAL]) expect(serialNs(f)).toBeCloseTo(8 * parallelNs(f), 9);
    expect(timeText(parallelNs(10e6))).toBe('200 ns');
    expect(timeText(serialNs(10e6))).toBe('1.6 µs');
    expect(timeText(serialNs(FAST_SERIAL))).toBe('2 ns');
    expect(timeText(tickNs(FAST_SERIAL))).toBe('0.125 ns');
  });

  it('kayma Cat 6 sınırına yayılır: en erken tel yarısı kadar önde, en geç tel yarısı kadar geride, D0 saatle aynı', () => {
    expect(WIRE_SHARE).toHaveLength(WIRES);
    expect(WIRE_SHARE[0]).toBe(0);
    expect(Math.max(...WIRE_SHARE)).toBe(0.5);
    expect(Math.min(...WIRE_SHARE)).toBe(-0.5);
    for (const L of LENGTHS) {
      expect(maxOffsetNs(L)).toBeCloseTo(L * 0.225, 12);
      for (let i = 0; i < WIRES; i++) expect(Math.abs(offsetNs(i, L))).toBeLessThanOrEqual(maxOffsetNs(L) + 1e-12);
    }
    // 100 m de 45 ns.
    expect(maxOffsetNs(100) * 2).toBeCloseTo(45, 9);
  });

  it('okunan baytlar elle hesaplanan değerlerle aynı', () => {
    // 100 MHz, 30 m: tik 10 ns, farklar 13,5 ns çarpı pay. D3 6,75 ns geride, D7 5,4 ns geride önceki tikten, D6 6,75 ns
    // önde sonraki tikten okunur. O 0x4F iken D3 0 olur, 0x47 G; K 0x4B iken D6 bir sonraki tikten 0 gelir, 0x0B.
    expect(shiftedWires(100e6, 30)).toEqual([3, 6, 7]);
    expect(readParallel(100e6, 30)).toEqual([0x47, 0x0b]);
    expect(bitOf(BYTES[0] as number, 3)).toBe(1);
    // 1 GHz, 30 m: D0 dışındaki her tel en az 2 tik kayar; mesajın dışına düşen bitler 0 okunur, yalnız D0 kalır.
    expect(readParallel(1e9, 30)).toEqual([0x01, 0x01]);
    expect(shiftOf(1, 1e9, 30)).toBe(-4);
    expect(shiftOf(4, 1e9, 30)).toBe(5);
    expect(shiftOf(6, 1e9, 30)).toBe(7);
    // 1 GHz, 2 m: en büyük fark 0,45 ns, yarım tikin altında; hiçbir tel kaymaz.
    expect(readParallel(1e9, 2)).toEqual([...BYTES]);
  });

  it('paralel yol sınır saatin altında hatasız, üstünde kayan tel var', () => {
    for (const L of LENGTHS) {
      const fmax = maxParallelHz(L);
      // Tam sınır saatte en büyük fark tam yarım tiktir; bit iki yönde de doğru okunur.
      for (const f of [...CLOCKS, fmax, fmax * 0.999, fmax * 1.001]) {
        if (f <= fmax) {
          expect(shiftedWires(f, L), `${f} ${L}`).toEqual([]);
          expect(readParallel(f, L)).toEqual([...BYTES]);
        } else expect(shiftedWires(f, L).length, `${f} ${L}`).toBeGreaterThan(0);
      }
      // Kayan tel, farkı yarım tiki aşan teldir.
      for (const f of CLOCKS) for (let i = 0; i < WIRES; i++) expect(shiftOf(i, f, L) !== 0).toBe(Math.abs(offsetNs(i, L)) > tickNs(f) / 2);
    }
  });

  it('dersin sayıları: 5 m kabloda sınır 444 MHz; 1 GHz te 5 tel kayar, alıcı E ve 0x0B okur', () => {
    expect(freqText(maxParallelHz(5))).toBe('444 MHz');
    expect(timeText(parallelNs(maxParallelHz(5)))).toBe('4.5 ns');
    expect(timeText(maxOffsetNs(5))).toBe('1.13 ns');
    expect(shiftedWires(1e9, 5)).toEqual([1, 3, 4, 6, 7]);
    expect(readParallel(1e9, 5).map(byteName)).toEqual(['E', '0x0B']);
    expect(wrongBits(1e9, 5).length).toBeGreaterThan(0);
    expect(readParallel(10e6, LESSON_LENGTH)).toEqual([...BYTES]);
    // Kısa kabloda paralel, uzun kabloda seri öndedir.
    expect(LENGTHS.map((L) => parallelNs(maxParallelHz(L)) < serialNs(FAST_SERIAL))).toEqual([true, true, false, false]);
  });

  it('zaman çizelgesi: kurulumda imleç başta; her adımda yalnız ileri gider ve adım sonunda varır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(0);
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
    // Dersin kayma adımı paralel yolu 1 GHz te, hızlı adım seri yolu 8 Gbit/s hızla gösterir.
    expect(LESSON_STAGES.find((s) => s.id === 'kayma')).toMatchObject({ show: 'paralel', p: { f: 1e9 } });
    expect(LESSON_STAGES.find((s) => s.id === 'hizli')).toMatchObject({ show: 'seri', p: { f: FAST_SERIAL } });
  });
});

describe('Seri ve paralel iletim dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/03-fiziksel/seri-paralel/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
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
      for (const p of SERI_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni kendi aşamasının sayılarını söyler', () => {
    const L = LESSON_LENGTH;
    const fmax = maxParallelHz(L);
    const expected: Record<string, string[]> = {
      kurulum: [`${L} m`, '0x4F', '0x4B'],
      paralel: [timeText(tickNs(10e6)), timeText(parallelNs(10e6)), timeText(maxOffsetNs(L)), timeText(tickNs(10e6) / 2)],
      seri: [timeText(serialNs(10e6))],
      kayma: [timeText(tickNs(1e9) / 2), ...shiftedWires(1e9, L).map((i) => `D${i}`), ...readParallel(1e9, L).map(byteName), freqText(fmax)],
      hizli: [timeText(tickNs(FAST_SERIAL)), timeText(serialNs(FAST_SERIAL))],
      karsilastir: [freqText(fmax), timeText(parallelNs(fmax)), timeText(serialNs(FAST_SERIAL)), bitRateText(FAST_SERIAL)],
    };
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      const steps = stepsOf(text);
      for (const [id, values] of Object.entries(expected)) for (const v of values) expect(steps[id], `${id} ${v}`).toContain(v.replace('.', dec));
    }
  });

  it('çözümlü soru ve sorular benzetimin sonucunu söyler', () => {
    const fmax = maxParallelHz(2);
    const cases = [freqText(fmax), timeText(parallelNs(fmax)), timeText(serialNs(FAST_SERIAL)), timeText(serialNs(100e6)), freqText(1e9 / (2 * 0.9))];
    expect(cases).toEqual(['1.11 GHz', '1.8 ns', '2 ns', '160 ns', '556 MHz']);
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const)
      for (const s of cases) expect(text).toContain(s.replace('.', dec));
    // 2 m kabloda paralel yol hala biraz öndedir.
    expect(parallelNs(fmax)).toBeLessThan(serialNs(FAST_SERIAL));
  });
});

describe('Seri ve paralel iletim deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = seriLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['cols', 'offsets', 'ticks'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = seriLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@|\|/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(seriLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: kayan teller, okunan baytlar ve hangi yolun önde olduğu', () => {
    const s = seriLabTexts.tr;
    for (const p of PARAMS) {
      const [paralel, seri, karsi] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string, string];
      const wires = shiftedWires(p.f, p.L);
      expect(paralel.includes('doğru okunur'), JSON.stringify(p)).toBe(wires.length === 0);
      for (const i of wires) expect(paralel).toContain(`D${i}`);
      if (wires.length > 0) for (const b of readParallel(p.f, p.L)) expect(paralel).toContain(byteName(b));
      expect(paralel).toContain(timeText(parallelNs(p.f)));
      expect(seri).toContain(timeText(serialNs(p.f)));
      const fmax = maxParallelHz(p.L);
      expect(karsi).toContain(freqText(fmax));
      expect(karsi.includes('Kısa kabloda')).toBe(parallelNs(fmax) < serialNs(FAST_SERIAL));
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = seriLabTexts[lang];
      const all = [hint, c.clock, c.length, c.now, c.table, ...Object.values(c.cols), ...Object.values(c.offsets), ...Object.values(c.ticks), ...Object.values(scene)];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Seri ve paralel iletim sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const text = (name: string, x: number, y: number, s: string, font: number, anchor: 'start' | 'middle' | 'end' = 'start'): Box => {
    const w = textWidth(s, font);
    return { name, x: anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x, y: y - font * 0.8, w, h: font };
  };
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  // Paralel katmanın kutuları; seri katman aynı sütunları ve tek satırı kullanır.
  const boxes = (v: SeriLayout, lang: 'tr' | 'en'): Box[] => {
    const s = seriLabTexts[lang].scene;
    const narrow = v.width < 500;
    const fs = v.font;
    const top = rowY(v, 1) - v.cell / 2;
    const bottom = rowY(v, WIRES) + v.cell / 2;
    const y0 = rowY(v, 0) - (narrow ? 2 : 4);
    const setups = PARAMS.map((p) => s.setup.replace('{f}', freqText(p.f)).replace('{L}', `${p.L} m`));
    // Karşılaştırma başlığının yanında ayar yazısı yoktur; o yalnız sahneye sığmalı.
    const titles = [s.message, s.parallel, s.serial];
    const ticks = [...CLOCKS, FAST_SERIAL].map((f) => s.tick.replace('{T}', timeText(tickNs(f))));
    const dones = [...CLOCKS, FAST_SERIAL].flatMap((f) => [s.done.replace('{t}', timeText(parallelNs(f))), s.done.replace('{t}', timeText(serialNs(f)))]);
    const out: Box[] = [
      text('başlık', v.labelX, narrow ? 20 : 24, longest(titles), fs),
      text('ayar', v.width - 12, narrow ? 20 : 24, longest(setups), fs - 1, 'end'),
      text('gönderen adı', (v.sender[0] + v.sender[1]) / 2, y0 - fs - 2, s.sender, fs - 2, 'middle'),
      text('okunan adı', (v.reader[0] + v.reader[1]) / 2, y0 - fs - 2, s.reader, fs - 2, 'middle'),
      { name: 'gönderen', x: v.sender[0] - v.cell / 2, y: top, w: v.sender[1] - v.sender[0] + v.cell, h: bottom - top },
      { name: 'okunan', x: v.reader[0] - v.cell / 2, y: top, w: v.reader[1] - v.reader[0] + v.cell, h: bottom - top },
      { name: 'kablo', x: v.cable[0], y: rowY(v, 0) - v.row / 2, w: v.cable[1] - v.cable[0], h: (WIRES + 1) * v.row },
      { name: 'zamanlama', x: v.diagram[0] - 4, y: rowY(v, 0) - v.row / 2, w: v.diagram[1] - v.diagram[0] + 8, h: (WIRES + 1) * v.row },
      text('tik', v.diagram[0], v.footY, longest(ticks), fs - 2),
      text('süre', v.diagram[1], v.footY, longest([...dones, s.time]), fs - 2, 'end'),
      text('satır adı', v.labelX, rowY(v, 0) + fs * 0.35, longest([s.clock, s.data]), fs - 2),
    ];
    // Bayt adları sütunun üstünde, okunanın en uzunu 0x0B gibi dört karakter.
    for (const [k, x] of [v.sender[0], v.sender[1]].entries()) out.push(text(`gönderen ${k}`, x, y0, 'O', fs - 1, 'middle'));
    for (const [k, x] of [v.reader[0], v.reader[1]].entries()) out.push(text(`okunan ${k}`, x, y0, '0x0B', fs - 4, 'middle'));
    return out;
  };

  it('başlık, sütunlar, kablo, zamanlama ve yazılar birbirine değmez; hepsi sahneye sığar', () => {
    const problems: string[] = [];
    for (const v of [SERI_WIDE, SERI_NARROW])
      for (const lang of LANGS) {
        const all = boxes(v, lang);
        const cmp = seriLabTexts[lang].scene.cmpTitle.replace('{L}', '0.5 m');
        if (v.labelX + textWidth(cmp, v.font) > v.width - 12) problems.push(`${lang} ${v.width} karşılaştırma başlığı`);
        for (const b of all) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++) {
            const [a, b] = [all[i]!, all[j]!];
            if (overlap(a, b)) problems.push(`${lang} ${v.width} ${a.name} ile ${b.name}`);
          }
        // Seri katman saat yerine bit hızını yazar; seri başlığın yanına sığar.
        const sh = seriLabTexts[lang].scene;
        const rates = [...CLOCKS, FAST_SERIAL].flatMap((f) => LENGTHS.map((L) => sh.setup.replace('{f}', bitRateText(f)).replace('{L}', `${L} m`)));
        if (v.labelX + textWidth(sh.serial, v.font) + 8 > v.width - 12 - textWidth(longest(rates), v.font - 1)) problems.push(`${lang} ${v.width} seri ayar yazısı`);
        // Seri yolun tek satırı paralel satırların arasında kalır.
        if (serialRowY(v) - v.row < rowY(v, 0) || serialRowY(v) + v.row > rowY(v, WIRES) + v.row / 2) problems.push(`${lang} ${v.width} seri satır`);
        // Seri yolun Veri yazısı kablonun üstüne, tel notları şeridin sağına sığar.
        const sc = seriLabTexts[lang].scene;
        if (textWidth(sc.data, v.font - 2) > v.cable[1] - v.cable[0]) problems.push(`${lang} ${v.width} veri yazısı`);
        const ribbon = v.width < 500 ? 60 : 90;
        for (const note of [sc.cmpParallelWires, sc.cmpSerialWires]) if (v.labelX + ribbon + 8 + textWidth(note, v.font - 2) > v.width - 12) problems.push(`${lang} ${v.width} tel notu`);
        // Karşılaştırma çubuğunun süre yazısı sağa sığar.
        const barW = v.width - 12 - v.labelX - (v.width < 500 ? 64 : 80);
        const times = LENGTHS.map((L) => timeText(parallelNs(maxParallelHz(L))));
        if (v.labelX + barW + 8 + textWidth(longest(times), v.font) > v.width) problems.push(`${lang} ${v.width} çubuk süresi`);
      }
    expect(problems).toEqual([]);
    expect(SERI_NARROW.height).toBeLessThanOrEqual(290);
  });
});
