import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderText } from '../src/lib/deney.ts';
import { internetLabTexts } from '../src/i18n/internet-deney.ts';
import { INTERNET_PARTS } from '../src/components/sahneler/InternetSahnesi.tsx';
import {
  barLabelWidth,
  baseRoute,
  boxWidth,
  CUTS,
  DEVICE_OF,
  experiment,
  FADE,
  frameAt,
  INTERNET_NARROW,
  INTERNET_WIDE,
  IXP_BOX,
  LESSON_STAGES,
  lesson,
  LINKS,
  linkOn,
  meshLinks,
  MODES,
  NETS,
  pointAt,
  routeOf,
  routePoints,
  segmentWidth,
  SOURCE,
  TARGETS,
  textWidth,
  type Cut,
  type Mode,
  type NetId,
  type Params,
} from '../src/lib/internet.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = TARGETS.flatMap((target) => MODES.flatMap((mode) => CUTS.map((cut) => ({ target, mode, cut }))));
const pathOf = (p: Params) => routeOf(p.target, p.mode, p.cut)?.nets.join(' ');

// Bütün basit yollar, ilişkilere bakmadan; vadisiz yolun en kısası bunların içinden seçilmeli.
function allPaths(from: NetId, to: NetId, mode: Mode, cut: Cut): string[][] {
  const links = LINKS.filter((l) => linkOn(l, mode, cut));
  const out: string[][] = [];
  const walk = (at: NetId, seen: NetId[], dirs: string[]) => {
    if (at === to) {
      out.push(dirs);
      return;
    }
    for (const l of links) {
      if (l.a !== at && l.b !== at) continue;
      const next = l.a === at ? l.b : l.a;
      if (seen.includes(next)) continue;
      walk(next, [...seen, next], [...dirs, l.rel === 'p2p' ? 'p' : l.a === at ? 'u' : 'd']);
    }
  };
  walk(from, [from], []);
  return out;
}
const valleyFree = (dirs: readonly string[]) => /^u*p?d*$/.test(dirs.join(''));

describe('Ağların ilişkileri ve yol', () => {
  it('dersin yolları: hiyerarşide 4 ücretli, kopuklukta 5 bağlantı, IXP de 3, içerik ağına 2', () => {
    expect(pathOf(LESSON_STAGES[2]!.p)).toBe('e1 ba k1b bb e3');
    const coklu = routeOf('e3', 'hiyerarsi', 'ba-k1b')!;
    expect(coklu.nets.join(' ')).toBe('e1 ba k1a k1b bb e3');
    expect([coklu.hops.length, coklu.paid, coklu.peer]).toEqual([5, 4, 1]);
    const ixp = routeOf('e3', 'esleme', 'yok')!;
    expect(ixp.nets.join(' ')).toBe('e1 ba bb e3');
    expect([ixp.hops.length, ixp.paid, ixp.peer]).toEqual([3, 2, 1]);
    const video = routeOf('ia', 'icerik', 'yok')!;
    expect(video.nets.join(' ')).toBe('e1 ba ia');
    expect([video.hops.length, video.paid, video.peer]).toEqual([2, 1, 1]);
    const base = baseRoute('ia');
    expect([base.hops.length, base.paid, base.peer]).toEqual([4, 4, 0]);
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'dogrudan', 'hiyerarsi', 'coklu', 'ixp', 'icerik', 'ozet']);
  });

  it('her ayarda yol bulunur, vadisizdir ve vadisiz yolların tek en kısasıdır', () => {
    for (const p of PARAMS) {
      const r = routeOf(p.target, p.mode, p.cut);
      expect(r, JSON.stringify(p)).not.toBeNull();
      const dirs = r!.hops.map((h) => (h.dir === 'peer' ? 'p' : h.dir === 'up' ? 'u' : 'd'));
      expect(valleyFree(dirs)).toBe(true);
      expect(r!.nets[0]).toBe(SOURCE);
      expect(r!.nets[r!.nets.length - 1]).toBe(p.target);
      expect(r!.paid + r!.peer).toBe(r!.hops.length);
      // Kopan bağlantı ve yapının açmadığı eşleşme yolda yer almaz.
      for (const h of r!.hops) expect(linkOn(h.link, p.mode, p.cut)).toBe(true);
      const valid = allPaths(SOURCE, p.target, p.mode, p.cut).filter(valleyFree);
      const shortest = Math.min(...valid.map((d) => d.length));
      expect(r!.hops.length).toBe(shortest);
      // Deneyin her ayarında en kısa vadisiz yol tektir; seçim arama sırasına bağlı kalmaz.
      expect(valid.filter((d) => d.length === shortest)).toHaveLength(1);
    }
  });

  it('vadi yasak: Bölgesel A iki sağlayıcısı arasında trafik taşımaz', () => {
    // 1. kademe A ile 1. kademe B arasındaki eşleşme yokmuş gibi düşünülürse bile A üzerinden geçen yol vadilidir.
    expect(valleyFree(['d', 'u'])).toBe(false);
    expect(valleyFree(['p', 'p'])).toBe(false);
    expect(valleyFree(['u', 'p', 'd'])).toBe(true);
    const r = routeOf('k1b', 'hiyerarsi', 'yok', 'k1a')!;
    expect(r.nets.join(' ')).toBe('k1a k1b');
    // Sağlayıcıdan gelen trafik müşteriden eşe aktarılmaz: 1. kademe A, Telefon'a Bölgesel A ile B'nin eşleşmesinden değil,
    // 1. kademe B'den ulaşır.
    expect(routeOf('e3', 'esleme', 'yok', 'k1a')!.nets.join(' ')).toBe('k1a k1b bb e3');
    // İki 1. kademe arasındaki eşleşme koparsa aradaki müşteriler geçiş yapmaz; yol kalmaz.
    const noPeer = 'k1a-k1b' as Cut;
    expect(routeOf('k1b', 'hiyerarsi', noPeer, 'k1a')).toBeNull();
    // Eşleşmeden sonra yeniden yukarı çıkılmaz.
    expect(routeOf('k1a', 'esleme', noPeer, 'e3')).toBeNull();
  });

  it('doğrudan bağlantı: 4 ağa 6, 10 ağa 45, 1000 ağa 499500 hat', () => {
    expect(meshLinks(4)).toBe(6);
    expect(meshLinks(10)).toBe(45);
    expect(meshLinks(1000)).toBe(499500);
  });
});

describe('İnternet zaman çizelgesi ve yol çizimi', () => {
  it('paket adım içinde yalnız ileri gider, adım sonunda hedefe varmıştır; kurulumda yol tamdır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).t).toBe(1);
    for (const stages of [LESSON_STAGES, ...PARAMS.map((p) => experiment(p).stages)])
      for (let step = 1; step < stages.length; step++) {
        // Adım geçişinde paket yola çıkmaz; yol önceki adımdan sonra boş başlar.
        expect(frameAt(stages, step - 1 + FADE / 2).t).toBe(0);
        let last = -1;
        for (let i = 1; i <= 20; i++) {
          const f = frameAt(stages, step - 1 + i / 20);
          expect(f.step).toBe(step);
          expect(f.t).toBeGreaterThanOrEqual(last);
          last = f.t;
        }
        expect(frameAt(stages, step).t).toBe(1);
      }
  });

  it('yol kaynak cihazdan başlar, hedef cihazda biter, IXP eşleşmesinde IXP den geçer', () => {
    for (const v of [INTERNET_WIDE, INTERNET_NARROW])
      for (const p of PARAMS) {
        const r = routeOf(p.target, p.mode, p.cut)!;
        const pts = routePoints(r, v);
        expect(pts[0]).toEqual([v.at[SOURCE][0], v.devY]);
        expect(pts[pts.length - 1]).toEqual([v.at[p.target][0], v.devY]);
        expect(pointAt(pts, 0)).toEqual(pts[0]);
        const end = pointAt(pts, 1);
        expect(end[0]).toBeCloseTo(pts[pts.length - 1]![0], 6);
        expect(end[1]).toBeCloseTo(pts[pts.length - 1]![1], 6);
        const viaIxp = pts.some(([x, y]) => x === v.at.ixp[0] && y === v.at.ixp[1]);
        expect(viaIxp).toBe(r.hops.some((h) => h.link.ixp));
      }
  });
});

describe('İnternet mimarisi dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/internet-mimarisi/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('mdx her adımı ve her parçayı anlatır; alt satırların adı parçaların adında geçer', () => {
    for (const [text, lang] of [
      [tr, 'tr'],
      [en, 'en'],
    ] as const) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of INTERNET_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      const s = internetLabTexts[lang].scene;
      for (const [id, label] of [
        ['yol', s.route],
        ['hiyerarsi', s.base],
      ] as const)
        expect(parts.slice(parts.indexOf(`\n  ${id}:\n`)).split('\n')[2]).toContain(label);
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    for (const text of [tr, en]) for (const s of ['499500', '700', '1000', '300']) expect(text).toContain(s);
    for (const s of ['6 hat', '4 bağlantının hepsi ücretli', '5 bağlantıya uzar, 4', '3 bağlantı, 2', '2 bağlantı, 1', '4 ücretli bağlantı']) expect(tr).toContain(s);
    for (const s of ['6 links', 'all 4 links are paid', '5 links, 4 paid', '3 links, 2 paid', '2 links, 1 paid', '4 paid links']) expect(en).toContain(s);
    // Çözümlü soru: 2000 Mbit/s, Mbit/s başına 0,5 dolar, IXP 300 dolar.
    expect(2000 * 0.5 - 300).toBe(700);
  });
});

describe('İnternet mimarisi deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar; her ağın, cihazın ve kopukluğun adı var', () => {
    const { tr: a, en: b } = internetLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    expect(keysOf(b.names)).toEqual(keysOf(a.names));
    expect(keysOf(b.scene.modes)).toEqual([...MODES].sort());
    expect(keysOf(b.controls.cols)).toEqual(keysOf(a.controls.cols));
    for (const id of [...NETS, ...Object.values(DEVICE_OF), ...CUTS.filter((c) => c !== 'yok')]) expect(a.names).toHaveProperty(id as string);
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
          const s = internetLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(internetLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: hedef, ağlar, ücretli ve eşleşme sayısı, kopukluk ve karşılaştırma', () => {
    const s = internetLabTexts.tr;
    for (const p of PARAMS) {
      const [yol, karsilastir] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin);
      const r = routeOf(p.target, p.mode, p.cut)!;
      const base = baseRoute(p.target);
      expect(yol).toContain(`Hedef ${s.names[DEVICE_OF[p.target]!]}`);
      expect(yol).toContain(`${r.hops.length} bağlantıdan geçer`);
      const nets = r.nets.map((n) => s.names[n]);
      expect(yol).toContain(`${nets.slice(0, -1).join(', ')} ve ${nets[nets.length - 1]}`);
      if (r.peer === 0) expect(yol).toContain('hepsi ücretlidir');
      else expect(yol).toContain(`${r.paid} bağlantı ücretli, ${r.peer} bağlantı eşleşmedir`);
      expect(yol.includes('1. kademe ağlara hiç çıkmaz')).toBe(!r.nets.includes('k1a') && !r.nets.includes('k1b'));
      if (p.cut === 'yok') expect(yol).not.toContain('koptu');
      else {
        const before = routeOf(p.target, p.mode, 'yok')!;
        expect(yol).toContain(before.nets.join() === r.nets.join() ? 'bu yol o bağlantıyı kullanmıyor' : 'öteki sağlayıcıdan bulunur');
      }
      if (base.nets.join() === r.nets.join()) expect(karsilastir).toContain('yapı yolu değiştirmez');
      else expect(karsilastir).toContain(`${base.hops.length} bağlantı olurdu ve ${base.paid} bağlantısı ücretliydi. Bu yapıda ${r.hops.length} bağlantı, ${r.paid} ücretli`);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint, names } = internetLabTexts[lang];
      const all = [
        hint,
        ...Object.values(names),
        c.target,
        c.mode,
        c.cut,
        c.none,
        c.now,
        c.table,
        ...Object.values(c.cols),
        s.ixp,
        ...Object.values(s.rows),
        ...Object.values(s.modes),
        s.mesh,
        s.route,
        s.base,
        s.links,
        s.paid,
        s.peer,
      ];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İnternet mimarisi sahnesi', () => {
  it('kutular birbirine ve kenarlara değmez; adlar, satırlar ve gösterge yerlerine sığar; telefonda sahne kısa kalır', () => {
    const problems: string[] = [];
    for (const v of [INTERNET_WIDE, INTERNET_NARROW]) {
      const paper = v.bars[1] - 8;
      for (const lang of LANGS) {
        const s = internetLabTexts[lang];
        const box = (n: NetId) => {
          const w = boxWidth(s.names[n], v);
          return { l: v.at[n][0] - w / 2, r: v.at[n][0] + w / 2, t: v.at[n][1] - v.boxH / 2, b: v.at[n][1] + v.boxH / 2 };
        };
        const rows: NetId[][] = [
          ['k1a', 'k1b'],
          ['ba', 'bb'],
          ['e1', 'e2', 'ia', 'e3'],
        ];
        // Satır adları solda, ilk kutunun önünde biter.
        const rowNames = [s.scene.rows.k1, s.scene.rows.bolgesel, s.scene.rows.erisim];
        rows.forEach((row, i) => {
          for (let k = 0; k < row.length; k++) {
            const a = box(row[k]!);
            if (a.l < 4 || a.r > v.width - 4) problems.push(`${lang} ${v.width} ${row[k]} kenarda`);
            if (k > 0 && box(row[k - 1]!).r + 8 > a.l) problems.push(`${lang} ${v.width} ${row[k - 1]} ${row[k]} değiyor`);
          }
          if (v.rowLabels && 12 + textWidth(rowNames[i]!, v.font - 1) + 6 > box(row[0]!).l) problems.push(`${lang} ${v.width} satır adı ${i}`);
        });
        // Satırlar üst üste binmez; ilk satır başlık yazısının altındadır; IXP bölgesel ve erişim satırının arasındadır.
        if (box('k1a').t < 22 + 6) problems.push(`${v.width} başlık`);
        if (box('k1a').b + 6 > box('ba').t || box('ba').b + 4 > box('e1').t) problems.push(`${v.width} satırlar`);
        const [ix, iy] = v.at.ixp;
        if (iy - IXP_BOX.h / 2 < box('ba').b - 4 || iy + IXP_BOX.h / 2 > box('e1').t + 4) problems.push(`${v.width} IXP satırı`);
        for (const n of ['e2', 'ia'] as const) if (ix + IXP_BOX.w / 2 > box(n).l && ix - IXP_BOX.w / 2 < box(n).r && iy + IXP_BOX.h / 2 > box(n).t) problems.push(`${v.width} IXP ${n} kutusuna değiyor`);
        // Cihazlar kutuların altında, adları kağıdın içinde ve birbirine değmeden.
        if (v.devY < box('e1').b + 4) problems.push(`${v.width} cihaz`);
        const labelY = v.devY + (v.width > 500 ? 34 : 26);
        if (labelY + 3 > paper) problems.push(`${v.width} cihaz adı`);
        const devs = (['e1', 'e2', 'ia', 'e3'] as const).map((n) => ({ x: v.at[n][0], w: textWidth(s.names[DEVICE_OF[n]!], v.font - 1) }));
        for (let k = 1; k < devs.length; k++) if (devs[k - 1]!.x + devs[k - 1]!.w / 2 + 6 > devs[k]!.x - devs[k]!.w / 2) problems.push(`${lang} ${v.width} cihaz adları`);
        if (devs[3]!.x + devs[3]!.w / 2 > v.width - 2) problems.push(`${lang} ${v.width} telefon`);
        // Üst satır: solda yapının adı, sağda doğrudan bağlantı yazısı.
        for (const m of MODES) if (12 + textWidth(s.scene.modes[m], v.font + 1) > v.width - 12) problems.push(`${lang} ${v.width} ${m}`);
        if (textWidth(s.scene.mesh.replace('{n}', '6'), v.font + 1) > v.width - 24) problems.push(`${lang} ${v.width} mesh`);
        // Alt kart: satır adı, en uzun yolun bağlantıları ve sayısı kartın içinde; gösterge tek satırda.
        const [bx, , bw] = v.bars;
        for (const label of [s.scene.route, s.scene.base]) if (10 + textWidth(label, v.font) + 6 > barLabelWidth(v)) problems.push(`${lang} ${v.width} ${label}`);
        const longest = Math.max(...PARAMS.map((p) => routeOf(p.target, p.mode, p.cut)!.hops.length));
        if (barLabelWidth(v) + longest * segmentWidth(v) + 6 + textWidth(s.scene.links.replace('{n}', String(longest)), v.font - 1) > bw - 8) problems.push(`${lang} ${v.width} yol satırı`);
        const lf = v.font - 1;
        if (12 + 15 + textWidth(s.scene.paid, lf) + 18 + 17 + textWidth(s.scene.peer, lf) > bw - 8) problems.push(`${lang} ${v.width} gösterge`);
        expect(bx).toBeGreaterThanOrEqual(0);
      }
      if (v.bars[0] + v.bars[2] > v.width || v.bars[1] + v.bars[3] > v.height) problems.push(`${v.width} kart`);
    }
    expect(problems).toEqual([]);
    expect(INTERNET_NARROW.height).toBeLessThanOrEqual(290);
  });
});
