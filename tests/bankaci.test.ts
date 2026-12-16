import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { bankaciLabTexts } from '../src/i18n/bankaci-deney.ts';
import { BANKACI_PARTS } from '../src/components/sahneler/BankaciSahnesi.tsx';
import {
  ALL_PARAMS,
  ALLOC,
  ASK,
  availOf,
  BANKA_NARROW,
  BANKA_WIDE,
  boxLineH,
  experiment,
  fits,
  frameAt,
  LESSON_STAGES,
  lesson,
  MAX,
  need,
  PROCS,
  rowY,
  simulate,
  textWidth,
  TOTAL,
  visible,
  type BankaLayout,
  type Box,
  type Params,
  type Stage,
  type Vec,
} from '../src/lib/bankaci.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.request}-${p.policy}`;
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const order = (p: Params) => simulate(p).order.map((i) => `P${i + 1}`).join(' > ');

// Bağımsız denetim: bütün sıralamaları deneyip herkesin bitebileceği bir sıra var mı diye bakar.
function safeByPermutation(alloc: readonly Vec[]): boolean {
  const perms = (xs: number[]): number[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x) => perms(xs.filter((y) => y !== x)).map((r) => [x, ...r])));
  return perms([...PROCS]).some((perm) => {
    let work = availOf(alloc);
    for (const i of perm) {
      if (!fits(need(alloc, i), work)) return false;
      work = [work[0] + alloc[i]![0], work[1] + alloc[i]![1]];
    }
    return true;
  });
}

describe('Bankacı benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(availOf(ALLOC)).toEqual([2, 3]);
    expect(
      ALL_PARAMS.map((p) => {
        const r = simulate(p);
        return [key(p), r.outcome, r.events.length, r.order.map((i) => i + 1).join(''), r.stuck.map((i) => i + 1).join('')];
      }),
    ).toEqual([
      ['yok-bankaci', 'guvenli', 6, '2341', ''],
      ['yok-dogrudan', 'tamam', 6, '2341', ''],
      ['guvenli-bankaci', 'guvenli', 8, '3241', ''],
      ['guvenli-dogrudan', 'tamam', 7, '3241', ''],
      ['guvensiz-bankaci', 'reddet', 6, '32', '14'],
      ['guvensiz-dogrudan', 'kilitlenme', 5, '32', '14'],
      ['yetersiz-bankaci', 'bekle', 2, '', ''],
      ['yetersiz-dogrudan', 'bekle', 2, '', ''],
    ]);
  });

  it('denetimin kararı bütün sıralamaları deneyen bağımsız denetimle aynı; kaynaklar hiç eksiye düşmez', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const ask = p.request === 'yok' ? null : ASK[p.request];
      const granted = ask ? ALLOC.map((a, i): Vec => (i === ask.proc ? [a[0] + ask.amount[0], a[1] + ask.amount[1]] : a)) : ALLOC;
      const enough = !ask || fits(ask.amount, availOf(ALLOC));
      if (enough) expect(['guvenli', 'tamam'].includes(r.outcome), tag).toBe(safeByPermutation(granted));
      else expect(r.outcome, tag).toBe('bekle');
      for (const e of r.events) {
        const s = e.after;
        expect(s.avail[0] >= 0 && s.avail[1] >= 0, `${tag} ${e.act}`).toBe(true);
        expect(s.avail, tag).toEqual(availOf(s.alloc));
        PROCS.forEach((i) => expect(fits(s.alloc[i]!, MAX[i]!), tag).toBe(true));
        if (s.work) expect(fits(s.avail, s.work), tag).toBe(true);
      }
      // Bankacı güvensiz isteği geri alır: son durum baştaki tablodur.
      if (r.outcome === 'reddet') expect(r.events.at(-1)!.after.alloc).toEqual(ALLOC);
      // Doğrudan yöntemde biten herkes tuttuğu her şeyi bırakır.
      if (r.outcome === 'tamam') expect(r.events.at(-1)!.after.avail).toEqual(TOTAL);
    }
  });

  it('ders adımları ve zaman çizelgesi', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'denetim', 'guvenli', 'guvensiz', 'hemen', 'yetersiz']);
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    expect(visible(LESSON_STAGES[0]!, 1).k).toBe(0);
    for (const stages of [LESSON_STAGES, experiment({ request: 'guvensiz', policy: 'dogrudan' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          const k = visible(fr.stage, fr.q).k;
          expect(k).toBeGreaterThanOrEqual(last);
          last = k;
        }
        expect(visible(stages[step] as Stage, 1).done).toBe(true);
      }
    }
  });
});

describe('Bankacı dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/bankaci-algoritmasi/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: unknown[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of BANKACI_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sıralar ve sayılar benzetimden gelir', () => {
    const free = availOf(ALLOC);
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toContain(`${TOTAL[0]} A`);
      expect(a.kurulum!.metin).toContain(`${free[0]} A`);
      expect(a.denetim!.metin).toContain(order(lessonP('denetim')));
      expect(a.guvenli!.metin).toContain(order(lessonP('guvenli')));
      expect(a.guvenli!.metin).toContain(`P${ASK.guvenli.proc + 1}`);
      expect(a.guvensiz!.metin).toContain(`P${ASK.guvensiz.proc + 1}`);
      expect(a.yetersiz!.metin).toContain(`${ASK.yetersiz.amount[0]} A`);
      expect(a.yetersiz!.metin).toContain(`${free[0]} A`);
    }
    expect(simulate(lessonP('hemen')).outcome).toBe('kilitlenme');
    expect(simulate(lessonP('guvensiz')).outcome).toBe('reddet');
  });

  it('sorularda doğru cevap: en çok ihtiyaç, güvensiz ama kilitlenme değil, bekletme, bilinmeyen ihtiyaç', () => {
    for (const [text, answers] of [
      [tr, ['en çok', 'henüz kilitlenme değildir', 'geri alır', 'önceden bilinmez']],
      [en, ['The most', 'not yet a deadlock', 'rolls back', 'not known in advance']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
      for (const q of qs) for (const x of q.secenekler) expect(typeof x).toBe('string');
    }
  });
});

describe('Bankacı deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = bankaciLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['groups', 'status', 'acts', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['requests', 'policies', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    // Her olayın sahnede bir yazısı var.
    const acts = new Set(ALL_PARAMS.flatMap((p) => simulate(p).events.map((e) => e.act)));
    expect([...acts].sort()).toEqual(keysOf(a.scene.acts));
    expect(keysOf(a.controls.cells)).toEqual([...new Set(ALL_PARAMS.map((p) => simulate(p).outcome))].sort());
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
          const s = bankaciLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(bankaciLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const lang of LANGS) {
      const s = bankaciLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const b = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
        if (r.order.length > 0) expect(b, key(p)).toContain(order(p));
        if (r.stuck.length > 0) expect(b, key(p)).toContain(r.stuck.map((i) => `P${i + 1}`).join(', '));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = bankaciLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Bankacı sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; tablo ve her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [BANKA_WIDE, BANKA_NARROW] as BankaLayout[])
      for (const lang of LANGS) {
        const s = bankaciLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['table', v.table],
          ['vector', v.vector],
          ['order', v.order],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const c = v.cols;
        const T = v.table;
        if (c.name < T[0] + v.pad / 2 || c.status > T[1] - v.pad / 2) problems.push(`${tag} tablo sütunları kutu dışında`);
        // Grup başlığı bir sonraki grubun başına, B sütunu ise sonraki grubun A sütununa değmez.
        const starts = [c.name, c.tutar, c.max, c.kalan];
        const heads = [s.proc, s.groups.tutar, s.groups.max, s.groups.kalan];
        heads.forEach((h, i) => {
          const next = i + 1 < starts.length ? starts[i + 1]! : c.status - textWidth(s.status.bitemez, fs - 1);
          if (starts[i]! + textWidth(h, fs - 1) + 6 > next) problems.push(`${tag} başlık: ${h} sığmaz`);
        });
        if (c.kalan + v.gap + textWidth('0', fs - 1) + 8 > c.status - Math.max(...Object.values(s.status).map((x) => textWidth(fill(x, { k: 4 }), fs - 1)))) problems.push(`${tag} durum yazısı kalana değer`);
        if (rowY(v, T, 5) + 6 > T[3]) problems.push(`${tag} tablo satırları taşar`);
        const bl = boxLineH(v);
        const V = v.vector;
        const labelW = Math.max(...[s.total, s.avail, s.work].map((t) => [...t].length)) * (fs - 1) * 0.6 + fs;
        if (V[0] + v.pad + labelW + 4.5 * fs + textWidth('B 7', fs - 1) > V[1] - v.pad) problems.push(`${tag} vektör satırı sığmaz`);
        if (rowY(v, V, 2, bl) + 4 > V[3]) problems.push(`${tag} vektör satırları taşar`);
        const O = v.order;
        for (const t of [fill(s.request, { p: 4, x: 3 }), s.noRequest, fill(s.order, { o: 'P3 > P2 > P4 > P1' }), s.noOrder, fill(s.stuck, { k: 'P1, P4' })])
          if (textWidth(t, fs - 1) > O[1] - O[0] - 2 * v.pad) problems.push(`${tag} sıra: ${t} sığmaz`);
        if (rowY(v, O, 2, bl) + 4 > O[3]) problems.push(`${tag} sıra satırları taşar`);
        const R = v.result;
        for (const t of [s.start, ...Object.values(s.acts).map((x) => fill(x, { p: 4, x: 3 }))]) if (textWidth(t, fs - 1) > R[1] - R[0] - 2 * v.pad) problems.push(`${tag} sonuç: ${t} sığmaz`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(BANKA_NARROW.height).toBeLessThanOrEqual(290);
  });
});
