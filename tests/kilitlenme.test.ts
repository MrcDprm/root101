import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { kilitLabTexts } from '../src/i18n/kilit-deney.ts';
import { KILIT_PARTS } from '../src/components/sahneler/KilitSahnesi.tsx';
import {
  ALL_PARAMS,
  cellW,
  chartRowH,
  condState,
  CONDITIONS,
  experiment,
  findCycle,
  frameAt,
  KILIT_NARROW,
  KILIT_WIDE,
  LESSON_STAGES,
  lesson,
  MAX_TICKS,
  NEEDS,
  orderOf,
  procSlot,
  PROCS,
  RES,
  resSlot,
  rowY,
  simulate,
  textWidth,
  visible,
  waitChain,
  WORK,
  type Box,
  type KilitLayout,
  type Params,
  type Stage,
} from '../src/lib/kilitlenme.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Birim verilirse sayının hemen önünde ya
// da arkasında durmalı, örneğin 8 adımda, at step 8 ya da wasted wakeups: 1.
const num = (n: number, unit = '') =>
  new RegExp(unit ? `(?<![\\p{L}\\p{N}])${n}\\.? (${unit})|(${unit})\\p{L}*:? ${n}(?!\\p{N})` : `(?<![\\p{L}\\p{N}])${n}(?!\\p{N})`, 'iu');
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.rule}-${p.scenario}`;
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;

describe('Kilitlenme benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(ALL_PARAMS.map((p) => { const r = simulate(p); return [key(p), r.outcome, r.ticks.length, r.cycle.join(''), r.releases]; })).toEqual([
      ['yok-dongu', 'kilitlenme', 2, '012', 0],
      ['yok-zincir', 'tamam', 9, '', 0],
      ['tut-dongu', 'tamam', 9, '', 0],
      ['tut-zincir', 'tamam', 6, '', 0],
      ['elkoy-dongu', 'tamam', 15, '', 4],
      ['elkoy-zincir', 'tamam', 11, '', 2],
      ['sira-dongu', 'tamam', 11, '', 0],
      ['sira-zincir', 'tamam', 9, '', 0],
    ]);
    expect(MAX_TICKS).toBe(15);
    expect(orderOf({ rule: 'sira', scenario: 'dongu' }, 2)).toEqual([0, 2]);
    expect(findCycle([0, 1, null], [1, 2, null])).toEqual([]);
    expect(findCycle([0, 1, 2], [1, 2, 0])).toEqual([0, 1, 2]);
  });

  it('her ayarda kurallar: kaynak tek elde, çalışan istediği her kaynağı tutar, tutta kimse tutarak beklemez, döngü yalnız hiçbiri kırılmayınca', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const worked = PROCS.map(() => 0);
      for (const t of r.ticks) {
        const s = t.after;
        for (const i of PROCS) {
          if (t.acts[i] === 'is') worked[i]!++;
          // Bekleyen süreç beklediği kaynağı tutmaz.
          const w = s.wants[i];
          if (w !== null && w !== undefined) expect(s.owner[w], tag).not.toBe(i);
          if (p.rule === 'tut' && w !== null) expect(s.owner.filter((o) => o === i).length, tag).toBe(0);
          if (s.done[i]) expect(s.owner.filter((o) => o === i).length, `${tag} ${i}`).toBe(0);
        }
        // Çalışan süreç ihtiyaç duyduğu bütün kaynakları tutar.
        for (const i of PROCS) if (t.acts[i] === 'is' && !s.done[i]) for (const res of NEEDS[p.scenario][i]!) expect(s.owner[res], `${tag} ${i}`).toBe(i);
      }
      if (r.outcome === 'tamam') expect(worked, tag).toEqual(PROCS.map(() => WORK));
      if (r.outcome === 'kilitlenme') expect(tag).toBe('yok-dongu');
      if (p.rule !== 'elkoy') expect(r.releases, tag).toBe(0);
    }
  });

  it('bekleme zinciri, Coffman koşulları ve grafikteki yerler', () => {
    const dead = visible(LESSON_STAGES[1]!, 1).now;
    expect(waitChain(dead)).toEqual([0, 1, 2, 0]);
    expect(waitChain(visible(LESSON_STAGES[2]!, 2 / 9).now)).toEqual([0, 1, 2]);
    expect(waitChain(visible(LESSON_STAGES[0]!, 1).now)).toEqual([]);
    const p = (rule: Params['rule']): Params => ({ rule, scenario: 'dongu' });
    expect(CONDITIONS.map((c) => condState(p('yok'), c, true))).toEqual(['var', 'var', 'var', 'var']);
    expect(CONDITIONS.map((c) => condState(p('yok'), c, false))).toEqual(['var', 'var', 'var', 'olabilir']);
    expect(CONDITIONS.map((c) => condState(p('tut'), c, false))).toEqual(['var', 'kirildi', 'var', 'olabilir']);
    expect(CONDITIONS.map((c) => condState(p('elkoy'), c, false))).toEqual(['var', 'var', 'kirildi', 'olabilir']);
    expect(CONDITIONS.map((c) => condState(p('sira'), c, false))).toEqual(['var', 'var', 'var', 'kirildi']);
    // Her istek ve atama oku grafikte iki komşu köşe arasındadır.
    const near = (a: number, b: number) => [1, 5].includes((a - b + 6) % 6);
    for (const sc of ['dongu', 'zincir'] as const) for (const i of PROCS) for (const res of NEEDS[sc][i]!) expect(near(procSlot(i), resSlot(res)), `${sc} ${i} ${res}`).toBe(true);
    expect(new Set([...PROCS.map(procSlot), ...RES.map(resSlot)]).size).toBe(6);
  });

  it('ders adımları ve zaman çizelgesi', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'kilit', 'zincir', 'tut', 'elkoy', 'sira']);
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ rule: 'elkoy', scenario: 'zincir' }).stages]) {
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

describe('Kilitlenme dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/kilitlenme/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: unknown[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of KILIT_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kilit!.metin).toMatch(num(simulate(lessonP('kilit')).ticks.length, 'adım|step'));
      expect(a.zincir!.metin).toMatch(num(simulate(lessonP('zincir')).ticks.length, 'adım|step'));
      expect(a.tut!.metin).toMatch(num(simulate(lessonP('tut')).ticks.length, 'adım|step'));
      expect(a.elkoy!.metin).toMatch(num(simulate(lessonP('elkoy')).ticks.length, 'adım|step'));
      expect(a.elkoy!.metin).toMatch(num(simulate(lessonP('elkoy')).releases, 'kez|time'));
      expect(a.sira!.metin).toMatch(num(simulate(lessonP('sira')).ticks.length, 'adım|step'));
    }
  });

  it('sorularda doğru cevap: dört koşul, döngü, zincir, kurban', () => {
    for (const [text, answers] of [
      [tr, ['dördü birlikte', 'Kilitlenme vardır', 'zincirdir', 'kurban']],
      [en, ['all four together', 'There is a deadlock', 'chain', 'victim']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
      for (const q of qs) for (const x of q.secenekler) expect(typeof x).toBe('string');
    }
  });
});

describe('Kilitlenme deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = kilitLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['names', 'states', 'legend', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['rules', 'scenarios', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.end)).toEqual(keysOf(a.controls.cells));
    expect(keysOf(a.scene.names)).toEqual([...CONDITIONS].sort());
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
          const s = kilitLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(kilitLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const lang of LANGS) {
      const s = kilitLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const b = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
        expect(b, key(p)).toMatch(num(r.ticks.length, 'adım|step'));
        if (r.outcome === 'kilitlenme') expect(b, key(p)).toContain('P1, P2, P3');
        if (p.rule === 'elkoy') expect(b, key(p)).toMatch(num(r.releases, 'kez|time'));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = kilitLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kilitlenme sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; grafik ve her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [KILIT_WIDE, KILIT_NARROW] as KilitLayout[])
      for (const lang of LANGS) {
        const s = kilitLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['graph', v.graph],
          ['conds', v.conds],
          ['chart', v.chart],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const G = v.graph;
        const half = Math.min(G[1] - G[0], G[3] - G[2]) / 2;
        if (v.ring + v.proc + 4 > half) problems.push(`${tag} grafik kutuya sığmaz`);
        // Komşu düğümler arasında okun görünmesi için boşluk kalır.
        if (v.ring - v.proc - v.res * 1.2 < 2 * fs) problems.push(`${tag} ok kısa`);
        if (textWidth('P3', fs - 1) > 2 * v.proc - 4 || textWidth('R3', fs - 2) > 2 * v.res - 2) problems.push(`${tag} düğüm adı sığmaz`);
        const K = v.conds;
        const inner = K[1] - K[0] - 2 * v.pad;
        if (textWidth(s.conds, fs) > inner) problems.push(`${tag} koşul başlığı sığmaz`);
        const stateW = Math.max(...Object.values(s.states).map((x) => textWidth(x, fs - 1)));
        for (const n of Object.values(s.names)) if (textWidth(n, fs - 1) + 8 + stateW > inner) problems.push(`${tag} koşul: ${n} sığmaz`);
        for (const t of [fill(s.chain, { c: 'P1 > P2 > P3 > P1' }), s.noChain]) if (textWidth(t, fs - 1) > inner) problems.push(`${tag} zincir: ${t} sığmaz`);
        for (const row of [
          [s.legend.al, s.legend.bekle, s.legend.is],
          [s.legend.birak, s.legend.geri],
        ])
          if (row.reduce((w, t) => w + (fs - 3) + 4 + textWidth(t, fs - 2) + 12, 0) > inner) problems.push(`${tag} açıklama sığmaz`);
        if (rowY(v, K, 7) + 4 > K[3]) problems.push(`${tag} koşul satırları taşar`);
        if (chartRowH(v) < fs - 3) problems.push(`${tag} çizelge satırı alçak`);
        if (cellW(v) < 8) problems.push(`${tag} çizelge hücresi dar`);
        if (textWidth('P3', fs - 3) + 4 > v.label) problems.push(`${tag} çizelge satır adı`);
        const R = v.result;
        for (const t of [s.start, fill(s.running, { k: 15, n: 15 }), ...Object.values(s.end).map((x) => fill(x, { n: 15, c: 'P1, P2, P3' }))]) if (textWidth(t, fs - 1) > R[1] - R[0] - 2 * v.pad) problems.push(`${tag} sonuç: ${t} sığmaz`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(KILIT_NARROW.height).toBeLessThanOrEqual(290);
  });
});
