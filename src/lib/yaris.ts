import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Yarış durumu ve kritik bölge. İki iş parçacığı aynı sayacı artırır. sayac++ makine dilinde üç komuttur: sayacı
// yazmaca yükle, yazmacı bir artır, yazmacı sayaca geri yaz. Bu üç komutun arasına öteki iş parçacığı girerse ikisi de
// aynı eski değeri okur ve artışlardan biri kaybolur. Sonucun komutların hangi sırayla çalıştığına bağlı olmasına yarış
// durumu, paylaşılan veriye dokunan kod parçasına kritik bölge denir. Kritik bölge kuralında içeride aynı anda en fazla
// bir iş parçacığı bulunur: giren, giriş bölümünden geçer; içerideyken gelen öteki beklemek zorundadır.
//
// Giriş işleminin kendisi bölünmez kabul edilir; bunun nasıl yapıldığı kilit ve mutex konusunun işidir. x86'da tek bir
// inc komutu bile lock öneki olmadan çok çekirdekte okuma ve yazma olarak bölünebilir.

export const SCHEDULES = ['sirali', 'load-sonrasi', 'iki-cekirdek'] as const;
export type Schedule = (typeof SCHEDULES)[number];
export const GUARDS = ['yok', 'kritik'] as const;
export type Guard = (typeof GUARDS)[number];
export const START = 41;
export const THREADS = [0, 1] as const;

export interface Params {
  readonly schedule: Schedule;
  readonly guard: Guard;
}
export const ALL_PARAMS: readonly Params[] = SCHEDULES.flatMap((schedule) => GUARDS.map((guard) => ({ schedule, guard })));

export type Op = 'gir' | 'load' | 'add' | 'store' | 'cik';
// Bir iş parçacığının bir adımda yaptığı: bir komut ya da girişte bekleme.
export type Act = Op | 'bekle';
export const program = (g: Guard): readonly Op[] => (g === 'kritik' ? ['gir', 'load', 'add', 'store', 'cik'] : ['load', 'add', 'store']);

export type ThreadState = 'hazir' | 'calisiyor' | 'bekliyor' | 'bitti';
export interface Snapshot {
  readonly mem: number;
  readonly reg: readonly [number | null, number | null];
  // Sıradaki komutun programdaki yeri.
  readonly pc: readonly [number, number];
  readonly state: readonly [ThreadState, ThreadState];
  // Kritik bölgedeki iş parçacığı.
  readonly inside: number | null;
}
export interface Tick {
  // Bu adımda iki iş parçacığının yaptığı; boşsa o iş parçacığı bu adımda çalışmadı.
  readonly acts: readonly [Act | null, Act | null];
  // Adımdan sonraki durum.
  readonly after: Snapshot;
}
export interface Run {
  readonly ticks: readonly Tick[];
  readonly initial: Snapshot;
  readonly final: number;
  // Kaybolan artış sayısı.
  readonly lost: number;
  // Girişte beklenen adım sayısı.
  readonly waits: number;
}

// Benzetim. Tek çekirdekte her adımda bir iş parçacığı bir komut çalıştırır; planlayıcı çalışanı ancak biterse,
// girişte beklemeye geçerse ya da load-sonrasi ayarında ilk LOAD'dan sonra değiştirir. İki çekirdekte iki iş parçacığı
// aynı adımda birer komut çalıştırır; aynı adımda okunan değer o adımın yazmalarından öncedir. İkisi aynı anda girmek
// isterse donanım birini önce alır: birinci iş parçacığı girer.
export function simulate(p: Params): Run {
  const prog = program(p.guard);
  let mem = START;
  const reg: [number | null, number | null] = [null, null];
  const pc: [number, number] = [0, 0];
  let inside: number | null = null;
  const blocked = [false, false];
  const ticks: Tick[] = [];
  let waits = 0;
  const done = (t: number) => pc[t]! >= prog.length;
  // Adımda komut çalıştıran iş parçacığı çalışıyor görünür; girişte bekleyen bekliyor, öteki hazır.
  const snapshot = (acts: readonly (Act | null)[]): Snapshot => ({
    mem,
    reg: [reg[0], reg[1]],
    pc: [pc[0], pc[1]],
    state: THREADS.map((t): ThreadState => (done(t) ? 'bitti' : blocked[t] ? 'bekliyor' : acts[t] && acts[t] !== 'bekle' ? 'calisiyor' : 'hazir')) as [ThreadState, ThreadState],
    inside,
  });
  const initial = snapshot([null, null]);
  // Bir iş parçacığının sıradaki komutu. Okuma adımın başındaki bellekten yapılır; giriş, adımın başında ya da bu adımda
  // öteki içerideyse olmaz.
  const step = (t: number, before: number, held: number | null, writes: number[]): Act => {
    const op = prog[pc[t]!]!;
    const other = 1 - t;
    if (op === 'gir') {
      if (held === other || inside === other) {
        blocked[t] = true;
        waits++;
        return 'bekle';
      }
      inside = t;
      blocked[t] = false;
    } else if (op === 'load') reg[t] = before;
    else if (op === 'add') reg[t] = (reg[t] ?? 0) + 1;
    else if (op === 'store') writes.push(reg[t]!);
    else {
      inside = null;
      // Bekleyen iş parçacığı uyanır ve girişi yeniden dener.
      blocked[other] = false;
    }
    pc[t]!++;
    return op;
  };
  let cur = 0;
  let preempted = false;
  while (!done(0) || !done(1)) {
    const before = mem;
    const held = inside;
    const writes: number[] = [];
    const acts: [Act | null, Act | null] = [null, null];
    if (p.schedule === 'iki-cekirdek') {
      // İki çekirdekte ikisi de aynı adımda çalışır; bekleyen çekirdeğinde döner ve girişi her adımda yeniden dener.
      for (const t of THREADS) if (!done(t)) acts[t] = step(t, before, held, writes);
    } else {
      if (done(cur) || blocked[cur]) cur = 1 - cur;
      const a = step(cur, before, held, writes);
      acts[cur] = a;
      if (a === 'bekle' || done(cur)) cur = 1 - cur;
      else if (p.schedule === 'load-sonrasi' && !preempted && cur === 0 && a === 'load') {
        // Zaman dilimi tam LOAD'dan sonra biter.
        preempted = true;
        cur = 1;
      }
    }
    for (const w of writes) mem = w;
    ticks.push({ acts, after: snapshot(acts) });
  }
  return { ticks, initial, final: mem, lost: START + 2 - mem, waits };
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (schedule: Schedule, guard: Guard): Params => ({ schedule, guard });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P('sirali', 'yok') },
  { id: 'sirali', show: 'calisma', p: P('sirali', 'yok') },
  { id: 'yaris', show: 'calisma', p: P('load-sonrasi', 'yok') },
  { id: 'iki-cekirdek', show: 'calisma', p: P('iki-cekirdek', 'yok') },
  { id: 'kritik', show: 'calisma', p: P('load-sonrasi', 'kritik') },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'calisma', show: 'calisma', p },
];

export const STEP_MS = 6000;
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
  // Tamamlanan adım sayısı.
  readonly k: number;
  readonly now: Snapshot;
  // Az önce tamamlanan adımın sırası; yoksa null.
  readonly last: number | null;
  readonly done: boolean;
}
// Sahne o anda neyi gösterir: adımlar zamanla eşit aralıklarla tamamlanır.
export function visible(stage: Stage, q: number): View {
  const run = simulate(stage.p);
  const n = run.ticks.length;
  const k = stage.show === 'calisma' ? Math.min(n, Math.floor(q * n + 1e-9)) : 0;
  return { run, k, now: k === 0 ? run.initial : run.ticks[k - 1]!.after, last: k > 0 ? k - 1 : null, done: k === n && stage.show === 'calisma' };
}

export type Box = readonly [number, number, number, number];
export interface YarisLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda ve sağda iş parçacıkları, ortada paylaşılan bellek, altta adım çizelgesi ve sonuç.
  readonly threads: readonly [Box, Box];
  readonly memory: Box;
  readonly chart: Box;
  readonly result: Box;
  // Çizelgede satır adlarının genişliği.
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const YARIS_WIDE: YarisLayout = {
  width: 600,
  height: 400,
  font: 13,
  threads: [
    [14, 224, 14, 210],
    [376, 586, 14, 210],
  ],
  memory: [236, 364, 60, 164],
  chart: [14, 586, 222, 318],
  result: [14, 586, 330, 372],
  label: 34,
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const YARIS_NARROW: YarisLayout = {
  width: 400,
  height: 290,
  font: 11,
  threads: [
    [8, 144, 8, 148],
    [256, 392, 8, 148],
  ],
  memory: [152, 248, 40, 116],
  chart: [8, 392, 156, 218],
  result: [8, 392, 226, 256],
  label: 22,
  lineH: 15.5,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: YarisLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// İş parçacığı kutusunda satırlar: başlık, durum, beş kod satırı ve yazmaç. Korumasız programda kod satırları korumalıdaki
// yerlerinde durur, böylece ayar değişince satırlar kaymaz.
export const FULL: readonly Op[] = ['gir', 'load', 'add', 'store', 'cik'];
export const codeRow = (op: Op) => 2 + FULL.indexOf(op);
export const REG_ROW = 7;
// Çizelgenin hücreleri: en uzun çalışmaya göre sabit genişlik, böylece ayarlar değişince hücreler kaymaz.
export const MAX_TICKS = Math.max(...ALL_PARAMS.map((p) => simulate(p).ticks.length));
export const cellW = (v: YarisLayout) => (v.chart[1] - v.chart[0] - 2 * v.pad - v.label) / MAX_TICKS;

// Deneyin adım metni; anahtarlar src/i18n/yaris-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const vars = { s: START, m: START + 1, e: START + 2, f: r.final, w: r.waits };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.schedule}`, vars), part(`hazir-${p.guard}`, vars)] };
  const body = [part(`calisma-${p.schedule}-${p.guard}`, vars), part(r.lost > 0 ? 'sonuc-kayip' : 'sonuc-dogru', vars)];
  return { title: part('b-calisma'), body };
}

export interface YarisLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): YarisLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
