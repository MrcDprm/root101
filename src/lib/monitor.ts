import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Monitör ve koşul değişkeni. Monitör, paylaşılan veriyi ve ona dokunan kodu bir kilitle birlikte paketler; içeride aynı anda
// tek iş parçacığı olur. Koşul değişkeni, bir koşulun doğru olmasını beklemenin yoludur. wait çağıran iş parçacığı kilidi
// bırakır ve koşulun bekleme listesinde uyur; bu iki iş bölünmezdir, böylece arada gelen haber kaçmaz. signal bekleyenlerden
// birini, broadcast hepsini uyandırır. Uyanan iş parçacığı kilidi yeniden almadan wait'ten dönemez.
//
// pthread ve Java'daki monitörler Mesa anlamındadır: uyandırılan hemen çalışmaz, kilit sırasına girer. Bu arada başka biri
// kilidi alıp koşulu bozabilir. Bu yüzden koşul if ile değil while ile denetlenir; uyanan iş parçacığı koşula yeniden bakar.
//
// Sahnede iki tüketici boş bir iş kuyruğunda bekler, üretici bir iş ekleyip haber verir. Üçüncü bir tüketici o sırada
// gelip kilit sırasına girebilir.

export const CHECKS = ['if', 'while'] as const;
export type Check = (typeof CHECKS)[number];
export const NOTIFIES = ['signal', 'broadcast'] as const;
export type Notify = (typeof NOTIFIES)[number];
export const NEWCOMERS = ['yok', 'var'] as const;
export type Newcomer = (typeof NEWCOMERS)[number];
// Üretici ve üç tüketici. Tüketicilerin sırası 0, 1, 2; üretici 'U'.
export type Actor = 'U' | number;
export const CONSUMERS = [0, 1, 2] as const;

export interface Params {
  readonly check: Check;
  readonly notify: Notify;
  readonly newcomer: Newcomer;
}
export const ALL_PARAMS: readonly Params[] = CHECKS.flatMap((check) => NEWCOMERS.flatMap((newcomer) => NOTIFIES.map((notify) => ({ check, notify, newcomer }))));

// Bir olay: kim, ne yaptı. sira: kilidi dolu buldu ve kilit sırasına girdi. uyan: uyandırıldıktan sonra kilidi geri aldı.
export type Act = 'kilit' | 'sira' | 'bekle' | 'bak' | 'al' | 'hata' | 'ac' | 'uyan' | 'ekle' | 'sinyal' | 'yayin';
// Tüketici kodunun satırları ve üretici kodunun satırları.
export const CONSUMER_CODE = ['lock', 'check', 'wait', 'take', 'unlock'] as const;
export const PRODUCER_CODE = ['lock', 'put', 'notify', 'unlock'] as const;
export type ConsumerState = 'yok' | 'calisiyor' | 'sirada' | 'uyuyor' | 'bitti' | 'hata';

export interface Snapshot {
  readonly owner: Actor | null;
  readonly jobs: number;
  // Koşul değişkeninin bekleme listesi ve kilit sırası.
  readonly waiting: readonly number[];
  readonly entry: readonly Actor[];
  readonly consumers: readonly ConsumerState[];
  // Tüketicilerin kodda bulunduğu satır; gelmemiş ya da bitmişse null.
  readonly line: readonly (number | null)[];
  readonly producerLine: number | null;
}
export interface Event {
  readonly who: Actor;
  readonly act: Act;
  // Bu olayda uyandırılanlar.
  readonly woken: readonly number[];
  readonly after: Snapshot;
}
export interface Run {
  readonly events: readonly Event[];
  readonly initial: Snapshot;
  readonly ok: boolean;
  // İşi alan tüketici.
  readonly taker: number | null;
  // Uyanıp kuyruğu boş bulan, yani boşuna uyanan tüketici sayısı.
  readonly wasted: number;
  // Koşula bakmadan boş kuyruktan almaya çalışan tüketici.
  readonly failed: number | null;
}
// Sonucun özeti: doğru, doğru ama boşa uyanışla, hata.
export type Outcome = 'dogru' | 'bosa' | 'hata';
export const outcomeOf = (r: Run): Outcome => (!r.ok ? 'hata' : r.wasted > 0 ? 'bosa' : 'dogru');

// Benzetim. Olaylar sırayla olur: önce iki tüketici kilidi alıp kuyruğu boş bulur ve uyur. Sonra üretici kilidi alır;
// yeni tüketici varsa o anda gelir ve kilit sırasına girer. Üretici iş ekler, haber verir ve kilidi bırakır. Kilit her
// bırakılışta sıranın başındakine geçer. Uyanan tüketici if ile denetliyorsa koşula bakmadan alır; while ile denetliyorsa
// koşula yeniden bakar.
export function simulate(p: Params): Run {
  let owner: Actor | null = null;
  let jobs = 0;
  const waiting: number[] = [];
  const entry: Actor[] = [];
  // Başta hiçbir tüketici gelmemiştir; yok, henüz kilidi istememiş demektir.
  const consumers: ConsumerState[] = ['yok', 'yok', 'yok'];
  const line: (number | null)[] = [null, null, null];
  let producerLine: number | null = null;
  // Uyandırılan tüketici wait'ten dönünce kodun neresinden sürer.
  const resume: number[] = [0, 0, 0];
  const events: Event[] = [];
  let ok = true;
  let taker: number | null = null;
  let wasted = 0;
  let failed: number | null = null;
  const woke = new Set<number>();
  const snapshot = (): Snapshot => ({ owner, jobs, waiting: [...waiting], entry: [...entry], consumers: [...consumers], line: [...line], producerLine });
  const initial = snapshot();
  const push = (who: Actor, act: Act, woken: readonly number[] = []) => events.push({ who, act, woken, after: snapshot() });
  // Kilit boşalınca kilit sırasının başındaki alır. Uyandırılmış tüketici wait'ten döner, yeni gelen kodun başından girer.
  const handoff = () => {
    const next = entry.shift();
    if (next === undefined) return;
    owner = next;
    if (next === 'U') {
      producerLine = 1;
      push('U', 'kilit');
      return;
    }
    consumers[next] = 'calisiyor';
    line[next] = woke.has(next) ? resume[next]! : 1;
    push(next, woke.has(next) ? 'uyan' : 'kilit');
  };
  // Kilidi tutan tüketicinin bir sonraki satırı. Kilidi bıraktığında false döner.
  const consumerStep = (t: number): boolean => {
    const at = line[t]!;
    if (at === 1) {
      if (jobs > 0) {
        line[t] = 3;
        push(t, 'bak');
        return true;
      }
      if (woke.has(t)) wasted++;
      // wait: kilidi bırakmak ve koşulda uyumak tek bölünmez adımdır.
      consumers[t] = 'uyuyor';
      line[t] = 2;
      resume[t] = p.check === 'while' ? 1 : 3;
      waiting.push(t);
      owner = null;
      push(t, 'bekle');
      handoff();
      return false;
    }
    if (at === 3) {
      if (jobs === 0) {
        consumers[t] = 'hata';
        ok = false;
        failed = t;
        push(t, 'hata');
        return false;
      }
      jobs--;
      taker = t;
      line[t] = 4;
      push(t, 'al');
      return true;
    }
    consumers[t] = 'bitti';
    line[t] = null;
    owner = null;
    push(t, 'ac');
    handoff();
    return false;
  };
  // Tüketici kilidi ister: boşsa alır, doluysa kilit sırasına girer.
  const arrive = (t: number) => {
    if (owner === null) {
      owner = t;
      consumers[t] = 'calisiyor';
      line[t] = 1;
      push(t, 'kilit');
    } else {
      consumers[t] = 'sirada';
      line[t] = 0;
      entry.push(t);
      push(t, 'sira');
    }
  };
  // Kilit bir tüketicideyken o tüketici çalışır; kilit el değiştirirse yeni sahibi sürer.
  const drain = () => {
    while (ok && typeof owner === 'number') consumerStep(owner);
  };

  // İki tüketici sırayla gelir ve boş kuyrukta uyur.
  for (const t of [0, 1]) {
    arrive(t);
    drain();
  }
  // Üretici kilidi alır; yeni tüketici o sırada gelirse kilit sırasına girer.
  owner = 'U';
  producerLine = 1;
  push('U', 'kilit');
  if (p.newcomer === 'var') arrive(2);
  jobs++;
  producerLine = 2;
  push('U', 'ekle');
  // Uyandırılan tüketici hemen çalışmaz: kilit sırasının sonuna girer.
  const woken = p.notify === 'signal' ? waiting.splice(0, 1) : waiting.splice(0);
  for (const t of woken) {
    woke.add(t);
    consumers[t] = 'sirada';
    entry.push(t);
  }
  producerLine = 3;
  push('U', p.notify === 'signal' ? 'sinyal' : 'yayin', woken);
  producerLine = null;
  owner = null;
  push('U', 'ac');
  handoff();
  drain();
  return { events, initial, ok, taker, wasted, failed };
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (check: Check, notify: Notify, newcomer: Newcomer): Params => ({ check, notify, newcomer });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P('while', 'signal', 'yok') },
  { id: 'bekle', show: 'calisma', p: P('while', 'signal', 'yok') },
  { id: 'if', show: 'calisma', p: P('if', 'signal', 'var') },
  { id: 'while', show: 'calisma', p: P('while', 'signal', 'var') },
  { id: 'broadcast', show: 'calisma', p: P('while', 'broadcast', 'var') },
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
  // Gerçekleşen olay sayısı.
  readonly k: number;
  readonly now: Snapshot;
  readonly done: boolean;
}
// Sahne o anda neyi gösterir: olaylar zamanla eşit aralıklarla gerçekleşir.
export function visible(stage: Stage, q: number): View {
  const run = simulate(stage.p);
  const n = run.events.length;
  const k = stage.show === 'calisma' ? Math.min(n, Math.floor(q * n + 1e-9)) : 0;
  return { run, k, now: k === 0 ? run.initial : run.events[k - 1]!.after, done: k === n && stage.show === 'calisma' };
}

export type Box = readonly [number, number, number, number];
export interface MonitorLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte tüketici ve üretici kodu, ortada monitörün durumu, altta olay günlüğü.
  readonly consumer: Box;
  readonly producer: Box;
  readonly monitor: Box;
  readonly log: Box;
  readonly lineH: number;
  readonly pad: number;
  // Kod satırlarının solundaki işaret sütunu: her tüketicinin kendi yuvası vardır.
  readonly mark: number;
  readonly footY: number;
}
// Günlükte son dört olay ve en altta durum satırı görünür.
export const LOG_LINES = 4;
export const MONITOR_WIDE: MonitorLayout = {
  width: 600,
  height: 400,
  font: 13,
  consumer: [14, 296, 14, 170],
  producer: [308, 586, 14, 170],
  monitor: [14, 586, 182, 240],
  log: [14, 586, 252, 372],
  lineH: 22,
  pad: 12,
  mark: 16,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const MONITOR_NARROW: MonitorLayout = {
  width: 400,
  height: 290,
  font: 11,
  consumer: [4, 198, 8, 112],
  producer: [204, 396, 8, 112],
  monitor: [4, 396, 118, 160],
  log: [4, 396, 166, 256],
  lineH: 15.5,
  pad: 8,
  mark: 13,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: MonitorLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;

// Deneyin adım metni; anahtarlar src/i18n/monitor-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const vars = { w: r.wasted, t: (r.taker ?? 0) + 1, e: (r.failed ?? 0) + 1 };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.check}`), part(`hazir-${p.notify}`), part(`hazir-yeni-${p.newcomer}`)] };
  if (!r.ok) return { title: part('b-calisma'), body: [part(r.taker === 2 ? 'sonuc-hata-yeni' : 'sonuc-hata-ikinci', vars)] };
  return { title: part('b-calisma'), body: [part(r.taker === 2 ? 'sonuc-yeni' : 'sonuc-ilk', vars), part(r.wasted > 0 ? 'bosa' : 'bosa-yok', vars)] };
}

export interface MonitorLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): MonitorLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
