import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { surecLabTexts } from '../src/i18n/surec-deney.ts';
import { SUREC_PARTS } from '../src/components/sahneler/SurecSahnesi.tsx';
import {
  ALL_PARAMS,
  bursts,
  cellX,
  chipAt,
  DISK_TICKS,
  EDGE,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  MAX_TICKS,
  MOVES,
  ms,
  PROCS,
  rowY,
  simulate,
  STATES,
  SUREC_NARROW,
  SUREC_WIDE,
  textWidth,
  visible,
  type Box,
  type Params,
  type State,
  type SurecLayout,
} from '../src/lib/surec.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.disk}-${p.cores}`;

describe('Süreç benzetimi', () => {
  it('elle hesaplanan sonuçlar: bitiş, süre ve boş çekirdek', () => {
    const want: Record<string, [Record<string, number>, number, number]> = {
      'yok-1': [{ A: 8, B: 9, C: 6 }, 9, 0],
      'kisa-1': [{ A: 8, B: 9, C: 6 }, 9, 0],
      'uzun-1': [{ A: 10, B: 7, C: 6 }, 10, 1],
      'yok-2': [{ A: 5, B: 3, C: 4 }, 5, 1],
      'kisa-2': [{ A: 6, B: 3, C: 4 }, 6, 3],
      'uzun-2': [{ A: 10, B: 3, C: 4 }, 10, 11],
    };
    for (const p of ALL_PARAMS) {
      const r = simulate(p);
      expect([{ ...r.finish }, r.total, r.idle], key(p)).toEqual(want[key(p)]);
      expect(r.total).toBeLessThanOrEqual(MAX_TICKS);
    }
    expect(simulate({ disk: 'kisa', cores: 1 }).ready).toEqual({ A: 2, B: 6, C: 4 });
  });

  it('her ayarda kurallar: işler tamamlanır, çekirdek sayısı aşılmaz, hazır süreç varken çekirdek boş kalmaz', () => {
    for (const p of ALL_PARAMS) {
      const r = simulate(p);
      const tag = key(p);
      const work = { A: 0, B: 0, C: 0 } as Record<string, number>;
      const wait = { A: 0, B: 0, C: 0 } as Record<string, number>;
      let idle = 0;
      r.ticks.forEach((row, k) => {
        const running = row.filter((s) => s === 'calisiyor').length;
        expect(running, `${tag} ${k}`).toBeLessThanOrEqual(p.cores);
        if (row.includes('hazir')) expect(running, `${tag} ${k} boş çekirdek`).toBe(p.cores);
        idle += p.cores - running;
        PROCS.forEach((x, i) => {
          if (row[i] === 'calisiyor') work[x]!++;
          if (row[i] === 'bekliyor') wait[x]!++;
          expect(row[i]).not.toBe('yeni');
        });
      });
      expect(idle, tag).toBe(r.idle);
      for (const x of PROCS) expect(work[x], `${tag} ${x}`).toBe(bursts(p, x).reduce((a, b) => a + b, 0));
      expect(wait.A, tag).toBe(DISK_TICKS[p.disk]);
      expect([wait.B, wait.C]).toEqual([0, 0]);
    }
  });

  it('süresi dolan süreç yalnız boş çekirdek kalmadıysa sırayı bırakır', () => {
    for (const p of ALL_PARAMS) {
      const moves = simulate(p).moves;
      // Sırayı bırakan süreç aynı anda yeniden seçiliyorsa boş bir çekirdek vardı demektir; o zaman bırakmamalıydı.
      for (const m of moves.filter((x) => x.kind === 'sure'))
        expect(moves.some((x) => x.kind === 'secildi' && x.proc === m.proc && x.at === m.at), `${p.disk}-${p.cores} ${m.proc} ${m.at}`).toBe(false);
    }
    // Tek çekirdekte A'nın uzun diskli ayarda süresi dolar ve sıra B'ye geçer.
    expect(simulate({ disk: 'uzun', cores: 1 }).moves.filter((x) => x.kind === 'sure').length).toBeGreaterThan(0);
  });

  it('her durum değişikliği geçerli bir geçiştir ve geçiş listesinde yer alır', () => {
    for (const p of ALL_PARAMS) {
      const r = simulate(p);
      const at = (k: number, i: number): State => (k < 0 ? 'yeni' : k >= r.total ? 'bitti' : r.ticks[k]![i]!);
      for (let k = 0; k <= r.total; k++)
        PROCS.forEach((x, i) => {
          const kinds = r.moves.filter((m) => m.at === k && m.proc === x).map((m) => m.kind);
          // Geçişler sırayla uygulanınca önceki dilimin durumundan bu dilimin durumuna gelinir.
          let s = at(k - 1, i);
          for (const kind of kinds) {
            expect(EDGE[kind][0], `${key(p)} ${k} ${x} ${kind}`).toBe(s);
            s = EDGE[kind][1];
          }
          expect(s, `${key(p)} ${k} ${x}`).toBe(at(k, i));
        });
    }
  });

  it('ders adımları: kabul, disk isteği, süre dolması ve çıkış sırayla görünür', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'kabul', 'gc', 'sure', 'bitis', 'iki-cekirdek']);
    const end = (id: string) => visible(LESSON_STAGES.find((s) => s.id === id)!, 1);
    expect(visible(LESSON_STAGES[0]!, 1).states).toEqual(['yeni', 'yeni', 'yeni']);
    expect(end('kabul').states).toEqual(['calisiyor', 'hazir', 'hazir']);
    // Her adım kendi geçişleriyle biter; kabul adımında sınırda geçiş olmasa da kabul ve seçim yanık kalır.
    for (const s of LESSON_STAGES.slice(1)) expect(end(s.id).moves.length, s.id).toBeGreaterThan(0);
    expect(end('kabul').moves.map((m) => m.kind)).toEqual(['kabul', 'kabul', 'kabul', 'secildi']);
    expect(end('gc').states).toEqual(['bekliyor', 'calisiyor', 'hazir']);
    expect(end('gc').moves.map((m) => m.proc + m.kind)).toEqual(['Agc', 'Bsecildi']);
    expect(end('sure').states).toEqual(['hazir', 'hazir', 'calisiyor']);
    expect(end('sure').moves.map((m) => m.proc + m.kind)).toEqual(['Auyandi', 'Bsure', 'Csecildi']);
    expect(end('bitis')).toMatchObject({ done: true, states: ['bitti', 'bitti', 'bitti'] });
    expect(end('iki-cekirdek').done).toBe(true);
    // Adımın ortasında geçişler söner, sınırda yeniden yanar.
    const mid = LESSON_STAGES.find((s) => s.id === 'bitis')!;
    expect(visible(mid, 0.1).moves.length).toBe(3);
    expect(visible(mid, 0.16).moves.length).toBe(0);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ disk: 'uzun', cores: 2 }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          const t = visible(fr.stage, fr.q).t;
          expect(t).toBeGreaterThanOrEqual(last);
          last = t;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('Süreç dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/09-surecler/surec/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of SUREC_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki ve çözümlü sorudaki sayılar benzetimden gelir', () => {
    const one = simulate({ disk: 'kisa', cores: 1 });
    const two = simulate({ disk: 'kisa', cores: 2 });
    const long = simulate({ disk: 'uzun', cores: 1 });
    for (const text of [tr, en]) {
      const f = front(text);
      for (const x of PROCS) expect(f.adimlar.bitis!.metin).toContain(`${ms(one.finish[x])} ms`);
      expect(f.adimlar['iki-cekirdek']!.metin).toContain(`${ms(two.total)} ms`);
      expect(f.adimlar['iki-cekirdek']!.metin).toContain(`${ms(two.idle)} ms`);
      expect(f.adimlar.sure!.metin).toContain(String(ms(2)));
      const c = f.cozumluSoru.cevap;
      expect(c).toContain(`${ms(long.total)} ms`);
      expect(c).toContain(`${ms(long.idle)} ms`);
      for (const x of PROCS) expect(c).toContain(String(ms(long.finish[x])));
    }
  });

  it('sorularda doğru cevap: bekliyor, kuyruğun sonu, bir süreç, hazır', () => {
    for (const [text, answers] of [
      [tr, ['Bekliyor', 'kuyruğunun sonuna', 'Bir', 'Hazır']],
      [en, ['Waiting', 'end of the ready queue', 'One', 'Ready']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Süreç deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = surecLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['states', 'moves', 'legend', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['disks', 'coreNames'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = surecLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(surecLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sayılarını söyler', () => {
    for (const lang of LANGS) {
      const s = surecLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const [a, b] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
        expect(a).toContain(lang === 'tr' ? (p.cores === 1 ? 'Tek çekirdek' : 'İki çekirdek') : p.cores === 1 ? 'one core' : 'two cores');
        if (p.disk !== 'yok') expect(a).toContain(`${ms(DISK_TICKS[p.disk])} ms`);
        // Hesap süreleri de benzetimdeki işlem dilimlerinden gelir.
        const a1 = ms(bursts(p, 'A')[0]!);
        const [bb, cc] = [ms(bursts(p, 'B')[0]!), ms(bursts(p, 'C')[0]!)];
        expect(a).toContain(lang === 'tr' ? `${a1} ms hesap` : `for ${a1} ms`);
        if (p.disk !== 'yok') expect(a).toContain(`${ms(bursts(p, 'A')[1]!)} ms`);
        expect(a).toContain(lang === 'tr' ? `B ${bb}, C ${cc} ms` : `B computes for ${bb} ms, C for ${cc} ms`);
        for (const x of PROCS) expect(b).toContain(`${ms(r.finish[x])} ms`);
        expect(b).toContain(`${ms(r.total)} ms`);
        if (r.idle > 0) expect(b).toContain(`${ms(r.idle)} ms`);
        else expect(b).toContain(lang === 'tr' ? 'hiç boş kalmaz' : 'never idle');
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = surecLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Süreç sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [SUREC_WIDE, SUREC_NARROW] as SurecLayout[])
      for (const lang of LANGS) {
        const s = surecLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        if (v.diagram[3] > v.chart[2] || v.chart[3] > v.footY - fs || v.chart[1] > v.width) problems.push(`${tag} paneller`);
        // Durum kutuları şemada, birbirine binmiyor; ad ve üç pul kutuya sığıyor.
        for (const st of STATES) {
          const b = v.boxes[st];
          if (!inside(b, v.diagram)) problems.push(`${tag} ${st} şemanın dışında`);
          if (b[3] + 4 > v.statusY - fs) problems.push(`${tag} ${st} durum satırına biner`);
          if (textWidth(s.states[st], fs - 1) > b[1] - b[0] - 8) problems.push(`${tag} ${s.states[st]} sığmaz`);
          const first = chipAt(v, b, 0);
          const last = chipAt(v, b, 2);
          if (first.x - v.chip < b[0] + 3 || last.x + v.chip > b[1] - 3 || first.y + v.chip > b[3] - 2) problems.push(`${tag} ${st} pulları taşar`);
          if (first.y - v.chip < b[2] + v.pad + fs - 2 + 2) problems.push(`${tag} ${st} pulları ada biner`);
          for (const o of STATES) if (o < st && overlap(b, v.boxes[o])) problems.push(`${tag} ${st} ${o} üst üste`);
        }
        // Durum satırı: zaman ve her dilim sınırındaki geçişler.
        for (const p of ALL_PARAMS) {
          const r = simulate(p);
          for (let k = 0; k <= r.total; k++) {
            const groups = MOVES.map((m) => [m, r.moves.filter((x) => x.at === k && x.kind === m).map((x) => x.proc)] as const).filter(([, ps]) => ps.length);
            const line = `${fill(s.time, { t: ms(k) })}   ${groups.map(([m, ps]) => `${s.moves[m]}: ${ps.join(', ')}`).join('; ')}`;
            if (v.diagram[0] + v.pad + textWidth(line, fs - 1) > v.diagram[1] - 4) problems.push(`${tag} ${key(p)} ${k}: ${line}`);
          }
        }
        if (textWidth(s.waiting, fs - 1) > v.diagram[1] - v.diagram[0] - 2 * v.pad) problems.push(`${tag} bekleme yazısı`);
        // Grafik: başlık ve renk açıklaması aynı satırda, satırlar ve özet kutuda.
        const C = v.chart;
        const legendW = (['calisiyor', 'hazir', 'bekliyor'] as const).reduce((a, k) => a + fs - 2 + 4 + s.legend[k].length * (fs - 2) * 0.6 + 10, 0) - 10;
        if (C[0] + v.pad + textWidth(s.chart, fs) + 12 > C[1] - v.pad - legendW) problems.push(`${tag} başlık açıklamaya biner`);
        if (rowY(v, C, 5) + 4 > C[3]) problems.push(`${tag} özet kutunun dışında`);
        const [g0] = cellX(v, 0);
        const [, g1] = cellX(v, MAX_TICKS - 1);
        if (g1 > C[1] - v.pad + 0.01 || g0 - C[0] - v.pad < textWidth('A', fs) + 4) problems.push(`${tag} hücreler`);
        if (textWidth(`${ms(MAX_TICKS)} ms`, fs - 2) / 2 + textWidth(String(ms(MAX_TICKS - 2)), fs - 2) / 2 + 4 > (g1 - g0) / (MAX_TICKS / 2)) problems.push(`${tag} eksen yazıları`);
        for (const p of ALL_PARAMS) {
          const r = simulate(p);
          const f = PROCS.map((x) => `${x} ${ms(r.finish[x])} ms`).join(', ');
          const line = fill(s.summary, { f, i: ms(r.idle) });
          if (C[0] + v.pad + textWidth(line, fs - 1) > C[1] - 4) problems.push(`${tag} özet: ${line}`);
        }
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(SUREC_NARROW.height).toBeLessThanOrEqual(290);
  });
});
