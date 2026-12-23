import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { frameAt, shownTicks, type ParamValue, type Stage, type TopicTexts } from '../src/lib/kol.ts';
import { addrGeometry, chartGeometry, MEM_NARROW, MEM_WIDE, memoryGeometry, mmuGeometry, textWidth, traceGeometry, type MemFrame, type MemTopicDef, type SceneLabels, type Txt } from '../src/lib/bellek.ts';
import { memSceneTexts } from '../src/i18n/bellek-sahne.ts';
import { MEM_PARTS, sayMem } from '../src/components/sahneler/BellekSahnesi.tsx';

// Bellek yönetimi, dosya sistemi ve simetrik şifreleme konularının ortak testleri: ders adımları, mdx, iki dilli
// metinler ve sahnenin yerleşimi. Üç ünite aynı dört kutulu sahneyi kullanır. Konuya özgü elle hesaplanmış değerler her konunun kendi test
// dosyasındadır.
export const STYLE = /[()"“”«»âÂîÎûÛ]/;
export const LANGS = ['tr', 'en'] as const;
// İngilizce yazıda Türkçe harf kalmamalı; Ayşe gibi kişi adları, Türkiye ve UTF-8 örneği olarak verilen harf ayrı tutulur.
// Harfi Türkçeye özgü olmayan sözcükler ayrıca aranır; {hedef} gibi yer tutucular ve adreslerin parçaları sayılmaz.
const TURKISH_WORDS = /(?<![\w./={-])(sendrom|yigin|cevap|istek|sunucu|bilgisayar|pencere|tampon|kaynak|hedef|adres|paket|mesaj|veri|imza|sonra|konu|ders)(?![\w./=}-])/i;
export const turkishLeft = (text: string) => TURKISH_WORDS.test(text) || /[çğıöşüÇĞİÖŞÜ]/.test(text.replace(/Ayşe|Türkiye|Ylönen|(?<=letters such as )[ğş]/gi, ''));
// Sayı metinde tek başına geçmeli: P2 gibi adlardaki rakam sayılmaz. Ondalık sayı Türkçede virgülle yazılır.
export const num = (n: number, lang: 'tr' | 'en' = 'en') => {
  const s = (lang === 'tr' ? `${n}`.replace('.', ',') : `${n}`).replace(/[.]/g, '\\.');
  return new RegExp(`(?<![\\p{L}\\p{N},.])${s}(?![\\p{N}]|[.,]\\p{N})`, 'u');
};

export type Front = {
  adimlar: Record<string, { baslik: string; metin: string }>;
  cihazlar: Record<string, { ad: string; rol: string }>;
  sorular: { secenekler: unknown[]; dogru: number }[];
  cozumluSoru: { soru: string; adimlar: string[]; cevap: string };
};
export const readLesson = (folder: string, unit = '12-bellek', course = 'isletim') => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/${course}/${unit}/${folder}/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const text = { tr: read('tr'), en: read('en') };
  const front = (t: string) => parse(/^---\n([\s\S]*?)\n---/.exec(t)?.[1] ?? '') as Front;
  return { text, front: { tr: front(text.tr), en: front(text.en) } };
};

const keysDeep = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keysDeep(v as object, `${prefix}${k}.`) : [`${prefix}${k}`])).sort();
const strings = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? strings(v as object) : []));

export interface MemTopicCase<P extends Record<string, ParamValue>> {
  readonly name: string;
  readonly folder: string;
  readonly def: MemTopicDef<P>;
  readonly texts: Readonly<Record<'tr' | 'en', TopicTexts>>;
  readonly stages: readonly Stage<P>[];
  readonly params: readonly P[];
  // Benzetimin adım sayısı; çalışma aşaması bu kadar adımda oynar.
  readonly steps: (p: P) => number;
  // Sorularda doğru seçeneğin içermesi gereken parça, dil başına.
  readonly answers: Readonly<Record<'tr' | 'en', readonly string[]>>;
  // Ünitenin klasörü ve sahne yazıları; verilmezse bellek yönetimi ünitesi.
  readonly unit?: string;
  // Dersin klasörü; verilmezse işletim sistemleri.
  readonly course?: string;
  readonly scene?: Readonly<Record<'tr' | 'en', SceneLabels>>;
}

// Bir anın sahnede yazılan bütün yazıları, dil başına; testler yazım kuralını ve eksik anahtarı buradan denetler.
// Sahnedeki bütün yazılar, çevrilmeden önceki halleriyle.
export const frameTxts = (f: MemFrame): Txt[] => [
  f.addr.title,
  ...(f.addr.op ? [f.addr.op] : []),
  ...f.addr.fields.flatMap((x) => [x.name, x.value]),
  ...(f.addr.result ? [f.addr.result] : []),
  f.mmu.title,
  ...f.mmu.cols,
  ...f.mmu.rows.flat(),
  ...(f.mmu.note ? [f.mmu.note] : []),
  f.memory.title,
  ...f.memory.rows.flatMap((r) => [r.label, ...r.cells.map((c) => c.text)]),
  ...f.trace.items.map((x) => x.text),
  ...f.trace.stats,
  ...(f.event ? [f.event] : []),
  ...(f.summary ? [f.summary] : []),
];
export const frameTexts = (f: MemFrame, lang: 'tr' | 'en', scene: Readonly<Record<'tr' | 'en', SceneLabels>> = memSceneTexts): string[] =>
  frameTxts(f).map((t) => sayMem(scene[lang], t));

export function memTopicTests<P extends Record<string, ParamValue>>(c: MemTopicCase<P>) {
  const key = (p: P) => c.def.levers.map((l) => p[l.key]).join('-');
  const lesson = readLesson(c.folder, c.unit, c.course);
  const scene = c.scene ?? memSceneTexts;
  // Her ayarın her aşamasının her anı.
  const allFrames = () =>
    c.params.flatMap((p) =>
      c.def.experiment(p, 'd-').stages.flatMap((stage) => {
        const n = shownTicks(stage.show, c.steps(p), 1);
        const qs = stage.show === 'calisma' ? Array.from({ length: n + 1 }, (_, k) => k / Math.max(1, n)) : [1];
        return qs.map((q) => ({ p, stage, f: c.def.frame(stage, q) }));
      }),
    );

  describe(`${c.name}: ders ve zaman çizelgesi`, () => {
    it('ders adımları zaman çizelgesiyle aynı; çalışma adımında gösterilen an hep ileri gider ve sonda benzetim biter', () => {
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
          if (end.done) expect(end.time).toBe(c.steps(stages[step]!.p));
        }
      }
      expect(c.def.frame(c.stages[0]!, 1).trace.items).toEqual([]);
    });
    it('kolların her seçeneği bir ayarda var ve her ayar ayrı bir benzetim', () => {
      for (const l of c.def.levers) expect(new Set(c.params.map((p) => p[l.key]))).toEqual(new Set(l.options));
      expect(new Set(c.params.map(key)).size).toBe(c.params.length);
    });
  });

  describe(`${c.name}: dersin metni`, () => {
    it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
      for (const lang of LANGS) {
        const f = lesson.front[lang];
        expect(Object.keys(f.adimlar).sort()).toEqual(c.stages.map((s) => s.id).sort());
        expect(Object.keys(f.cihazlar).sort()).toEqual([...MEM_PARTS].sort());
        expect(STYLE.test(lesson.text[lang]), lang).toBe(false);
      }
    });
    it('sorularda doğru cevap beklenen seçenek; seçenekler yazı ve doğru cevaplar farklı yerlerde, doğru seçenek ne en uzun ne en kısa', () => {
      for (const lang of LANGS) {
        const qs = lesson.front[lang].sorular;
        expect(qs).toHaveLength(c.answers[lang].length);
        qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${lang} ${i}`).toContain(c.answers[lang][i]!));
        for (const q of qs) for (const x of q.secenekler) expect(typeof x).toBe('string');
        expect(new Set(qs.map((q) => q.dogru)).size).toBeGreaterThan(2);
        // Doğru seçenek uzunluğundan tahmin edilmesin: tek başına en uzun ya da en kısa seçenek olmaz.
        qs.forEach((q, i) => {
          const len = q.secenekler.map((x) => String(x).length);
          const others = len.filter((_, k) => k !== q.dogru);
          expect(len[q.dogru]!, `${lang} ${i + 1}. soru`).toBeLessThan(Math.max(...others));
          expect(len[q.dogru]!, `${lang} ${i + 1}. soru`).toBeGreaterThanOrEqual(Math.min(...others));
        });
      }
    });
  });

  describe(`${c.name}: deneyin metinleri`, () => {
    it('iki dilde aynı anahtarlar; her kol seçeneğinin adı ve her sonuç hücresinin yazısı var', () => {
      const { tr, en } = c.texts;
      expect(keysDeep(en)).toEqual(keysDeep(tr));
      expect(keysDeep(scene.en)).toEqual(keysDeep(scene.tr));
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
            for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (bad(out) || (lang === 'en' && turkishLeft(out))) problems.push(`${lang} ${key(p)}: ${out}`);
          }
          const cell = c.def.cell(p);
          const t = s.controls.cells[cell.key]!.replace(/\{(\w+)\}/g, (_, k: string) => String(cell.vars?.[k]));
          if (bad(t)) problems.push(`${lang} ${key(p)} hücre: ${t}`);
        }
      }
      expect(problems).toEqual([]);
      expect(Object.keys(c.texts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
    });
    it('sahnedeki her yazının anahtarı iki dilde var ve yazım kurallarına uyuyor', () => {
      const problems: string[] = [];
      // Anahtar sahne yazılarında bir metne varmalı; bulunamayan anahtar sahneye olduğu gibi çıkar.
      const missing = (t: Txt, lang: 'tr' | 'en'): boolean =>
        typeof t === 'string'
          ? t.startsWith('@') && missing({ key: t.slice(1) }, lang)
          : typeof t.key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], scene[lang]) !== 'string' || Object.values(t.vars ?? {}).some((v) => typeof v === 'string' && missing(v, lang));
      for (const { p, f } of allFrames())
        for (const lang of LANGS)
          for (const raw of frameTxts(f)) {
            const t = sayMem(scene[lang], raw);
            if (/\{\w+\}|undefined|NaN/.test(t) || missing(raw, lang) || STYLE.test(t) || (lang === 'en' && turkishLeft(t))) problems.push(`${lang} ${key(p)} t${f.time}: ${t}`);
          }
      for (const lang of LANGS) {
        const s = c.texts[lang];
        for (const t of [s.hint, ...strings(s.controls), ...strings(s.foot), ...strings(scene[lang])]) if (STYLE.test(t)) problems.push(t);
      }
      expect([...new Set(problems)]).toEqual([]);
    });
  });

  describe(`${c.name}: sahnenin yerleşimi`, () => {
    it('her ayarın her anında yazılar kutularına sığıyor', () => {
      const problems: string[] = [];
      const frames = allFrames();
      for (const v of [MEM_WIDE, MEM_NARROW])
        for (const lang of LANGS) {
          const fs = v.font;
          const tag = `${lang} ${v.width}`;
          const s = (t: Txt) => sayMem(scene[lang], t);
          const foot = c.texts[lang].foot;
          for (const t of [foot.hazir, foot.calisma]) if (textWidth(t, fs - 1) > v.width - 2 * (v.width < 500 ? 8 : 14)) problems.push(`${tag} alt yazı: ${t}`);
          for (const { p, f } of frames) {
            const at = `${tag} ${key(p)} t${f.time}`;
            const fit = (what: string, t: string, size: number, room: number) => {
              if (textWidth(t, size) > room) problems.push(`${at} ${what}: ${t}`);
            };
            // Adres kutusu.
            const ag = addrGeometry(v, f.addr.fields.map((x) => s(x.value)));
            fit('adres başlığı', s(f.addr.title), fs - 1, ag.w);
            if (f.addr.op) fit('işlem', s(f.addr.op), fs - 2, ag.w);
            f.addr.fields.forEach((x, k) => {
              fit('alan adı', s(x.name), fs - 4, ag.fieldW(k) - 6);
              fit('alan değeri', s(x.value), fs - 1, ag.fieldW(k) - 6);
            });
            if (f.addr.result) fit('sonuç', s(f.addr.result), fs - 2, ag.w);
            if (ag.resultY > v.addr[3] - 3) problems.push(`${at} adres kutusu taşıyor`);
            // Çeviri birimi.
            const mg = mmuGeometry(v, f.mmu.cols.length);
            fit('çeviri başlığı', s(f.mmu.title), fs - 1, mg.w);
            f.mmu.cols.forEach((x) => fit('sütun', s(x), fs - 3, mg.colW - 6));
            for (const row of f.mmu.rows) row.forEach((x) => fit('tablo hücresi', s(x), fs - 2, mg.colW - 6));
            if (f.mmu.note) fit('not', s(f.mmu.note), fs - 2, mg.w);
            const lastRow = mg.rowY(f.mmu.rows.length);
            if (lastRow > (f.mmu.note ? mg.noteY - fs + 1 : v.mmu[3] - 3)) problems.push(`${at} tablo taşıyor: ${f.mmu.rows.length} satır`);
            // Bellek.
            const bg = memoryGeometry(v, f.memory.rows.length);
            fit('bellek başlığı', s(f.memory.title), fs - 1, v.memory[1] - v.memory[0] - 2 * v.pad);
            if (bg.rowH < (v.width < 500 ? 12 : 15)) problems.push(`${at} bellek satırı kısa`);
            for (const row of f.memory.rows) {
              fit('satır adı', s(row.label), fs - 3, v.label - 4);
              const total = row.cells.reduce((a, x) => a + x.w, 0);
              for (const x of row.cells) fit('hücre', s(x.text), fs - 3, (x.w / total) * bg.cellsW - 4);
            }
            // Kafa grafiği: noktalar kutunun içinde, numaralar adım genişliğine sığar.
            const ch = f.memory.chart;
            if (ch) {
              const g = chartGeometry(v, ch.slots);
              if (ch.points.length > ch.slots) problems.push(`${at} grafikte yer yok`);
              for (const p of ch.points) {
                fit('grafik numarası', String(p.at), fs - 3, g.stepW - 2);
                if (p.at < 0 || p.at > ch.max) problems.push(`${at} grafik dışında: ${p.at}`);
              }
              fit('grafik sınırı', String(ch.max), fs - 3, v.label - 4);
              if (g.bottom - g.top < 30) problems.push(`${at} grafik kısa`);
              // En alttaki noktanın altına yazılan numara kutudan taşmaz.
              if (g.bottom + 5 + (fs - 3) * 0.8 > v.memory[3] - 2) problems.push(`${at} grafiğin alt numarası taşıyor`);
            }
            // Kayıt.
            const tg = traceGeometry(v, f.trace.slots);
            const status = f.summary ? s(f.summary) : f.event ? s(f.event) : scene[lang].start;
            fit('durum', status, fs - 1, tg.w);
            if (f.trace.items.length > f.trace.slots) problems.push(`${at} kayıtta yer yok`);
            for (const x of f.trace.items) fit('kayıt kutusu', s(x.text), fs - 2, tg.chipW - 4);
            f.trace.stats.forEach((x, k) => {
              fit('sayaç', s(x), fs - 2, tg.w);
              if (tg.statY(k) > v.trace[3] - 3) problems.push(`${at} sayaç taşıyor`);
            });
          }
        }
      expect([...new Set(problems)]).toEqual([]);
    });
  });
}
