import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Günlüklü dosya sistemi: bir dosyaya blok eklemek üç yazma ister; veri bitmap'i B, inode I ve veri bloğu D. Yazmaların
// arasında güç kesilirse disk tutarsız kalabilir. Günlüklü dosya sistemi değişikliği önce günlüğe yazar ve sonuna bir
// kesinleşme kaydı, TxE, ekler; ancak ondan sonra blokları yerlerine yazar. Çöküşten sonra kesinleşmiş işlem günlükten
// yeniden oynatılır, kesinleşmemiş olan atılır. Tam günlük veriyi de günlüğe yazar; sıralı metaveri günlüğü veriyi
// önce yerine yazar ve günlüğe yalnız B ile I'yı koyar. Günlük yoksa kurtarma için fsck bütün diski tarar.

export const MODES = ['yok', 'meta', 'tam'] as const;
export type Mode = (typeof MODES)[number];
export const CRASHES = ['yok', 'erken', 'gec'] as const;
export type Crash = (typeof CRASHES)[number];
export type Params = { readonly mod: Mode; readonly cokme: Crash };
export const ALL_PARAMS: readonly Params[] = MODES.flatMap((mod) => CRASHES.map((cokme) => ({ mod, cokme })));

export const BLOCKS = ['B', 'I', 'D'] as const;
export type Block = (typeof BLOCKS)[number];
export type Rec = Block | 'TxB' | 'TxE';
export interface Write {
  readonly rec: Rec;
  readonly where: 'yer' | 'gunluk';
}
const J = (rec: Rec): Write => ({ rec, where: 'gunluk' });
const W = (rec: Rec): Write => ({ rec, where: 'yer' });
// Her modun yazma sırası.
export const WRITES: Readonly<Record<Mode, readonly Write[]>> = {
  yok: [W('B'), W('I'), W('D')],
  meta: [W('D'), J('TxB'), J('I'), J('B'), J('TxE'), W('I'), W('B')],
  tam: [J('TxB'), J('I'), J('B'), J('D'), J('TxE'), W('I'), W('B'), W('D')],
};
// Günlüğün kayıtları, sırayla; günlüksüz modda yok.
export const JOURNAL: Readonly<Record<Mode, readonly Rec[]>> = {
  yok: [],
  meta: ['TxB', 'I', 'B', 'TxE'],
  tam: ['TxB', 'I', 'B', 'D', 'TxE'],
};
// Çöküşten önce yapılan yazma sayısı: erken, kesinleşme kaydından önce; geç, kesinleşmeden ve ilk yerine yazmadan sonra.
// Günlüksüz modda erken ilk, geç ikinci yazmadan sonradır.
export function crashAfter(p: Params): number {
  const w = WRITES[p.mod];
  if (p.cokme === 'yok') return w.length;
  if (p.mod === 'yok') return p.cokme === 'erken' ? 1 : 2;
  const txe = w.findIndex((x) => x.rec === 'TxE');
  return p.cokme === 'erken' ? txe : txe + 2;
}

export type Outcome = 'yeni' | 'eski' | 'fsck' | 'cop';
export type StepKind = 'yaz' | 'cokme' | 'kurtarma';
export interface State {
  // Yerindeki blokların hali ve günlüğe yazılmış kayıtlar.
  readonly place: Readonly<Record<Block, 'eski' | 'yeni'>>;
  readonly journal: readonly Rec[];
  // Günlük atıldı mı.
  readonly dropped: boolean;
}
export interface Step {
  readonly kind: StepKind;
  readonly write: Write | null;
  readonly state: State;
  // Kurtarmada yapılan iş.
  readonly action: 'oynat' | 'at' | 'fsck' | null;
}

export function simulate(p: Params): Step[] {
  const n = crashAfter(p);
  let state: State = { place: { B: 'eski', I: 'eski', D: 'eski' }, journal: [], dropped: false };
  const steps: Step[] = [];
  for (const w of WRITES[p.mod].slice(0, n)) {
    state =
      w.where === 'gunluk'
        ? { ...state, journal: [...state.journal, w.rec] }
        : { ...state, place: { ...state.place, [w.rec as Block]: 'yeni' } };
    steps.push({ kind: 'yaz', write: w, state, action: null });
  }
  if (p.cokme === 'yok') return steps;
  steps.push({ kind: 'cokme', write: null, state, action: null });
  if (p.mod === 'yok') {
    // fsck bitmap'te işaretli ama hiçbir inode'un göstermediği bloğu boşaltır. inode ile bitmap birbirini tuttuğu için
    // inode'un çöpü göstermesini fark edemez.
    const leak = state.place.B === 'yeni' && state.place.I === 'eski';
    steps.push({ kind: 'kurtarma', write: null, state: leak ? { ...state, place: { ...state.place, B: 'eski' } } : state, action: 'fsck' });
    return steps;
  }
  // Kesinleşmiş işlem yeniden oynatılır: günlükteki bloklar yerine yazılır. Kesinleşmemiş işlem atılır.
  const committed = state.journal.includes('TxE');
  const place = { ...state.place };
  if (committed) for (const r of state.journal) if (r !== 'TxB' && r !== 'TxE') place[r] = 'yeni';
  steps.push({ kind: 'kurtarma', write: null, state: { place, journal: state.journal, dropped: !committed }, action: committed ? 'oynat' : 'at' });
  return steps;
}

// Kurtarmadan sonra diskin hali. Günlük yoksa çökme anındaki hal belirler: bitmap yazılıp inode yazılmadıysa sızan bir
// blok kalır ve fsck onu ancak bütün diski tarayarak bulur; inode veriden önce yazıldıysa inode çöp veriyi gösterir ve
// bunu hiçbir denetim fark etmez.
export function outcomeOf(p: Params): Outcome {
  const s = simulate(p);
  if (BLOCKS.every((b) => s.at(-1)!.state.place[b] === 'yeni')) return 'yeni';
  if (p.mod !== 'yok') return 'eski';
  const at = s.find((x) => x.kind === 'cokme')!.state.place;
  return at.I === 'yeni' && at.D === 'eski' ? 'cop' : at.B !== at.I ? 'fsck' : 'eski';
}
// Kurtarma diski tutarlı bıraktı mı; çöp veride bıraktı gibi görünür ama bırakmadı.
const repaired = (o: Outcome) => o !== 'cop';
export const writesOf = (p: Params) => {
  const s = simulate(p).filter((x) => x.kind === 'yaz');
  return { gunluk: s.filter((x) => x.write!.where === 'gunluk').length, yer: s.filter((x) => x.write!.where === 'yer').length };
};

const P = (mod: Mode, cokme: Crash): Params => ({ mod, cokme });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'gec') },
  { id: 'gunluksuz', show: 'calisma', p: P('yok', 'gec') },
  { id: 'erken', show: 'calisma', p: P('tam', 'erken') },
  { id: 'gec', show: 'calisma', p: P('tam', 'gec') },
  { id: 'meta', show: 'calisma', p: P('meta', 'gec') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.mod}`), part(`hazir-cokme-${p.cokme}`)] };
  const w = writesOf(p);
  const body = [part(`sonuc-${outcomeOf(p)}`)];
  body.push(part(p.mod === 'yok' ? 'sonuc-yazma-yok' : 'sonuc-yazma', { g: w.gunluk, y: w.yer }));
  if (p.mod === 'meta' && outcomeOf(p) === 'eski') body.push(part('sonuc-meta-erken'));
  if (p.mod === 'meta' && p.cokme === 'yok') body.push(part('sonuc-meta', { t: writesOf({ mod: 'tam', cokme: 'yok' }).gunluk + writesOf({ mod: 'tam', cokme: 'yok' }).yer }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

const ROWS: readonly (Block | 'TxE')[] = ['B', 'I', 'D', 'TxE'];
export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const st: State = cur ? cur.state : { place: { B: 'eski', I: 'eski', D: 'eski' }, journal: [], dropped: false };
  const outcome = outcomeOf(p);
  const committed = st.journal.includes('TxE');
  const crashed = shown.some((x) => x.kind === 'cokme');
  // Çöp veri durumunda kurtarmadan sonra D işaretlenir.
  const garbage = cur?.kind === 'kurtarma' && outcome === 'cop';

  const mark = cur === null ? null : cur.kind === 'cokme' ? 'trap' : cur.kind === 'kurtarma' ? (repaired(outcome) ? 'ok' : 'trap') : 'ok';
  let result: Txt | null = null;
  let note: Txt | null = null;
  let ev: Txt | null = null;
  if (cur?.kind === 'yaz') {
    const w = cur.write!;
    result = w.rec === 'TxE' ? { key: 'gunluk.kesin' } : { key: 'gunluk.yazildi', vars: { n: k } };
    note = { key: w.where === 'yer' ? 'gunluk.notYer' : committed ? 'gunluk.notKesin' : 'gunluk.notGecersiz' };
    ev = { key: `gunluk.ev.${w.where}`, vars: { b: w.rec } };
  } else if (cur?.kind === 'cokme') {
    result = { key: 'gunluk.coktu' };
    note = { key: 'gunluk.notCokme' };
    ev = { key: 'gunluk.ev.cokme' };
  } else if (cur?.kind === 'kurtarma') {
    result = { key: `gunluk.sonuc.${outcome}` };
    note = { key: `gunluk.notKurtar.${cur.action}` };
    ev = { key: `gunluk.ev.${cur.action}` };
  }

  // Disk: yerindeki üç blok ve günlükteki kayıtlar.
  const writing = cur?.kind === 'yaz' ? cur.write! : null;
  const replayed = cur?.kind === 'kurtarma' && cur.action === 'oynat';
  // fsck'nin boşalttığı blok: çökmede yeni, kurtarmadan sonra eski.
  const freed = cur?.kind === 'kurtarma' && cur.action === 'fsck' ? BLOCKS.filter((b) => s[k - 2]!.state.place[b] !== st.place[b]) : [];
  const placeCells: MemCell[] = BLOCKS.map((b) => {
    const fresh = st.place[b] === 'yeni';
    const now = (writing?.where === 'yer' && writing.rec === b) || (replayed && st.journal.includes(b)) || freed.includes(b);
    return {
      w: 1,
      text: { key: fresh ? 'gunluk.hucreYeni' : b === 'D' && garbage ? 'gunluk.hucreCop' : 'gunluk.hucreEski', vars: { b } },
      owner: fresh ? 2 : 0,
      mark: b === 'D' && garbage ? 'trap' : now ? 'new' : null,
    };
  });
  const rows = [{ label: { key: 'gunluk.yerinde' } as Txt, cells: placeCells }];
  if (p.mod !== 'yok') {
    const recs = JOURNAL[p.mod];
    rows.push({
      label: { key: 'gunluk.gunlukSatir' },
      cells: recs.map((r, i): MemCell => {
        const written = i < st.journal.length;
        const now = writing?.where === 'gunluk' && i === st.journal.length - 1;
        return { w: 1, text: written ? r : '', owner: written ? 1 : null, mark: st.dropped && written ? 'gone' : now ? 'new' : null };
      }),
    });
  }

  const cell = (r: Block | 'TxE'): Txt[] => {
    if (r === 'TxE') return [{ key: 'gunluk.kesinlesme' }, '-', p.mod === 'yok' ? '-' : { key: committed ? 'gunluk.var' : 'gunluk.yokDeger' }];
    const inJournal = st.journal.includes(r);
    return [r, { key: st.place[r] === 'yeni' ? 'gunluk.yeni' : 'gunluk.eski' }, p.mod === 'yok' ? '-' : { key: inJournal ? 'gunluk.var' : 'gunluk.yokDeger' }];
  };
  const hit = writing ? ROWS.indexOf(writing.rec as Block | 'TxE') : -1;
  const w = { gunluk: shown.filter((x) => x.write?.where === 'gunluk').length, yer: shown.filter((x) => x.write?.where === 'yer').length };

  return {
    owners: ['0', 'gunluk', 'yeni'],
    addr: {
      title: { key: 'gunluk.baslik' },
      op: { key: `gunluk.mod.${p.mod}` },
      fields: writing ? [{ name: { key: `gunluk.alan.${writing.where}` }, value: writing.rec, tone: writing.where === 'gunluk' ? 0 : 1 }] : [],
      result,
      mark,
    },
    mmu: {
      title: { key: 'gunluk.tablo' },
      cols: [{ key: 'gunluk.blok' }, { key: 'gunluk.yerindeSutun' }, { key: 'gunluk.gunlukteSutun' }],
      rows: ROWS.map(cell),
      hit: hit >= 0 ? hit : null,
      mark,
      note,
    },
    memory: { title: { key: 'gunluk.bellek' }, rows },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({
        text: x.kind === 'yaz' ? x.write!.rec : { key: x.kind === 'cokme' ? 'gunluk.kayitCokme' : 'gunluk.kayitKurtar' },
        mark: x.kind === 'cokme' ? 'trap' : x.kind === 'kurtarma' ? (repaired(outcome) ? 'ok' : 'trap') : x.write!.where === 'gunluk' ? 'new' : 'ok',
      })),
      stats: k === 0 ? [] : [{ key: p.mod === 'yok' ? 'gunluk.sayacYok' : 'gunluk.sayac', vars: { g: w.gunluk, y: w.yer } }],
    },
    time: k,
    event: ev,
    summary: done ? { key: crashed ? `gunluk.bitti.${outcome}` : 'gunluk.bitti.yeni' } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: outcomeOf(p) };
}

export const gunlukDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'mod', options: MODES },
    { key: 'cokme', options: CRASHES },
  ],
  cell: cellOf,
};
