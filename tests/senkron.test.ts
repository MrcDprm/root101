import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { senkronLabTexts } from '../src/i18n/senkron-deney.ts';
import { SENKRON_PARTS } from '../src/components/sahneler/SenkronSahnesi.tsx';
import {
  ASYNC_LIMIT,
  asyncBits,
  BLOCKS,
  byteName,
  cellsOf,
  DATA,
  DATAS,
  DRIFTS,
  edgesOf,
  efficiency,
  experiment,
  FLAG,
  frameAt,
  FRAME_BITS,
  levelAt,
  LESSON_STAGES,
  lesson,
  longestRun,
  maxOffset,
  numText,
  percentText,
  receive,
  SENKRON_NARROW,
  SENKRON_WIDE,
  syncBits,
  textWidth,
  WINDOW,
  wrongOf,
  xOf,
  type Mode,
  type Params,
  type SenkronLayout,
} from '../src/lib/senkron.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const MODES: readonly Mode[] = ['asenkron', 'senkron', 'kurtarma'];
// Deneyin bütün ayarları.
const PARAMS: Params[] = DRIFTS.flatMap((d) => DATAS.map((data) => ({ d, data })));

describe('Senkron ve asenkron iletimin benzetimi', () => {
  it('asenkron çerçeve: 0 başlangıç, en düşük bitten 8 veri biti, 1 bitiş; senkron blok bayrakla başlar ve aralıksızdır', () => {
    for (const data of DATAS) {
      const a = cellsOf('asenkron', data);
      expect(a).toHaveLength(DATA[data].length * FRAME_BITS);
      DATA[data].forEach((b, k) => {
        const frame = a.slice(k * FRAME_BITS, (k + 1) * FRAME_BITS);
        expect(frame[0]).toMatchObject({ kind: 'baslangic', level: 0 });
        expect(frame[9]).toMatchObject({ kind: 'bitis', level: 1 });
        expect(frame.slice(1, 9).reduce((v, c, i) => v | (c.level << i), 0)).toBe(b);
        // Çerçevenin bitleri bitişiktir.
        for (let j = 1; j < FRAME_BITS; j++) expect(frame[j]!.start).toBe(frame[0]!.start + j);
      });
      const s = cellsOf('senkron', data);
      expect(s).toHaveLength(32);
      expect(s.map((c, i) => c.start === i)).toEqual(s.map(() => true));
      expect(s.slice(0, 8).reduce((v, c, i) => v | (c.level << i), 0)).toBe(FLAG);
      // Mesaj pencereye sığar; boştaki hat 1'dedir.
      for (const cells of [a, s]) {
        expect(cells[0]!.start).toBeGreaterThan(WINDOW[0]);
        expect(cells[cells.length - 1]!.start + 1).toBeLessThan(WINDOW[1]);
        expect(levelAt(cells, WINDOW[0])).toBe(1);
        expect(levelAt(cells, WINDOW[1] - 0.01)).toBe(1);
      }
    }
  });

  it('kenarlar seviyenin gerçekten değiştiği anlardır', () => {
    for (const m of MODES)
      for (const data of DATAS) {
        const cells = cellsOf(m, data);
        for (const e of edgesOf(cells)) {
          expect(levelAt(cells, e.t - 1e-6)).toBe(e.down ? 1 : 0);
          expect(levelAt(cells, e.t + 1e-6)).toBe(e.down ? 0 : 1);
        }
        // Asenkron yolda her çerçevenin başında bir düşen kenar vardır.
        if (m === 'asenkron') for (const c of cells.filter((x) => x.kind === 'baslangic')) expect(edgesOf(cells).some((e) => e.down && e.t === c.start)).toBe(true);
      }
  });

  it('saatler aynı hızdayken her yol her biti tam ortasından okur', () => {
    for (const m of MODES)
      for (const data of DATAS) {
        const r = receive(m, data, 0);
        expect(wrongOf(r)).toEqual([]);
        expect(maxOffset(r)).toBeCloseTo(0, 12);
        expect(r.bytes).toEqual([...DATA[data]]);
      }
  });

  it('asenkron yolda kayma her çerçevede sıfırdan başlar; okuma bit içinde kaldıkça doğru okunur', () => {
    for (const p of PARAMS) {
      const r = receive('asenkron', p.data, p.d);
      expect(r.samples).toHaveLength(DATA[p.data].length * FRAME_BITS);
      for (let k = 0; k < DATA[p.data].length; k++) {
        const own = r.samples.slice(k * FRAME_BITS, (k + 1) * FRAME_BITS);
        expect(own[0]!.aligned).toBe(true);
        own.forEach((s, j) => expect(s.offset).toBeCloseTo((j + 0.5) * (p.d / 100), 9));
      }
      // Yarım biti aşmayan her okuma doğrudur.
      for (const s of r.samples) if (Math.abs(s.offset) < 0.5) expect(s.got).toBe(s.want);
    }
    // Sınır: bitiş biti 9,5 bit sonra okunur.
    expect(ASYNC_LIMIT).toBeCloseTo(0.5 / 9.5, 12);
    expect(percentText(ASYNC_LIMIT)).toBe('5.26');
    expect(wrongOf(receive('asenkron', 'net', 3))).toEqual([]);
    expect(wrongOf(receive('asenkron', 'net', 6)).length).toBeGreaterThan(0);
  });

  it('tek hizalamalı senkron yolda kayma bütün blok boyunca büyür', () => {
    for (const p of PARAMS) {
      const r = receive('senkron', p.data, p.d);
      r.samples.forEach((s, j) => {
        expect(s.offset).toBeCloseTo((j + 0.5) * (p.d / 100), 9);
        expect(s.aligned).toBe(j === 0);
      });
    }
    // %1 yavaş saatte kayma 51. bitte yarım biti aşar; 32 bitlik blok etkilenmez.
    const first = (d: number) => Array.from({ length: 200 }, (_, j) => j).find((j) => (j + 0.5) * d > 0.5)! + 1;
    expect(first(0.01)).toBe(51);
    expect(first(0.03)).toBe(18);
    expect(wrongOf(receive('senkron', 'net', 1))).toEqual([]);
  });

  it('saat kurtarmalı alıcı her kenarda yeniden hizalanır; kayma yalnız kenarsız dizide birikir', () => {
    for (const p of PARAMS) {
      const cells = cellsOf('kurtarma', p.data);
      const edges = edgesOf(cells);
      const r = receive('kurtarma', p.data, p.d);
      let prev = -Infinity;
      for (const s of r.samples) {
        // Hizalanan okuma bir kenardan tam yarım alıcı biti sonradır.
        if (s.aligned) expect(edges.some((e) => Math.abs(s.t - (e.t + 0.5 * (1 + p.d / 100))) < 1e-9)).toBe(true);
        // Kendinden önceki kenar araya girmişse okuma hizalanmıştır.
        if (edges.some((e) => e.t > prev && e.t < s.t - 1e-9 && e.t > 0)) expect(s.aligned).toBe(true);
        prev = s.t;
      }
    }
    expect(longestRun('net')).toBe(6);
    expect(longestRun('nul')).toBe(25);
    // NET kenarlarla doludur, 3 sıfır bayt değildir.
    for (const d of DRIFTS) expect(wrongOf(receive('kurtarma', 'net', d))).toEqual([]);
    expect(wrongOf(receive('kurtarma', 'nul', 3)).length).toBeGreaterThan(0);
  });

  it('verim: asenkron hep %80, senkron blok büyüdükçe %100 e yaklaşır', () => {
    for (const n of BLOCKS) expect(efficiency(asyncBits(n), n)).toBeCloseTo(0.8, 12);
    expect(BLOCKS.map((n) => percentText(efficiency(syncBits(n), n)))).toEqual(['75', '99.9']);
    expect(syncBits(1000)).toBe(8008);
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
  });
});

describe('Senkron ve asenkron iletim dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/03-fiziksel/senkron-asenkron/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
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
      for (const p of SENKRON_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni kendi aşamasının sayılarını söyler', () => {
    const at = (id: string) => LESSON_STAGES.find((s) => s.id === id)!;
    const r = (id: string) => receive(at(id).show as Mode, at(id).p.data, at(id).p.d);
    const sk = r('senkron-kayma');
    const expected: Record<string, string[]> = {
      asenkron: [`${asyncBits(3)}`, `${3 * 8}`],
      'asenkron-kayma': [`${at('asenkron-kayma').p.d}`, numText(maxOffset(r('asenkron-kayma'))), percentText(ASYNC_LIMIT)],
      senkron: [`${syncBits(3)}`, FLAG.toString(2).padStart(8, '0')],
      'senkron-kayma': [numText(maxOffset(sk)), `${wrongOf(sk).length} `, `${wrongOf(sk)[0] ? r('senkron-kayma').samples.indexOf(wrongOf(sk)[0]!) + 1 : 0}.`, ...sk.bytes.filter((b, k) => b !== DATA.net[k]).map(byteName)],
      kurtarma: [numText(maxOffset(r('kurtarma')))],
      verim: BLOCKS.map((n) => percentText(efficiency(syncBits(n), n))),
    };
    expect(wrongOf(r('asenkron-kayma'))).toEqual([]);
    expect(wrongOf(r('kurtarma'))).toEqual([]);
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      const steps = stepsOf(text);
      for (const [id, values] of Object.entries(expected)) for (const v of values) expect(steps[id], `${id} ${v}`).toContain(v.replace('.', dec));
    }
  });

  it('çözümlü soru ve sorular benzetimin sonucunu söyler', () => {
    // 9600 bit/s, 10 bitlik çerçeve: 960 bayt; sınır %5,26; 1000 baytlık blok %99,9; %1 de 51. bit.
    expect(9600 / FRAME_BITS).toBe(960);
    for (const [text, dec] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      for (const s of ['960', percentText(ASYNC_LIMIT), percentText(efficiency(syncBits(1000), 1000)), '8008', '51']) expect(text).toContain(s.replace('.', dec));
      // Kaymanın yarım biti aştığı ilk bit: n eksi 0,5 çarpı %1, 0,5'ten büyük. Doğru seçenek bu bittir.
      const firstBit = Array.from({ length: 200 }, (_, j) => j + 1).find((n) => (n - 0.5) * 0.01 > 0.5)!;
      const front = parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as { sorular: { secenekler: string[]; dogru: number; aciklama: string }[] };
      const starts = (o: unknown) => new RegExp(`(^|\\D)${firstBit}\\D`).test(String(o));
      const q = front.sorular.find((x) => x.secenekler.some(starts));
      expect(q && starts(q.secenekler[q.dogru])).toBe(true);
    }
  });
});

describe('Senkron ve asenkron iletim deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = senkronLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['cols', 'datas'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.controls.datas)).toEqual([...DATAS].sort());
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
          const s = senkronLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@|\|/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(senkronLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: kayma, yanlış bit sayısı ve okunan baytlar', () => {
    const s = senkronLabTexts.tr;
    for (const p of PARAMS) {
      const texts = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin);
      MODES.forEach((m, i) => {
        const t = texts[i]!;
        const r = receive(m, p.data, p.d);
        const wrong = wrongOf(r).length;
        expect(t.includes('doğru okunur'), `${m} ${JSON.stringify(p)}`).toBe(wrong === 0);
        if (wrong > 1) expect(t).toContain(`${wrong} bit yanlış`);
        if (wrong === 1) expect(t).toContain('Bir bit yanlış');
        for (const b of r.bytes) expect(t).toContain(byteName(b));
        expect(t.includes('yavaş')).toBe(p.d > 0);
        if (m !== 'kurtarma') expect(t).toContain(numText(maxOffset(r)));
        else expect(t).toContain(`${longestRun(p.data)} bit`);
        expect(t.includes('hat kodlama')).toBe(m === 'kurtarma' && wrong > 0);
      });
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = senkronLabTexts[lang];
      const all = [hint, c.drift, c.same, c.slow, c.data, c.whenSame, c.whenSlow, c.now, c.table, c.flag, ...Object.values(c.cols), ...Object.values(c.datas), ...Object.values(scene)];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Senkron ve asenkron iletim sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const text = (name: string, x: number, y: number, s: string, font: number, anchor: 'start' | 'end' = 'start'): Box => {
    const w = textWidth(s, font);
    return { name, x: anchor === 'end' ? x - w : x, y: y - font * 0.8, w, h: font };
  };
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  const boxes = (v: SenkronLayout, lang: 'tr' | 'en'): Box[] => {
    const s = senkronLabTexts[lang].scene;
    const narrow = v.width < 500;
    const fs = v.font;
    const [d0, d1] = v.diagram;
    const rowH = narrow ? 12 : 16;
    const titles = [s.message.replace('{data}', 'NET'), s.message.replace('{data}', '0x00 0x00 0x00'), s.async, s.sync, s.recovery];
    const setups = [s.same, s.slow.replace('{d}', '6')];
    const legendW = [s.start, s.data, s.stop].reduce((x, l) => x + 14 + textWidth(l, fs - 3) + 12, 0);
    const reads = [s.read.replace('{got}', '0xCE 0xC5 0xD4'), s.wrong.replace('{n}', '11'), s.wrongOne];
    const over = longest([s.overhead.replace('{bits}', '30').replace('{data}', '24'), s.overhead.replace('{bits}', '32').replace('{data}', '24')]);
    return [
      text('başlık', v.labelX, narrow ? 20 : 24, longest(titles), fs),
      text('ayar', v.width - 12, narrow ? 20 : 24, longest(setups), fs - 1, 'end'),
      { name: 'renk anahtarı', x: v.labelX, y: v.legendY - 8, w: legendW, h: 10 },
      text('bayt adları', d0, v.sentY, 'N', fs - 1),
      { name: 'saat', x: d0 - 2, y: v.clockY - rowH / 2, w: d1 - d0 + 4, h: rowH },
      { name: 'hat', x: d0 - 2, y: v.line[0] - 2, w: d1 - d0 + 4, h: v.line[1] - v.line[0] + 4 },
      text('bit değerleri', d0, v.valuesY, '0', fs - 4),
      { name: 'alıcı', x: d0 - 2, y: v.receiverY - 11, w: d1 - d0 + 4, h: 16 },
      { name: 'okunan', x: d0 - 2, y: v.readY - fs, w: d1 - d0 + 4, h: fs + 6 },
      { name: 'kayma', x: d0 - 2, y: v.gauge[0] - 2, w: d1 - d0 + 4, h: v.gauge[1] - v.gauge[0] + 4 },
      text('ek yük', d0, v.footY, over, fs - 2),
      text('sonuç', d1, v.footY, longest(reads), fs - 2, 'end'),
      text('satır adı', v.labelX, v.clockY, longest([s.clock, s.line, s.receiver, s.skew]), fs - 2),
    ];
  };

  it('başlık, satırlar, gösterge ve yazılar birbirine değmez; hepsi sahneye sığar', () => {
    const problems: string[] = [];
    for (const v of [SENKRON_WIDE, SENKRON_NARROW])
      for (const lang of LANGS) {
        const all = boxes(v, lang);
        for (const b of all) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < all.length; i++)
          for (let j = i + 1; j < all.length; j++) if (overlap(all[i]!, all[j]!)) problems.push(`${lang} ${v.width} ${all[i]!.name} ile ${all[j]!.name}`);
        // Satır adları zaman ekseninin solunda kalır; pencerenin iki ucu çizime oturur.
        const s = senkronLabTexts[lang].scene;
        for (const l of [s.clock, s.line, s.receiver, s.skew]) if (v.labelX + textWidth(l, v.font - 2) > v.diagram[0] - 4) problems.push(`${lang} ${v.width} ${l} uzun`);
        if (xOf(v, WINDOW[0]) !== v.diagram[0] || Math.abs(xOf(v, WINDOW[1]) - v.diagram[1]) > 1e-9) problems.push(`${lang} ${v.width} pencere`);
        // Verim çubuklarının yüzde yazısı sağa sığar.
        const labelW = Math.max(textWidth(s.asyncBar, v.font - 1), textWidth(s.syncBar, v.font - 1)) + 10;
        if (v.labelX + labelW + 120 > v.width - 12 - (v.width < 500 ? 48 : 62)) problems.push(`${lang} ${v.width} verim çubuğu kısa`);
        if (textWidth(s.percent.replace('{e}', '99.9'), v.font - 1) + 8 > (v.width < 500 ? 48 : 62)) problems.push(`${lang} ${v.width} yüzde yazısı`);
      }
    expect(problems).toEqual([]);
    expect(SENKRON_NARROW.height).toBeLessThanOrEqual(290);
  });
});
