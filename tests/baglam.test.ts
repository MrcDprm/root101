import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { baglamLabTexts } from '../src/i18n/baglam-deney.ts';
import { BAGLAM_PARTS, idLine } from '../src/components/sahneler/BaglamSahnesi.tsx';
import {
  afterState,
  ALL_PARAMS,
  BAGLAM_NARROW,
  BAGLAM_WIDE,
  barRect,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  REG_ROW,
  REGS,
  rowY,
  SEGMENTS,
  spaceChanges,
  tasks,
  textWidth,
  visible,
  type BaglamLayout,
  type Box,
  type Stage,
} from '../src/lib/baglam.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Stage['p']): Stage => ({ id: 'x', show: 'gecis', p, from: 0, to: 5 });

describe('Bağlam değiştirme benzetimi', () => {
  it('görevler: başka süreçte CR3 değişir, aynı süreçte değişmez; ilk görev nedenine göre hazır ya da bekliyor olur', () => {
    expect(spaceChanges('surec')).toBe(true);
    expect(spaceChanges('parcacik')).toBe(false);
    const [t1, t2] = tasks('parcacik');
    expect(t1.pid).toBe(t2.pid);
    expect(t1.tid).not.toBe(t2.tid);
    const [p1, p2] = tasks('surec');
    expect(p1.pid).not.toBe(p2.pid);
    for (const t of ['surec', 'parcacik'] as const) {
      const [a, b] = tasks(t);
      // Her yazmaç ikinci görevde farklıdır; yalnız aynı süreçte CR3 ortaktır.
      for (const r of REGS) expect(a.regs[r] === b.regs[r], `${t} ${r}`).toBe(r === 'CR3' && t === 'parcacik');
    }
    expect([afterState('sure'), afterState('gc')]).toEqual(['hazir', 'bekliyor']);
    expect(ALL_PARAMS).toHaveLength(4);
  });

  it('geçişin sırası: tetik, çekirdek kipi, kaydetme, seçim, yükleme, devam; yazmaçlar birer birer geçer', () => {
    for (const p of ALL_PARAMS) {
      const st = full(p);
      const [a, b] = tasks(p.target);
      let order = 0;
      let lastSaved = 0;
      let lastLoaded = 0;
      for (let i = 0; i <= 500; i++) {
        const v = visible(st, i / 500);
        const n = [v.mode === 'cekirdek' || v.pos > 4.65, v.saved > 0, v.saved === REGS.length, v.chosen, v.loaded > 0, v.loaded === REGS.length, v.running === b.name].filter(Boolean).length;
        expect(n, `${JSON.stringify(p)} ${v.pos}`).toBeGreaterThanOrEqual(order);
        order = n;
        expect(v.saved).toBeGreaterThanOrEqual(lastSaved);
        expect(v.loaded).toBeGreaterThanOrEqual(lastLoaded);
        lastSaved = v.saved;
        lastLoaded = v.loaded;
        // Yükleme kaydetme bitmeden başlamaz; seçim de kaydetmeden sonradır.
        if (v.loaded > 0) expect(v.saved).toBe(REGS.length);
        if (v.chosen) expect(v.saved).toBe(REGS.length);
        // Geçiş sırasında kullanıcı kodu çalışmaz.
        if (v.mode === 'cekirdek') expect(v.running).toBeNull();
        // Çekirdek çubuğu yalnız çekirdek kipindeyken dolar; ilk görev çalışırken boştur.
        if (v.running === a.name) expect(v.kernelBar).toBe(0);
        if (v.mode === 'cekirdek') expect(v.kernelBar).toBeGreaterThan(0);
        // Yazmaçlarda yüklenenler ikinci görevden, kalanlar birinciden gelir.
        REGS.forEach((r, k) => expect(v.regs[r]).toBe(k < v.loaded ? b.regs[r] : a.regs[r]));
        if (v.copying !== null && v.copying >= 0) expect(v.copying).toBeLessThan(REGS.length);
      }
      const end = visible(st, 1);
      expect(end).toMatchObject({ mode: 'kullanici', running: b.name, first: afterState(p.cause), second: 'calisiyor', secondBar: 1, kernelBar: 1, space: true });
      const start = visible(st, 0);
      expect(start).toMatchObject({ mode: 'kullanici', running: a.name, saved: 0, loaded: 0, first: 'calisiyor', second: 'hazir' });
    }
  });

  it('ders adımları geçişi beş parçada sırayla oynatır', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'tetik', 'kaydet', 'sec', 'yukle', 'devam', 'parcacik']);
    const at = (id: string, q: number) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum', 1)).toMatchObject({ saved: 0, mode: 'kullanici', running: 'P1' });
    expect(at('tetik', 1)).toMatchObject({ mode: 'cekirdek', saved: 0, running: null });
    expect(at('kaydet', 1)).toMatchObject({ saved: 4, first: 'hazir', chosen: false });
    expect(at('sec', 1)).toMatchObject({ chosen: true, loaded: 0 });
    expect(at('yukle', 1)).toMatchObject({ loaded: 4, space: true, regs: tasks('surec')[1].regs });
    expect(at('devam', 1)).toMatchObject({ running: 'P2', mode: 'kullanici' });
    expect(at('parcacik', 1)).toMatchObject({ running: 'T2', first: 'bekliyor' });
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ cause: 'gc', target: 'surec' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          // Sahnenin kendi zamanı adım içinde geri gitmez.
          const at = visible(fr.stage, fr.q).pos;
          expect(at).toBeGreaterThanOrEqual(last - 1e-9);
          last = at;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('Bağlam değiştirme dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/09-surecler/baglam-degistirme/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { adimlar: string[]; cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of BAGLAM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimle uyumlu; çözümlü sorunun yüzdeleri hesapla tutar', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      for (const r of REGS) expect(a.kaydet!.metin).toContain(r);
      expect(a.yukle!.metin).toContain('CR3');
      expect(a.parcacik!.metin).toContain('CR3');
    }
    // Döngü dilim artı geçiştir; geçişin payı geçiş bölü döngüdür.
    const share = (sliceUs: number) => (5 / (sliceUs + 5)) * 100;
    const trNum = (x: number, d: number) => x.toFixed(d).replace('.', ',');
    const c = front(tr).cozumluSoru;
    expect(c.cevap).toContain(`yüzde ${trNum(share(4000), 2)}`);
    expect(c.cevap).toContain(`yüzde ${trNum(share(100), 1)}`);
    expect(c.adimlar.join(' ')).toContain('4005');
    expect(c.adimlar.join(' ')).toContain('105');
    const e = front(en).cozumluSoru;
    expect(e.cevap).toContain(`${share(4000).toFixed(2)} percent`);
    expect(e.cevap).toContain(`${share(100).toFixed(1)} percent`);
  });

  it('sorularda doğru cevap: diskteki dosya, kesme ya da G/Ç, ortak adres alanı, geçişlerin payı', () => {
    for (const [text, answers] of [
      [tr, ['diskteki dosyasının', 'Zamanlayıcı kesmesi ya da', 'aynı adres alanını', 'büyük kısmı geçişlere']],
      [en, ['program file on disk', 'timer interrupt or', 'share one address space', 'large part of CPU time']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Bağlam değiştirme deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = baglamLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['states', 'modes', 'triggers', 'after', 'space', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['causes', 'targets', 'changes'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = baglamLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(baglamLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin geçilen göreve ve nedene göre doğru şeyi söyler', () => {
    const s = baglamLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [a, b] = tasks(p.target);
      const [, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(r).toContain(`${a.name} için PCB`);
      expect(r).toContain(`${b.name} görevini seçer`);
      expect(r).toContain(p.cause === 'sure' ? 'Zamanlayıcı kesmesi' : 'read sistem çağrısı');
      expect(r).toContain(p.cause === 'sure' ? 'hazır kuyruğuna döner' : 'beklemeye geçer');
      expect(r).toContain(spaceChanges(p.target) ? 'CR3 değişir' : 'CR3 değişmez');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = baglamLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Bağlam değiştirme sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [BAGLAM_WIDE, BAGLAM_NARROW] as BaglamLayout[])
      for (const lang of LANGS) {
        const s = baglamLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['pcb1', v.pcb1],
          ['cpu', v.cpu],
          ['pcb2', v.pcb2],
          ['bar', v.bar],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        // Kopyalama oku görünsün diye kutular arasında boşluk kalır.
        if (v.cpu[0] - v.pcb1[1] < 12 || v.pcb2[0] - v.cpu[1] < 12) problems.push(`${tag} ok görünmez`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        for (const target of ['surec', 'parcacik'] as const)
          for (const [k, t] of tasks(target).entries()) {
            const b = k === 0 ? v.pcb1 : v.pcb2;
            fits(b, [fill(s.pcb, { n: t.name })], fs, 'pcb');
            fits(b, [idLine(s, t, target === 'parcacik'), ...Object.values(s.states).map((x) => fill(s.state, { s: x }))], fs - 1, 'pcb');
            for (const r of REGS) if ((fs - 1) * 0.6 * 4 + textWidth(t.regs[r], fs - 1) > inner(b)) problems.push(`${tag} ${r} sığmaz`);
            fits(v.cpu, [fill(s.running, { n: t.name })], fs - 1, 'işlemci');
            for (const r of REGS) if ((fs - 1) * 0.6 * 4 + textWidth(t.regs[r], fs - 1) > inner(v.cpu)) problems.push(`${tag} işlemci ${r} sığmaz`);
          }
        fits(v.cpu, [s.cpu], fs, 'işlemci');
        fits(v.cpu, [...Object.values(s.modes), s.kernel, ...Object.values(s.triggers)], fs - 1, 'işlemci');
        // Satırlar kutularında kalır: yazmaçlar 3. satırdan 6. satıra kadar.
        for (const b of [v.pcb1, v.cpu, v.pcb2]) if (rowY(v, b, REG_ROW + REGS.length - 1) + 6 > b[3]) problems.push(`${tag} yazmaçlar taşar`);
        // Zaman çubuğu: bölüm adları bölümlerine, notlar kutuya sığar.
        const R = barRect(v);
        if (R[3] + 4 > rowY(v, v.bar, 2) + 4 - fs) problems.push(`${tag} çubuk notlara biner`);
        if (rowY(v, v.bar, 3) + 4 + 4 > v.bar[3]) problems.push(`${tag} notlar taşar`);
        const W = R[1] - R[0];
        if (textWidth(s.kernelSeg, fs - 1) + 6 > W * SEGMENTS[1]) problems.push(`${tag} çekirdek yazısı sığmaz`);
        for (const target of ['surec', 'parcacik'] as const) {
          const [a, b] = tasks(target);
          fits(v.bar, [...Object.values(s.after).map((x) => fill(x, { a: a.name })), ...Object.values(s.space).map((x) => fill(x, { b: b.name }))], fs - 1, 'çubuk');
        }
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(BAGLAM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
