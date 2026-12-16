import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { yarisLabTexts } from '../src/i18n/yaris-deney.ts';
import { YARIS_PARTS } from '../src/components/sahneler/YarisSahnesi.tsx';
import {
  ALL_PARAMS,
  cellW,
  codeRow,
  experiment,
  frameAt,
  FULL,
  LESSON_STAGES,
  lesson,
  MAX_TICKS,
  program,
  REG_ROW,
  rowY,
  simulate,
  START,
  textWidth,
  THREADS,
  visible,
  YARIS_NARROW,
  YARIS_WIDE,
  type Box,
  type Params,
  type Stage,
  type YarisLayout,
} from '../src/lib/yaris.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.schedule}-${p.guard}`;
const seq = (p: Params) => simulate(p).ticks.map((t) => t.acts.map((a) => a ?? '-').join('/'));

describe('Yarış durumu benzetimi', () => {
  it('elle hesaplanan sıralar ve sonuçlar', () => {
    expect(ALL_PARAMS.map((p) => [key(p), simulate(p).final, simulate(p).waits])).toEqual([
      ['sirali-yok', 43, 0],
      ['sirali-kritik', 43, 0],
      ['load-sonrasi-yok', 42, 0],
      ['load-sonrasi-kritik', 43, 1],
      ['iki-cekirdek-yok', 42, 0],
      ['iki-cekirdek-kritik', 43, 5],
    ]);
    expect(seq({ schedule: 'load-sonrasi', guard: 'yok' })).toEqual(['load/-', '-/load', '-/add', '-/store', 'add/-', 'store/-']);
    expect(seq({ schedule: 'iki-cekirdek', guard: 'yok' })).toEqual(['load/load', 'add/add', 'store/store']);
    expect(seq({ schedule: 'load-sonrasi', guard: 'kritik' })).toEqual(['gir/-', 'load/-', '-/bekle', 'add/-', 'store/-', 'cik/-', '-/gir', '-/load', '-/add', '-/store', '-/cik']);
    expect(seq({ schedule: 'iki-cekirdek', guard: 'kritik' }).slice(0, 6)).toEqual(['gir/bekle', 'load/bekle', 'add/bekle', 'store/bekle', 'cik/bekle', '-/gir']);
    expect(MAX_TICKS).toBe(11);
  });

  it('her ayarda kurallar: her iş parçacığı programını sırayla bitirir, kritik bölgede en fazla biri olur, korumalıda artış kaybolmaz', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const prog = program(p.guard);
      const ran: string[][] = [[], []];
      let mem = START;
      for (const tick of r.ticks) {
        const s = tick.after;
        // Tek çekirdekte bir adımda tek iş parçacığı çalışır.
        if (p.schedule !== 'iki-cekirdek') expect(tick.acts.filter((a) => a !== null), tag).toHaveLength(1);
        THREADS.forEach((t) => {
          const a = tick.acts[t];
          if (a && a !== 'bekle') ran[t]!.push(a);
          expect(s.pc[t]).toBe(ran[t]!.length);
          if (a === 'bekle') expect(s.state[t]).toBe('bekliyor');
        });
        // Karşılıklı dışlama: içerideki iş parçacığı GİR ile ÇIK arasında olandır ve en fazla biridir.
        const inside = THREADS.filter((t) => ran[t]!.includes('gir') && !ran[t]!.includes('cik'));
        expect(inside.length, tag).toBeLessThanOrEqual(1);
        expect(s.inside, tag).toBe(inside[0] ?? null);
        if (p.guard === 'yok') expect(s.inside).toBeNull();
        // Bellek yalnız STORE ile değişir.
        if (!tick.acts.includes('store')) expect(s.mem, tag).toBe(mem);
        mem = s.mem;
      }
      for (const t of THREADS) expect(ran[t], tag).toEqual([...prog]);
      expect(r.final + r.lost).toBe(START + 2);
      if (p.guard === 'kritik' || p.schedule === 'sirali') expect(r.lost, tag).toBe(0);
      else expect(r.lost, tag).toBe(1);
      expect(r.ticks.at(-1)!.after.state).toEqual(['bitti', 'bitti']);
      if (p.schedule === 'sirali') expect(r.waits).toBe(0);
    }
  });

  it('ders adımları: sırayla, LOAD sonrası geçiş, iki çekirdek, kritik bölge', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'sirali', 'yaris', 'iki-cekirdek', 'kritik']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum')).toMatchObject({ k: 0, done: false, now: { mem: START, reg: [null, null] } });
    expect(at('sirali')).toMatchObject({ done: true, now: { mem: 43 } });
    expect(at('yaris')).toMatchObject({ done: true, now: { mem: 42 } });
    // LOAD'dan sonra geçişte ikinci iş parçacığı yazdığında birincinin yazmacında eski değer durur.
    expect(at('yaris', 4 / 6).now).toMatchObject({ mem: 42, reg: [41, 42] });
    expect(at('iki-cekirdek', 1 / 3).now).toMatchObject({ reg: [41, 41] });
    expect(at('kritik', 3 / 11).now).toMatchObject({ inside: 0, state: ['hazir', 'bekliyor'] });
    expect(at('kritik')).toMatchObject({ done: true, now: { mem: 43, inside: null } });
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ schedule: 'iki-cekirdek', guard: 'kritik' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          // Tamamlanan adım sayısı geri gitmez.
          const k = visible(fr.stage, fr.q).k;
          expect(k).toBeGreaterThanOrEqual(last);
          last = k;
        }
        expect(frameAt(stages, step).q).toBe(1);
        expect(visible(stages[step] as Stage, 1).done).toBe(true);
      }
    }
  });
});

describe('Yarış durumu dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/yaris-durumu/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of YARIS_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const final = (id: string) => String(simulate(LESSON_STAGES.find((s) => s.id === id)!.p).final);
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toContain(String(START));
      expect(a.kurulum!.metin).toContain(String(START + 2));
      for (const id of ['sirali', 'yaris', 'iki-cekirdek', 'kritik']) expect(a[id]!.metin, id).toContain(final(id));
      expect(a.yaris!.metin).toContain(String(START));
      expect(front(text).cozumluSoru.cevap).toContain(String(START + 1));
    }
  });

  it('sorularda doğru cevap: 2000 ya da daha az, kesme, en fazla bir, lock', () => {
    for (const [text, answers] of [
      [tr, ['daha az', 'kesme', 'en fazla bir', 'lock']],
      [en, ['or less', 'interrupt', 'At most one', 'lock']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Yarış durumu deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = yarisLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['states', 'code', 'ops', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['schedules', 'guards'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = yarisLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(yarisLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu ve bekleme sayısını söyler', () => {
    for (const lang of LANGS) {
      const s = yarisLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const [h, b] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
        expect(h).toContain(String(START));
        expect(b).toContain(String(r.final));
        if (p.schedule === 'iki-cekirdek' && p.guard === 'kritik') expect(b).toContain(String(r.waits));
        expect(b.includes(lang === 'tr' ? 'kayboldu' : 'lost')).toBe(r.lost > 0);
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = yarisLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Yarış durumu sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [YARIS_WIDE, YARIS_NARROW] as YarisLayout[])
      for (const lang of LANGS) {
        const s = yarisLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['ip1', v.threads[0]],
          ['ip2', v.threads[1]],
          ['memory', v.memory],
          ['chart', v.chart],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        // Ok çizilecek boşluk iki yanda da var.
        if (v.memory[0] - v.threads[0][1] < 6 || v.threads[1][0] - v.memory[1] < 6) problems.push(`${tag} ok yeri dar`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string, indent = 0) => {
          for (const t of texts) if (indent + textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        // İş parçacıkları: başlık, durum, girintili kod satırları ve yazmaç; son satır kutuda kalır.
        for (const b of v.threads) {
          fits(b, [fill(s.thread, { n: 2 })], fs, 'başlık');
          fits(b, Object.values(s.states), fs - 1, 'durum');
          fits(b, Object.values(s.code), fs - 2, 'kod', fs);
          fits(b, [fill(s.reg, { r: 43 }), s.empty], fs - 1, 'yazmaç');
          if (rowY(v, b, REG_ROW) + 5 > b[3]) problems.push(`${tag} iş parçacığı satırları taşar`);
          expect(codeRow(FULL.at(-1)!)).toBeLessThan(REG_ROW);
        }
        // Bellek: başlık, sayaç ve kritik bölge satırları ortalanmış.
        const M = v.memory;
        fits(M, [s.memory, s.free, fill(s.inside, { n: 2 })], fs - 2, 'bellek');
        fits(M, [fill(s.value, { m: 43 })], fs, 'bellek');
        if (rowY(v, M, 2) + v.lineH / 2 + 5 > M[3]) problems.push(`${tag} bellek satırları taşar`);
        // Çizelge: satır adları ve hücrelerdeki komut adları.
        const cw = cellW(v);
        for (const op of Object.values(s.ops)) if (textWidth(op, fs - 3) > cw - 5) problems.push(`${tag} çizelge: ${op} sığmaz`);
        if (textWidth(fill(s.short, { n: 2 }), fs - 2) + 4 > v.label) problems.push(`${tag} çizelge satır adı`);
        if ((v.chart[3] - v.chart[2] - 2 * v.pad) / 2 < fs) problems.push(`${tag} çizelge satırı alçak`);
        // Sonuç ve alt satır.
        fits(v.result, [s.start, fill(s.running, { k: 11, n: 11 }), ...Object.values(s.end).map((x) => fill(x, { e: 43, f: 42 }))], fs - 1, 'sonuç');
        if (rowY(v, v.result, 0) + 4 > v.result[3]) problems.push(`${tag} sonuç satırı taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(YARIS_NARROW.height).toBeLessThanOrEqual(290);
  });
});
