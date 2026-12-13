import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Port tarama. Tarayıcı 192.0.2.66, hedef 203.0.113.10; ikisi de belgeleme bloğundandır, RFC 5737.
// Hedefte beş TCP ve üç UDP portu var. Tarama türü hangi protokolün sorulacağını ve açık portta ne olacağını,
// güvenlik duvarının ayarı izinsiz portlara gelen paketin akıbetini belirler:
// - SYN taraması yarım açık bağlantıdır: SYN/ACK gelince tarayıcı RST gönderir, bağlantı servise hiç ulaşmaz.
// - Bağlantı taraması üçlü el sıkışmayı tamamlar; servis bağlantıyı kabul eder ve kendi kaydına yazar.
// - UDP taramasında bağlantı yoktur: cevap gelirse port açık, ICMP port ulaşılamaz gelirse kapalıdır; cevap
//   gelmezse port açık da olabilir, duvar paketi düşürmüş de olabilir.
// Duvar izinsiz paketi sessizce düşürürse tarayıcı zaman aşımını bekleyip yeniden dener; ICMP yönetimsel yasak
// cevabıyla reddederse port hemen filtreli sayılır.

export const SCANS = ['syn', 'connect', 'udp'] as const;
export type Scan = (typeof SCANS)[number];
export const FIREWALLS = ['yok', 'dusur', 'reddet'] as const;
export type Firewall = (typeof FIREWALLS)[number];
export type Proto = 'tcp' | 'udp';

export const SCANNER_IP = '192.0.2.66';
export const TARGET_IP = '203.0.113.10';

export interface Port {
  readonly port: number;
  readonly proto: Proto;
  readonly service: string;
  // Portu dinleyen bir servis var mı.
  readonly listening: boolean;
  // Duvar bu porta dışarıdan gelen paketi geçirir mi.
  readonly allowed: boolean;
  // UDP servisi tarayıcının sondasına cevap verir mi. OpenVPN tls-auth ile imzasız paketleri sessizce atar.
  readonly answers: boolean;
}
export const PORTS: readonly Port[] = [
  { port: 22, proto: 'tcp', service: 'ssh', listening: true, allowed: true, answers: true },
  { port: 23, proto: 'tcp', service: 'telnet', listening: false, allowed: false, answers: false },
  { port: 80, proto: 'tcp', service: 'http', listening: true, allowed: true, answers: true },
  { port: 443, proto: 'tcp', service: 'https', listening: true, allowed: true, answers: true },
  // Veritabanı yalnız iç ağa hizmet etmeli; duvar yoksa internetten de görünür.
  { port: 3306, proto: 'tcp', service: 'mysql', listening: true, allowed: false, answers: true },
  { port: 53, proto: 'udp', service: 'dns', listening: true, allowed: true, answers: true },
  { port: 123, proto: 'udp', service: 'ntp', listening: false, allowed: false, answers: false },
  { port: 1194, proto: 'udp', service: 'openvpn', listening: true, allowed: true, answers: false },
];
export const DB_PORT = 3306;
export const protoOf = (scan: Scan): Proto => (scan === 'udp' ? 'udp' : 'tcp');
export const portsOf = (proto: Proto) => PORTS.filter((p) => p.proto === proto);

export interface Params {
  readonly scan: Scan;
  readonly fw: Firewall;
}
export const ALL_PARAMS: readonly Params[] = SCANS.flatMap((scan) => FIREWALLS.map((fw) => ({ scan, fw })));

// Sondaya gelen cevap: SYN/ACK, tamamlanan bağlantı, RST, cevap yok, ICMP yönetimsel yasak, UDP cevabı ya da
// ICMP port ulaşılamaz.
export type Answer = 'synack' | 'baglandi' | 'rst' | 'yok' | 'yasak' | 'udp' | 'ulasilamaz';
export type State = 'acik' | 'kapali' | 'filtreli' | 'acik-filtreli';
export interface Probe {
  readonly port: Port;
  readonly answer: Answer;
  readonly state: State;
}
export function answerOf(scan: Scan, fw: Firewall, port: Port): Answer {
  if (fw !== 'yok' && !port.allowed) return fw === 'dusur' ? 'yok' : 'yasak';
  if (port.proto === 'tcp') return port.listening ? (scan === 'connect' ? 'baglandi' : 'synack') : 'rst';
  if (!port.listening) return 'ulasilamaz';
  return port.answers ? 'udp' : 'yok';
}
// Nmap'in port durumları: cevapsız TCP portu filtreli, cevapsız UDP portu açık|filtreli sayılır.
export function stateOf(answer: Answer, proto: Proto): State {
  switch (answer) {
    case 'synack':
    case 'baglandi':
    case 'udp':
      return 'acik';
    case 'rst':
    case 'ulasilamaz':
      return 'kapali';
    case 'yasak':
      return 'filtreli';
    case 'yok':
      return proto === 'tcp' ? 'filtreli' : 'acik-filtreli';
  }
}

export interface Outcome {
  readonly probes: readonly Probe[];
  readonly count: Readonly<Record<State, number>>;
  readonly byState: Readonly<Record<State, readonly number[]>>;
  // Cevapsız sonda sayısı; her biri için zaman aşımı beklenir.
  readonly waits: number;
  // Tamamlanan bağlantı; her biri servisin kendi kaydına düşer.
  readonly connections: number;
  // Veritabanı portu internetten açık görünüyor mu.
  readonly leak: boolean;
}
const STATES: readonly State[] = ['acik', 'kapali', 'filtreli', 'acik-filtreli'];
export function outcome(p: Params): Outcome {
  const probes = portsOf(protoOf(p.scan)).map((port): Probe => {
    const answer = answerOf(p.scan, p.fw, port);
    return { port, answer, state: stateOf(answer, port.proto) };
  });
  const byState = Object.fromEntries(STATES.map((s) => [s, probes.filter((x) => x.state === s).map((x) => x.port.port)])) as Record<State, number[]>;
  return {
    probes,
    byState,
    count: Object.fromEntries(STATES.map((s) => [s, byState[s].length])) as Record<State, number>,
    waits: probes.filter((x) => x.answer === 'yok').length,
    connections: probes.filter((x) => x.answer === 'baglandi').length,
    leak: probes.some((x) => x.port.port === DB_PORT && x.state === 'acik'),
  };
}

export type Show = 'bos' | 'tarama';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { scan: 'syn', fw: 'yok' } },
  { id: 'syn', show: 'tarama', p: { scan: 'syn', fw: 'yok' } },
  { id: 'baglanti', show: 'tarama', p: { scan: 'connect', fw: 'yok' } },
  { id: 'dusur', show: 'tarama', p: { scan: 'syn', fw: 'dusur' } },
  { id: 'udp', show: 'tarama', p: { scan: 'udp', fw: 'yok' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'tarama', show: 'tarama', p },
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

// Sondalar ilerleyişin ilk %80'inde eşit aralıkla gönderilir; cevabı aralığın ortasında gelir. Cevapsız sonda
// zaman aşımını beklediği için aralığın sonunda filtreli ya da açık|filtreli sayılır.
export const SEND_END = 0.8;
export type PortView = State | 'bilinmiyor' | 'bekliyor';
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'tarama';
  const o = outcome(stage.p);
  const n = o.probes.length;
  const slot = SEND_END / n;
  const sent = on ? o.probes.filter((_, k) => q >= k * slot).length : 0;
  const decided = (k: number, x: Probe) => q >= (k + (x.answer === 'yok' ? 1 : 0.5)) * slot;
  const answered = on ? o.probes.filter((x, k) => x.answer !== 'yok' && q >= (k + 0.5) * slot).length : 0;
  const ports = Object.fromEntries(
    o.probes.map((x, k) => [x.port.port, !on || k >= sent ? 'bilinmiyor' : decided(k, x) ? x.state : 'bekliyor']),
  ) as Record<number, PortView>;
  const waits = on ? o.probes.filter((x, k) => x.answer === 'yok' && decided(k, x)).length : 0;
  return { sent, answered, ports, waits, done: on && q >= 1 };
}

export type Box = readonly [number, number, number, number];
export interface PortTaramaLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda sondalar, ortada duvar, sağda hedefin portları, altta sonuç.
  readonly probes: Box;
  readonly wall: Box;
  readonly target: Box;
  readonly result: Box;
  readonly chipH: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const PORTTARAMA_WIDE: PortTaramaLayout = {
  width: 600,
  height: 400,
  font: 13,
  probes: [14, 282, 14, 258],
  wall: [288, 306, 14, 258],
  target: [312, 586, 14, 258],
  result: [14, 586, 268, 364],
  chipH: 24,
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const PORTTARAMA_NARROW: PortTaramaLayout = {
  width: 400,
  height: 290,
  font: 11,
  probes: [8, 190, 8, 186],
  wall: [194, 204, 8, 186],
  target: [208, 392, 8, 186],
  result: [8, 392, 194, 270],
  chipH: 18,
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: PortTaramaLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Hedef kutusundaki port satırı; başlık ve duvar satırının altından başlar.
export function chip(v: PortTaramaLayout, k: number): Box {
  const t = v.target;
  const gap = v.pad / 2;
  const top = rowY(v, t, 1) + v.pad / 2;
  const y = top + k * (v.chipH + gap);
  return [t[0] + v.pad, t[1] - v.pad, y, y + v.chipH];
}
// Taranmayan protokolün satırı, son port satırının altında.
export const otherY = (v: PortTaramaLayout) => chip(v, Math.max(portsOf('tcp').length, portsOf('udp').length) - 1)[3] + v.pad / 2 + v.font - 2;

// Deneyin adım metni; anahtarlar src/i18n/porttarama-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const list = (xs: readonly number[]) => xs.join('|');
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  const proto = protoOf(p.scan);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.scan}`), part(`ayar-${p.fw}`)] };
  const body: TextPart[] = [part('acik', { x: list(o.byState.acik) })];
  if (o.count.kapali) body.push(part(`kapali-${proto}`, { x: list(o.byState.kapali) }));
  // Duvarın düşürdüğü TCP portu filtreli, reddettiği port her iki protokolde filtrelidir.
  const dropped = o.probes.filter((x) => x.answer === 'yok' && x.state === 'filtreli').map((x) => x.port.port);
  const refused = o.probes.filter((x) => x.answer === 'yasak').map((x) => x.port.port);
  if (dropped.length) body.push(part('filtreli-dusur', { x: list(dropped) }));
  if (refused.length) body.push(part('filtreli-reddet', { x: list(refused) }));
  if (o.count['acik-filtreli']) body.push(part('acik-filtreli', { x: list(o.byState['acik-filtreli']) }));
  if (o.leak) body.push(part('sizinti', { p: DB_PORT }));
  if (p.scan === 'connect') body.push(part('baglanti', { n: o.connections }));
  if (p.scan === 'syn') body.push(part('yarim'));
  body.push(part(o.waits ? 'bekleme' : 'bekleme-yok', { w: o.waits }));
  return { title: part(`b-${p.scan}`), body };
}

export interface PortTaramaLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): PortTaramaLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
