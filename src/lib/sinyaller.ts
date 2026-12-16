import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Sinyaller. Sinyal, bir sürece bir olayı bildiren küçük bir mesajdır; standart sinyal temelde bir numaradır ve aynı
// sinyalden aynı anda yalnız biri bekler. SA_SIGINFO ile kurulan işleyici gönderenin PID'ini de öğrenir. Terminalde
// Ctrl+C SIGINT, kill komutu SIGTERM, kill -9 SIGKILL gönderir. Çekirdek sinyali sürecin bekleyen sinyaller tablosuna
// işler ve süreç çekirdek kipinden kullanıcı kipine dönerken teslim eder. Süreç her sinyal için sigaction ile bir eylem
// seçebilir: varsayılan eylem, kendi işleyicisi ya da yok saymak. Yok sayılan sinyal gönderildiği anda atılır, bekleyenlere
// hiç yazılmaz. SIGKILL için ikisi de reddedilir, sigaction EINVAL
// döndürür. Süreç bir sinyalle sonlanırsa kabuk çıkış durumunu 128 artı sinyal numarası olarak görür.

export const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGKILL'] as const;
export type Signal = (typeof SIGNALS)[number];
export const NUMBER: Record<Signal, number> = { SIGINT: 2, SIGTERM: 15, SIGKILL: 9 };
export const SENDER: Record<Signal, { readonly who: 'terminal' | 'kabuk'; readonly command: string }> = {
  SIGINT: { who: 'terminal', command: 'Ctrl+C' },
  SIGTERM: { who: 'kabuk', command: 'kill 4120' },
  SIGKILL: { who: 'kabuk', command: 'kill -9 4120' },
};
export const DISPOSITIONS = ['varsayilan', 'isleyici', 'yoksay'] as const;
export type Disposition = (typeof DISPOSITIONS)[number];
export const PID = 4120;
export const FIRST_FILE = 37;

export interface Params {
  readonly signal: Signal;
  readonly disposition: Disposition;
}
export const ALL_PARAMS: readonly Params[] = SIGNALS.flatMap((signal) => DISPOSITIONS.map((disposition) => ({ signal, disposition })));

// sigaction isteği kabul edilir mi? SIGKILL için yalnız varsayılan eylem geçerlidir.
export const setupOk = (p: Params) => p.signal !== 'SIGKILL' || p.disposition === 'varsayilan';
// Gerçekte uygulanan eylem.
export const effective = (p: Params): Disposition => (setupOk(p) ? p.disposition : 'varsayilan');
// Sinyalle sonlanan sürecin kabuktaki çıkış durumu; süreç sürüyorsa null.
export const exitStatus = (p: Params): number | null => (effective(p) === 'varsayilan' ? 128 + NUMBER[p.signal] : null);
export type Outcome = 'sonlanir' | 'isleyici' | 'yoksay' | 'kill';
export const outcome = (p: Params): Outcome => (!setupOk(p) ? 'kill' : p.disposition === 'varsayilan' ? 'sonlanir' : p.disposition);

// Zaman birimleri: 1'de sinyal gönderilir ve bekleyenlere işlenir, 2'de teslim edilir. Varsayılan eylemde süreç teslimle
// sonlanır, işleyici 2 ile 3,5 arasında çalışır, 4'te kabuk çıkış durumunu okur. Toplam 5 birim.
export const AT = { sent: 1, deliver: 2, back: 3.5, reap: 4 } as const;
export const UNITS = 5;
// Sinyalin etkisinin tamamlandığı an: sonlanan süreçte kabuğun okuması, işleyicide dönüş, yok saymada teslim.
export const settledAt = (p: Params) => (effective(p) === 'varsayilan' ? AT.reap : effective(p) === 'isleyici' ? AT.back : AT.sent);

export type Show = 'hazir' | 'olay';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: { signal: 'SIGINT', disposition: 'varsayilan' } },
  { id: 'varsayilan', show: 'olay', p: { signal: 'SIGINT', disposition: 'varsayilan' } },
  { id: 'isleyici', show: 'olay', p: { signal: 'SIGINT', disposition: 'isleyici' } },
  { id: 'yoksay', show: 'olay', p: { signal: 'SIGTERM', disposition: 'yoksay' } },
  { id: 'kill', show: 'olay', p: { signal: 'SIGKILL', disposition: 'isleyici' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'olay', show: 'olay', p },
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

export type ProcState = 'calisiyor' | 'isleyicide' | 'sonlandi';
export interface View {
  readonly t: number;
  readonly sent: boolean;
  // Sinyal bekleyenler tablosunda mı?
  readonly pending: boolean;
  readonly delivered: boolean;
  // Yok sayılan sinyal gönderildiği anda atıldı mı?
  readonly dropped: boolean;
  readonly state: ProcState;
  // Ana döngünün kopyaladığı dosya numarası.
  readonly file: number;
  // Kabuk çıkış durumunu okudu mu?
  readonly reaped: boolean;
}

// Sahne o anda neyi gösterir.
export function visible(stage: Stage, q: number): View {
  const p = stage.p;
  const t = stage.show === 'olay' ? UNITS * q : 0;
  const e = effective(p);
  const sent = t >= AT.sent;
  const dropped = e === 'yoksay' && sent;
  const delivered = e !== 'yoksay' && t >= AT.deliver;
  let state: ProcState = 'calisiyor';
  // Teslimden sonra sürecin kendi kodu bir an bile çalışmaz.
  if (e === 'varsayilan' && delivered) state = 'sonlandi';
  if (e === 'isleyici' && delivered && t < AT.back) state = 'isleyicide';
  // Ana döngü yalnız süreç kendi kodunu çalıştırırken ilerler.
  const paused = e === 'isleyici' ? Math.max(0, Math.min(t, AT.back) - AT.deliver) : 0;
  const stop = e === 'varsayilan' ? Math.min(t, AT.deliver) : t;
  const file = FIRST_FILE + Math.floor(stop - paused + 1e-9);
  return { t, sent, pending: sent && !delivered && !dropped, delivered, dropped, state, file, reaped: e === 'varsayilan' && t >= AT.reap };
}

export type Box = readonly [number, number, number, number];
export interface SinyallerLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte gönderen ve çekirdeğin tablosu, ortada süreç, altta sonuç.
  readonly sender: Box;
  readonly kernel: Box;
  readonly process: Box;
  readonly main: Box;
  readonly handler: Box;
  readonly result: Box;
  // Tablo sütunlarının çekirdek kutusunun iç kenarına uzaklığı.
  readonly cols: readonly [number, number, number];
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const SINYALLER_WIDE: SinyallerLayout = {
  width: 600,
  height: 400,
  font: 13,
  sender: [14, 200, 14, 150],
  kernel: [212, 586, 14, 150],
  process: [14, 586, 162, 300],
  main: [26, 286, 200, 288],
  handler: [314, 574, 200, 288],
  result: [14, 586, 312, 372],
  cols: [0, 120, 216],
  lineH: 24,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SINYALLER_NARROW: SinyallerLayout = {
  width: 400,
  height: 290,
  font: 11,
  sender: [8, 150, 8, 104],
  kernel: [156, 392, 8, 104],
  process: [8, 392, 112, 196],
  main: [16, 188, 136, 190],
  handler: [212, 384, 136, 190],
  result: [8, 392, 204, 256],
  cols: [0, 78, 136],
  lineH: 17,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: SinyallerLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Ana döngü ve işleyici kutularının içindeki satırlar.
export const innerY = (v: SinyallerLayout, box: Box, k: number) => box[2] + v.font + 6 + k * v.lineH;

// Deneyin adım metni; anahtarlar src/i18n/sinyaller-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const vars = { s: p.signal, n: NUMBER[p.signal], k: SENDER[p.signal].command, c: exitStatus(p) ?? 0, pid: PID };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.disposition}`, vars), ...(setupOk(p) ? [] : [part('hazir-red', vars)])] };
  return { title: part('b-olay'), body: [part(outcome(p), vars)] };
}

export interface SinyallerLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): SinyallerLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
