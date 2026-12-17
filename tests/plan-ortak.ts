import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { planSceneTexts } from '../src/i18n/plan-sahne.ts';
import { formatValue, PLAN_PARTS, say } from '../src/components/sahneler/PlanSahnesi.tsx';
import {
  cpuGeometry,
  frameAt,
  ganttCellW,
  ganttRowH,
  PLAN_NARROW,
  PLAN_WIDE,
  QUEUE_SLOTS,
  queueGeometry,
  shownTicks,
  tableGeometry,
  textWidth,
  type ParamValue,
  type PlanTopicDef,
  type PlanTopicTexts,
  type Stage,
} from '../src/lib/planlama.ts';

// CPU planlama konularının ortak testleri: ders adımları, mdx, iki dilli metinler ve sahnenin yerleşimi. Konuya özgü
// elle hesaplanmış değerler her konunun kendi test dosyasındadır.
export const STYLE = /[()"“”«»âÂîÎûÛ]/;
export const LANGS = ['tr', 'en'] as const;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Ondalık sayı Türkçede virgülle yazılır.
export const num = (n: number, lang: 'tr' | 'en' = 'en') => {
  const s = (lang === 'tr' ? `${n}`.replace('.', ',') : `${n}`).replace(/[.]/g, '\\.');
  return new RegExp(`(?<![\\p{L}\\p{N},.])${s}(?![\\p{N}]|[.,]\\p{N})`, 'u');
};

export type Front = {
  adimlar: Record<string, { baslik: string; metin: string }>;
  cihazlar: Record<string, { ad: string; rol: string }>;
  sorular: { secenekler: unknown[]; dogru: number }[];
};
export const readLesson = (folder: string) => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/11-cpu-planlama/${folder}/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const text = { tr: read('tr'), en: read('en') };
  const front = (t: string) => parse(/^---\n([\s\S]*?)\n---/.exec(t)?.[1] ?? '') as Front;
  return { text, front: { tr: front(text.tr), en: front(text.en) } };
};

const keysDeep = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keysDeep(v as object, `${prefix}${k}.`) : [`${prefix}${k}`])).sort();
const strings = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? strings(v as object) : []));

export interface PlanTopicCase<P extends Record<string, ParamValue>> {
  readonly name: string;
  readonly folder: string;
  readonly def: PlanTopicDef<P>;
  readonly texts: Readonly<Record<'tr' | 'en', PlanTopicTexts>>;
  readonly stages: readonly Stage<P>[];
  readonly params: readonly P[];
  // Plan ya da CFS benzetimi; yerleşim testi yalnız adım sayısını kullanır.
  readonly simulate: (p: P) => { readonly cells: readonly unknown[] };
  // Sorularda doğru seçeneğin içermesi gereken parça, dil başına.
  readonly answers: Readonly<Record<'tr' | 'en', readonly string[]>>;
}

export function planTopicTests<P extends Record<string, ParamValue>>(c: PlanTopicCase<P>) {
  const key = (p: P) => c.def.levers.map((l) => p[l.key]).join('-');
  const lesson = readLesson(c.folder);

  describe(`${c.name}: ders ve zaman çizelgesi`, () => {
    it('ders adımları zaman çizelgesiyle aynı; çalışma adımında gösterilen an hep ileri gider ve sonda plan biter', () => {
      expect(c.def.lesson().timeline.steps.map((s) => s.id)).toEqual(c.stages.map((s) => s.id));
      expect(c.stages[0]!.show).toBe('hazir');
      for (const stages of [c.stages, c.def.experiment(c.params.at(-1)!, 'd-').stages]) {
        for (let step = 1; step < stages.length; step++) {
          let last = -1;
          for (let i = 0; i <= 20; i++) {
            const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
            expect(fr.step).toBe(step);
            const k = c.def.frame(fr.stage, fr.q).time;
            expect(k).toBeGreaterThanOrEqual(last);
            last = k;
          }
          const end = c.def.frame(stages[step]!, 1);
          expect(end.done, stages[step]!.id).toBe(stages[step]!.show === 'calisma');
        }
      }
      expect(c.def.frame(c.stages[0]!, 1).cells).toEqual([]);
    });
    it('kolların her seçeneği bir ayarda var ve her ayar ayrı bir plan', () => {
      for (const l of c.def.levers) expect(new Set(c.params.map((p) => p[l.key]))).toEqual(new Set(l.options));
      expect(new Set(c.params.map(key)).size).toBe(c.params.length);
    });
  });

  describe(`${c.name}: dersin metni`, () => {
    it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
      for (const lang of LANGS) {
        const f = lesson.front[lang];
        expect(Object.keys(f.adimlar).sort()).toEqual(c.stages.map((s) => s.id).sort());
        expect(Object.keys(f.cihazlar).sort()).toEqual([...PLAN_PARTS].sort());
        expect(STYLE.test(lesson.text[lang]), lang).toBe(false);
      }
    });
    it('sorularda doğru cevap beklenen seçenek; seçenekler yazı ve doğru cevaplar farklı yerlerde, en uzun seçenek doğru değil', () => {
      for (const lang of LANGS) {
        const qs = lesson.front[lang].sorular;
        expect(qs).toHaveLength(c.answers[lang].length);
        qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${lang} ${i}`).toContain(c.answers[lang][i]!));
        for (const q of qs) for (const x of q.secenekler) expect(typeof x).toBe('string');
        expect(new Set(qs.map((q) => q.dogru)).size).toBeGreaterThan(2);
        // Doğru seçenek uzunluğundan tahmin edilmesin: en uzun seçenek hiçbir soruda doğru seçenek değildir.
        qs.forEach((q, i) => {
          const len = q.secenekler.map((x) => String(x).length);
          const others = len.filter((_, k) => k !== q.dogru);
          expect(len[q.dogru]!, `${lang} ${i + 1}. soru`).toBeLessThan(Math.max(...others));
        });
      }
    });
  });

  describe(`${c.name}: deneyin metinleri`, () => {
    it('iki dilde aynı anahtarlar; her kol seçeneğinin adı ve her sonuç hücresinin yazısı var', () => {
      const { tr, en } = c.texts;
      expect(keysDeep(en)).toEqual(keysDeep(tr));
      for (const l of c.def.levers) expect(Object.keys(tr.controls.levers[l.key]!.options).sort()).toEqual(l.options.map(String).sort());
      expect(Object.keys(tr.controls.levers).sort()).toEqual(c.def.levers.map((l) => l.key).sort());
      expect(Object.keys(tr.controls.cells).sort()).toEqual([...new Set(c.params.map((p) => c.def.cell(p).key))].sort());
    });
    it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
      const used = new Set<string>();
      const problems: string[] = [];
      const bad = (out: string) => !out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out);
      for (const p of c.params) {
        const lab = c.def.experiment(p, 'd-');
        expect(lab.texts).toHaveLength(lab.timeline.steps.length);
        for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
        for (const lang of LANGS) {
          const s = c.texts[lang];
          for (const x of lab.texts) {
            const r = renderText(x, s.steps, s.names, s.and);
            for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (bad(out)) problems.push(`${lang} ${key(p)}: ${out}`);
          }
          const cell = c.def.cell(p);
          const t = s.controls.cells[cell.key]!.replace(/\{(\w+)\}/g, (_, k: string) => String(cell.vars?.[k]));
          if (bad(t)) problems.push(`${lang} ${key(p)} hücre: ${t}`);
        }
      }
      expect(problems).toEqual([]);
      expect(Object.keys(c.texts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
    });
    it('kontrol yazıları ve ipucu yazım kurallarına uyuyor', () => {
      for (const lang of LANGS) {
        const s = c.texts[lang];
        expect([s.hint, ...strings(s.controls), ...strings(s.foot), ...strings(planSceneTexts[lang])].filter((x) => STYLE.test(x))).toEqual([]);
      }
    });
  });

  describe(`${c.name}: sahnenin yerleşimi`, () => {
    it('her ayarın her anında yazılar kutularına sığıyor, kuyruk taşmıyor', () => {
      const problems: string[] = [];
      for (const v of [PLAN_WIDE, PLAN_NARROW])
        for (const lang of LANGS) {
          const labels = planSceneTexts[lang];
          const fs = v.font;
          const tag = `${lang} ${v.width}`;
          const foot = c.texts[lang].foot;
          for (const t of [foot.hazir, foot.calisma]) if (textWidth(t, fs - 1) > v.width - 2 * (v.width < 500 ? 8 : 14)) problems.push(`${tag} alt yazı: ${t}`);
          for (const p of c.params)
            for (const stage of c.def.experiment(p, 'd-').stages) {
              const s = c.simulate(p);
              const n = shownTicks(stage.show, s.cells.length, 1);
              const steps = stage.show === 'calisma' ? Array.from({ length: n + 1 }, (_, k) => k / Math.max(1, n)) : [1];
              for (const q of steps) {
                const f = c.def.frame(stage, q);
                const at = `${tag} ${key(p)} t${f.time}`;
                if (f.span < s.cells.length) problems.push(`${at} çizelge kısa`);
                if (ganttCellW(v, f.span) < 8) problems.push(`${at} çizelge hücresi dar`);
                if (ganttRowH(v, f.jobs.length) < 8) problems.push(`${at} çizelge satırı kısa`);
                for (const j of f.jobs) if (textWidth(j, fs - 3) > v.label - 4) problems.push(`${at} satır adı ${j}`);
                const status = f.summary ? say(labels, f.summary) : f.event ? `t = ${f.time} ms  ${say(labels, f.event)}` : '';
                if (textWidth(status, fs - 1) > v.gantt[1] - v.gantt[0] - 2 * v.pad) problems.push(`${at} durum: ${status}`);
                const qg = queueGeometry(v, f.queues.map((x) => say(labels, x.label)));
                if (qg.chipW < 24) problems.push(`${at} kuyruk kutusu dar`);
                for (const row of f.queues) {
                  if (row.items.length > QUEUE_SLOTS) problems.push(`${at} kuyrukta ${row.items.length} iş`);
                  for (const it of row.items) {
                    const w = textWidth(f.jobs[it.job]!, fs - 1) + (it.note ? textWidth(say(labels, it.note), fs - 3) + 4 : 0) + 9;
                    if (w > qg.chipW) problems.push(`${at} kuyruk notu: ${it.note ? say(labels, it.note) : ''}`);
                  }
                }
                const cg = cpuGeometry(v);
                f.cpu.notes.forEach((x, k) => {
                  if (textWidth(say(labels, x), fs - 2) > cg.w) problems.push(`${at} işlemci notu: ${say(labels, x)}`);
                  if (cg.noteY(k) > v.cpu[3] - 2) problems.push(`${at} işlemci notu taşıyor`);
                });
                const tg = tableGeometry(v, f.table.cols.length);
                const head = f.table.cols.map((x) => (labels.cols as Record<string, string>)[x] ?? x);
                head.forEach((h, k) => {
                  if (textWidth(h, fs - 2) > tg.colW - 6) problems.push(`${at} tablo başlığı: ${h}`);
                  if (k === 0 && tg.colX(0) - textWidth(h, fs - 2) < v.table[0] + v.pad + tg.nameW - 4) problems.push(`${at} ilk başlık adlara değiyor`);
                });
                for (const row of [...f.table.rows, ...(f.table.foot ? [f.table.foot] : [])])
                  for (const x of row) if (textWidth(formatValue(x, lang), fs - 2) > tg.colW - 6) problems.push(`${at} tablo değeri ${String(x)}`);
                const rows = f.jobs.length + 2;
                if (v.table[2] + v.pad + fs - 1 + (rows - 1) * v.lineH > v.table[3] - 2) problems.push(`${at} tablo taşıyor`);
              }
            }
        }
      expect([...new Set(problems)]).toEqual([]);
    });
  });
}
