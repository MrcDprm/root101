import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { parcacikLabTexts } from '../src/i18n/parcacik-deney.ts';
import { PARCACIK_PARTS, THREAD_ROWS } from '../src/components/sahneler/ParcacikSahnesi.tsx';
import {
  ALL_PARAMS,
  cellX,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  MAX_TICKS,
  ms,
  QUANTUM,
  PARCACIK_NARROW,
  PARCACIK_WIDE,
  PID,
  progress,
  rowY,
  sharedBox,
  simulate,
  speedup,
  STRIPE_TICKS,
  STRIPES,
  stripeBar,
  stripesOf,
  textWidth,
  threadBox,
  visible,
  type Box,
  type ParcacikLayout,
  type Params,
} from '../src/lib/parcacik.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.threads}-${p.cores}`;

describe('İş parçacıkları benzetimi', () => {
  it('elle hesaplanan süreler: süre 160 ms bölü aynı anda çalışabilen iş parçacığı sayısı', () => {
    for (const p of ALL_PARAMS) {
      const r = simulate(p);
      expect(ms(r.total), key(p)).toBe(160 / Math.min(p.threads, p.cores));
      expect(speedup(p)).toBe(Math.min(p.threads, p.cores));
      expect(r.idle, key(p)).toBe(r.total * p.cores - MAX_TICKS);
    }
    expect(stripesOf(2, 1)).toEqual([1, 3]);
    expect(stripesOf(4, 2)).toEqual([2]);
    expect(stripesOf(1, 0)).toEqual([0, 1, 2, 3]);
  });

  it('her ayarda kurallar: bir iş parçacığı aynı anda tek çekirdekte, bekleyen varken çekirdek boş kalmaz, şeritler sırayla dolar', () => {
    for (const p of ALL_PARAMS) {
      const r = simulate(p);
      const work = Array.from({ length: p.threads }, () => 0);
      r.lanes.forEach((row, k) => {
        const busy = row.filter((x) => x !== null) as number[];
        expect(new Set(busy).size, `${key(p)} ${k}`).toBe(busy.length);
        for (const x of busy) work[x]!++;
        // İşi kalan iş parçacığı sayısı çekirdekten fazlaysa her çekirdek doludur.
        const left = work.filter((w) => w < MAX_TICKS / p.threads).length + busy.filter((x) => work[x] === MAX_TICKS / p.threads).length;
        if (left >= p.cores) expect(busy.length, `${key(p)} ${k}`).toBe(p.cores);
      });
      expect(work).toEqual(Array.from({ length: p.threads }, () => MAX_TICKS / p.threads));
      // Bir iş parçacığının şeritleri sırayla dolar: sonraki şerit önceki bitmeden başlamaz.
      for (let k = 0; k <= r.total; k++) {
        const pr = progress(p, r, k);
        for (let i = 0; i < p.threads; i++) {
          const own = stripesOf(p.threads, i);
          for (let j = 1; j < own.length; j++) if (pr[own[j]!]! > 0) expect(pr[own[j - 1]!]).toBe(STRIPE_TICKS);
        }
      }
      expect(progress(p, r, r.total)).toEqual(Array.from({ length: STRIPES }, () => STRIPE_TICKS));
    }
  });

  it('çekirdekten fazla iş parçacığı varsa her biri 20 ms çalışıp sırayı bırakır; yetiyorsa kendi çekirdeğinde kalır', () => {
    // 4 iş parçacığı tek çekirdekte: T1 T1 T2 T2 T3 T3 T4 T4 ve yeniden T1.
    expect(simulate({ threads: 4, cores: 1 }).lanes.map((row) => row[0])).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 0, 0, 1, 1, 2, 2, 3, 3]);
    for (const p of ALL_PARAMS) {
      const r = simulate(p);
      for (let c = 0; c < p.cores; c++) {
        const lane = r.lanes.map((row) => row[c]);
        let len = 0;
        lane.forEach((x, k) => {
          len = k > 0 && lane[k - 1] === x ? len + 1 : 1;
          if (x !== null && p.threads > p.cores) expect(len, `${key(p)} ${c}`).toBeLessThanOrEqual(QUANTUM);
        });
        // İş parçacığı çekirdekten azsa ya da eşitse hiçbiri yer değiştirmez.
        if (p.threads <= p.cores) expect(new Set(lane.filter((x) => x !== null)).size, `${key(p)} ${c}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('ders adımları: tek iş parçacığı, yapı, paralel ve tek çekirdek', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'tek', 'yapi', 'paralel', 'tek-cekirdek']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum').stripes).toEqual([0, 0, 0, 0]);
    expect(at('tek')).toMatchObject({ done: true, stripes: [1, 1, 1, 1] });
    expect(ms(at('tek').run.total)).toBe(160);
    // Yarıda tek iş parçacığı iki şeridi bitirmiştir; dört iş parçacığı her şeridin yarısına gelmiştir.
    expect(at('tek', 0.5).stripes).toEqual([1, 1, 0, 0]);
    expect(at('paralel', 0.5).stripes).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(ms(at('paralel').run.total)).toBe(40);
    expect(ms(at('tek-cekirdek').run.total)).toBe(160);
    expect(at('tek-cekirdek', 0.3).now.length).toBe(1);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ threads: 2, cores: 1 }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          const v = visible(fr.stage, fr.q);
          expect(v.t).toBeGreaterThanOrEqual(last);
          last = v.t;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('İş parçacıkları dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/09-surecler/is-parcaciklari/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of PARCACIK_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki ve çözümlü sorudaki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const f = front(text);
      expect(f.adimlar.tek!.metin).toContain(`${ms(simulate({ threads: 1, cores: 4 }).total)} ms`);
      expect(f.adimlar.paralel!.metin).toContain(`${ms(simulate({ threads: 4, cores: 4 }).total)} ms`);
      expect(f.adimlar.paralel!.metin).toContain(String(speedup({ threads: 4, cores: 4 })));
      expect(f.adimlar['tek-cekirdek']!.metin).toContain(`${ms(simulate({ threads: 4, cores: 1 }).total)} ms`);
      const p = { threads: 4, cores: 2 } as const;
      expect(f.cozumluSoru.cevap).toContain(`${ms(simulate(p).total)} ms`);
      expect(f.cozumluSoru.cevap).toContain(String(speedup(p)));
    }
  });

  it('sorularda doğru cevap: yığın, 2, adres alanı, öteki iş parçacıkları görür', () => {
    for (const [text, answers] of [
      [tr, ['Yığın', '2', 'Adres alanı paylaşıldığı', 'öteki iş parçacıkları']],
      [en, ['stack', '2', 'address space is shared', 'other threads']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('İş parçacıkları deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = parcacikLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    expect(keysOf(b.scene.foot)).toEqual(keysOf(a.scene.foot));
    expect(keysOf(b.controls.coreNames)).toEqual(keysOf(a.controls.coreNames));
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
          const s = parcacikLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          // İngilizcede 1 ile çoğul ad birlikte kullanılmaz.
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out) || /\b1 (cores|threads)\b/.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(parcacikLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin süreyi, hızlanmayı ve çekirdeklerin durumunu söyler', () => {
    const s = parcacikLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(r).toContain(`İş ${ms(simulate(p).total)} ms sürer`);
      expect(r).toContain(`hızlanma ${speedup(p)}`);
      if (p.threads < p.cores) expect(r).toContain('boş kalır');
      if (p.threads > p.cores) expect(r).toContain('sırayla paylaşır');
      if (p.threads > 1 && p.threads === p.cores) expect(r).toContain('aynı anda çalışır');
      if (p.cores === 1 && p.threads > 1) expect(r).toContain('paralel çalışmaz');
      if (p.cores > 1) expect(r).not.toContain('paralel çalışmaz');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = parcacikLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İş parçacıkları sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [PARCACIK_WIDE, PARCACIK_NARROW] as ParcacikLayout[])
      for (const lang of LANGS) {
        const s = parcacikLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['process', v.process],
          ['image', v.image],
          ['cores', v.cores],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const P = v.process;
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        if (textWidth(fill(s.process, { p: PID }), fs) > inner(P)) problems.push(`${tag} süreç başlığı`);
        const S = sharedBox(v);
        if (!inside(S, P)) problems.push(`${tag} ortak bölüm taşar`);
        if (rowY(v, P, 0) + 3 > S[2]) problems.push(`${tag} ortak bölüm başlığa biner`);
        for (const t of [s.shared, s.sharedList]) if (textWidth(t, fs - 1) + 16 > S[1] - S[0]) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, P, 2) + 2 + 3 > S[3]) problems.push(`${tag} ortak bölümün satırları taşar`);
        for (let i = 0; i < 4; i++) {
          const b = threadBox(v, i);
          if (!inside(b, P) || b[2] < S[3]) problems.push(`${tag} T${i + 1} kutusu`);
          if (i > 0 && b[0] < threadBox(v, i - 1)[1]) problems.push(`${tag} T${i + 1} öncekine biner`);
          const w = b[1] - b[0] - 4;
          if (textWidth(s.stack, fs - 1) > w || textWidth(s.regs, fs - 2) > w || textWidth('T4', fs) > w) problems.push(`${tag} T${i + 1} yazıları sığmaz`);
          const h = b[3] - b[2];
          if (h * (THREAD_ROWS[1] - THREAD_ROWS[0]) < fs || h * (THREAD_ROWS[2] - THREAD_ROWS[1]) < fs - 2 || h * (1 - THREAD_ROWS[2]) < 3) problems.push(`${tag} T${i + 1} satırları sıkışık`);
        }
        // Resim: başlık ve dört şerit kutuda; etiket çubuğa binmez.
        const I = v.image;
        if (textWidth(s.image, fs) > inner(I)) problems.push(`${tag} resim başlığı`);
        for (let i = 0; i < STRIPES; i++) {
          const b = stripeBar(v, i);
          if (!inside(b, I)) problems.push(`${tag} Ş${i + 1} taşar`);
          if (I[0] + v.pad + textWidth(fill(s.stripe, { n: i + 1 }), fs - 1) + 4 > b[0]) problems.push(`${tag} Ş${i + 1} etiketi`);
          if (i > 0 && b[2] < stripeBar(v, i - 1)[3] + 2) problems.push(`${tag} Ş${i + 1} öncekine biner`);
        }
        // Çekirdekler: dört şerit ve eksen kutuda; özet başlığa binmez; hücre adı hücreye sığar.
        const C = v.cores;
        if (rowY(v, C, 5) + 3 > C[3]) problems.push(`${tag} eksen taşar`);
        const widest = Math.max(...ALL_PARAMS.map((p) => textWidth(fill(s.summary, { s: ms(simulate(p).total), h: speedup(p) }), fs - 1)));
        if (C[0] + v.pad + textWidth(s.cores, fs) + 12 + widest > C[1] - v.pad) problems.push(`${tag} özet başlığa biner`);
        const [a, b] = cellX(v, 0);
        if (textWidth('T4', fs - 3) + 2 > b - a) problems.push(`${tag} hücre adı sığmaz`);
        if (textWidth('4', fs - 1) + 4 > a - C[0] - v.pad) problems.push(`${tag} çekirdek numarası`);
        const [, g1] = cellX(v, MAX_TICKS - 1);
        if (g1 > C[1] - v.pad + 0.01) problems.push(`${tag} hücreler taşar`);
        if (textWidth('160 ms', fs - 2) / 2 + textWidth('120', fs - 2) / 2 + 4 > (g1 - a) / 4) problems.push(`${tag} eksen yazıları`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(PARCACIK_NARROW.height).toBeLessThanOrEqual(290);
  });
});
