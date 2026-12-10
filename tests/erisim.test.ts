import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { erisimLabTexts } from '../src/i18n/erisim-deney.ts';
import { ERISIM_PARTS, ruleLines } from '../src/components/sahneler/ErisimSahnesi.tsx';
import {
  ALL_PARAMS,
  attrsOf,
  decide,
  decisionAt,
  DEFAULTS,
  ERISIM_NARROW,
  ERISIM_WIDE,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  LEVELS,
  MODELS,
  rank,
  textWidth,
  userLines,
  userRow,
  USERS,
  type ErisimLayout,
  type Params,
  type User,
} from '../src/lib/erisim.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const P = (over: Partial<Params>): Params => ({ ...DEFAULTS, ...over });
// Üç kişinin kararları okuma ve yazma çiftleri olarak, Ali, Ece, Can sırasıyla.
const grid = (p: Params) => USERS.map((u) => [decide(p, u).read, decide(p, u).write]);

describe('Erişim benzetimi', () => {
  it('elle hesaplanan kararlar, dört model', () => {
    expect(grid(P({}))).toEqual([
      [true, true],
      [true, false],
      [false, false],
    ]);
    expect(grid(P({ share: true }))[2]).toEqual([true, false]);
    // MAC, etiket gizli: Ali ve Can aynı seviyede okur ve yazar; Ece hizmete özel, okuyamaz ve yazamaz.
    expect(grid(P({ model: 'mac' }))).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
    // Etiket hizmete özel: Ali ve Can okur ama aşağı yazamaz; Ece aynı seviyede okur ve yazar.
    expect(grid(P({ model: 'mac', label: 'hizmete-ozel' }))).toEqual([
      [true, false],
      [true, true],
      [true, false],
    ]);
    expect(grid(P({ model: 'rbac' }))).toEqual([
      [true, true],
      [true, false],
      [false, false],
    ]);
    expect(grid(P({ model: 'rbac', promote: true }))[1]).toEqual([true, true]);
    expect(grid(P({ model: 'abac' }))).toEqual([
      [true, true],
      [true, false],
      [false, false],
    ]);
    expect(grid(P({ model: 'abac', place: 'ev' }))[0]).toEqual([true, false]);
    expect(grid(P({ model: 'abac', time: 'gece' }))).toEqual([
      [false, false],
      [false, false],
      [false, false],
    ]);
  });

  it('her ayarda: yazabilen okuyabilir; her model yalnız kendi ayarına bakar', () => {
    for (const p of ALL_PARAMS) {
      for (const u of USERS) {
        const d = decide(p, u);
        if (d.write) expect(d.read).toBe(true);
      }
      const same = (q: Partial<Params>) => expect(grid({ ...p, ...q })).toEqual(grid(p));
      if (p.model === 'dac') same({ label: 'genel', promote: !p.promote, time: 'gece', place: 'ev' });
      if (p.model === 'mac') same({ share: !p.share, promote: !p.promote, time: 'gece', place: 'ev' });
      if (p.model === 'rbac') same({ share: !p.share, label: 'genel', time: 'gece', place: 'ev' });
      if (p.model === 'abac') same({ share: !p.share, label: 'genel' });
    }
    expect(new Set(ALL_PARAMS.map((p) => JSON.stringify(p))).size).toBe(MODELS.length * 2 * LEVELS.length * 2 * 2 * 2);
  });

  it('MAC: okuma seviye en az etiketse, yazma yalnız aynı seviyede; etiket yükseldikçe okuyan azalır', () => {
    for (const label of LEVELS)
      for (const u of USERS) {
        const d = decide(P({ model: 'mac', label }), u);
        const diff = rank(attrsOf(u, DEFAULTS).level) - rank(label);
        expect(d.read).toBe(diff >= 0);
        expect(d.write).toBe(diff === 0);
      }
    const readers = LEVELS.map((label) => USERS.filter((u) => decide(P({ model: 'mac', label }), u).read).length);
    for (let i = 1; i < readers.length; i++) expect(readers[i]!).toBeLessThanOrEqual(readers[i - 1]!);
  });

  it('ders adımları anlattıkları sonucu verir', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'dac', 'dac-paylasim', 'mac', 'rbac', 'abac', 'abac-baglam']);
    const at = (id: string) => grid(LESSON_STAGES.find((s) => s.id === id)!.p);
    expect(at('dac')[2]).toEqual([false, false]);
    expect(at('dac-paylasim')[2]).toEqual([true, false]);
    expect(at('mac')[1]).toEqual([false, false]);
    expect(at('mac')[2]).toEqual([true, true]);
    expect(at('abac')[0]).toEqual([true, true]);
    expect(at('abac-baglam')[0]).toEqual([true, false]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; kararlar sırayla ve adım bitmeden gelir', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (let k = 1; k < USERS.length; k++) expect(decisionAt(k)).toBeGreaterThan(decisionAt(k - 1));
    expect(decisionAt(USERS.length - 1)).toBeLessThan(1);
    for (const stages of [LESSON_STAGES, experiment(DEFAULTS).stages])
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
  });
});

describe('Erişim dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/guvenlik/14-guvenlik-temelleri/erisim-kontrol-modelleri/${lang}.mdx`, import.meta.url)), 'utf-8').replace(
      /\r\n/g,
      '\n',
    );
  const tr = read('tr');
  const en = read('en');
  type Front = { sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of ERISIM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('sorularda doğru cevap: DAC, okuyamaz, aşağı sızma, rol değişir', () => {
    // Seviyesi gizli olan Ali çok gizli etiketi okuyamaz; çok gizli bir kişi gizli dosyaya yazamaz.
    expect(decide(P({ model: 'mac', label: 'cok-gizli' }), 'ali').read).toBe(false);
    expect(decide(P({ model: 'mac', label: 'hizmete-ozel' }), 'ali').write).toBe(false);
    for (const [text, answers] of [
      [tr, ['DAC', 'Okuyamaz', 'sızabilir', 'rolü değiştirilir']],
      [en, ['DAC', 'Cannot read', 'leak', 'role is changed']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Erişim deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar ve aynı sayıda kural satırı', () => {
    const { tr: a, en: b } = erisimLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['models', 'titles', 'levels', 'people', 'roles', 'depts', 'read', 'write', 'rights', 'times', 'places', 'foot'] as const)
      expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(b.scene.mac).toHaveLength(a.scene.mac.length);
    expect(b.scene.abac).toHaveLength(a.scene.abac.length);
    expect(keysOf(b.controls.rows)).toEqual(keysOf(a.controls.rows));
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const usedNames = new Set<string>();
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts)
        for (const part of [x.title, ...x.body]) {
          used.add(part.key);
          for (const v of Object.values(part.vars ?? {})) if (typeof v === 'string' && v.startsWith('@')) usedNames.add(v.slice(1));
        }
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = erisimLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(erisimLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
    expect(Object.keys(erisimLabTexts.tr.names).filter((k) => !usedNames.has(k))).toEqual([]);
  });

  it('kural metni modelin ayarını söyler: paylaşım, etiket, terfi, saat ve yer', () => {
    const s = erisimLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const text = renderText(experiment(p).texts[0]!, s.steps, s.names, s.and).metin;
      expect(text.includes(s.steps.paylasim)).toBe(p.model === 'dac' && p.share);
      expect(text.includes(s.steps.terfi)).toBe((p.model === 'rbac' || p.model === 'abac') && p.promote);
      if (p.model === 'mac') expect(text).toContain(`etiketi ${s.names[`lv-${p.label}`]}.`);
      if (p.model === 'abac') expect(text).toContain(`Saat ${s.names[`t-${p.time}`]}, yer ${s.names[`y-${p.place}`]}.`);
    }
  });

  it('karar metni sahnedeki kararları söyler', () => {
    const s = erisimLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const text = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      for (const u of USERS) {
        const d = decide(p, u);
        expect(text).toContain(`${s.names[u]} ${d.read ? 'okur' : 'okuyamaz'}, ${d.write ? 'yazar' : 'yazamaz'};`);
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = erisimLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Erişim sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  const fill = (t: string, vars: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

  it('kutular birbirine değmez; her yazı kutusuna sığar ve satırlar kutunun içinde kalır', () => {
    const problems: string[] = [];
    for (const v of [ERISIM_WIDE, ERISIM_NARROW] as ErisimLayout[])
      for (const lang of LANGS) {
        const s = erisimLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const narrow = v.width < 500;
        const [chx, chy, chw, chh, chg] = v.chips;
        const asBox = (name: string, b: readonly [number, number, number, number]): Box => ({ name, x: b[0], y: b[2], w: b[1] - b[0], h: b[3] - b[2] });
        const boxes: Box[] = [
          { name: 'model düğmeleri', x: chx - 2, y: chy - 2, w: 4 * chw + 3 * chg + 4, h: chh + 4 },
          asBox('dosya', v.file),
          asBox('kural', v.rule),
          ...USERS.map((u, k) => ({ name: u, ...userRow(v, k) })),
          { name: 'alt satır', x: chx, y: v.footY - fs, w: textWidth(longest(Object.values(s.foot)), fs - 1), h: fs },
        ];
        for (const b of boxes) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${tag} ${b.name} dışarıda`);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]!, boxes[j]!)) problems.push(`${tag} ${boxes[i]!.name} ile ${boxes[j]!.name}`);
        for (const m of Object.values(s.models)) if (textWidth(m, fs - 1) + 8 > chw) problems.push(`${tag} ${m} düğmeye sığmaz`);

        // Dosya kartı: çizimin sağında üç satır.
        const iconW = narrow ? 14 : 20;
        const fileText = v.file[1] - v.file[0] - (v.pad + iconW + (narrow ? 7 : 10)) - v.pad;
        const fileLines = [textWidth(s.file, fs), textWidth(s.owner, fs - 1), ...Object.values(s.levels).map((l) => textWidth(fill(s.label, { l }), fs - 1))];
        if (Math.max(...fileLines) > fileText) problems.push(`${tag} dosya kartı dar`);
        if (v.file[2] + v.pad + fs + 2 * (narrow ? 15 : 22) + 4 > v.file[3]) problems.push(`${tag} dosya kartı kısa`);
        if (v.file[2] + v.pad + iconW * 1.3 > v.file[3]) problems.push(`${tag} belge çizimi taşar`);

        // Kural kutusu: her modelin satırları ve MAC'teki merdiven kutuya sığar.
        const inner = v.rule[1] - v.rule[0] - 2 * v.pad;
        for (const t of [...Object.values(s.titles), s.noModel]) if (textWidth(t, fs - 1) > inner) problems.push(`${tag} ${t} sığmaz`);
        for (const p of ALL_PARAMS)
          for (const model of [p.model]) {
            const lines = ruleLines(model, p, s);
            for (const l of lines) if (textWidth(l.text, fs - 2) > inner) problems.push(`${tag} ${l.text} sığmaz`);
            let bottom = v.rule[2] + v.pad + fs + lines.length * v.ruleLine;
            if (model === 'mac') {
              bottom += (narrow ? 6 : 10) + LEVELS.length * v.ruleLine;
              const names = (l: string) => USERS.filter((u) => attrsOf(u, p).level === l).map((u) => s.people[u]).join(', ');
              for (const l of LEVELS) if (textWidth(s.levels[l], fs - 2) + 8 + textWidth(names(l), fs - 2) > inner) problems.push(`${tag} merdiven ${l}`);
            }
            if (bottom + 4 > v.rule[3]) problems.push(`${tag} ${model} kural kutusundan taşar`);
          }

        // Kişi satırları: ad ve sahip etiketi, iki nitelik satırı ve sağda iki karar etiketi.
        const badge = Math.max(...[...Object.values(s.read), ...Object.values(s.write)].map((t) => textWidth(t, fs - 2) + 12));
        for (let k = 0; k < USERS.length; k++) {
          const r = userRow(v, k);
          const L = userLines(v, r.h);
          const av = narrow ? 9 : 12;
          const nx = v.pad + 2 * av + (narrow ? 6 : 8);
          // Genişte etiketler sağda yer kaplar; darda satırın altında yan yana durur.
          const room = r.w - nx - v.pad - (L.side ? badge + 6 : 0);
          if (!L.side && 2 * badge + 6 > r.w - nx - v.pad) problems.push(`${tag} karar etiketleri yan yana sığmaz`);
          if (!L.side && L.line3 + 4 > L.badge1) problems.push(`${tag} karar etiketleri seviyeye değer`);
          const u = USERS[k] as User;
          const name = textWidth(s.people[u], fs) + (u === 'ali' ? 6 + textWidth(s.ownerTag, fs - 2) + 12 : 0);
          const role = Math.max(
            ...[false, true].map((promote) => {
              const a = attrsOf(u, P({ promote }));
              return textWidth(fill(s.roleDept, { r: s.roles[a.role], d: s.depts[a.dept] }), fs - 2);
            }),
          );
          const level = textWidth(fill(s.level, { l: s.levels[attrsOf(u, DEFAULTS).level] }), fs - 2);
          if (Math.max(name, role, level) > room) problems.push(`${tag} ${u} satırı dar`);
          if (L.line3 + 4 > r.h) problems.push(`${tag} ${u} satırı kısa`);
          if (L.badge2 + L.badgeH > r.h - 2 || L.badge1 < 2 || (L.side && L.badge1 + L.badgeH > L.badge2)) problems.push(`${tag} ${u} karar etiketleri taşar`);
        }
      }
    expect(problems).toEqual([]);
    expect(ERISIM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
