import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Bankacı algoritması. Dijkstra'nın kilitlenmeden kaçınma yöntemidir: her süreç baştan her kaynaktan en çok kaç tane
// isteyebileceğini bildirir. Bir istek geldiğinde sistem onu verirmiş gibi yapar ve güvenlik denetimi çalıştırır:
//   iş = boş kaynaklar
//   kalan ihtiyacı iş vektörüne sığan, henüz bitmemiş bir süreç bul; o süreç bitebilir, tuttuğunu iş vektörüne ekle.
//   herkes bu yolla bitebiliyorsa durum güvenlidir ve istek verilir; değilse geri alınır, süreç bekler.
// Güvensiz durum kilitlenme değildir ama herkes bildirdiği en çoğu isterse kilitlenmeye götürebilir.
//
// Sahnede dört süreç ve iki kaynak türü, A ve B, vardır. İsteğin kendisi aynı olsa da güvenli olup olmadığı kimin
// istediğine bağlıdır: P4 2 A isterse güvenli, P1 2 A isterse güvensizdir.

export const REQUESTS = ['yok', 'guvenli', 'guvensiz', 'yetersiz'] as const;
export type Request = (typeof REQUESTS)[number];
export const POLICIES = ['bankaci', 'dogrudan'] as const;
export type Policy = (typeof POLICIES)[number];
export const PROCS = [0, 1, 2, 3] as const;
export const KINDS = [0, 1] as const;
export type Vec = readonly [number, number];

export const TOTAL: Vec = [6, 7];
export const MAX: readonly Vec[] = [
  [5, 4],
  [1, 3],
  [1, 3],
  [5, 3],
];
export const ALLOC: readonly Vec[] = [
  [1, 1],
  [0, 1],
  [1, 2],
  [2, 0],
];
// Seçilebilen istekler: hangi süreç, kaç A ve kaç B.
export const ASK: Readonly<Record<Exclude<Request, 'yok'>, { readonly proc: number; readonly amount: Vec }>> = {
  guvenli: { proc: 3, amount: [2, 0] },
  guvensiz: { proc: 0, amount: [2, 0] },
  yetersiz: { proc: 3, amount: [3, 0] },
};

export interface Params {
  readonly request: Request;
  readonly policy: Policy;
}
export const ALL_PARAMS: readonly Params[] = REQUESTS.flatMap((request) => POLICIES.map((policy) => ({ request, policy })));

export type Act = 'basla' | 'istek' | 'yetersiz' | 'dene' | 'sec' | 'guvenli' | 'guvensiz' | 'ver' | 'geri' | 'bitir' | 'tamam' | 'kilit';
export type Outcome = 'guvenli' | 'reddet' | 'bekle' | 'tamam' | 'kilitlenme';
export interface Snapshot {
  readonly alloc: readonly Vec[];
  readonly avail: Vec;
  // Güvenlik denetiminde iş vektörü; denetim dışında null.
  readonly work: Vec | null;
  // Denetimde bitebileceği bulunan ya da gerçekten biten süreçler, bulunma sırasıyla.
  readonly order: readonly number[];
  readonly finished: boolean;
}
export interface Event {
  readonly act: Act;
  readonly proc: number | null;
  readonly after: Snapshot;
}
export interface Run {
  readonly events: readonly Event[];
  readonly initial: Snapshot;
  readonly outcome: Outcome;
  readonly order: readonly number[];
  // Denetimde ya da çalışmada bitemeyen süreçler.
  readonly stuck: readonly number[];
}

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
export const fits = (a: Vec, b: Vec) => a[0] <= b[0] && a[1] <= b[1];
export const need = (alloc: readonly Vec[], i: number): Vec => sub(MAX[i]!, alloc[i]!);
export const availOf = (alloc: readonly Vec[]): Vec => alloc.reduce((v, a) => sub(v, a), TOTAL);

// Sıradaki bitebilecek süreç: kalan ihtiyacı eldekine sığan, henüz sırada olmayan en küçük numaralı süreç.
export const nextFit = (alloc: readonly Vec[], have: Vec, order: readonly number[]) =>
  PROCS.find((i) => !order.includes(i) && fits(need(alloc, i), have)) ?? null;

export function simulate(p: Params): Run {
  const initial: Snapshot = { alloc: ALLOC, avail: availOf(ALLOC), work: null, order: [], finished: false };
  const events: Event[] = [];
  let s = initial;
  const push = (act: Act, proc: number | null, next: Partial<Snapshot>) => {
    s = { ...s, ...next };
    events.push({ act, proc, after: s });
  };
  const ask = p.request === 'yok' ? null : ASK[p.request];
  const end = (outcome: Outcome): Run => ({
    events,
    initial,
    outcome,
    order: s.order,
    stuck: PROCS.filter((i) => !s.order.includes(i)),
  });

  if (ask) {
    push('istek', ask.proc, {});
    // Boşta yeterli kaynak yoksa istek iki yöntemde de beklemek zorundadır.
    if (!fits(ask.amount, s.avail)) {
      push('yetersiz', ask.proc, {});
      return { ...end('bekle'), stuck: [] };
    }
  }
  const granted = ask ? s.alloc.map((a, i) => (i === ask.proc ? add(a, ask.amount) : a)) : s.alloc;

  if (p.policy === 'bankaci') {
    // Bankacı isteği verirmiş gibi yapar ve güvenlik denetimini çalıştırır.
    if (ask) push('dene', ask.proc, { alloc: granted, avail: availOf(granted), work: availOf(granted) });
    else push('basla', null, { work: s.avail });
    for (;;) {
      const i = nextFit(s.alloc, s.work!, s.order);
      if (i === null) break;
      push('sec', i, { work: add(s.work!, s.alloc[i]!), order: [...s.order, i] });
    }
    const safe = s.order.length === PROCS.length;
    push(safe ? 'guvenli' : 'guvensiz', null, { finished: true });
    if (!ask) return end('guvenli');
    if (safe) {
      push('ver', ask.proc, { work: null });
      return end('guvenli');
    }
    const stuck = PROCS.filter((i) => !s.order.includes(i));
    push('geri', ask.proc, { alloc: ALLOC, avail: availOf(ALLOC), work: null });
    return { ...end('reddet'), stuck };
  }

  // Doğrudan yöntem boş kaynak yetiyorsa isteği hemen verir. Sonra her süreç kalan ihtiyacını ister; isteği karşılanan
  // süreç işini bitirip tuttuğu her şeyi bırakır.
  if (ask) push('ver', ask.proc, { alloc: granted, avail: availOf(granted) });
  else push('basla', null, {});
  for (;;) {
    const i = nextFit(s.alloc, s.avail, s.order);
    if (i === null) break;
    const alloc = s.alloc.map((a, j): Vec => (j === i ? [0, 0] : a));
    push('bitir', i, { alloc, avail: availOf(alloc), order: [...s.order, i] });
  }
  const done = s.order.length === PROCS.length;
  push(done ? 'tamam' : 'kilit', null, { finished: true });
  return end(done ? 'tamam' : 'kilitlenme');
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (request: Request, policy: Policy): Params => ({ request, policy });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'bankaci') },
  { id: 'denetim', show: 'calisma', p: P('yok', 'bankaci') },
  { id: 'guvenli', show: 'calisma', p: P('guvenli', 'bankaci') },
  { id: 'guvensiz', show: 'calisma', p: P('guvensiz', 'bankaci') },
  { id: 'hemen', show: 'calisma', p: P('guvensiz', 'dogrudan') },
  { id: 'yetersiz', show: 'calisma', p: P('yetersiz', 'bankaci') },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'calisma', show: 'calisma', p },
];

export const STEP_MS = 7000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}

export interface View {
  readonly run: Run;
  readonly k: number;
  readonly now: Snapshot;
  readonly event: Event | null;
  readonly done: boolean;
}
export function visible(stage: Stage, q: number): View {
  const run = simulate(stage.p);
  const n = run.events.length;
  const k = stage.show === 'calisma' ? Math.min(n, Math.floor(q * n + 1e-9)) : 0;
  const event = k === 0 ? null : run.events[k - 1]!;
  return { run, k, now: event ? event.after : run.initial, event, done: k === n && stage.show === 'calisma' };
}

export type Box = readonly [number, number, number, number];
export interface BankaLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte süreç tablosu, altta solda kaynak vektörleri, sağda istek ve sıra, en altta sonuç.
  readonly table: Box;
  readonly vector: Box;
  readonly order: Box;
  readonly result: Box;
  // Tablo sütunları: süreç adı, üç grubun A sütunu ve durum sütununun sağ kenarı. B sütunu A'dan gap kadar sağdadır.
  readonly cols: { readonly name: number; readonly tutar: number; readonly max: number; readonly kalan: number; readonly status: number };
  readonly gap: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const BANKA_WIDE: BankaLayout = {
  width: 600,
  height: 400,
  font: 13,
  table: [14, 586, 14, 190],
  vector: [14, 296, 202, 332],
  order: [308, 586, 202, 332],
  result: [14, 586, 344, 372],
  cols: { name: 26, tutar: 130, max: 240, kalan: 350, status: 574 },
  gap: 36,
  lineH: 28,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const BANKA_NARROW: BankaLayout = {
  width: 400,
  height: 290,
  font: 11,
  table: [4, 396, 8, 128],
  vector: [4, 180, 134, 244],
  order: [186, 396, 134, 244],
  result: [4, 396, 252, 274],
  cols: { name: 12, tutar: 74, max: 148, kalan: 222, status: 388 },
  gap: 24,
  lineH: 19,
  pad: 8,
  footY: 287,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: BankaLayout, box: Box, k: number, lineH = v.lineH) => box[2] + v.pad + v.font + k * lineH;
// Kutu satırları tablodan daha sık durur.
export const boxLineH = (v: BankaLayout) => (v.width < 500 ? 15.5 : 22);

// Deneyin adım metni; anahtarlar src/i18n/bankaci-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const names = (xs: readonly number[]) => xs.map((i) => `P${i + 1}`).join(', ');
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const ask = p.request === 'yok' ? null : ASK[p.request];
  const avail = availOf(ALLOC);
  const vars = {
    o: r.order.map((i) => `P${i + 1}`).join(' > '),
    k: names(r.stuck),
    p: ask ? ask.proc + 1 : 0,
    x: ask ? ask.amount[0] : 0,
    a: avail[0],
    b: avail[1],
    ta: TOTAL[0],
    tb: TOTAL[1],
  };
  if (stage.show === 'hazir')
    return { title: part('b-hazir'), body: [part('hazir', vars), part(ask ? 'hazir-istek' : 'hazir-yok', vars), part(`hazir-${p.policy}`)] };
  const body = [part(`sonuc-${r.outcome}`, vars)];
  if (r.outcome === 'guvenli' && ask) body.push(part('sonuc-ver', vars));
  return { title: part('b-calisma'), body };
}

export interface BankaLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): BankaLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
