import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İşletim sistemi tespiti. Üç hedef var: Linux web sunucusu, Windows dosya sunucusu ve bir yönlendirici.
// Her işletim sistemi giden paketlere kendi varsayılan ilk TTL değerini yazar: Linux 64, Windows 128, ağ cihazı 255.
// Paket her yönlendiricide TTL'yi bir azaltır; gelen değer yukarıya, en yakın ilk değere tamamlanır.
// - TTL tahmini: hedefe bir ping gider, cevabın TTL'sine bakılır. Yönetici ilk değeri değiştirirse tahmin yanılır.
// - Aktif parmak izi: hedefe 16 özel sonda gider; cevapların TTL, pencere boyu, TCP seçenekleri gibi birçok özelliği
//   bilinen parmak izleriyle karşılaştırılır. Tek özellik değişince diğerleri yine gerçek sistemi gösterir.
// - Pasif parmak izi: hiç paket gönderilmez, ağdaki trafik izlenir; trafik göndermeyen hedef görülmez.

export const METHODS = ['ttl', 'aktif', 'pasif'] as const;
export type Method = (typeof METHODS)[number];
export const CONFIGS = ['varsayilan', 'ttl128'] as const;
export type Config = (typeof CONFIGS)[number];
export const FAMILIES = ['linux', 'windows', 'ag'] as const;
export type Family = (typeof FAMILIES)[number];
export const INITIAL_TTL: Readonly<Record<Family, number>> = { linux: 64, windows: 128, ag: 255 };
// Aktif parmak izinde hedef başına gönderilen sonda sayısı; Nmap en fazla 16 TCP, UDP ve ICMP sondası gönderir.
export const ACTIVE_PROBES = 16;
export const CHANGED_TTL = 128;

export interface Host {
  readonly id: string;
  readonly ip: string;
  readonly os: Family;
  // Test edenle hedef arasındaki yönlendirici sayısı.
  readonly hops: number;
  // İzleme süresince ağda trafik gönderiyor mu.
  readonly talks: boolean;
}
export const HOSTS: readonly Host[] = [
  { id: 'web', ip: '203.0.113.10', os: 'linux', hops: 6, talks: true },
  { id: 'dosya', ip: '203.0.113.20', os: 'windows', hops: 6, talks: true },
  { id: 'yonlendirici', ip: '203.0.113.1', os: 'ag', hops: 1, talks: false },
];
// Yöneticinin ilk TTL değerini değiştirdiği hedef.
export const CHANGED_HOST = 'web';

export interface Params {
  readonly method: Method;
  readonly config: Config;
}
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((method) => CONFIGS.map((config) => ({ method, config })));

export const initialOf = (h: Host, config: Config) => (config === 'ttl128' && h.id === CHANGED_HOST ? CHANGED_TTL : INITIAL_TTL[h.os]);
export const observedOf = (h: Host, config: Config) => initialOf(h, config) - h.hops;
// Gelen TTL yukarıya, en yakın varsayılan ilk değere tamamlanır.
export function ttlGuess(observed: number): Family {
  const fit = FAMILIES.filter((f) => INITIAL_TTL[f] >= observed).sort((a, b) => INITIAL_TTL[a] - INITIAL_TTL[b]);
  return fit[0] ?? 'ag';
}

export interface Finding {
  readonly host: Host;
  readonly observed: number;
  // Tahmin; hedef görülmediyse null.
  readonly guess: Family | null;
  readonly correct: boolean;
}
export interface Outcome {
  readonly findings: readonly Finding[];
  readonly correct: number;
  readonly wrong: readonly Finding[];
  readonly unseen: readonly Finding[];
  readonly packets: number;
  // Olağan dışı sondalar saldırı tespit sistemine takılabilir.
  readonly alarm: boolean;
}
export function outcome(p: Params): Outcome {
  const findings = HOSTS.map((host): Finding => {
    const observed = observedOf(host, p.config);
    const guess = p.method === 'ttl' ? ttlGuess(observed) : p.method === 'pasif' && !host.talks ? null : host.os;
    return { host, observed, guess, correct: guess === host.os };
  });
  return {
    findings,
    correct: findings.filter((f) => f.correct).length,
    wrong: findings.filter((f) => f.guess !== null && !f.correct),
    unseen: findings.filter((f) => f.guess === null),
    packets: p.method === 'ttl' ? HOSTS.length : p.method === 'aktif' ? HOSTS.length * ACTIVE_PROBES : 0,
    alarm: p.method === 'aktif',
  };
}

export type Show = 'bos' | 'tespit';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { method: 'ttl', config: 'varsayilan' } },
  { id: 'ttl', show: 'tespit', p: { method: 'ttl', config: 'varsayilan' } },
  { id: 'ttl-degisti', show: 'tespit', p: { method: 'ttl', config: 'ttl128' } },
  { id: 'aktif', show: 'tespit', p: { method: 'aktif', config: 'ttl128' } },
  { id: 'pasif', show: 'tespit', p: { method: 'pasif', config: 'ttl128' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'tespit', show: 'tespit', p },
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

// Hedefler ilerleyişin ilk %80'inde sırayla incelenir: aralığın ilk yarısında kanıt, ikinci yarısında tahmin gelir.
export const HOST_END = 0.8;
export type HostView = 'bekliyor' | 'kanit' | 'tahmin';
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'tespit';
  const slot = HOST_END / HOSTS.length;
  const hosts = Object.fromEntries(
    HOSTS.map((h, k) => [h.id, !on || q < k * slot ? 'bekliyor' : q < (k + 0.5) * slot ? 'kanit' : 'tahmin']),
  ) as Record<string, HostView>;
  const packets = on ? Math.round(outcome(stage.p).packets * Math.min(1, q / HOST_END)) : 0;
  return { hosts, packets, done: on && q >= 1 };
}

export type Box = readonly [number, number, number, number];
export interface IsTespitLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Üstte üç hedefin satırları, altta sonuç.
  readonly hosts: Box;
  readonly result: Box;
  readonly rowH: number;
  readonly icon: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const ISTESPIT_WIDE: IsTespitLayout = {
  width: 600,
  height: 400,
  font: 13,
  hosts: [14, 586, 14, 250],
  result: [14, 586, 260, 362],
  rowH: 58,
  icon: 26,
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ISTESPIT_NARROW: IsTespitLayout = {
  width: 400,
  height: 290,
  font: 11,
  hosts: [8, 392, 8, 186],
  result: [8, 392, 194, 270],
  rowH: 44,
  icon: 18,
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: IsTespitLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Hedefin satırı; başlığın altından başlar.
export function hostRow(v: IsTespitLayout, k: number): Box {
  const b = v.hosts;
  const gap = v.pad / 2;
  const y = rowY(v, b, 0) + v.pad + k * (v.rowH + gap);
  return [b[0] + v.pad, b[1] - v.pad, y, y + v.rowH];
}

// Deneyin adım metni; anahtarlar src/i18n/istespit-deney.ts'tedir. Hedef ve aile adları @ ile names'ten gelir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.method}`), part(`ayar-${p.config}`)] };
  const body: TextPart[] = [];
  if (p.method === 'ttl')
    for (const f of o.findings)
      body.push(part('ttl-satir', { h: `@${f.host.id}`, o: f.observed, i: INITIAL_TTL[f.guess ?? 'ag'], a: INITIAL_TTL[f.guess ?? 'ag'] - f.observed, g: `@${f.guess ?? 'ag'}` }));
  body.push(part('r-dogru', { n: o.correct, t: HOSTS.length }));
  for (const f of o.wrong) body.push(part('yanlis', { h: `@${f.host.id}`, r: `@${f.host.os}` }));
  const changed = o.findings.find((f) => f.host.id === CHANGED_HOST);
  if (p.method !== 'ttl' && p.config === 'ttl128' && changed?.correct) body.push(part('coklu'));
  for (const f of o.unseen) body.push(part('gorulmedi', { h: `@${f.host.id}` }));
  body.push(o.packets ? part('paket', { k: o.packets }) : part('paket-yok'));
  if (o.alarm) body.push(part('alarm'));
  return { title: part(`b-${p.method}`), body };
}

export interface IsTespitLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): IsTespitLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
