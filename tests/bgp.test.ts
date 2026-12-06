import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import { bgpLabTexts } from '../src/i18n/bgp-deney.ts';
import {
  ASES,
  ASN,
  BGP_LESSON,
  brokenAt,
  build,
  compareRoutes,
  experiment,
  HIJACKERS,
  HOME,
  lesson,
  LESSON_STEPS,
  linkEnds,
  linkIp,
  linkOf,
  LINKS,
  lookup,
  neighborsOf,
  OWNER,
  pingReached,
  plan as planOf,
  PREFER_ASES,
  PREFIX,
  relation,
  showIpBgp,
  tablesAt,
  updateFrame,
  withPrefer,
  type AsId,
  type BgpParams,
  type BgpRun,
  type LinkId,
  type Prepend,
  type Route,
} from '../src/lib/bgp.ts';

const STYLE = /[()"“”«»âÂ]/;
const NAMES = Object.fromEntries(ASES.map((a) => [a, `AS${ASN[a]}`]));
const ASN_OF = Object.fromEntries(ASES.map((a) => [ASN[a], a])) as Record<number, AsId>;

// Deneyin ayarları: tercih seçilebilen üç AS'in bütün birleşimleri, dört uzatma ayarı, bağlantılardan biri ya da hiçbiri
// kopuk, öneki ele geçiren AS yok ya da beş AS'ten biri iki önek uzunluğundan biriyle.
const PREFS: BgpParams[] = [];
const collect = (i: number, p: BgpParams) => {
  if (i === PREFER_ASES.length) {
    if (!PREFS.some((q) => JSON.stringify(q.prefer) === JSON.stringify(p.prefer))) PREFS.push(p);
    return;
  }
  const a = PREFER_ASES[i] as AsId;
  for (const nb of [null, ...neighborsOf(a)]) collect(i + 1, withPrefer(p, a, nb));
};
collect(0, BGP_LESSON);
const PREPENDS: [Prepend, Prepend][] = [
  [0, 0],
  [2, 0],
  [0, 3],
  [1, 1],
];
const ALL: BgpParams[] = PREFS.flatMap((base) =>
  PREPENDS.flatMap(([as2, as3]) =>
    [null, ...LINKS].flatMap((broken) =>
      [null, ...HIJACKERS.flatMap((by) => [{ by, len: 24 as const }, { by, len: 25 as const }])].map((hijack): BgpParams => ({ ...base, prepend: { as2, as3 }, broken, hijack })),
    ),
  ),
);
let runs: BgpRun[] | null = null;
const allRuns = () => (runs ??= ALL.map((p) => build(p)));

// Yolu önek sahibinden alıcıya doğru okuyunca duyuru önce müşteriden sağlayıcıya çıkar, en fazla bir eş bağlantısından
// geçer, sonra yalnızca sağlayıcıdan müşteriye iner.
function valleyFree(me: AsId, path: readonly number[]): boolean {
  const ases = [me, ...path.map((n) => ASN_OF[n] as AsId)].filter((a, i, xs) => i === 0 || xs[i - 1] !== a).reverse();
  let phase = 0;
  for (let i = 1; i < ases.length; i++) {
    const rel = relation(ases[i] as AsId, ases[i - 1] as AsId);
    if (rel === 'customer') {
      if (phase > 0) return false;
    } else if (rel === 'peer') {
      if (phase > 0) return false;
      phase = 1;
    } else phase = 2;
  }
  return true;
}

describe('BGP UPDATE mesajı', () => {
  it('duyuru Ethernet, IPv4 ve TCP içinde gider; yol özellikleri ve NLRI RFC 4271 düzeninde kodlanır', () => {
    const spec = updateFrame({ from: 'as2', to: 'as4', kind: 'update', prefix: PREFIX, path: [64501, 64500] });
    const { bytes } = encodeFrame(spec);
    expect(bytes).toHaveLength(14 + 20 + 20 + 51);
    // IPv4: toplam uzunluk 91, TTL 1, protokol TCP.
    expect(bytes.slice(16, 18)).toEqual([0, 91]);
    expect(bytes[22]).toBe(1);
    expect(bytes[23]).toBe(6);
    // TCP: as2, bağlantının adındaki ilk AS olduğu için 179 numaralı porttan gönderir.
    expect(bytes.slice(34, 36)).toEqual([0, 179]);
    const bgp = bytes.slice(54);
    expect(bgp.slice(0, 16)).toEqual(Array.from({ length: 16 }, () => 0xff));
    expect(bgp.slice(16, 19)).toEqual([0, 51, 2]);
    expect(bgp.slice(19, 23)).toEqual([0, 0, 0, 24]);
    expect(bgp.slice(23, 27)).toEqual([0x40, 1, 1, 0]);
    expect(bgp.slice(27, 40)).toEqual([0x40, 2, 10, 2, 2, 0, 0, 0xfb, 0xf5, 0, 0, 0xfb, 0xf4]);
    expect(bgp.slice(40, 47)).toEqual([0x40, 3, 4, 10, 0, 3, 1]);
    expect(bgp.slice(47)).toEqual([24, 203, 0, 113]);
    const view = frameView(spec, 'tr');
    expect(view.layers.at(-1)?.title).toBe('Border Gateway Protocol - UPDATE Message');
    const lines = view.layers.flatMap((l) => l.fields.map((f) => f.line));
    expect(lines).toContain('Type: UPDATE Message (2)');
    expect(lines).toContain('Path Attribute - AS_PATH: 64501 64500');
    expect(lines).toContain('Path Attribute - NEXT_HOP: 10.0.3.1');
    expect(lines).toContain('Network Layer Reachability Information (NLRI): 203.0.113.0/24');
  });

  it('geri çekme mesajı yol özelliği taşımaz; /25 önek dört bayt yer kaplar', () => {
    const wd = encodeFrame(updateFrame({ from: 'as4', to: 'as5', kind: 'withdraw', prefix: PREFIX, path: [] })).bytes.slice(54);
    expect(wd).toHaveLength(27);
    expect(wd.slice(16, 19)).toEqual([0, 27, 2]);
    expect(wd.slice(19)).toEqual([0, 4, 24, 203, 0, 113, 0, 0]);
    const narrow = encodeFrame(updateFrame({ from: 'as3', to: 'as5', kind: 'update', prefix: '203.0.113.0/25', path: [64502] })).bytes.slice(54);
    expect(narrow.slice(-5)).toEqual([25, 203, 0, 113, 0]);
    expect(narrow.slice(16, 18)).toEqual([0, 19 + 2 + 2 + 20 + 5]);
  });
});

describe('BGP dersi', () => {
  const { plan, timeline } = lesson();
  const line = (h: { from: string; to: string; kind: string; path: readonly number[] }) => `${h.from}>${h.to} ${h.kind} ${h.path.join(' ')}`.trim();

  it('üç UPDATE turu, seçim ve üç ping adımı; adım sayısı derse uyar', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual([...LESSON_STEPS]);
    expect(plan.waves.map((w) => w.kind)).toEqual(['update', 'update', 'update', 'select', 'data', 'data', 'data']);
    expect(plan.waves.slice(0, 3).map((w) => w.hops.map(line))).toEqual([
      ['as1>as2 update 64500', 'as1>as3 update 64500'],
      ['as2>as4 update 64501 64500', 'as3>as5 update 64502 64500'],
      ['as4>as5 update 64503 64501 64500', 'as4>as6 update 64503 64501 64500', 'as5>as4 update 64504 64502 64500', 'as5>as6 update 64504 64502 64500'],
    ]);
    expect(plan.waves.map((w) => w.settled)).toEqual([false, false, true, true, true, true, true]);
    expect(plan.route).toEqual(['as6', 'as4', 'as2', 'as1']);
  });

  it("as6'nın iki yolu LOCAL_PREF ve uzunlukta eşit; router kimliği küçük olan as4 kazanır", () => {
    const t = plan.waves.at(-1)?.after[HOME] ?? [];
    expect(t.map((e) => e.routes.map((r) => `${r.from} ${r.lp} ${r.path.join(' ')}`))).toEqual([['as4 50 64503 64501 64500', 'as5 50 64504 64502 64500']]);
    // Büyük sağlayıcılar eşten gelen yolu müşteriden gelenin arkasına koyar.
    expect(plan.waves.at(-1)?.after.as4[0]?.routes.map((r) => `${r.from} ${r.lp}`)).toEqual(['as2 200', 'as5 100']);
  });

  it('saat ilerledikçe tablolar dolar, ping AS AS ilerler', () => {
    // Başta yalnızca önek sahibinin tablosunda kendi öneki vardır.
    expect(ASES.filter((a) => tablesAt(plan, 0)[a].length > 0)).toEqual(['as1']);
    expect(tablesAt(plan, 1).as2).toHaveLength(1);
    expect(tablesAt(plan, 0.5).as2).toHaveLength(0);
    expect(tablesAt(plan, 3).as6[0]?.routes).toHaveLength(2);
    expect(pingReached(plan, 4)).toEqual([]);
    expect(pingReached(plan, 4.5)).toEqual(['as6']);
    expect(pingReached(plan, 5)).toEqual(['as6', 'as4']);
    expect(pingReached(plan, 7)).toEqual(['as6', 'as4', 'as2', 'as1']);
    expect(brokenAt(plan, 7)).toBeNull();
  });

  it('show ip bgp en iyi yolu, sonraki atlamayı ve LOCAL_PREF değerini gösterir', () => {
    const t = plan.waves.at(-1)?.after[HOME] ?? [];
    const out = showIpBgp(t, HOME, () => true);
    expect(out[0]).toBe('AS64505# show ip bgp');
    expect(out).toContain(' *>  203.0.113.0/24     10.0.6.1             50 64503 64501 64500 i');
    expect(out).toContain(' *                      10.0.7.1             50 64504 64502 64500 i');
    expect(showIpBgp([], HOME, () => true).at(-1)).toBe('% No BGP routes yet');
    expect(showIpBgp(t, HOME, (l) => l !== 'as4-as6')).toContain(`%BGP-5-ADJCHANGE: neighbor ${linkIp('as4-as6', 'as4')} Down Interface flap`);
  });
});

describe('BGP yol seçimi ve politikası', () => {
  const r = (from: AsId | null, lp: number, path: number[]): Route => ({ from, lp, path });

  it('sıra: kendi öneki, yüksek LOCAL_PREF, kısa AS_PATH, küçük router kimliği', () => {
    expect(compareRoutes(r(null, 0, []), r('as2', 300, [1]))).toBeLessThan(0);
    expect(compareRoutes(r('as5', 200, [1, 2, 3]), r('as4', 100, [1]))).toBeLessThan(0);
    expect(compareRoutes(r('as5', 100, [1]), r('as4', 100, [1, 2]))).toBeLessThan(0);
    expect(compareRoutes(r('as4', 100, [1, 2]), r('as5', 100, [3, 4]))).toBeLessThan(0);
  });

  it('en uzun önek eşleşmesi /25 önekini /24 önekinin önüne koyar', () => {
    const hit = lookup([
      { prefix: PREFIX, routes: [r('as4', 50, [1])] },
      { prefix: '203.0.113.0/25', routes: [r('as5', 50, [2, 3])] },
    ]);
    expect(hit?.prefix).toBe('203.0.113.0/25');
  });

  it('AS_PATH uzatma ve LOCAL_PREF yolu değiştirir', () => {
    expect(build({ ...BGP_LESSON, prepend: { as2: 2, as3: 0 } }).route).toEqual(['as6', 'as5', 'as3', 'as1']);
    expect(build(withPrefer(BGP_LESSON, 'as6', 'as5')).route).toEqual(['as6', 'as5', 'as3', 'as1']);
    // Uzatma LOCAL_PREF'i yenemez: as6 as4'ü tercih ederse uzun yol yine seçilir.
    expect(build({ ...withPrefer(BGP_LESSON, 'as6', 'as4'), prepend: { as2: 3, as3: 0 } }).route).toEqual(['as6', 'as4', 'as2', 'as1']);
    // as4 eşini tercih ederse kendi trafiği as5 üzerinden gider.
    const t = build(withPrefer(BGP_LESSON, 'as4', 'as5')).final.as4[0]?.routes[0];
    expect(t?.from).toBe('as5');
  });

  it('iki eş birbirini tercih edemez; yeni seçim karşı tarafınkini sıfırlar', () => {
    const p = withPrefer(withPrefer(BGP_LESSON, 'as4', 'as5'), 'as5', 'as4');
    expect(p.prefer.as4).toBeNull();
    expect(p.prefer.as5).toBe('as4');
    expect(withPrefer(withPrefer(BGP_LESSON, 'as4', 'as2'), 'as5', 'as4').prefer.as4).toBe('as2');
  });

  it('/25 duyuran AS, kim olursa olsun ping trafiğini kendine çeker', () => {
    for (const by of HIJACKERS) expect(build({ ...BGP_LESSON, hijack: { by, len: 25 } }).route.at(-1)).toBe(by);
    expect(build({ ...BGP_LESSON, hijack: { by: 'as3', len: 24 } }).route).toEqual(['as6', 'as5', 'as3']);
  });
});

describe('BGP deneyinin bütün ayarları', () => {
  it('her ayarda ağ yakınsar, ping döngüye girmez; ele geçirme yoksa ping önek sahibine varır', () => {
    const problems: string[] = [];
    allRuns().forEach((run, i) => {
      const end = run.route.at(-1);
      if (!run.params.hijack && end !== OWNER) problems.push(`${i} ${run.route.join('>')}`);
      if (new Set(run.route).size !== run.route.length) problems.push(`${i} döngü`);
    });
    expect(ALL.length).toBeGreaterThan(15000);
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120000);

  it('tablolardaki her yol vadisizdir ve kendi numarasını taşımaz', () => {
    const problems: string[] = [];
    allRuns().forEach((run, i) => {
      for (const a of ASES)
        for (const e of run.final[a])
          for (const route of e.routes) {
            if (route.from === null) continue;
            if (route.path.includes(ASN[a])) problems.push(`${i} ${a} döngülü yol`);
            if (!valleyFree(a, route.path)) problems.push(`${i} ${a} ${route.path.join(' ')}`);
          }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120000);

  it('kopan bağlantıdan mesaj ya da ping geçmez ve hiçbir yol onu kullanmaz', () => {
    const problems: string[] = [];
    allRuns().forEach((run, i) => {
      const l = run.params.broken;
      if (!l) return;
      const at = run.waves.findIndex((w) => w.kind === 'break');
      run.waves.slice(at).forEach((w, j) => {
        if (w.hops.some((h) => h.link === l)) problems.push(`${i} dalga ${at + j}`);
      });
      for (const a of linkEnds(l)) for (const e of run.final[a]) if (e.routes.some((r) => r.from !== null && linkOf(a, r.from) === l)) problems.push(`${i} ${a} tablo`);
      for (let k = 1; k < run.route.length; k++) if (linkOf(run.route[k - 1] as AsId, run.route[k] as AsId) === l) problems.push(`${i} ping`);
    });
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120000);

  it('her evrenin son UPDATE dalgası yakınsar, öncekiler yakınsamaz; ping her adımda yolun bir sonraki AS\'ine gider', () => {
    const problems: string[] = [];
    allRuns().forEach((run, i) => {
      const updates = run.waves.filter((w) => w.kind === 'update');
      for (const phase of ['start', 'break', 'hijack'] as const) {
        const ws = updates.filter((w) => w.phase === phase);
        ws.forEach((w, j) => {
          if (w.settled !== (j === ws.length - 1)) problems.push(`${i} ${phase} ${j}`);
          if (w.round !== j + 1) problems.push(`${i} ${phase} tur ${j}`);
        });
      }
      const data = run.waves.filter((w) => w.kind === 'data').flatMap((w) => w.hops.map((h) => `${h.from}>${h.to}`));
      const want = run.route.slice(1).map((to, k) => `${run.route[k]}>${to}`);
      if (data.join() !== want.join()) problems.push(`${i} ping`);
    });
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120000);

  it('kopma dalgası saatte bağlantıyı kopuk gösterir', () => {
    const pl = planOf(build({ ...BGP_LESSON, broken: 'as2-as4' as LinkId }));
    const at = pl.waves.findIndex((w) => w.kind === 'break');
    expect(brokenAt(pl, at)).toBeNull();
    expect(brokenAt(pl, at + 0.5)).toBe('as2-as4');
    // as4 artık yolu eşinden öğrenir ve 4 AS uzunluğunda; as6 kısa olan as5 yolunu seçer.
    expect(pl.waves.at(-1)?.after.as4[0]?.routes[0]?.from).toBe('as5');
    expect(pl.route).toEqual(['as6', 'as5', 'as3', 'as1']);
  });
});

describe('BGP deneyinin metinleri', () => {
  it('iki dilde aynı anahtarlar', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(bgpLabTexts.en.steps)).toEqual(keys(bgpLabTexts.tr.steps));
    expect(keys(bgpLabTexts.en.controls)).toEqual(keys(bgpLabTexts.tr.controls));
    expect(keys(bgpLabTexts.en.scene)).toEqual(keys(bgpLabTexts.tr.scene));
  });

  it('ayarların bir kısmında her adımın metni iki dilde eksiksiz doluyor', () => {
    const problems: string[] = [];
    ALL.filter((_, i) => i % 11 === 0).forEach((p) => {
      const e = experiment(p);
      if (e.texts.length !== e.timeline.steps.length) problems.push(`${JSON.stringify(p)} adım sayısı`);
      for (const lang of ['tr', 'en'] as const) {
        const t = bgpLabTexts[lang];
        for (const text of e.texts)
          for (const part of [text.title, ...text.body]) {
            const out = renderPart(part, t.steps, NAMES, t.and);
            if (/\{\w+\}|@/.test(out) || STYLE.test(out) || out === part.key) problems.push(`${lang} ${part.key}: ${out}`);
          }
      }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120000);

  it('seçim adımı kazanan yolun nedenini söyler; ele geçirilen ping kaçırıldı diye biter', () => {
    const keysOf = (p: BgpParams) => experiment(p).texts.flatMap((t) => [t.title.key, ...t.body.map((b) => b.key)]);
    expect(keysOf(BGP_LESSON)).toContain('secim-router-id');
    expect(keysOf({ ...BGP_LESSON, prepend: { as2: 1, as3: 0 } })).toContain('secim-length');
    expect(keysOf(withPrefer(BGP_LESSON, 'as6', 'as5'))).toContain('secim-lp');
    const hijacked = experiment({ ...BGP_LESSON, hijack: { by: 'as3', len: 25 } }).texts;
    expect(hijacked.at(-1)?.title.key).toBe('b-kacirildi');
    expect(hijacked.flatMap((t) => t.body.map((b) => b.key))).toContain('secim-dar');
    expect(experiment(BGP_LESSON).texts.at(-1)?.title.key).toBe('b-varir');
  });

  it('kullanıcının ağı öneki kendisi ele geçirirse ping ağdan çıkmaz; başlık kaçırıldı demez', () => {
    for (const len of [24, 25] as const) {
      const last = experiment({ ...BGP_LESSON, hijack: { by: HOME, len } }).texts.at(-1);
      expect(last?.title.key).toBe('b-yerinde');
      expect(last?.body.map((b) => b.key)).toContain('yerinde');
    }
  });

  it('aynı turda gelen iki yoldan seçilmeyenin nedeni de söylenir', () => {
    // Dersin 3. turunda AS64505 iki yolu birden alır; AS64503 yolunu seçer, AS64504 yolunu router kimliği yüzünden seçmez.
    const body = experiment(BGP_LESSON).texts[3]?.body ?? [];
    const mine = body.filter((b) => b.vars?.as === '@as6');
    expect(mine.map((b) => b.key)).toEqual(['ilk-yol', 'korur-router-id', 'politika']);
    expect(mine[0]?.vars?.nb).toBe('@as4');
    expect(mine[1]?.vars?.nb).toBe('@as5');
  });
});
