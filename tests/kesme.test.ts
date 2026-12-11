import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { kesmeLabTexts } from '../src/i18n/kesme-deney.ts';
import { KESME_PARTS } from '../src/components/sahneler/KesmeSahnesi.tsx';
import {
  ALL_PARAMS,
  DEVICES,
  deviceCell,
  experiment,
  frameAt,
  HANDLER,
  IRQ,
  KESME_NARROW,
  KESME_WIDE,
  LESSON_STAGES,
  lesson,
  POLL_WAIT_MS,
  POLLS,
  PROGRAM_RIP,
  RATE,
  rowY,
  SAVED,
  stackCell,
  TABLE,
  textWidth,
  vectorOf,
  visible,
  wasted,
  type Box,
  type KesmeLayout,
  type Stage,
} from '../src/lib/kesme.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (device: Stage['p']['device'], show: Stage['show'] = 'kesme'): Stage => ({ id: 'x', show, p: { device, method: show === 'yoklama' ? 'yoklama' : 'kesme' }, from: 0, to: 5 });

describe('Kesme benzetimi', () => {
  it('elle hesaplanan sayılar: vektörler, tablo sırası, boşa giden sorular', () => {
    // 64 bit kipte işlemcinin yığına koyduğu sıra; dönüş adresi en son konur ve en üstte durur.
    expect(SAVED.map(([n]) => n)).toEqual(['SS', 'RSP', 'RFLAGS', 'CS', 'RIP']);
    expect(DEVICES.map(vectorOf)).toEqual([33, 43, 46, 32]);
    expect(TABLE).toEqual(['zamanlayici', 'klavye', 'ag', 'disk']);
    expect(DEVICES.map(wasted)).toEqual([995, 800, 900, 750]);
    expect(POLL_WAIT_MS).toBe(0.5);
    for (const d of DEVICES) expect(RATE[d]).toBeLessThan(POLLS);
    expect(ALL_PARAMS).toHaveLength(8);
  });

  it('kesmenin sırası: sinyal, kabul, kaydetme, tablo, işleyici, iş, bitiş bildirimi, dönüş', () => {
    for (const d of DEVICES) {
      const st = full(d);
      let peak = 0;
      let order = 0;
      let last = -1;
      for (let i = 0; i <= 500; i++) {
        const v = visible(st, i / 500);
        const n = [v.irq, v.saved > 0 || v.row, v.row, v.handler, v.action, v.eoi, v.resumed].filter(Boolean).length;
        expect(n).toBeGreaterThanOrEqual(order);
        order = n;
        if (v.pulse !== null) expect(v.irq).toBe(false);
        if ((v.row || v.handler) && v.pos < 4) expect(v.saved).toBe(SAVED.length);
        if (v.handler) expect(v.row).toBe(true);
        if (v.inHandler) expect(v.handler).toBe(true);
        if (v.resumed) expect(v.inHandler).toBe(false);
        // Yığın önce dolar, sonra boşalır; tepe noktası beş değerdir.
        if (v.saved < peak) expect(v.pos).toBeGreaterThanOrEqual(4);
        peak = Math.max(peak, v.saved);
        expect(v.pos).toBeGreaterThanOrEqual(last);
        last = v.pos;
      }
      expect(peak).toBe(SAVED.length);
      const end = visible(st, 1);
      expect([end.saved, end.resumed, end.inHandler]).toEqual([0, true, false]);
    }
  });

  it('yoklamada kesme yok; sorular ve olaylar zamanla artar, sonda boşa gidenler görünür', () => {
    for (const d of DEVICES) {
      const st = full(d, 'yoklama');
      const end = visible(st, 1);
      expect([end.polls, end.events, end.waste]).toEqual([POLLS, RATE[d], true]);
      expect(visible(st, 0.5).waste).toBe(false);
      for (let i = 0; i <= 20; i++) {
        const v = visible(st, i / 20);
        expect([v.irq, v.saved, v.handler, v.pulse]).toEqual([false, 0, false, null]);
        expect(v.events).toBeLessThanOrEqual(v.polls);
      }
    }
  });

  it('ders adımları kesmeyi beş parçada sırayla oynatır; her adım bir öncekinin bittiği yerden başlar', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'yoklama', 'kesme', 'kaydet', 'tablo', 'isleyici', 'donus', 'zamanlayici']);
    const phases = LESSON_STAGES.slice(2, 7);
    phases.forEach((s, i) => expect([s.from, s.to, s.p.device]).toEqual([i, i + 1, 'klavye']));
    const at = (id: string, q: number) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kesme', 1)).toMatchObject({ irq: true, saved: 0 });
    expect(at('kaydet', 1)).toMatchObject({ saved: 5, row: false });
    expect(at('tablo', 1)).toMatchObject({ row: true, handler: false });
    expect(at('isleyici', 1)).toMatchObject({ handler: true, action: true, eoi: true, inHandler: true });
    expect(at('donus', 1)).toMatchObject({ saved: 0, resumed: true });
    expect(LESSON_STAGES.at(-1)!).toMatchObject({ p: { device: 'zamanlayici' }, from: 0, to: 5 });
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ device: 'disk', method: 'kesme' }).stages]) {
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
  });
});

describe('Kesme dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/08-isletim-sistemine-giris/kesmeler/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of KESME_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.yoklama!.metin).toContain(String(wasted('klavye')));
      expect(a.kesme!.metin).toContain(`IRQ ${IRQ.klavye}`);
      expect(a.tablo!.metin).toContain(String(vectorOf('klavye')));
      expect(a.zamanlayici!.metin).toContain(`IRQ ${IRQ.zamanlayici}`);
      expect(a.zamanlayici!.metin).toContain(String(RATE.zamanlayici));
    }
    expect(tr).toContain(`${wasted('klavye')}'i boşa gider`);
    expect(en).toContain(`${wasted('klavye')} polls a second are wasted`);
  });

  it('sorularda doğru cevap: yığın, vektör tablosu, işlemciyi geri alamamak, sık olay', () => {
    for (const [text, answers] of [
      [tr, ['Yığına', 'vektör tablosunda', 'geri alamazdı', 'çok sık']],
      [en, ['On the stack', 'interrupt vector table', 'could not take the CPU back', 'very frequent']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Kesme deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = kesmeLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['devices', 'states', 'actions', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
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
          const s = kesmeLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          // İngilizcede ad cümle ortasında büyük harfle başlamaz.
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out) || /[a-z,;] The\b/.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(kesmeLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sayılarını söyler', () => {
    const s = kesmeLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      if (p.method === 'kesme') {
        expect(r).toContain(`IRQ ${IRQ[p.device]}`);
        expect(r).toContain(`${vectorOf(p.device)} numaralı`);
      } else {
        expect(r).toContain(`Saniyede ${RATE[p.device]} olay`);
        expect(r).toContain(`${wasted(p.device)} soru boşa`);
        expect(r).toContain(String(POLL_WAIT_MS).replace('.', ','));
      }
    }
    expect(kesmeLabTexts.tr.scene.wait).toContain(String(POLL_WAIT_MS).replace('.', ','));
    expect(kesmeLabTexts.en.scene.wait).toContain(String(POLL_WAIT_MS));
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = kesmeLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kesme sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [KESME_WIDE, KESME_NARROW] as KesmeLayout[])
      for (const lang of LANGS) {
        const s = kesmeLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['devices', v.devices],
          ['cpu', v.cpu],
          ['table', v.table],
          ['stack', v.stack],
          ['handler', v.handler],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        // Sinyalin göründüğü hat için aygıtlarla işlemci arasında boşluk kalır.
        if (v.cpu[2] - v.devices[3] < 12) problems.push(`${tag} hat görünmez`);

        // Aygıt adları ve hatları hücresine sığar, hücrenin içinde durur.
        for (const [k, d] of DEVICES.entries()) {
          const [x0, x1] = deviceCell(v, k);
          if (textWidth(s.devices[d], fs) > x1 - x0 - 6) problems.push(`${tag} ${s.devices[d]} sığmaz`);
          if (D(v) + fs + 2 + 3 > v.devices[3]) problems.push(`${tag} IRQ satırı taşar`);
        }

        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
        const longest = [...DEVICES].sort((a, b) => HANDLER[b].length - HANDLER[a].length)[0]!;
        fits(v.cpu, [s.cpu], fs, 'işlemci');
        fits(
          v.cpu,
          [
            ...Object.values(s.states),
            fill(s.rip, { v: HANDLER[longest] }),
            fill(s.rip, { v: PROGRAM_RIP }),
            fill(s.irqIn, { n: 14 }),
            fill(s.polls, { p: POLLS, e: Math.max(...Object.values(RATE)) }),
            fill(s.waste, { w: Math.max(...DEVICES.map(wasted)) }),
          ],
          fs - 1,
          'işlemci',
        );
        fits(v.table, [s.table], fs, 'tablo');
        for (const d of DEVICES) if ((fs - 1) * 0.6 * 4 + textWidth(HANDLER[d], fs - 1) > inner(v.table)) problems.push(`${tag} ${HANDLER[d]} sığmaz`);
        // Yığın: hücreler kutunun içinde, alttan üste ve üst üste binmeden; yazılar hücreye, başlık sağdaki boşluğa sığar.
        for (const [k, [n, x]] of SAVED.entries()) {
          const c = stackCell(v, k);
          if (c[0] < v.stack[0] || c[1] > v.stack[1] || c[2] < v.stack[2] || c[3] > v.stack[3]) problems.push(`${tag} ${n} yığının dışında`);
          if (k > 0 && c[3] > stackCell(v, k - 1)[2]) problems.push(`${tag} ${n} alttakinin üstüne biner`);
          if (c[3] - c[2] < fs + 1) problems.push(`${tag} ${n} hücresi alçak`);
          if (textWidth(`${n} ${x}`, fs - 1) + 10 > c[1] - c[0]) problems.push(`${tag} ${n} sığmaz`);
        }
        const sideW = v.stack[1] - v.pad - (stackCell(v, 0)[1] + 10);
        if (Math.max(textWidth(s.stack, fs), textWidth(s.empty, fs - 1)) > sideW) problems.push(`${tag} yığın başlığı sığmaz`);
        fits(v.handler, [s.handler, `${HANDLER[longest]}()`, ...Object.values(s.actions), s.eoi, s.wait, s.idle], fs - 1, 'işleyici');
        // Satırlar kutularında kalır: işlemci ve tabloda beş, yığında iki, işleyicide dört satır.
        for (const [b, n] of [
          [v.cpu, 4],
          [v.table, 4],
          [v.stack, 1],
          [v.handler, 3],
        ] as const)
          if (rowY(v, b, n) + 4 > b[3]) problems.push(`${tag} ${n}. satır kutunun dışında`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(KESME_NARROW.height).toBeLessThanOrEqual(290);
  });
});

// Aygıt adının satırı, sahnedeki gibi kutunun yüksekliğinin yüzde 42'sinde.
const D = (v: KesmeLayout) => v.devices[2] + (v.devices[3] - v.devices[2]) * 0.42;
