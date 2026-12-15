import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Servis ve sürüm tespiti. Port taraması hedef 203.0.113.10'da dört açık port buldu; şimdi her portta hangi
// servisin, hangi sürümün çalıştığı aranıyor. Üç yol var:
// - Port tablosu: servis adı port numarasından tahmin edilir. Hedefe bağlanılmaz; sürüm bilinmez ve taşınmış bir
//   servis yanlış tahmin edilir.
// - Karşılama satırı: tarayıcı bağlanır ve servisin ilk söylediğini okur. FTP ve SSH önce kendisi konuşur; HTTP
//   istemcinin isteğini bekler ve susar.
// - Sondalar: karşılama gelmezse tarayıcı servise uygun istekler gönderir, örneğin HTTP GET, ve cevabı tanır.
// Yönetici FTP karşılamasını ve nginx'in Server başlığını sürümsüz yapabilir; OpenSSH'in sürüm satırı ise ayarla
// değişmez.

export const METHODS = ['port', 'banner', 'sonda'] as const;
export type Method = (typeof METHODS)[number];
export const CONFIGS = ['acik', 'gizli'] as const;
export type Config = (typeof CONFIGS)[number];

export const TARGET_IP = '203.0.113.10';

export interface Service {
  readonly port: number;
  // Gerçekte çalışan servis ve port tablosundaki tahmin.
  readonly real: string;
  readonly guess: string;
  readonly product: string;
  readonly version: string;
  // Bağlanınca önce servis mi konuşur.
  readonly speaksFirst: boolean;
  // Sürüm ayarla gizlenebilir mi.
  readonly hideable: boolean;
  // Servisin varsayılan ve gizli ayardaki cevabı: karşılama satırı ya da sondaya gelen cevap.
  readonly reply: Readonly<Record<Config, string>>;
}
const SSH_LINE = 'SSH-2.0-OpenSSH_8.9p1';
export const SERVICES: readonly Service[] = [
  { port: 21, real: 'ftp', guess: 'ftp', product: 'vsftpd', version: '3.0.3', speaksFirst: true, hideable: true, reply: { acik: '220 vsFTPd 3.0.3', gizli: '220 FTP ready' } },
  { port: 22, real: 'ssh', guess: 'ssh', product: 'OpenSSH', version: '8.9p1', speaksFirst: true, hideable: false, reply: { acik: SSH_LINE, gizli: SSH_LINE } },
  { port: 80, real: 'http', guess: 'http', product: 'nginx', version: '1.18.0', speaksFirst: false, hideable: true, reply: { acik: 'Server: nginx/1.18.0', gizli: 'Server: nginx' } },
  // Yönetici SSH'yi 8080'e taşımış; port tablosu bu portu HTTP vekil sunucusu sanır.
  { port: 8080, real: 'ssh', guess: 'http-proxy', product: 'OpenSSH', version: '8.9p1', speaksFirst: true, hideable: false, reply: { acik: SSH_LINE, gizli: SSH_LINE } },
];
export const PROBE = 'GET / HTTP/1.0';

export interface Params {
  readonly method: Method;
  readonly config: Config;
}
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((method) => CONFIGS.map((config) => ({ method, config })));

// Ekrandaki satır: port tablosundaki tahmin, servisten gelen satır, tarayıcının gönderdiği sonda ya da sessizlik.
export type LineKind = 'tablo' | 'gelen' | 'giden' | 'sessiz';
export interface Line {
  readonly port: number;
  readonly kind: LineKind;
  readonly text: string;
}
export interface Finding {
  readonly service: Service;
  // Bulunan servis ve sürüm; bilinmiyorsa null.
  readonly found: string | null;
  readonly version: string | null;
  readonly correct: boolean;
  // Sürüm yönetici ayarıyla gizlendiği için mi bulunamadı.
  readonly hidden: boolean;
}
export interface Outcome {
  readonly lines: readonly Line[];
  readonly findings: readonly Finding[];
  readonly correct: number;
  readonly wrong: readonly Finding[];
  readonly versions: number;
  // Hedefe açılan bağlantı; her biri servisin kaydına düşer.
  readonly connections: number;
}
export function outcome(p: Params): Outcome {
  const lines: Line[] = [];
  let connections = 0;
  const findings = SERVICES.map((s): Finding => {
    if (p.method === 'port') {
      lines.push({ port: s.port, kind: 'tablo', text: s.guess });
      return { service: s, found: s.guess, version: null, correct: s.guess === s.real, hidden: false };
    }
    connections += 1;
    const reply = s.reply[p.config];
    const hidden = p.config === 'gizli' && s.hideable;
    if (s.speaksFirst) {
      lines.push({ port: s.port, kind: 'gelen', text: reply });
      return { service: s, found: s.real, version: hidden ? null : s.version, correct: true, hidden };
    }
    lines.push({ port: s.port, kind: 'sessiz', text: '' });
    if (p.method === 'banner') return { service: s, found: null, version: null, correct: false, hidden: false };
    // Sessiz servise sonda yeni bir bağlantıyla gider.
    connections += 1;
    lines.push({ port: s.port, kind: 'giden', text: PROBE }, { port: s.port, kind: 'gelen', text: reply });
    return { service: s, found: s.real, version: hidden ? null : s.version, correct: true, hidden };
  });
  return {
    lines,
    findings,
    correct: findings.filter((f) => f.correct).length,
    wrong: findings.filter((f) => f.found !== null && !f.correct),
    versions: findings.filter((f) => f.version !== null).length,
    connections,
  };
}

export type Show = 'bos' | 'tespit';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { method: 'port', config: 'acik' } },
  { id: 'port', show: 'tespit', p: { method: 'port', config: 'acik' } },
  { id: 'banner', show: 'tespit', p: { method: 'banner', config: 'acik' } },
  { id: 'sonda', show: 'tespit', p: { method: 'sonda', config: 'acik' } },
  { id: 'gizli', show: 'tespit', p: { method: 'sonda', config: 'gizli' } },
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

// Satırlar ilerleyişin ilk %80'inde eşit aralıkla yazılır; bir portun envanter kartı o portun son satırı
// yazılınca dolar. Sonuç tespit bitince yazılır.
export const LINE_END = 0.8;
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'tespit';
  const o = outcome(stage.p);
  const slot = LINE_END / o.lines.length;
  const shown = on ? o.lines.filter((_, k) => q >= (k + 0.5) * slot).length : 0;
  const lastLine = (port: number) => o.lines.map((l) => l.port).lastIndexOf(port);
  const decided = Object.fromEntries(SERVICES.map((s) => [s.port, on && shown > lastLine(s.port)])) as Record<number, boolean>;
  return { shown, decided, done: on && q >= 1 };
}

export type Box = readonly [number, number, number, number];
export interface ServisSurumLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda tarayıcının ekranı, sağda envanter, altta sonuç.
  readonly screen: Box;
  readonly inventory: Box;
  readonly result: Box;
  readonly cardH: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const SERVISSURUM_WIDE: ServisSurumLayout = {
  width: 600,
  height: 400,
  font: 13,
  screen: [14, 330, 14, 250],
  inventory: [340, 586, 14, 250],
  result: [14, 586, 260, 362],
  cardH: 44,
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SERVISSURUM_NARROW: ServisSurumLayout = {
  width: 400,
  height: 290,
  font: 11,
  screen: [8, 226, 8, 186],
  inventory: [234, 392, 8, 186],
  result: [8, 392, 194, 270],
  cardH: 32,
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: ServisSurumLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Envanterdeki port kartı; başlığın altından başlar, iki satırlıktır: servis ve sürüm.
export function card(v: ServisSurumLayout, k: number): Box {
  const b = v.inventory;
  const gap = v.pad / 2;
  const top = rowY(v, b, 0) + v.pad;
  const y = top + k * (v.cardH + gap);
  return [b[0] + v.pad, b[1] - v.pad, y, y + v.cardH];
}
// Ürün ve sürüm, örneğin nginx 1.18.0.
export const productOf = (s: Service) => `${s.product} ${s.version}`;

// Deneyin adım metni; anahtarlar src/i18n/servissurum-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const unique = (xs: readonly string[]) => [...new Set(xs)];
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.method}`), part(`ayar-${p.config}`)] };
  const body: TextPart[] = [part('r-dogru', { n: o.correct, t: SERVICES.length })];
  for (const f of o.wrong) body.push(part('yanlis', { p: f.service.port, g: f.found ?? '', r: f.service.real }));
  for (const f of o.findings.filter((x) => x.found === null)) body.push(part('sessiz', { p: f.service.port }));
  const known = unique(o.findings.filter((f) => f.version !== null).map((f) => productOf(f.service)));
  body.push(known.length ? part('surum', { v: o.versions, x: known.join('|') }) : part('surum-yok'));
  const hidden = unique(o.findings.filter((f) => f.hidden).map((f) => f.service.product));
  if (hidden.length) body.push(part('gizli-sonuc', { x: hidden.join('|') }));
  body.push(o.connections ? part('baglanti', { c: o.connections }) : part('baglanti-yok'));
  return { title: part(`b-${p.method}`), body };
}

export interface ServisSurumLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ServisSurumLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
