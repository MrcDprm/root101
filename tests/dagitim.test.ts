import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { dagitimLabTexts } from '../src/i18n/dagitim-deney.ts';
import { DAGITIM_PARTS } from '../src/components/sahneler/DagitimSahnesi.tsx';
import {
  BAR_TAIL,
  barLabelWidth,
  chartMax,
  chartPoints,
  chartTicks,
  COUNTS,
  DAGITIM_NARROW,
  DAGITIM_WIDE,
  DOWN,
  experiment,
  FILE_MBIT,
  frameAt,
  horizonOf,
  LESSON_STAGES,
  lesson,
  limitOf,
  minutesText,
  MODES,
  p2pLimit,
  PEER_BOX,
  PEER_UPS,
  peerPos,
  peerScale,
  PER_ROW,
  progressAt,
  rateOf,
  secondsText,
  SERVER_UP,
  sharesOf,
  snakeOrder,
  textWidth,
  timeOf,
  type Params,
} from '../src/lib/dagitim.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = COUNTS.flatMap((n) => PEER_UPS.map((u) => ({ n, u })));
const L = LESSON_STAGES.find((s) => s.id === 'cs')!.p;

describe('Dağıtım süreleri', () => {
  it('dersin sayıları: tek istemci 100 s, istemci sunucu 1000 s, eşler arası 333 s, 3 kat, sınır 500 s', () => {
    expect(timeOf('cs', { ...L, n: 1 })).toBe(100);
    expect(rateOf('cs', L)).toBe(6);
    expect(timeOf('cs', L)).toBe(1000);
    expect(rateOf('p2p', L)).toBe(18);
    expect(secondsText(timeOf('p2p', L))).toBe('333 s');
    expect(timeOf('cs', L) / timeOf('p2p', L)).toBeCloseTo(3);
    expect(p2pLimit(L.u)).toBe(500);
    expect(minutesText(timeOf('cs', L))).toBe('16.7');
    expect(minutesText(timeOf('p2p', L))).toBe('5.6');
    expect(chartMax()).toBe(3000);
  });

  it('Kurose ve Ross sınırları: istemci sunucu N F bölü us, eşler arası üç alt sınırın en büyüğü', () => {
    for (const p of [...PARAMS, { n: 1, u: 6 as const }, { n: 30, u: 24 as const }]) {
      expect(timeOf('cs', p)).toBeCloseTo(Math.max((p.n * FILE_MBIT) / SERVER_UP, FILE_MBIT / DOWN));
      expect(timeOf('p2p', p)).toBeCloseTo(Math.max(FILE_MBIT / SERVER_UP, FILE_MBIT / DOWN, (p.n * FILE_MBIT) / (SERVER_UP + p.n * p.u)));
      // Eşler arası hiçbir zaman istemci sunucudan yavaş değil ve F bölü u sınırını geçmez.
      expect(timeOf('p2p', p)).toBeLessThanOrEqual(timeOf('cs', p));
      expect(timeOf('p2p', p)).toBeLessThan(p2pLimit(p.u));
    }
  });

  it('darboğaz: tek istemcide indirme, deneyde istemci sunucuda hep sunucu, eşler arasında hep toplam yükleme', () => {
    expect(limitOf('cs', { ...L, n: 1 })).toBe('indirme');
    for (const p of PARAMS) {
      expect(limitOf('cs', p)).toBe('sunucu');
      expect(limitOf('p2p', p)).toBe('toplam');
    }
  });

  it('eşler arasında pay: sunucu payı yükleme hızını aşmaz, eşlerin payı eşlerin yüklemesini aşmaz', () => {
    for (const p of PARAMS) {
      const { fromServer, fromPeers } = sharesOf(p);
      expect(fromServer + fromPeers).toBeCloseTo(rateOf('p2p', p));
      expect(p.n * fromServer).toBeLessThanOrEqual(SERVER_UP + 1e-9);
      expect(p.n * fromPeers).toBeLessThanOrEqual(p.n * p.u + 1e-9);
      expect(fromPeers).toBeGreaterThan(0);
    }
  });

  it('grafik: N 1 ile 30 arası, istemci sunucu doğrusal, eşler arası artan ve sınırın altında; ölçek bütün eğrileri içerir', () => {
    for (const u of PEER_UPS) {
      const cs = chartPoints('cs', u);
      const pp = chartPoints('p2p', u);
      expect(cs.map(([n]) => n)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
      cs.forEach(([n, s]) => expect(s).toBeCloseTo(n * 100));
      pp.forEach(([, s], i) => {
        if (i > 0) expect(s).toBeGreaterThanOrEqual(pp[i - 1]![1] - 1e-9);
        expect(s).toBeLessThan(p2pLimit(u));
      });
      for (const [, s] of [...cs, ...pp]) expect(s).toBeLessThanOrEqual(chartMax());
      expect(p2pLimit(u)).toBeLessThanOrEqual(chartMax());
    }
    expect(chartTicks(3000)).toEqual([0, 1000, 2000, 3000]);
  });
});

describe('Dağıtım zaman çizelgesi', () => {
  it('adım sonunda dağıtım bitmiş; saat adım içinde yalnız ileri akar; en uzun dağıtım adımın sonunda biter', () => {
    for (const stages of [LESSON_STAGES, ...PARAMS.map((p) => experiment(p).stages)]) {
      const horizon = horizonOf(stages);
      expect(horizon).toBe(Math.max(...stages.filter((s) => s.show === 'run').map((s) => timeOf(s.mode, s.p))));
      stages.forEach((s, k) => {
        const end = frameAt(stages, k);
        expect(end.stage).toBe(s);
        if (s.show === 'run') expect(progressAt(s.mode, s.p, end.t)).toBe(1);
        if (k === 0) return;
        let last = -1;
        for (let i = 1; i <= 20; i++) {
          const f = frameAt(stages, k - 1 + i / 20);
          expect(f.step).toBe(k);
          expect(f.t).toBeGreaterThanOrEqual(last);
          last = f.t;
        }
      });
    }
    // Dersin ilk adımında dağıtım yok; saat sıfırda.
    expect(frameAt(LESSON_STAGES, 0).t).toBe(0);
  });
});

describe('İstemci sunucu dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/istemci-sunucu/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('mdx her adımı ve her parçayı anlatır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of DAGITIM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    for (const text of [tr, en]) {
      for (const s of ['100 s', '1000 s', '333 s', '500 s', '3000 s', '180 Mbit/s', '18 Mbit/s', '6 Mbit/s']) expect(text).toContain(s);
    }
    expect(tr).toContain('16,7 dakika');
    expect(tr).toContain('5,6 dakika');
    expect(tr).toContain('3 kat hızlı');
    expect(en).toContain('16.7 minutes');
    expect(en).toContain('5.6 minutes');
    expect(en).toContain('3 times faster');
    expect(SERVER_UP + L.n * L.u).toBe(180);
    // Çözümlü soru: 1000 oyuncu, dosya 8000 Mbit, sunucu 1000 Mbit/s, oyuncu 10 Mbit/s yükler, 100 Mbit/s indirir.
    const cs = Math.max((1000 * 8000) / 1000, 8000 / 100);
    const pp = Math.max(8000 / 1000, 8000 / 100, (1000 * 8000) / (1000 + 1000 * 10));
    expect(cs).toBe(8000);
    expect(Math.round(pp)).toBe(727);
    expect(Math.round(cs / pp)).toBe(11);
    for (const text of [tr, en]) for (const s of ['8000 s', '727 s', '11000 Mbit/s', '200 s', '600 s']) expect(text).toContain(s);
  });
});

describe('İstemci sunucu deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = dagitimLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    expect(keysOf(b.controls.cols)).toEqual(keysOf(a.controls.cols));
    expect(keysOf(b.scene.modes)).toEqual(keysOf(a.scene.modes));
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
          const s = dagitimLabTexts[lang];
          const r = renderText(x, s.steps, {}, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(dagitimLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin süresini ve oranını söyler', () => {
    for (const p of PARAMS) {
      const [cs, pp, grafik] = experiment(p).texts.map((x) => renderText(x, dagitimLabTexts.tr.steps, {}, 've').metin);
      expect(cs).toContain(secondsText(timeOf('cs', p)));
      expect(pp).toContain(secondsText(timeOf('p2p', p)));
      expect(grafik).toContain(`${Math.round((timeOf('cs', p) / timeOf('p2p', p)) * 10) / 10} kat`);
      expect(grafik).toContain(secondsText(p2pLimit(p.u)));
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint } = dagitimLabTexts[lang];
      const all = [hint, c.n, c.u, c.unit, c.now, c.table, ...Object.values(c.cols), s.server, s.file, s.up, s.clock, s.done, s.perPeer, s.axisN, s.axisT, s.limit, ...Object.values(s.modes)];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İstemci sunucu sahnesi', () => {
  it('alıcılar kutularının içinde, birbirine ve sunucuya değmez; yılan sırasında ardışık eşler komşudur', () => {
    const problems: string[] = [];
    for (const v of [DAGITIM_WIDE, DAGITIM_NARROW])
      for (const n of [1, ...COUNTS]) {
        const k = peerScale(v, n);
        const half = (PEER_BOX.w / 2) * k;
        const ps = Array.from({ length: n }, (_, i) => peerPos(v, n, i));
        const [bx, by, bw, bh] = v.peers;
        for (const [x, y] of ps) {
          if (x - half < bx || x + half > bx + bw || y - PEER_BOX.top * k < by || y + PEER_BOX.bottom * k > by + bh) problems.push(`${v.width} ${n} dışarıda ${x} ${y}`);
          if (x - half < v.server[0] + 40) problems.push(`${v.width} ${n} sunucuya yakın`);
        }
        ps.forEach((a, i) =>
          ps.slice(i + 1).forEach((b) => {
            if (Math.abs(a[0] - b[0]) < 2 * half + 4 && Math.abs(a[1] - b[1]) < (PEER_BOX.top + PEER_BOX.bottom) * k + 4) problems.push(`${v.width} ${n} çakışma`);
          }),
        );
        // Üst satırın ilerleme çubuğu ile alt satırın ekranı arasında en az 16 birim boşluk kalır; yoksa satırlar sıkışık görünür.
        const rows = Math.ceil(n / PER_ROW);
        if (rows > 1 && bh / Math.max(rows, 2) - (PEER_BOX.top + PEER_BOX.bottom) * k < 16) problems.push(`${v.width} ${n} sıkışık satırlar`);
        const order = snakeOrder(n);
        expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
        const cw = bw / PER_ROW;
        const rh = bh / Math.max(Math.ceil(n / PER_ROW), 2);
        order.slice(1).forEach((b, j) => {
          const [x1, y1] = ps[order[j]!]!;
          const [x2, y2] = ps[b]!;
          if (Math.hypot(x2 - x1, y2 - y1) > Math.hypot(cw, rh) + 1) problems.push(`${v.width} ${n} uzak komşu ${order[j]} ${b}`);
        });
      }
    expect(problems).toEqual([]);
  });

  it('kutular sahneye sığar, yazılar yerlerine sığar; telefonda sahne kısa kalır', () => {
    const problems: string[] = [];
    for (const v of [DAGITIM_WIDE, DAGITIM_NARROW]) {
      const paper = v.bars[1] - 8;
      const [cx, cy, cw, ch] = v.chart;
      if (cx + cw > v.width || cy + ch + 27 > paper || cy - 8 - v.font < 0) problems.push(`${v.width} grafik`);
      if (v.peers[1] + v.peers[3] + 16 > paper) problems.push(`${v.width} hız yazısı`);
      if (v.bars[0] + v.bars[2] > v.width || v.bars[1] + v.bars[3] > v.height) problems.push(`${v.width} çubuklar`);
      for (const lang of LANGS) {
        const s = dagitimLabTexts[lang].scene;
        for (const m of MODES) if (textWidth(s.modes[m], v.font) + 12 > barLabelWidth(v)) problems.push(`${lang} ${v.width} ${s.modes[m]}`);
        // En uzun süre yazısı çubuğun sağına sığar.
        const longest = secondsText(Math.max(...PARAMS.map((p) => timeOf('cs', p))));
        if (textWidth(longest, v.font - 1) + 8 > BAR_TAIL) problems.push(`${lang} ${v.width} süre`);
        if (textWidth(s.axisN, v.font - 2) > cw) problems.push(`${lang} ${v.width} eksen`);
        if (textWidth(s.file, v.font - 2) / 2 > v.server[0]) problems.push(`${lang} ${v.width} dosya`);
        if (textWidth(s.up.replace('{rate}', String(SERVER_UP)), v.font - 2) / 2 > v.server[0] + 4) problems.push(`${lang} ${v.width} yükleme`);
      }
    }
    expect(problems).toEqual([]);
    // 375 piksel genişliğinde, 667 yüksekliğinde bir telefonda sahne kutusu yaklaşık 290 birim gösterir.
    expect(DAGITIM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
