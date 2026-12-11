import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { mimariLabTexts } from '../src/i18n/mimari-deney.ts';
import { MIMARI_PARTS } from '../src/components/sahneler/MimariSahnesi.tsx';
import {
  ALL_PARAMS,
  ARCHS,
  bandOf,
  boxOf,
  COMPONENTS,
  CRASH_AT,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  MIMARI_NARROW,
  MIMARI_WIDE,
  outcome,
  PATH,
  textWidth,
  visible,
  type Box,
  type MimariLayout,
  type Params,
  type Stage,
} from '../src/lib/mimari.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'istek', p });

describe('Mimari benzetimi', () => {
  it('elle hesaplanan sayılar', () => {
    const o = (arch: Params['arch'], event: Params['event']) => outcome({ arch, event });
    expect(o('monolitik', 'oku')).toEqual({ result: 'okundu', crossings: 2, messages: 0 });
    expect(o('monolitik', 'gonder')).toEqual({ result: 'gonderildi', crossings: 2, messages: 0 });
    expect(o('monolitik', 'cokme')).toMatchObject({ result: 'panik', crossings: 1 });
    expect(o('mikro', 'oku')).toEqual({ result: 'okundu', crossings: 8, messages: 4 });
    expect(o('mikro', 'gonder')).toEqual({ result: 'gonderildi', crossings: 8, messages: 4 });
    expect(o('mikro', 'cokme')).toEqual({ result: 'kurtarildi', crossings: 10, messages: 5 });
  });

  it('yerleşim: monolitikte servisler çekirdekte, mikroçekirdekte kullanıcı alanında; uygulama ve öz yerinde kalır', () => {
    for (const c of ['dosya', 'ag', 'disk', 'kart'] as const) {
      expect(bandOf('monolitik', c)).toBe('cekirdek');
      expect(bandOf('mikro', c)).toBe('kullanici');
    }
    for (const a of ARCHS) expect([bandOf(a, 'uygulama'), bandOf(a, 'cekirdek')]).toEqual(['kullanici', 'cekirdek']);
  });

  it('yollar: uygulamadan başlar; mikroçekirdekte iki servis arasında hep çekirdek vardır, monolitikte çekirdeğin özü yolda yoktur', () => {
    for (const p of ALL_PARAMS) {
      const path = PATH[p.arch][p.event];
      expect(path[0]).toBe('uygulama');
      if (p.event !== 'cokme' || p.arch === 'mikro') expect(path.at(-1)).toBe('uygulama');
      if (p.arch === 'mikro') path.forEach((c, i) => expect(c === 'cekirdek').toBe(i % 2 === 1));
      else expect(path).not.toContain('cekirdek');
      if (p.event === 'cokme') expect(path[CRASH_AT[p.arch]]).toBe('disk');
      if (p.arch === 'mikro' && p.event === 'cokme') expect(path[CRASH_AT.mikro + 2]).toBe('disk');
    }
  });

  it('istek ilerler; sayaçlar azalmaz; panikte durur, mikroçekirdekte sürücü yeniden başlar', () => {
    for (const p of ALL_PARAMS) {
      const st = full(p);
      let last = { arrived: -1, crossings: -1, messages: -1 };
      for (let i = 0; i <= 400; i++) {
        const v = visible(st, i / 400);
        expect(v.arrived).toBeGreaterThanOrEqual(last.arrived);
        expect(v.crossings).toBeGreaterThanOrEqual(last.crossings);
        expect(v.messages).toBeGreaterThanOrEqual(last.messages);
        last = v;
        if (v.panic) expect(v.token).toBeNull();
        if (v.restarted) expect(v.crashed).toBe(true);
        // Sürücü, çöküşü çekirdek fark ettikten sonra, yeni sürücüye varınca yeniden başlamış görünür.
        if (p.event === 'cokme' && p.arch === 'mikro') expect(v.restarted).toBe(v.arrived >= CRASH_AT.mikro + 2);
        if (p.arch === 'monolitik') expect(v.restarted).toBe(false);
        if (p.event !== 'cokme') expect(v.crashed).toBe(false);
      }
      const end = visible(st, 1);
      const o = outcome(p);
      expect([end.crossings, end.messages, end.done, end.token]).toEqual([o.crossings, o.messages, true, null]);
      expect(end.panic).toBe(o.result === 'panik');
      expect(end.restarted).toBe(o.result === 'kurtarildi');
    }
    expect(visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1).token).toBeNull();
  });

  it('ders adımları ve zaman çizelgesi', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'monolitik', 'mikro', 'cokme-monolitik', 'cokme-mikro']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).result)).toEqual(['okundu', 'okundu', 'panik', 'kurtarildi']);
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ arch: 'mikro', event: 'gonder' }).stages]) {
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

describe('Mimari dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/08-isletim-sistemine-giris/cekirdek-mimarileri/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { soru: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of MIMARI_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const geç = (arch: Params['arch'], event: Params['event']) => String(outcome({ arch, event }).crossings);
    for (const [text, word] of [
      [tr, 'kip geçişi'],
      [en, 'mode switches'],
    ] as const) {
      const a = front(text).adimlar;
      expect(a.monolitik!.metin).toContain(`${geç('monolitik', 'oku')} ${word}`);
      expect(a.mikro!.metin).toContain(`${geç('mikro', 'oku')} ${word}`);
      expect(a.mikro!.metin).toContain(String(outcome({ arch: 'mikro', event: 'oku' }).messages));
      expect(a['cokme-mikro']!.metin).toContain(`${geç('mikro', 'cokme')} ${word}`);
      expect(front(text).cozumluSoru.soru).toContain(geç('mikro', 'oku'));
    }
  });

  it('sorularda doğru cevap: bütün sistem, kip geçişi, modül, yeniden başlatma', () => {
    for (const [text, answers] of [
      [tr, ['Bütün sistem', 'kip geçişi', 'modül', 'yeniden başlatır']],
      [en, ['whole system', 'mode switches', 'modules', 'restarts']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Mimari deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = mimariLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['names', 'core', 'coreRole', 'results', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['archs', 'events', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = mimariLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(mimariLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu ve sayılarını söyler', () => {
    const s = mimariLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const [, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      if (o.result !== 'panik') expect(r).toContain(`${o.crossings} kip geçişi`);
      if (o.messages > 0) expect(r).toContain(`${o.messages} mesaj`);
      expect(r.includes('bütün sistem durur')).toBe(o.result === 'panik');
      expect(r.includes('yeniden başlatır')).toBe(o.result === 'kurtarildi');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = mimariLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Mimari sahnesi', () => {
  it('parçalar kendi bantlarında, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [MIMARI_WIDE, MIMARI_NARROW] as MimariLayout[])
      for (const lang of LANGS) {
        const s = mimariLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        if (v.user[3] >= v.kernel[2] || v.kernel[3] > v.statsY - fs || v.statsY > v.footY - fs) problems.push(`${tag} bantlar`);
        for (const label of [s.user, s.kernel]) if (textWidth(label, fs - 2) > v.user[1] - v.user[0] - 2 * v.pad) problems.push(`${tag} ${label} sığmaz`);
        for (const arch of ARCHS) {
          const boxes = COMPONENTS.map((c) => [c, boxOf(v, arch, c)] as const);
          for (const [c, b] of boxes) {
            const band = bandOf(arch, c) === 'kullanici' ? v.user : v.kernel;
            if (!inside(b, band) || b[2] < band[2] + v.labelH - 1) problems.push(`${tag} ${arch} ${c} bandında değil`);
            const w = b[1] - b[0] - 6;
            const h = b[3] - b[2];
            const name = c === 'cekirdek' ? s.core[arch] : s.names[c];
            if (textWidth(name, fs - 1) > w) problems.push(`${tag} ${arch} ${name} sığmaz`);
            const subs = c === 'cekirdek' ? [s.coreRole[arch], ...(arch === 'monolitik' ? [s.panic] : [])] : c === 'disk' ? [s.crashed, s.restarted] : [];
            for (const t of subs) if (textWidth(t, fs - 2) > w) problems.push(`${tag} ${arch} ${t} sığmaz`);
            // İki satır kutunun yüksekliğine sığar.
            if (fs * 2 + 4 > h) problems.push(`${tag} ${arch} ${c} alçak`);
          }
          for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${arch} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        }
        // Alt satırda iki sayaç ve sonuç yan yana sığar.
        const x0 = v.width < 500 ? 8 : 14;
        const fill = (t: string, vars: Record<string, number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
        const left = x0 + textWidth(fill(s.crossings, { k: 10 }), fs - 1) + 12 + textWidth(fill(s.messages, { m: 5 }), fs - 1);
        const right = Math.max(...Object.values(s.results).map((r) => textWidth(r, fs - 1)));
        if (left + 12 + right > v.width - x0) problems.push(`${tag} sayaçlar ve sonuç sığmaz`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if (x0 + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(MIMARI_NARROW.height).toBeLessThanOrEqual(290);
  });
});
