import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Sayfa değiştirme: bellek dolunca sayfa hatasında bir sayfa çıkarılır. FIFO en önce geleni, LRU en uzun süredir
// kullanılmayanı, en iyi algoritma, yani OPT, en geç yeniden kullanılacak olanı çıkarır. OPT geleceği bilmeyi
// gerektirdiği için yalnız karşılaştırma ölçüsüdür. Eşitlikte, yani hiç kullanılmayacak birden çok sayfa varsa, ilk
// çerçevedeki çıkar. Başvuru dizisi FIFO'da çerçeve artınca hatanın da arttığı Belady anomalisini gösterir.

export const REFS: readonly number[] = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
export const ALGOS = ['fifo', 'lru', 'opt'] as const;
export type Algo = (typeof ALGOS)[number];
export const FRAME_COUNTS = ['3', '4'] as const;
export type FrameCount = (typeof FRAME_COUNTS)[number];
export type Params = { readonly algoritma: Algo; readonly cerceve: FrameCount };
export const ALL_PARAMS: readonly Params[] = ALGOS.flatMap((algoritma) => FRAME_COUNTS.map((cerceve) => ({ algoritma, cerceve })));

export interface Slot {
  readonly page: number;
  // Geldiği ve son kullanıldığı başvuru.
  readonly loaded: number;
  readonly used: number;
}
export interface Step {
  readonly page: number;
  readonly fault: boolean;
  // Bu başvuruda kullanılan, doldurulan ya da değiştirilen çerçeve.
  readonly frame: number;
  readonly victim: number | null;
  // Karar anındaki çerçeveler ve başvurudan sonraki çerçeveler.
  readonly before: readonly (Slot | null)[];
  readonly after: readonly (Slot | null)[];
}
// Sayfanın t anından sonraki ilk kullanımı; hiç kullanılmayacaksa sonsuz. Dizi verilmezse dersin dizisi.
export const nextUse = (page: number, t: number, refs: readonly number[] = REFS) => {
  const i = refs.indexOf(page, t + 1);
  return i < 0 ? Infinity : i;
};
export function victimOf(frames: readonly Slot[], algo: Algo, t: number, refs: readonly number[] = REFS): number {
  const score = (s: Slot) => (algo === 'fifo' ? -s.loaded : algo === 'lru' ? -s.used : nextUse(s.page, t, refs));
  // En yüksek puan çıkar; eşitlikte ilk çerçeve.
  return frames.reduce((best, s, i) => (score(s) > score(frames[best]!) ? i : best), 0);
}
export function simulate(p: Params): Step[] {
  let frames: (Slot | null)[] = Array.from({ length: Number(p.cerceve) }, () => null);
  return REFS.map((page, t) => {
    const before = frames;
    let frame = frames.findIndex((s) => s?.page === page);
    const fault = frame < 0;
    let victim: number | null = null;
    if (fault) {
      frame = frames.indexOf(null);
      if (frame < 0) {
        frame = victimOf(frames as Slot[], p.algoritma, t);
        victim = frames[frame]!.page;
      }
      frames = frames.map((s, i) => (i === frame ? { page, loaded: t, used: t } : s));
    } else frames = frames.map((s, i) => (i === frame ? { ...s!, used: t } : s));
    return { page, fault, frame, victim, before, after: frames };
  });
}
export const faultsOf = (p: Params) => simulate(p).filter((x) => x.fault).length;

const P = (algoritma: Algo, cerceve: FrameCount): Params => ({ algoritma, cerceve });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('fifo', '3') },
  { id: 'fifo3', show: 'calisma', p: P('fifo', '3') },
  { id: 'fifo4', show: 'calisma', p: P('fifo', '4') },
  { id: 'lru', show: 'calisma', p: P('lru', '4') },
  { id: 'opt', show: 'calisma', p: P('opt', '4') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return { title: part('b-hazir'), body: [part('hazir', { list: REFS.join('|'), c: p.cerceve }), part(`hazir-${p.algoritma}`)] };
  const f = faultsOf(p);
  const body = [part('sonuc', { f, n: REFS.length, c: p.cerceve })];
  // Aynı algoritmanın öbür çerçeve sayısıyla karşılaştırma; FIFO'da Belady anomalisi.
  const other = p.cerceve === '3' ? '4' : '3';
  const g = faultsOf({ ...p, cerceve: other });
  const [f3, f4] = p.cerceve === '3' ? [f, g] : [g, f];
  body.push(part(f4 > f3 ? 'sonuc-belady' : 'sonuc-normal', { a: f3, b: f4 }));
  if (p.algoritma !== 'opt') body.push(part('sonuc-opt', { o: faultsOf({ algoritma: 'opt', cerceve: p.cerceve }) }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const n = Number(p.cerceve);
  // Sayfaların renkleri: 1-4 süreç renkleri, 5 gri.
  const owner = (page: number) => page % 5;

  // Çerçeve satırları: her başvuru bir sütun; gelecekteki sütunlar çizilmez.
  const rows = Array.from({ length: n }, (_, f) => ({
    label: { key: 'degistirme.cerceve', vars: { f } } as Txt,
    cells: s.map((x, t): MemCell => {
      if (t >= k) return { w: 1, text: '', owner: null, mark: null, hidden: true };
      const slot = x.after[f];
      const loaded = x.fault && x.frame === f;
      const mark: MemCell['mark'] = t === k - 1 && x.frame === f ? (x.fault ? 'new' : 'ok') : loaded ? 'miss' : null;
      return { w: 1, text: slot ? String(slot.page) : '', owner: slot ? owner(slot.page) : null, mark };
    }),
  }));

  // Karar tablosu: başvurudan önceki çerçeveler ve algoritmanın ölçütü.
  const before = cur ? cur.before : Array.from({ length: n }, () => null);
  const t = k - 1;
  const measure = (slot: Slot): string => {
    if (p.algoritma === 'fifo') return String(slot.loaded + 1);
    if (p.algoritma === 'lru') return String(slot.used + 1);
    const u = nextUse(slot.page, t);
    return u === Infinity ? '-' : String(u + 1);
  };
  const note: Txt | null =
    cur === null
      ? null
      : !cur.fault
        ? { key: 'degistirme.notIsabet', vars: { p: cur.page } }
        : cur.victim === null
          ? { key: 'degistirme.notBos', vars: { f: cur.frame } }
          : { key: `degistirme.notCikti.${p.algoritma}`, vars: { v: cur.victim } };
  const event: Txt | null =
    cur === null
      ? null
      : !cur.fault
        ? { key: 'degistirme.evIsabet', vars: { p: cur.page, f: cur.frame } }
        : cur.victim === null
          ? { key: 'degistirme.evBos', vars: { p: cur.page, f: cur.frame } }
          : { key: 'degistirme.evCikti', vars: { p: cur.page, v: cur.victim, f: cur.frame } };
  const faults = shown.filter((x) => x.fault).length;
  return {
    owners: ['5', '1', '2', '3', '4'],
    addr: {
      title: { key: 'degistirme.baslik' },
      op: cur ? { key: 'degistirme.basvuru', vars: { k } } : null,
      fields: cur ? [{ name: { key: 'degistirme.sayfa' }, value: String(cur.page), tone: 0 }] : [],
      result: cur === null ? null : !cur.fault ? { key: 'degistirme.isabet', vars: { f: cur.frame } } : { key: 'degistirme.hata' },
      mark: cur === null ? null : cur.fault ? 'miss' : 'ok',
    },
    mmu: {
      title: { key: `degistirme.algo.${p.algoritma}` },
      cols: [{ key: 'degistirme.cerceveSutun' }, { key: 'degistirme.sayfa' }, { key: `degistirme.olcut.${p.algoritma}` }],
      rows: before.map((slot, f) => [String(f), slot ? String(slot.page) : '-', slot ? measure(slot) : '-']),
      hit: cur === null ? null : cur.frame,
      mark: cur === null ? null : cur.fault ? 'miss' : 'ok',
      note,
    },
    memory: { title: { key: 'degistirme.bellek', vars: { c: n } }, rows },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: String(x.page), mark: x.fault ? 'miss' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'degistirme.sayac', vars: { f: faults, h: k - faults } }],
    },
    time: k,
    event,
    summary: done ? { key: 'degistirme.bitti', vars: { f: faultsOf(p), n: s.length } } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: 'sonuc', vars: { f: faultsOf(p) } };
}

export const degistirmeDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'algoritma', options: ALGOS },
    { key: 'cerceve', options: FRAME_COUNTS },
  ],
  cell: cellOf,
};
