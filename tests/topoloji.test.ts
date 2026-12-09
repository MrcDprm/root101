import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { topoLabTexts } from '../src/i18n/topoloji-deney.ts';
import { TOPO_PARTS } from '../src/components/sahneler/TopolojiSahnesi.tsx';
import {
  AREA_NARROW,
  AREA_WIDE,
  barRows,
  cablesOf,
  deliver,
  experiment,
  faultLink,
  faultNode,
  faultsFor,
  frameAt,
  HUB,
  intendedPath,
  LESSON_STAGES,
  lesson,
  linksOf,
  nodesOf,
  portsOf,
  posOf,
  reachOf,
  SIZES,
  targetsOf,
  textWidth,
  TOPO_NARROW,
  TOPO_WIDE,
  TOPOS,
  type Net,
} from '../src/lib/topoloji.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Bütün ayarlar: biçim, bilgisayar sayısı, hedef ve arıza.
const NETS: Net[] = TOPOS.flatMap((topo) => SIZES.flatMap((n) => targetsOf(n).flatMap((target) => faultsFor(topo).map((fault) => ({ topo, n, target, fault })))));
const linked = (net: Net, a: string, b: string) => linksOf(net.topo, net.n).some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));

describe('Topoloji bağlantıları', () => {
  it('kablo ve bağlantı noktası sayıları', () => {
    expect(TOPOS.map((t) => cablesOf(t, 6))).toEqual([1, 6, 6, 12, 15]);
    expect(TOPOS.map((t) => cablesOf(t, 8))).toEqual([1, 8, 8, 16, 28]);
    expect(TOPOS.map((t) => portsOf(t, 6))).toEqual([1, 1, 2, 4, 5]);
    for (const n of SIZES) {
      expect(linksOf('orgu', n)).toHaveLength(cablesOf('orgu', n));
      expect(linksOf('yildiz', n)).toHaveLength(n);
      expect(linksOf('halka', n)).toHaveLength(n);
      // Veri yolunda bağlantılar ana kablonun dokunma noktaları arasındaki parçalardır.
      expect(linksOf('yol', n)).toHaveLength(n - 1);
      // Örgüde her bilgisayar ötekilerin hepsine bir kez bağlıdır.
      for (const x of nodesOf(n)) expect(linksOf('orgu', n).filter((l) => l.a === x || l.b === x)).toHaveLength(portsOf('orgu', n));
      for (const t of TOPOS) expect(new Set(linksOf(t, n).map((l) => l.id)).size).toBe(linksOf(t, n).length);
    }
  });

  it('arızasız yol: yıldızda 2, örgüde 1, halkada saat yönünde, çift halkada kısa yönden', () => {
    for (const n of SIZES)
      for (const target of targetsOf(n)) {
        const net = { n, target, fault: 'yok' } as const;
        const i = nodesOf(n).indexOf(target);
        expect(intendedPath({ ...net, topo: 'yildiz' })).toEqual(['A', HUB, target]);
        expect(intendedPath({ ...net, topo: 'orgu' })).toEqual(['A', target]);
        expect(intendedPath({ ...net, topo: 'halka' })).toHaveLength(i + 1);
        expect(intendedPath({ ...net, topo: 'cift' })).toHaveLength(Math.min(i, n - i) + 1);
        expect(deliver({ ...net, topo: 'yol' })).toMatchObject({ ok: true, hops: 1 });
      }
  });

  it('her ayarda ulaşan mesaj bağlı bilgisayarlardan geçer ve arızaya değmez; ulaşamayan mesaj arızanın önünde durur', () => {
    for (const net of NETS) {
      const d = deliver(net);
      const cut = faultLink(net);
      const down = faultNode(net);
      expect(d.path[0]).toBe('A');
      if (net.topo === 'yol') continue;
      for (let i = 1; i < d.path.length; i++) {
        const a = d.path[i - 1] as string;
        const b = d.path[i] as string;
        expect(linked(net, a, b)).toBe(true);
        expect([a, b].sort().join('-') === cut || `${a}-${b}` === cut || `${b}-${a}` === cut).toBe(false);
      }
      if (d.ok) {
        expect(d.path.at(-1)).toBe(net.target);
        expect(d.path).not.toContain(down);
        expect(d.hops).toBe(d.path.length - 1);
      } else {
        expect(d.stop).not.toBeNull();
        const last = d.path.at(-1) as string;
        if (d.stop && 'link' in d.stop) expect(d.stop.link.split('-')).toContain(last);
        if (d.stop && 'node' in d.stop) expect(last).toBe(d.stop.node);
      }
    }
  });

  it('arızanın sonucu biçime göre: veri yolu ve basit halka çöker, yıldızda bir bilgisayar düşer, çift halka ve örgü dolaşır', () => {
    const all = (n: number) => targetsOf(n);
    for (const n of SIZES) {
      const base = { n, target: 'D', fault: 'yok' } as const;
      expect(reachOf({ ...base, topo: 'yol', fault: 'kablo' })).toEqual([]);
      expect(reachOf({ ...base, topo: 'yol', fault: 'cihaz' })).toEqual(all(n).filter((x) => x !== 'B'));
      expect(reachOf({ ...base, topo: 'yildiz', fault: 'kablo' })).toEqual(all(n).filter((x) => x !== 'C'));
      expect(reachOf({ ...base, topo: 'yildiz', fault: 'merkez' })).toEqual([]);
      expect(reachOf({ ...base, topo: 'halka', fault: 'kablo' })).toEqual(['B']);
      expect(reachOf({ ...base, topo: 'halka', fault: 'cihaz' })).toEqual([]);
      expect(reachOf({ ...base, topo: 'cift', fault: 'kablo' })).toEqual(all(n));
      expect(reachOf({ ...base, topo: 'cift', fault: 'cihaz' })).toEqual(all(n).filter((x) => x !== 'B'));
      expect(reachOf({ ...base, topo: 'orgu', fault: 'cihaz' })).toEqual(all(n).filter((x) => x !== 'B'));
      for (const target of all(n)) {
        const d = deliver({ ...base, target, topo: 'orgu', fault: 'kablo' });
        expect(d).toMatchObject({ ok: true, hops: 2 });
      }
    }
    expect(deliver({ topo: 'cift', n: 6, target: 'D', fault: 'kablo' }).path).toEqual(['A', 'F', 'E', 'D']);
    // Eşit uzunluktaki iki yoldan saat yönündeki seçilir.
    expect(deliver({ topo: 'cift', n: 6, target: 'D', fault: 'yok' }).path).toEqual(['A', 'B', 'C', 'D']);
    expect(deliver({ topo: 'cift', n: 4, target: 'C', fault: 'yok' }).path).toEqual(['A', 'B', 'C']);
    expect(deliver({ topo: 'orgu', n: 6, target: 'D', fault: 'kablo' }).path).toEqual(['A', 'B', 'D']);
    expect(deliver({ topo: 'halka', n: 6, target: 'D', fault: 'kablo' })).toMatchObject({ ok: false, path: ['A', 'B'], stop: { link: 'B-C' } });
  });

  it('adımlar: adım sonunda yerleşim bitmiş ve mesaj varmış; mesaj yalnız ileri gider', () => {
    const { stages } = lesson();
    for (let k = 0; k < stages.length; k++) expect(frameAt(stages, k)).toMatchObject({ step: k, morph: 1, msg: 1, stage: stages[k] });
    let prev = frameAt(stages, 0);
    for (let i = 1; i <= (stages.length - 1) * 30; i++) {
      const f = frameAt(stages, i / 30);
      if (f.step === prev.step) {
        expect(f.msg).toBeGreaterThanOrEqual(prev.msg);
        expect(f.morph).toBeGreaterThanOrEqual(prev.morph);
      }
      // Mesaj, bilgisayarlar yerine oturmadan yola çıkmaz.
      if (f.msg > 0) expect(f.morph).toBe(1);
      prev = f;
    }
  });
});

describe('Topolojiler dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/topolojiler/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('mdx her adımı ve her parçayı anlatır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of TOPO_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    const stage = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.net;
    expect(deliver(stage('yildiz')).hops).toBe(2);
    expect(deliver(stage('halka')).hops).toBe(3);
    expect(deliver(stage('cift')).hops).toBe(3);
    expect(reachOf(stage('yildiz-ariza'))).toHaveLength(4);
    expect(reachOf(stage('halka-ariza'))).toEqual(['B']);
    expect(deliver(stage('yol-ariza')).ok).toBe(false);
    expect(tr).toContain("5 bilgisayardan 4'üne");
    expect(en).toContain('reaches 4 of 5 computers');
    expect(tr).toContain("5 bilgisayardan yalnız B'ye");
    expect(tr).toContain("F ve E üzerinden D'ye varır, 3 atlama");
    expect(en).toContain('through F and E to D, 3 hops');
    expect(tr).toContain("B'nin üstünden gider, 2 atlama");
    expect(en).toContain('goes through B, 2 hops');
    for (const text of [tr, en]) {
      expect(text).toContain(`${cablesOf('orgu', 8)} `);
      for (const t of TOPOS) expect(text).toContain(String(cablesOf(t, 6)));
    }
    // Son adım sayıları kutulara bırakır; dersteki 6 bilgisayarda en çok kabloyu tam örgünün istediğini söyler.
    // 4 bilgisayarda çift halka tam örgüden çok kablo ister, bu yüzden metin bilgisayar sayısını söyler.
    expect(new Set(LESSON_STAGES.map((s) => s.net.n))).toEqual(new Set([6]));
    for (const t of TOPOS) expect(cablesOf('orgu', 6)).toBeGreaterThanOrEqual(cablesOf(t, 6));
    expect(tr).toContain('6 bilgisayarda en çok kabloyu tam örgü ister');
    expect(en).toContain('with 6 computers the full mesh needs the most');
    // Çözümlü soru ve kendini sına: 8 bilgisayarlık örgü 28 kablo, 6 bilgisayarlık örgü 15, basit halkada A'dan F'ye 5 atlama.
    expect(cablesOf('orgu', 8)).toBe(28);
    expect(portsOf('orgu', 8)).toBe(7);
    expect(deliver({ topo: 'halka', n: 6, target: 'F', fault: 'yok' }).hops).toBe(5);
    expect(deliver({ topo: 'cift', n: 6, target: 'F', fault: 'yok' }).hops).toBe(1);
  });
});

describe('Topolojiler deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = topoLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['faults', 'cols', 'cut'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(b.scene.topos)).toEqual(keysOf(a.scene.topos));
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const net of NETS) {
      const lab = experiment(net);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      expect(lab.timeline.steps.length).toBe(net.fault === 'yok' ? 3 : 4);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = topoLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(net)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(topoLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin sonuca uyar: ulaşan mesajda yol, ulaşmayanda ulaşamaz denir', () => {
    for (const net of NETS.filter((x) => x.fault !== 'yok')) {
      const keys = experiment(net).texts[2]!.body.map((b) => b.key);
      const d = deliver(net);
      expect(keys[0]).toBe(`ariza-${net.topo}-${net.fault}`);
      if (d.ok) expect(keys).toContain(net.topo === 'yol' ? 'sonuc-yol-ok' : 'sonuc-ok');
      else if (!(net.topo === 'yol' && net.fault === 'kablo')) expect(keys).toContain('sonuc-yok');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint } = topoLabTexts[lang];
      const all = [hint, c.topo, c.size, c.target, c.fault, c.now, c.table, c.none, ...Object.values(c.faults), ...Object.values(c.cols), ...Object.values(c.cut), ...Object.values(s.topos), s.panel, s.hub, s.hops, s.hop1, s.fail, s.reach, s.route, s.noise, s.cables, s.cable1];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Topolojiler sahnesi', () => {
  it('bilgisayarlar her biçimde ve her alanda alanın içinde ve birbirine değmez', () => {
    const problems: string[] = [];
    for (const g of [AREA_WIDE, AREA_NARROW]) {
      for (const t of TOPOS)
        for (const n of SIZES) {
          const ps = nodesOf(n).map((id) => posOf(t, n, id, g));
          for (const [x, y] of ps) if (x - 25 < 0 || x + 25 > g.width || y - 22 < 0 || y + 22 > g.height) problems.push(`${g.height} ${t} ${n} dışarıda ${x} ${y}`);
          ps.forEach((a, i) =>
            ps.slice(i + 1).forEach((b) => {
              if (Math.abs(a[0] - b[0]) < 44 && Math.abs(a[1] - b[1]) < 40) problems.push(`${g.height} ${t} ${n} çakışma`);
            }),
          );
          // Yıldızın anahtarı bilgisayarlara değmez.
          const [hx, hy] = posOf('yildiz', n, HUB, g);
          if (t === 'yildiz') for (const [x, y] of ps) if (Math.abs(x - hx) < 50 && Math.abs(y - hy) < 40) problems.push(`${g.height} ${t} ${n} anahtar`);
          // Veri yolunda bilgisayarlar kabloya değmez, kablonun altındaki gürültü yazısına da yer kalır.
          if (t === 'yol') for (const [, y] of ps) if (Math.abs(y - g.bus.y) < 52) problems.push(`${g.height} ${t} ${n} kablo`);
        }
      expect(g.bus.x0).toBeGreaterThan(0);
      expect(g.bus.x1).toBeLessThan(g.width);
    }
    expect(problems).toEqual([]);
  });

  it('panel ve kutular sahneye sığar, yazılar kutularına sığar; telefonda sahne kısa kalır', () => {
    const problems: string[] = [];
    for (const v of [TOPO_WIDE, TOPO_NARROW]) {
      const g = v.geom;
      expect(v.area[0] + g.width).toBeLessThanOrEqual(v.width);
      expect(v.area[1] + g.height).toBeLessThanOrEqual(v.height);
      const rows = barRows(v);
      for (const r of rows) {
        expect(r.x + r.w).toBeLessThanOrEqual(v.width);
        expect(r.y + r.h).toBeLessThanOrEqual(v.height);
        // Panel çizim alanının üstüne binmez.
        const overlap = r.x < v.area[0] + g.width && r.y < v.area[1] + g.height;
        expect(overlap).toBe(false);
      }
      for (const lang of LANGS) {
        const s = topoLabTexts[lang].scene;
        for (const r of rows) {
          if (textWidth(s.topos[r.topo], v.font - 1) + 6 > r.w) problems.push(`${lang} ${v.width} ${s.topos[r.topo]}`);
          if (!v.stacked) for (const n of SIZES) if (textWidth(s.cables.replace('{count}', String(cablesOf(r.topo, n))), v.font - 2) + 6 > r.w) problems.push(`${lang} kutu ${r.topo} ${n}`);
        }
        if (v.stacked) for (const n of SIZES) if (textWidth(s.panel, v.font + 1) > v.panel[2]) problems.push(`${lang} ${n} panel`);
      }
    }
    expect(problems).toEqual([]);
    expect(TOPO_NARROW.height).toBeLessThanOrEqual(290);
  });

  it('telefonda sol üstteki sonuç yazısı hiçbir biçimde bilgisayarlara değmez', () => {
    const v = TOPO_NARROW;
    const problems: string[] = [];
    for (const lang of LANGS) {
      const s = topoLabTexts[lang].scene;
      const longest = Math.max(
        ...[s.fail, s.hop1, s.hops.replace('{hops}', '4')].map((x) => textWidth(`${s.route.replace('{target}', 'H')}: ${x}`, v.font + 1)),
        textWidth(s.reach.replace('{reach}', '7').replace('{m}', '7'), v.font + 1),
      );
      // Yazı x=12'den başlar, taban çizgisi y=26; kutusu y=12 ile 30 arası.
      for (const t of TOPOS)
        for (const n of SIZES)
          for (const [x, y] of nodesOf(n).map((id) => posOf(t, n, id, v.geom)))
            if (x - 25 < 12 + longest && y - 22 < 30) problems.push(`${lang} ${t} ${n} ${x} ${y}`);
    }
    expect(problems).toEqual([]);
  });
});
