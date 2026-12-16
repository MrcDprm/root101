import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { ipcLabTexts } from '../src/i18n/ipc-deney.ts';
import { IPC_PARTS } from '../src/components/sahneler/IpcSahnesi.tsx';
import {
  ALL_PARAMS,
  dataBar,
  experiment,
  frameAt,
  IPC_NARROW,
  IPC_WIDE,
  kib,
  LESSON_STAGES,
  lesson,
  PIPE_KIB,
  pipeBar,
  READER,
  rowY,
  SIZES,
  textWidth,
  transfer,
  visible,
  WRITER,
  type Box,
  type IpcLayout,
  type Params,
  type Stage,
} from '../src/lib/ipc.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.method}-${p.size}`;
const run = (p: Params): Stage => ({ id: 'x', show: 'aktarim', p });

describe('Süreçler arası iletişim benzetimi', () => {
  it('elle hesaplanan sayılar: boruda iki kopya ve 64 KiB arabellek, paylaşılan bellekte kopya yok', () => {
    expect(ALL_PARAMS.map((p) => [key(p), transfer(p)])).toEqual([
      ['boru-4', { copies: 8, blocks: 0, reads: 1, fresh: 4, stale: 0 }],
      ['boru-64', { copies: 128, blocks: 0, reads: 1, fresh: 64, stale: 0 }],
      ['boru-1024', { copies: 2048, blocks: 15, reads: 16, fresh: 1024, stale: 0 }],
      ['paylasilan-4', { copies: 0, blocks: 0, reads: 0, fresh: 4, stale: 0 }],
      ['paylasilan-64', { copies: 0, blocks: 0, reads: 0, fresh: 64, stale: 0 }],
      ['paylasilan-1024', { copies: 0, blocks: 0, reads: 0, fresh: 1024, stale: 0 }],
      ['kilitsiz-4', { copies: 0, blocks: 0, reads: 0, fresh: 2, stale: 2 }],
      ['kilitsiz-64', { copies: 0, blocks: 0, reads: 0, fresh: 32, stale: 32 }],
      ['kilitsiz-1024', { copies: 0, blocks: 0, reads: 0, fresh: 512, stale: 512 }],
    ]);
    expect([kib(4), kib(1024), kib(2048), kib(512)]).toEqual(['4 KiB', '1 MiB', '2 MiB', '512 KiB']);
  });

  it('her ayarda kurallar: arabellek taşmaz, okunan yazılanı geçmez, sonunda sayılar transfer ile aynı', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      let lastCopies = -1;
      let lastRead = -1;
      for (let i = 0; i <= 600; i++) {
        const v = visible(run(p), i / 600);
        expect(v.buffer, tag).toBeGreaterThanOrEqual(-1e-9);
        expect(v.buffer, tag).toBeLessThanOrEqual(PIPE_KIB + 1e-9);
        expect(v.copies).toBeGreaterThanOrEqual(lastCopies);
        expect(v.read).toBeGreaterThanOrEqual(lastRead);
        lastCopies = v.copies;
        lastRead = v.read;
        // Semaforlu ve borulu yöntemde okuyucu yalnız yazılmış veriyi alır.
        if (p.method !== 'kilitsiz') expect(v.read, tag).toBeLessThanOrEqual(v.written + 1e-9);
        if (p.method !== 'boru') expect(v.buffer).toBe(0);
        // Boruda yazıcı yalnız arabellek doluyken bekler.
        if (p.method === 'boru' && v.writer === 'bekliyor') expect(v.written, tag).toBeLessThan(p.size);
        // Bekleme sayacı, yazıcının o ana kadar doldurduğu tam arabellek sayısıdır; son parça sayılmaz.
        if (p.method === 'boru') expect(v.blocks, tag).toBe(Math.min(Math.floor(v.written / PIPE_KIB + 1e-9), transfer(p).blocks));
        if (p.method === 'paylasilan' && v.reader === 'calisiyor') expect(v.written).toBe(p.size);
      }
      const end = visible(run(p), 1);
      const t = transfer(p);
      expect(end, tag).toMatchObject({ writer: 'bitti', reader: 'bitti', done: true, blocks: t.blocks, written: p.size, read: p.size });
      expect(end.copies).toBeCloseTo(t.copies, 9);
      expect(end.stale).toBeCloseTo(t.stale, 9);
      expect(end.buffer).toBeCloseTo(0, 9);
    }
  });

  it('ders adımları: boru, dolan arabellek, semaforlu ve semaforsuz paylaşılan bellek', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'boru', 'dolu', 'paylasilan', 'kilitsiz']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum')).toMatchObject({ writer: 'hazir', reader: 'hazir', written: 0 });
    // Boruda okuyucu veri gelene kadar bekler; arabellek dolarken yazıcı çalışır.
    expect(at('boru', 0.25)).toMatchObject({ writer: 'calisiyor', reader: 'bekliyor', buffer: 2 });
    // Yazıcı ilk 64 KiB'tan sonra beklemeye geçer; sayaç o anda artar.
    expect(at('dolu', 1 / 32)).toMatchObject({ writer: 'bekliyor', blocks: 1, buffer: 64 });
    expect(at('dolu', 1.5 / 32)).toMatchObject({ writer: 'bekliyor', reader: 'calisiyor', buffer: 32, blocks: 1 });
    expect(at('paylasilan', 0.4)).toMatchObject({ reader: 'bekliyor', semaphore: 0 });
    expect(at('paylasilan', 0.66)).toMatchObject({ writer: 'bitti', reader: 'calisiyor', semaphore: 1 });
    expect(at('kilitsiz', 0.5)).toMatchObject({ writer: 'calisiyor', reader: 'calisiyor', written: 512 });
    expect(at('kilitsiz', 0.7)).toMatchObject({ writer: 'calisiyor', reader: 'bitti', stale: 512 });
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ method: 'boru', size: 64 }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          // Sahnenin kendi zamanı adım içinde geri gitmez.
          const at = ((v) => v.written + v.read + v.copies)(visible(fr.stage, fr.q));
          expect(at).toBeGreaterThanOrEqual(last - 1e-9);
          last = at;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('Süreçler arası iletişim dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/09-surecler/surecler-arasi-iletisim/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of IPC_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki ve çözümlü sorudaki sayılar benzetimden gelir', () => {
    const big = transfer({ method: 'boru', size: 1024 });
    const small = transfer({ method: 'boru', size: 4 });
    const lock = transfer({ method: 'kilitsiz', size: 1024 });
    for (const text of [tr, en]) {
      const f = front(text);
      expect(f.adimlar.kurulum!.metin).toContain(String(WRITER));
      expect(f.adimlar.kurulum!.metin).toContain(String(READER));
      expect(f.adimlar.boru!.metin).toContain(kib(small.copies));
      for (const x of [String(big.blocks), String(big.reads), kib(big.copies)]) expect(f.adimlar.dolu!.metin).toContain(x);
      expect(f.adimlar.kilitsiz!.metin).toContain(kib(lock.stale));
      // Çözümlü soru: 256 KiB, 64 KiB arabellek.
      const n = 256 / PIPE_KIB;
      expect(f.cozumluSoru.cevap).toContain(String(n - 1));
      expect(f.cozumluSoru.cevap).toContain(kib(2 * 256));
    }
  });

  it('sorularda doğru cevap: 2 MiB, yazıcı bekler, kopya yok, okuyucuyu bekletir', () => {
    for (const [text, answers] of [
      [tr, ['2 MiB', 'bekler', 'kopyalanmadığı', 'önler']],
      [en, ['2 MiB', 'waits', 'not copied', 'keeps the reader']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Süreçler arası iletişim deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = ipcLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['states', 'calls', 'sent', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(keysOf(b.controls.methods)).toEqual(keysOf(a.controls.methods));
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
          const s = ipcLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(ipcLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin seçilen yönteme göre kopya, bekleme ve eski veriyi söyler', () => {
    const s = ipcLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [h, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      const t = transfer(p);
      expect(h).toContain(`${kib(p.size)} veri`);
      if (p.method === 'boru') expect(r).toContain(`toplam ${kib(t.copies)}`);
      if (t.blocks > 0) expect(r).toContain(`${t.blocks} kez bekler`);
      if (p.method === 'boru' && t.blocks === 0) expect(r).toContain('beklemez');
      if (p.method === 'paylasilan') expect(r).toContain('kopyalamaz');
      if (p.method === 'kilitsiz') expect(r).toContain(`${kib(t.fresh)} yeni, ${kib(t.stale)} eski`);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = ipcLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Süreçler arası iletişim sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [IPC_WIDE, IPC_NARROW] as IpcLayout[])
      for (const lang of LANGS) {
        const s = ipcLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['writer', v.writer],
          ['kernel', v.kernel],
          ['reader', v.reader],
          ['data', v.data],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        // Süreç kartları: başlık, durum, çağrılar; üç satır kartın içinde.
        for (const [b, head, who] of [
          [v.writer, fill(s.writer, { p: WRITER }), 'writer'],
          [v.reader, fill(s.reader, { p: READER }), 'reader'],
        ] as const) {
          fits(b, [head], fs, 'kart');
          fits(b, Object.values(s.states).map((x) => fill(s.state, { s: x })), fs - 1, 'kart');
          fits(b, Object.values(s.calls).flatMap((c) => SIZES.map((n) => fill(c[who], { s: kib(n) }))), fs - 2, 'kart');
          if (rowY(v, b, 2) + 4 + 4 > b[3]) problems.push(`${tag} kartın satırları taşar`);
        }
        // Çekirdek: başlık, arabellek ya da semafor, sayı.
        const K = v.kernel;
        fits(K, [s.kernel, s.pipe, s.sem, s.noLock], fs, 'çekirdek');
        fits(K, [s.noWait, fill(s.semValue, { v: 1 })], fs, 'çekirdek');
        fits(K, [fill(s.pipeFill, { x: 64 })], fs - 2, 'çekirdek');
        if (!inside(pipeBar(v), K)) problems.push(`${tag} arabellek çubuğu taşar`);
        if (rowY(v, K, 3) + 4 > K[3]) problems.push(`${tag} çekirdek satırları taşar`);
        // Veri: etiketler çubuğa binmez, çubuklar ve açıklama panelde.
        const D = v.data;
        for (const t of [...Object.values(s.sent), s.got]) if (textWidth(t, fs - 1) + 6 > v.label) problems.push(`${tag} ${t} çubuğa biner`);
        fits(D, SIZES.map((n) => fill(s.data, { s: kib(n) })), fs, 'veri');
        for (const k of [1, 2]) if (!inside(dataBar(v, k), D)) problems.push(`${tag} ${k}. çubuk taşar`);
        if (dataBar(v, 2)[2] < dataBar(v, 1)[3] + 2) problems.push(`${tag} çubuklar birbirine biner`);
        if (textWidth(s.fresh, fs - 1) + fs + 6 > v.label - 10) problems.push(`${tag} açıklama ikinciye biner`);
        if (D[0] + v.pad + v.label + (v.label - 10) + fs + 2 + textWidth(s.stale, fs - 1) > D[1] - v.pad) problems.push(`${tag} açıklama taşar`);
        if (rowY(v, D, 3) + 4 > D[3]) problems.push(`${tag} veri satırları taşar`);
        // Sonuç: kopya ve bekleme satırı, en uzun durum satırı.
        const t = (p: Params) => transfer(p);
        fits(
          v.result,
          ALL_PARAMS.flatMap((p) => [kib(t(p).copies), `${t(p).copies - 1} KiB`].map((c) => `${fill(s.copies, { c })}; ${fill(s.blocks, { b: t(p).blocks })}`)),
          fs - 1,
          'sonuç',
        );
        fits(
          v.result,
          [s.start, s.running, ...ALL_PARAMS.flatMap((p) => Object.values(s.end).map((e) => fill(e, { r: t(p).reads, n: kib(t(p).fresh), o: kib(t(p).stale) })))],
          fs - 1,
          'sonuç',
        );
        if (rowY(v, v.result, 1) + 4 > v.result[3]) problems.push(`${tag} sonuç satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(IPC_NARROW.height).toBeLessThanOrEqual(290);
  });
});
