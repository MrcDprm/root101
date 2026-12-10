import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { standartLabTexts } from '../src/i18n/standart-deney.ts';
import { chipLayout, controlY, STANDART_PARTS, tiles } from '../src/components/sahneler/StandartSahnesi.tsx';
import {
  ALL_PARAMS,
  bestFor,
  CONTROLS,
  effectOf,
  experiment,
  frameAt,
  INCIDENTS,
  LESSON_STAGES,
  lesson,
  markerAt,
  outcomeOf,
  PHASE_OF,
  PHASES,
  PLANNED,
  recordAt,
  recordOf,
  recordY,
  STANDART_NARROW,
  STANDART_WIDE,
  tagAt,
  tagOf,
  textWidth,
  THEME_COUNTS,
  THEME_OF,
  THEMES,
  titleY,
  type StandartLayout,
} from '../src/lib/standart.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const stage = (id: string) => LESSON_STAGES.find((s) => s.id === id)!;

describe('Standart benzetimi', () => {
  it('Ek A: dört temada 93 kontrol; kontrolün teması numarasından gelir', () => {
    expect(Object.values(THEME_COUNTS).reduce((a, b) => a + b, 0)).toBe(93);
    expect(THEME_COUNTS).toEqual({ kurumsal: 37, insan: 8, fiziksel: 14, teknolojik: 34 });
    for (const c of CONTROLS) expect(THEME_OF[c]).toBe(THEMES[Number(c.split('.')[0]) - 5]);
  });

  it('her olayın zararını tek bir kontrol önler; etkiler elle yazılan tabloyla aynı', () => {
    expect(CONTROLS).toEqual(['5.15', '6.3', '7.2', '8.5', '8.13', '8.24']);
    const table = Object.fromEntries(INCIDENTS.map((i) => [i, CONTROLS.map((c) => effectOf(i, c))]));
    // Oltalamada eğitim yalnız azaltır, zararı ikinci adım önler; kimlik doğrulama konusuyla aynı.
    expect(table).toEqual({
      laptop: ['etkisiz', 'etkisiz', 'etkisiz', 'etkisiz', 'etkisiz', 'onler'],
      oltalama: ['azaltir', 'azaltir', 'etkisiz', 'onler', 'etkisiz', 'etkisiz'],
      fidye: ['etkisiz', 'azaltir', 'etkisiz', 'etkisiz', 'onler', 'etkisiz'],
      kapi: ['etkisiz', 'azaltir', 'onler', 'etkisiz', 'etkisiz', 'etkisiz'],
    });
    for (const i of INCIDENTS) expect(CONTROLS.filter((c) => effectOf(i, c) === 'onler')).toEqual([bestFor(i)]);
    expect(INCIDENTS.map(bestFor)).toEqual(['8.24', '8.5', '8.13', '7.2']);
    expect(outcomeOf('fidye', '8.13')).toBe('onlendi');
    expect(outcomeOf('fidye', '6.3')).toBe('azaldi');
    expect(outcomeOf('fidye', '7.2')).toBe('surdu');
  });

  it('derste kontrol etiketleri: planlanan beşi seçilir, 8.24 seçilmez, eksik çıkar, sonra eklenir', () => {
    expect(PLANNED).toEqual(['5.15', '6.3', '7.2', '8.5', '8.13']);
    const row = (id: string) => CONTROLS.map((c) => tagOf(stage(id), c));
    expect(row('kurulum')).toEqual([null, null, null, null, null, null]);
    for (const id of ['planla', 'uygula', 'olay']) expect(row(id)).toEqual(['secildi', 'secildi', 'secildi', 'secildi', 'secildi', 'secilmedi']);
    expect(row('kontrol')[5]).toBe('eksik');
    expect(row('onlem')[5]).toBe('eklendi');
    expect(row('belge')[5]).toBe('eklendi');
  });

  it('deneyde etiketler: olayda yok, önlemde yalnızca eklenen, sonuçta her kontrolün etkisi', () => {
    for (const p of ALL_PARAMS) {
      const [olay, onlem, sonuc] = experiment(p).stages;
      for (const c of CONTROLS) {
        expect(tagOf(olay!, c)).toBeNull();
        expect(tagOf(onlem!, c)).toBe(c === p.control ? 'eklendi' : null);
        expect(tagOf(sonuc!, c)).toBe(effectOf(p.incident, c));
      }
    }
  });

  it('olay kaydı adım adım dolar', () => {
    const keys = (id: string) => recordOf(stage(id)).map((r) => r.key);
    expect(keys('uygula')).toEqual([]);
    expect(keys('olay')).toEqual(['olay']);
    expect(keys('kontrol')).toEqual(['olay', 'eksik']);
    expect(keys('onlem')).toEqual(['olay', 'eksik', 'onlem']);
    expect(keys('belge')).toEqual(['olay', 'eksik', 'onlem', 'belge']);
    for (const p of ALL_PARAMS) {
      const rows = experiment(p).stages.map((s) => recordOf(s));
      expect(rows.map((r) => r.length)).toEqual([1, 2, 3]);
      expect(rows[2]![2]).toEqual({ key: 'sonuc', outcome: outcomeOf(p.incident, p.control) });
    }
  });

  it('işaret döngüde hep ileri gider ve yeni adımda durur', () => {
    expect(LESSON_STAGES.map((s) => PHASE_OF[s.show])).toEqual([null, 'planla', 'uygula', 'uygula', 'kontrol', 'onlem', null]);
    for (const stages of [LESSON_STAGES, experiment({ incident: 'fidye', control: '6.3' }).stages])
      for (let step = 1; step < stages.length; step++) {
        const to = PHASE_OF[stages[step]!.show];
        const end = markerAt(frameAt(stages, step));
        if (to === null) {
          expect(end).toBeNull();
          continue;
        }
        expect(end).toBe(PHASES.indexOf(to));
        // İleri gidiş: önceki adımdan yeniye toplam yol hiç azalmaz.
        let travelled = 0;
        let last = markerAt(frameAt(stages, step - 1 + 1e-6))!;
        for (let i = 1; i <= 20; i++) {
          const m = markerAt(frameAt(stages, step - 1 + i / 20))!;
          travelled += (m - last + 4) % 4;
          last = m;
        }
        expect(travelled).toBeLessThan(4);
      }
    // Önlem al'dan Kontrol et'e geçiş Planla ve Uygula'dan geçer.
    const lab = experiment({ incident: 'fidye', control: '6.3' }).stages;
    // Yolun yarısında, q = MOVE_END / 2: 3'ten 6'ya giden işaret 4,5'te, yani Planla ile Uygula arasındadır.
    expect(markerAt(frameAt(lab, 1 + 0.12 + 0.15 * (0.95 - 0.12)))!).toBeCloseTo(0.5, 5);
  });

  it('zaman çizelgesi: etiketler ve kayıt satırları adım bitmeden gelir', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(tagAt(CONTROLS.length - 1)).toBeLessThan(1);
    expect(recordAt(3)).toBeLessThan(1);
    for (let k = 1; k < CONTROLS.length; k++) expect(tagAt(k)).toBeGreaterThan(tagAt(k - 1));
  });
});

describe('Standart dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/guvenlik/14-guvenlik-temelleri/guvenlik-standartlari/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; cozumluSoru: { soru: string; adimlar: string[]; cevap: string }; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of STANDART_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('çözümlü sorunun sayıları Ek A toplamından gelir: 93, 15, 79 ve 14', () => {
    // Uygulanan kontrol sayısı sorudan okunur; geri kalan sayılar Ek A'nın tema sayılarından hesaplanır.
    const total = Object.values(THEME_COUNTS).reduce((a, b) => a + b, 0);
    for (const text of [tr, en]) {
      const s = front(text).cozumluSoru;
      const applied = Number(/(\d+)/.exec(s.soru.replace(String(total), ''))?.[1]);
      expect(applied).toBe(78);
      expect(s.adimlar[0]).toContain(`${total}`);
      expect(s.adimlar[1]).toContain(`${total - applied}`);
      expect(s.adimlar[3]).toContain(`${applied + 1}`);
      expect(s.adimlar[3]).toContain(`${total - applied - 1}`);
      expect(s.cevap).toContain(`${total - applied}`);
    }
  });

  it('adım metinleri benzetimle aynı şeyi söyler', () => {
    const a = front(tr).adimlar;
    expect(a.planla!.metin).toContain('8.24 Kriptografi seçilmez');
    expect(a.kontrol!.metin).toContain('8.24 Kriptografi eksiktir');
    expect(a.onlem!.metin).toContain('8.24');
    expect(a.belge!.metin).toContain('3 yıl');
    expect(front(en).adimlar.planla!.metin).toContain('8.24 Cryptography is not chosen');
  });

  it('sorularda doğru cevap benzetimle uyuşuyor', () => {
    const order = ['Planla', 'Uygula', 'Kontrol et', 'Önlem al'];
    for (const [text, answers] of [
      [tr, [order[PHASES.indexOf('kontrol')]!, bestFor('fidye'), '3 yıl', 'rehber']],
      [en, ['Check', bestFor('fidye'), '3 years', 'guidance']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Standart deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = standartLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['phases', 'themes', 'controls', 'tags', 'keys', 'incidents', 'outcomes', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(b.controls.rows.map((r) => r.name)).toEqual(a.controls.rows.map((r) => r.name));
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
          const s = standartLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(standartLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin olayı, eklenen kontrolü, sonucu ve asıl kontrolü söyler', () => {
    const s = standartLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [olay, onlem, sonuc] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and));
      expect(olay!.baslik).toBe(s.scene.incidents[p.incident]);
      expect(onlem!.metin).toContain(`${s.names[`c-${p.control}`]} kontrolünü ekler; bu kontrol ${s.names[`t-${THEME_OF[p.control]}`]} temasından`);
      const o = outcomeOf(p.incident, p.control);
      expect(sonuc!.baslik).toBe(s.steps[`s-${o}`]);
      expect(sonuc!.metin).toContain(s.names[`c-${p.control}`]);
      expect(sonuc!.metin.includes(`zararını asıl önleyen kontrol ${s.names[`c-${bestFor(p.incident)}`]}`)).toBe(o !== 'onlendi');
    }
  });

  it('kart cümlesi ve sahne yazıları yazım kurallarına uyuyor; etki fiili etkiyle aynı', () => {
    expect(standartLabTexts.tr.controls.effects).toEqual({ onler: 'önler', azaltir: 'azaltır', etkisiz: 'etkilemez' });
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = standartLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
      expect(scene.tags.onler.toLowerCase()).toContain(c.effects.onler.slice(0, 4).toLowerCase());
    }
  });
});

describe('Standart sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const longest = (xs: readonly string[], font: number) => Math.max(...xs.map((x) => textWidth(x, font)));

  it('kutular birbirine değmez; her yazı kutusuna sığar ve satırlar kutunun içinde kalır', () => {
    const problems: string[] = [];
    for (const v of [STANDART_WIDE, STANDART_NARROW] as StandartLayout[])
      for (const lang of LANGS) {
        const s = standartLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const narrow = v.width < 500;
        const asBox = (name: string, b: readonly [number, number, number, number]): Box => ({ name, x: b[0], y: b[2], w: b[1] - b[0], h: b[3] - b[2] });
        const boxes: Box[] = [
          asBox('döngü', v.cycle),
          asBox('kontroller', v.controls),
          asBox('kayıt', v.record),
          { name: 'alt satır', x: v.cycle[0], y: v.footY - fs, w: longest(Object.values(s.foot), fs - 1), h: fs },
        ];
        for (const b of boxes) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${tag} ${b.name} dışarıda`);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]!, boxes[j]!)) problems.push(`${tag} ${boxes[i]!.name} ile ${boxes[j]!.name}`);

        // Döngü: başlık kutuya, adım adı kendi kutusuna sığar; kutular döngü kutusunun içindedir ve ortadaki daire
        // adım adlarına değmez.
        if (textWidth(s.cycle, fs) > v.cycle[1] - v.cycle[0] - 2 * v.pad) problems.push(`${tag} döngü başlığı`);
        const T = tiles(v);
        for (const t of T) if (t.y + t.h > v.cycle[3] - v.pad + 0.01 || t.x + t.w > v.cycle[1] - v.pad + 0.01) problems.push(`${tag} döngü kutusu taşar`);
        if (longest(Object.values(s.phases), fs - 1) + 6 > T[0]!.w) problems.push(`${tag} adım adı`);
        const hub = narrow ? 17 : 26;
        const labelGap = (narrow ? 15 : 22) + 3;
        if (T[0]!.h - labelGap < hub) problems.push(`${tag} orta daire adım adına değer`);
        if (textWidth(s.center, fs - 2) > 2 * hub - 6) problems.push(`${tag} orta yazı`);

        // Kontroller: etiketler panelde, satırlar panelde; kod, ad ve etiket bir satırda çakışmaz.
        const chips = chipLayout(s.themes, v);
        for (const c of chips) if (c.x + c.w > v.controls[1] - v.pad) problems.push(`${tag} ${c.theme} etiketi taşar`);
        const bottom = Math.max(...chips.map((c) => c.y + c.h));
        if (controlY(v, bottom, 0) - fs < bottom + 2) problems.push(`${tag} ilk satır etiketlere değer`);
        if (controlY(v, bottom, CONTROLS.length - 1) + 4 > v.controls[3]) problems.push(`${tag} son kontrol satırı taşar`);
        const codeW = narrow ? 30 : 40;
        const nameEnd = v.controls[0] + v.pad + 10 + codeW + longest(Object.values(s.controls).map((x) => `+ ${x}`), fs - 1);
        if (nameEnd + 8 + longest(Object.values(s.tags), fs - 1) > v.controls[1] - v.pad) problems.push(`${tag} kontrol satırı`);
        if (textWidth('8.13', fs - 1) + 4 > codeW) problems.push(`${tag} kod sütunu`);
        if (textWidth(s.controlsTitle, fs) > v.controls[1] - v.controls[0] - 2 * v.pad) problems.push(`${tag} kontrol başlığı`);

        // Kayıt: dört satır kutuda; anahtar sütununa sığar, değer kutuya sığar.
        if (recordY(v, 3) + 4 > v.record[3]) problems.push(`${tag} kayıt taşar`);
        if (titleY(v, v.record) < v.record[2]) problems.push(`${tag} kayıt başlığı`);
        if (longest(Object.values(s.keys), fs - 1) + 4 > v.keyCol) problems.push(`${tag} kayıt anahtarı`);
        const values = [...Object.values(s.incidents), ...Object.values(s.outcomes), s.cert, ...Object.entries(s.controls).map(([c, n]) => `${c} ${n}`)];
        if (v.keyCol + longest(values, fs - 1) > v.record[1] - v.record[0] - 2 * v.pad) problems.push(`${tag} kayıt değeri`);
      }
    expect(problems).toEqual([]);
    expect(STANDART_NARROW.height).toBeLessThanOrEqual(290);
  });
});
