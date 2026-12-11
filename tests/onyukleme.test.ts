import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { onyuklemeLabTexts } from '../src/i18n/onyukleme-deney.ts';
import { ONYUKLEME_PARTS } from '../src/components/sahneler/OnyuklemeSahnesi.tsx';
import {
  ALL_PARAMS,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  ONYUKLEME_NARROW,
  ONYUKLEME_WIDE,
  outcome,
  rowY,
  STAGES,
  stageBox,
  textWidth,
  visible,
  type Box,
  type OnyuklemeLayout,
  type Params,
  type Stage,
} from '../src/lib/onyukleme.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'acilis', p, from: 0, to: 6 });

describe('Önyükleme benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    const o = (secure: Params['secure'], loader: Params['loader']) => outcome({ secure, loader });
    expect(o('acik', 'imzali')).toEqual({ result: 'acildi', stopAt: null, loaderCheck: 'gecerli', kernelCheck: 'gecerli' });
    expect(o('kapali', 'imzali')).toEqual({ result: 'acildi', stopAt: null, loaderCheck: 'denetlenmedi', kernelCheck: 'denetlenmedi' });
    expect(o('acik', 'degistirilmis')).toEqual({ result: 'ihlal', stopAt: 1, loaderCheck: 'gecersiz', kernelCheck: null });
    expect(o('kapali', 'degistirilmis')).toMatchObject({ result: 'ele-gecirildi', stopAt: null, loaderCheck: 'denetlenmedi' });
    expect(o('acik', 'yok')).toMatchObject({ result: 'aygit-yok', stopAt: 1 });
    expect(o('kapali', 'yok')).toEqual(o('acik', 'yok'));
    expect(STAGES[2]).toBe('onyukleyici');
  });

  it('kural: Güvenli Önyükleme açıkken imzası tutmayan hiçbir kod çalışmaz; kapalıyken hiçbir şey denetlenmez', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      if (p.secure === 'acik') {
        expect(o.loaderCheck).not.toBe('denetlenmedi');
        if (o.loaderCheck === 'gecersiz') {
          // İmzası tutmayan önyükleyici hiçbir anda çalışmaz: UEFI aşamasında durulur ve önyükleyici kutusu reddedilir.
          expect(o.stopAt).toBe(STAGES.indexOf('uefi'));
          for (let i = 0; i <= 600; i++) {
            const v = visible(full(p), i / 600);
            expect(['bekliyor', 'atlandi']).toContain(v.states[STAGES.indexOf('onyukleyici')]);
            expect(v.tampered).toBe(false);
            if (v.loaderCheck) expect(v.rejected).toBe(true);
          }
        }
        expect(o.result).not.toBe('ele-gecirildi');
      } else {
        expect(['denetlenmedi', 'yok']).toContain(o.loaderCheck);
        expect(o.result).not.toBe('ihlal');
      }
      // Durulan aşamadan sonrasına gelinmez; durulmazsa giriş ekranına varılır.
      const end = visible(full(p), 1);
      if (o.stopAt === null) expect(end.done).toBe(true);
      else {
        expect(end.states[o.stopAt]).toBe('durdu');
        end.states.slice(o.stopAt + 1).forEach((s) => expect(s).toBe('atlandi'));
        end.states.slice(0, o.stopAt).forEach((s) => expect(s).toBe('bitti'));
      }
    }
  });

  it('aşamalar sırayla: en çok bir aşama çalışır, biten geri dönmez, ekran satırları biten aşamalar kadardır', () => {
    for (const p of ALL_PARAMS) {
      const st = full(p);
      let prevDone = 0;
      for (let i = 0; i <= 600; i++) {
        const v = visible(st, i / 600);
        expect(v.states.filter((s) => s === 'calisiyor').length).toBeLessThanOrEqual(1);
        const done = v.states.filter((s) => s === 'bitti').length;
        expect(done).toBeGreaterThanOrEqual(prevDone);
        prevDone = done;
        expect(v.lines).toBe(done);
        // Bitenler hep baştaki aşamalardır.
        v.states.forEach((s, k) => {
          if (s === 'bitti') expect(v.states.slice(0, k).every((x) => x === 'bitti')).toBe(true);
        });
        if (v.kernelCheck) expect(v.loaderCheck).not.toBeNull();
      }
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]!, from: 0, to: 0 }, 1);
    expect(bos.states.every((s) => s === 'bekliyor')).toBe(true);
    expect([bos.loaderCheck, bos.lines]).toEqual([null, 0]);
  });

  it('ders adımları: altı aşama birer birer, sonra imza hatası ve Güvenli Önyükleme kapalı', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', ...STAGES, 'imza', 'kapali']);
    LESSON_STAGES.slice(1, 7).forEach((s, k) => {
      expect([s.from, s.to]).toEqual([k, k + 1]);
      const end = visible(s, 1);
      expect(end.lines).toBe(k + 1);
      expect(end.states[k]).toBe('bitti');
      if (k + 1 < STAGES.length) expect(end.states[k + 1]).toBe('bekliyor');
    });
    const at = (id: string) => outcome(LESSON_STAGES.find((s) => s.id === id)!.p).result;
    expect([at('imza'), at('kapali')]).toEqual(['ihlal', 'ele-gecirildi']);
    expect(visible(LESSON_STAGES.at(-1)!, 1).tampered).toBe(true);
    expect(visible(LESSON_STAGES.at(-2)!, 1).tampered).toBe(false);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ secure: 'kapali', loader: 'yok' }).stages]) {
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

describe('Önyükleme dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/08-isletim-sistemine-giris/onyukleme/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of ONYUKLEME_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimin sonucunu söyler', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    expect(t.imza!.metin).toContain('açılış durur');
    expect(e.imza!.metin).toContain('boot stops');
    expect(t.kapali!.metin).toContain('çekirdekten önce çalışmıştır');
    expect(e.kapali!.metin).toContain('ran before the kernel');
    expect(t.init!.metin).toContain('PID 1');
    expect(t.uefi!.metin).toContain('imza geçerlidir');
  });

  it('sorularda doğru cevap: UEFI, systemd, çalıştırılmaz, initramfs', () => {
    for (const [text, answers] of [
      [tr, ['UEFI', 'systemd', 'çalıştırılmaz', 'kök dosya sistemini']],
      [en, ['UEFI', 'systemd', 'not run', 'root file system']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Önyükleme deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = onyuklemeLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['stages', 'states', 'checks', 'lines', 'errors', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['secures', 'loaders', 'results'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = onyuklemeLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(onyuklemeLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = onyuklemeLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const [h, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(h).toContain(p.secure === 'acik' ? 'açık' : 'kapalı');
      expect(r.includes('giriş ekranı gelir') || r.includes('sistem açılır')).toBe(o.stopAt === null);
      expect(r.includes('durur')).toBe(o.stopAt !== null);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = onyuklemeLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Önyükleme sahnesi', () => {
  it('aşamalar ve kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [ONYUKLEME_WIDE, ONYUKLEME_NARROW] as OnyuklemeLayout[])
      for (const lang of LANGS) {
        const s = onyuklemeLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [...STAGES.map((id, k) => [id, stageBox(v, k)] as [string, Box]), ['secure', v.secure], ['screen', v.screen]];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        // Oklar için aşamalar arasında boşluk kalır.
        if (v.gap < 12 || v.rows[1][0] - v.rows[0][1] < 16) problems.push(`${tag} oklara yer yok`);
        for (const [k, id] of STAGES.entries()) {
          const b = stageBox(v, k);
          const w = b[1] - b[0] - 6;
          if (textWidth(s.stages[id].name, fs - 1) > w || textWidth(s.stages[id].sub, fs - 2) > w) problems.push(`${tag} ${id} sığmaz`);
          if (fs * 2 + 6 > b[3] - b[2]) problems.push(`${tag} ${id} alçak`);
        }
        if (textWidth(s.tampered, fs - 2) > stageBox(v, 2)[1] - stageBox(v, 2)[0] - 6) problems.push(`${tag} ${s.tampered} sığmaz`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const shield = v.width < 500 ? 12 : 16;
        if (textWidth(s.secure, fs) + shield + 6 > inner(v.secure)) problems.push(`${tag} ${s.secure} kalkana değer`);
        const rows = [...Object.values(s.states), ...Object.values(s.checks).flatMap((c) => [s.loaderRow.replace('{c}', c), s.kernelRow.replace('{c}', c)])];
        for (const t of rows) if (textWidth(t, fs - 1) > inner(v.secure)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.secure, 3) + 4 > v.secure[3]) problems.push(`${tag} imza satırı kutunun dışında`);
        // Ekran: başlık ve altı satır sığar; satırlar ekran genişliğine sığar.
        for (const t of [...Object.values(s.lines), ...Object.values(s.errors)]) if (textWidth(t, fs - 2) > inner(v.screen)) problems.push(`${tag} ekran: ${t} sığmaz`);
        if (v.screen[2] + v.pad + fs + STAGES.length * v.screenLineH + 4 > v.screen[3]) problems.push(`${tag} ekran satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(ONYUKLEME_NARROW.height).toBeLessThanOrEqual(290);
  });
});
