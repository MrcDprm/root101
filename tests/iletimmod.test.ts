import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { imodLabTexts } from '../src/i18n/iletimmod-deney.ts';
import { IMOD_PARTS } from '../src/components/sahneler/IletimModSahnesi.tsx';
import {
  axisMax,
  BURST,
  collision,
  delivered,
  experiment,
  frameAt,
  IMOD_NARROW,
  IMOD_WIDE,
  LESSON_STAGES,
  lesson,
  LOAD,
  LOADS,
  MODES,
  numText,
  plan,
  stageAxis,
  textWidth,
  TURNS,
  waiting,
  type ImodLayout,
  type Params,
  type Send,
} from '../src/lib/iletimmod.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = MODES.flatMap((mode) => LOADS.flatMap((load) => TURNS.map((turn) => ({ mode, load, turn }))));
const overlaps = (x: Send, y: Send) => x.start < y.end - 1e-9 && y.start < x.end - 1e-9;

describe('İletim modlarının benzetimi', () => {
  it('her çerçeve 1 ms sürer; bir tarafın çerçeveleri sırayla ve üst üste binmeden gider', () => {
    for (const p of PARAMS) {
      const pl = plan(p.mode, p.load, p.turn);
      for (const side of ['a', 'b'] as const) {
        const own = pl.sends.filter((s) => s.from === side);
        own.forEach((s, i) => {
          expect(s.end - s.start).toBeCloseTo(1, 12);
          expect(s.n).toBe(i);
          if (i > 0) expect(s.start).toBeGreaterThanOrEqual(own[i - 1]!.end - 1e-9);
        });
      }
      expect(pl.finish).toBeCloseTo(Math.max(0, ...pl.sends.map((s) => s.end)), 12);
      expect(pl.sends.every((s) => s.ok)).toBe(true);
    }
  });

  it('tek yönlü hatta yalnız A gönderir; B nin çerçeveleri gönderilemez', () => {
    for (const load of LOADS)
      for (const turn of TURNS) {
        const pl = plan('simplex', load, turn);
        expect(pl.sends.every((s) => s.from === 'a')).toBe(true);
        expect(delivered(pl, 'a').n).toBe(LOAD[load].a);
        expect(pl.blocked).toBe(LOAD[load].b);
        expect(pl.finish).toBe(LOAD[load].a);
      }
  });

  it('yarım çift yönlü hatta iki yön asla aynı anda kullanılmaz; sıra en çok 2 çerçeve sürer ve her yön değişiminde hat geçiş süresi kadar boştur', () => {
    for (const load of LOADS)
      for (const turn of TURNS) {
        const pl = plan('yarim', load, turn);
        const { a, b } = LOAD[load];
        expect(delivered(pl, 'a').n).toBe(a);
        expect(delivered(pl, 'b').n).toBe(b);
        for (const x of pl.sends) for (const y of pl.sends) if (x !== y) expect(overlaps(x, y)).toBe(false);
        // Ardışık çerçeveler: aynı yönse bitişik, yön değişiyorsa arada tam bir geçiş var.
        const sorted = [...pl.sends].sort((x, y) => x.start - y.start);
        let run = 1;
        let changes = 0;
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1]!;
          const cur = sorted[i]!;
          if (cur.from === prev.from) {
            expect(cur.start).toBeCloseTo(prev.end, 12);
            run++;
            // Karşı tarafın bekleyen çerçevesi varken sıra 2 çerçeveyi geçmez.
            if (sorted.slice(i).some((s) => s.from !== cur.from)) expect(run).toBeLessThanOrEqual(BURST);
          } else {
            expect(cur.start - prev.end).toBeCloseTo(turn, 12);
            expect(pl.gaps.some((g) => Math.abs(g.start - prev.end) < 1e-9 && Math.abs(g.end - cur.start) < 1e-9)).toBe(true);
            run = 1;
            changes++;
          }
        }
        expect(pl.gaps).toHaveLength(changes);
        expect(pl.finish).toBeCloseTo(a + b + changes * turn, 12);
      }
    // Ders: 4 ve 4 çerçeve, 0,5 ms geçiş; 3 yön değişimi, A 7 ms, B 9,5 ms.
    const d = plan('yarim', 'esit', 0.5);
    expect([d.gaps.length, delivered(d, 'a').last, delivered(d, 'b').last, d.finish]).toEqual([3, 7, 9.5, 9.5]);
    expect(plan('yarim', 'esit', 2).finish).toBe(14);
    expect(plan('yarim', 'onay', 0.5).finish).toBe(9);
  });

  it('tam çift yönlü hatta iki taraf aynı anda gönderir; iş büyük yükün süresinde biter', () => {
    for (const load of LOADS)
      for (const turn of TURNS) {
        const pl = plan('tam', load, turn);
        const { a, b } = LOAD[load];
        expect(pl.gaps).toEqual([]);
        expect(pl.finish).toBe(Math.max(a, b));
        expect(delivered(pl, 'a')).toEqual({ n: a, last: a });
        expect(delivered(pl, 'b')).toEqual({ n: b, last: b });
        // Tam çift yönlü hat hiçbir yükte yarım çift yönlüden yavaş değildir.
        expect(pl.finish).toBeLessThanOrEqual(plan('yarim', load, turn).finish);
      }
  });

  it('çakışmada iki çerçeve de bozulur ve kimse bir şey almaz', () => {
    const c = collision();
    expect(c.sends).toHaveLength(2);
    expect(overlaps(c.sends[0]!, c.sends[1]!)).toBe(true);
    expect(c.sends.every((s) => !s.ok)).toBe(true);
    expect(delivered(c, 'a').n + delivered(c, 'b').n).toBe(0);
  });

  it('bir anda ulaşan ve sırada bekleyen çerçeveler doğru sayılır; eksen en uzun planı kapsar', () => {
    for (const p of PARAMS) {
      const pl = plan(p.mode, p.load, p.turn);
      const { a, b } = LOAD[p.load];
      for (let t = 0; t <= axisMax(p.load, p.turn); t += 0.25)
        for (const [side, total] of [
          ['a', a],
          ['b', b],
        ] as const) {
          const sent = pl.sends.filter((s) => s.from === side);
          expect(delivered(pl, side, t).n).toBe(sent.filter((s) => s.end <= t + 1e-9).length);
          if (p.mode !== 'simplex' || side === 'a') expect(waiting(pl, side, total, t)).toBe(total - sent.filter((s) => s.start < t - 1e-9).length);
        }
      expect(axisMax(p.load, p.turn)).toBeGreaterThanOrEqual(pl.finish);
    }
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
    // Çakışma adımı kendi kısa ekseninde gösterilir ve çerçeveler o eksene sığar.
    const clash = LESSON_STAGES.find((s) => s.show === 'carpisma')!;
    expect(stageAxis(clash)).toBeGreaterThanOrEqual(collision().finish);
  });
});

describe('İletim modları dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/03-fiziksel/iletim-modlari/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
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
      for (const p of IMOD_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni kendi aşamasının sayılarını söyler', () => {
    const p = LESSON_STAGES[0]!.p;
    const { a, b } = LOAD[p.load];
    const y = plan('yarim', p.load, p.turn);
    const t = plan('tam', p.load, p.turn);
    const s = plan('simplex', p.load, p.turn);
    const expected: Record<string, string[]> = {
      kurulum: [`${a} çerçeve`, '1 ms'],
      simplex: [`${a} çerçevesi ${numText(s.finish)} ms`, `${b} çerçevesi`],
      yarim: [`${y.gaps.length} kez`, `${numText(p.turn)} ms`, `${numText(delivered(y, 'a').last)} ms`, `${numText(delivered(y, 'b').last)} ms`],
      tam: [`${numText(t.finish)} ms`],
      karsilastir: [`${numText(s.finish)} ms`, `${numText(y.finish)} ms`, `${numText(y.finish / t.finish)} kat`],
    };
    const en1: Record<string, string[]> = {
      kurulum: [`${a} frames`, '1 ms'],
      simplex: [`${a} frames of A arrive by ${numText(s.finish)} ms`, `${b} frames of B`],
      yarim: [`changes ${y.gaps.length} times`, `${numText(p.turn)} ms`, `${numText(delivered(y, 'a').last)} ms`, `${numText(delivered(y, 'b').last)} ms`],
      tam: [`${numText(t.finish)} ms`],
      karsilastir: [`${numText(s.finish)} ms`, `${numText(y.finish)} ms`, `${numText(y.finish / t.finish)} times`],
    };
    const trSteps = stepsOf(tr);
    const enSteps = stepsOf(en);
    for (const [id, values] of Object.entries(expected)) for (const v of values) expect(trSteps[id], `${id} ${v}`).toContain(localNumbers(v, 'tr'));
    for (const [id, values] of Object.entries(en1)) for (const v of values) expect(enSteps[id], `${id} ${v}`).toContain(v);
  });

  it('çözümlü soru ve sorular benzetimin sonucunu söyler', () => {
    // 50 MB 400 Mbit; 100 Mbit/s hızda 4 saniye, yarım çift yönlüde en az 8 saniye; geçiş 2 ms iken 14 ms.
    expect((50 * 8) / 100).toBe(4);
    const turns = plan('yarim', 'esit', 2);
    expect([turns.gaps.length, turns.finish]).toEqual([3, 14]);
    for (const text of [tr, en]) for (const s of ['400 Mbit', '200 Mbit']) expect(text).toContain(s);
    expect(tr).toContain(`${turns.gaps.length} geçiş 6 ms sürer; iş ${turns.finish} ms'de biter`);
    expect(en).toContain(`${turns.gaps.length} turnarounds take 6 ms; the job is done at ${turns.finish} ms`);
  });
});

describe('İletim modları deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = imodLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['modes', 'short'] as const) expect(keysOf(a.scene[k])).toEqual([...MODES].sort());
    for (const k of ['loads', 'cols'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.controls.loads)).toEqual([...LOADS].sort());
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
          const s = imodLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@|\|/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(imodLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: bitiş, yön değişimi ve gönderilemeyen çerçeveler', () => {
    const s = imodLabTexts.tr;
    for (const p of PARAMS) {
      const [send, cmp] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      const pl = plan(p.mode, p.load, p.turn);
      const { b } = LOAD[p.load];
      expect(send).toContain(`${numText(pl.finish)} ms`);
      expect(send.includes('gönderilemez'), JSON.stringify(p)).toBe(p.mode === 'simplex' && b > 0);
      expect(send.includes(`Yön ${pl.gaps.length} kez`)).toBe(p.mode === 'yarim' && b > 0);
      for (const m of MODES) expect(cmp).toContain(`${numText(plan(m, p.load, p.turn).finish)} ms`);
      expect(cmp.includes('kat hızlı')).toBe(b > 0);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = imodLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İletim modları sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const text = (name: string, x: number, y: number, s: string, font: number, anchor: 'start' | 'end' = 'start'): Box => {
    const w = textWidth(s, font);
    return { name, x: anchor === 'end' ? x - w : x, y: y - font * 0.8, w, h: font };
  };
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  // Sahnedeki kutular; ölçüler IletimModSahnesi.tsx ile aynıdır.
  const boxes = (v: ImodLayout, lang: 'tr' | 'en'): Box[] => {
    const s = imodLabTexts[lang].scene;
    const narrow = v.width < 500;
    const fs = v.font;
    const [x0, x1, cy, gap] = v.lane;
    const [, , yA, yB, rh] = v.chart;
    const axisY = yB + rh / 2 + 8;
    const [ry, rgap] = v.result;
    const load = longest(LOADS.map((l) => s.load.replace('{a}', `${LOAD[l].a}`).replace('{b}', `${LOAD[l].b}`)));
    const results = [s.sentDone.replace('{dir}', s.rowA).replace('{n}', '6').replace('{total}', '6').replace('{t}', '9.5'), s.blocked.replace('{dir}', s.rowB).replace('{n}', '4'), s.none.replace('{dir}', s.rowB), s.lost.replace('{dir}', s.rowA)];
    const finish = s.finishTurns.replace('{t}', '14').replace('{sw}', '3');
    return [
      text('başlık', v.labelX, narrow ? 20 : 24, longest(Object.values(s.modes)), fs),
      text('yük', v.width - 12, narrow ? 20 : 24, load, fs - 1, 'end'),
      { name: 'cihaz A', x: v.stationA[0], y: v.stationA[1], w: v.stationA[2], h: v.stationA[3] },
      { name: 'cihaz B', x: v.stationB[0], y: v.stationB[1], w: v.stationB[2], h: v.stationB[3] },
      { name: 'hat', x: x0 - 4, y: cy - gap / 2 - 7 - fs, w: x1 - x0 + 8, h: gap + 2 * fs + 11 },
      { name: 'çizelge', x: v.labelX - 4, y: yA - rh / 2 - 6, w: v.width - 8 - (v.labelX - 4), h: axisY + fs + 6 - (yA - rh / 2 - 6) },
      text('sonuç', v.labelX, ry, longest(results), fs - 1),
      text('bitiş', v.labelX, ry + 2 * rgap, finish, fs),
    ];
  };

  it('başlık, cihazlar, hat, çizelge ve sonuçlar birbirine değmez; hepsi sahneye sığar', () => {
    const problems: string[] = [];
    for (const v of [IMOD_WIDE, IMOD_NARROW])
      for (const lang of LANGS) {
        const s = imodLabTexts[lang].scene;
        const fs = v.font;
        const all = boxes(v, lang);
        for (const b of all) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++) if (overlap(all[i]!, all[j]!)) problems.push(`${lang} ${v.width} ${all[i]!.name} ile ${all[j]!.name}`);
        // Cihazın yazıları ve 6 çerçevelik sırası cihaz kutusuna sığar.
        const [, , w] = v.stationA;
        const chip = v.width < 500 ? 7 : 9;
        for (const l of [s.stationA, s.stationB, s.queue.replace('{n}', '6'), s.got.replace('{n}', '6')]) if (8 + textWidth(l, fs - 1) > w - 4) problems.push(`${lang} ${v.width} ${l} cihaza sığmaz`);
        if (8 + 6 * (chip + 2) > w - 4) problems.push(`${lang} ${v.width} sıra sığmaz`);
        // Hat yazısı hattın genişliğine, satır adları çizelgenin soluna sığar.
        for (const l of [s.laneSimplex, s.laneHalf, s.laneFull]) if (textWidth(l, fs - 3) > v.lane[1] - v.lane[0]) problems.push(`${lang} ${v.width} ${l} uzun`);
        for (const l of [s.rowA, s.rowB]) if (v.labelX + textWidth(l, fs - 2) > v.chart[0] - 4) problems.push(`${lang} ${v.width} ${l} uzun`);
        if (v.labelX + textWidth(s.blocked.replace('{dir}', '').replace('{n}', '6'), fs - 3) > v.chart[1]) problems.push(`${lang} ${v.width} gönderilemez yazısı`);
        // Karşılaştırma: mod adları çubuğun soluna, en uzun çubuğun yazısı sağa, fark satırı sahneye sığar.
        const [bx0, bx1, by, bgap] = v.bars;
        for (const m of MODES) if (v.labelX + textWidth(s.short[m], fs - 2) > bx0 - 6) problems.push(`${lang} ${v.width} ${s.short[m]} uzun`);
        if (bx1 + 6 + textWidth(s.bar.replace('{t}', '9.5').replace('{n}', '8').replace('{total}', '8'), fs - 3) > v.width - 8) problems.push(`${lang} ${v.width} çubuk yazısı taşar`);
        if (by + 3 * bgap > v.height - 6 || v.labelX + textWidth(s.faster.replace('{x}', '2.38'), fs) > v.width - 8) problems.push(`${lang} ${v.width} fark satırı`);
      }
    expect(problems).toEqual([]);
    expect(IMOD_NARROW.height).toBeLessThanOrEqual(290);
  });
});
