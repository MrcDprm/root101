import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Pasif keşif. Test eden kişi hedef şirket ornek.example hakkında bilgi toplar. Pasif kaynaklar üçüncü taraflardır:
// sertifika kayıtları, RDAP, iş ilanları, arama motoru ve web arşivi. Bunlara giden istek hedefe hiç uğramaz; hedefin
// kayıtlarında iz kalmaz. Aktif keşifte istek hedefin kendisine gider: siteyi ziyaret etmek web sunucusunun erişim
// kaydına birkaç satır yazar; port tarama güvenlik duvarının kaydına bin bağlantı denemesi yazar ve saldırı tespit
// sistemini uyarır.
//
// Şirket dış izini küçültmüş olabilir: joker sertifika, gizli iletişim bilgisi, genel iş ilanları, temizlenmiş belgeler.
// Önlem bazı kaynakları susturur; web arşivi ise geçmişte yayınlananı saklar ve önlemden etkilenmez.

export const SOURCES = ['ct', 'rdap', 'ilan', 'arama', 'arsiv', 'ziyaret', 'tarama'] as const;
export type Source = (typeof SOURCES)[number];
export const ACTIVE: readonly Source[] = ['ziyaret', 'tarama'];
export const GUARDS = ['yok', 'var'] as const;
export type Guard = (typeof GUARDS)[number];
export const ITEMS = ['portal', 'vpn', 'test', 'kisi', 'ns', 'blok', 'teknoloji', 'eposta', 'calisan', 'panel', 'sunucu', 'portlar'] as const;
export type Item = (typeof ITEMS)[number];
// Test edenin adresi ve hedefin web sunucusu belgeleme bloklarındandır, RFC 5737.
export const TESTER_IP = '192.0.2.66';
export const TARGET_IP = '203.0.113.10';

// Her kaynağın verdiği bilgi; önlem varsa ve yoksa.
export const YIELD: Readonly<Record<Source, Readonly<Record<Guard, readonly Item[]>>>> = {
  ct: { yok: ['portal', 'vpn', 'test'], var: [] },
  rdap: { yok: ['kisi', 'ns', 'blok'], var: ['ns', 'blok'] },
  ilan: { yok: ['teknoloji'], var: [] },
  arama: { yok: ['eposta', 'calisan'], var: [] },
  arsiv: { yok: ['panel'], var: ['panel'] },
  ziyaret: { yok: ['sunucu'], var: ['sunucu'] },
  tarama: { yok: ['portlar'], var: ['portlar'] },
};
// Hedefin erişim kaydına düşen satır sayısı; port tarama 65535 portun bir kısmını dener.
export const LOG_LINES: Readonly<Record<Source, number>> = { ct: 0, rdap: 0, ilan: 0, arama: 0, arsiv: 0, ziyaret: 3, tarama: 1000 };

export interface Params {
  readonly source: Source;
  readonly guard: Guard;
}
export const ALL_PARAMS: readonly Params[] = SOURCES.flatMap((source) => GUARDS.map((guard) => ({ source, guard })));

export interface Outcome {
  readonly active: boolean;
  readonly items: readonly Item[];
  // Önlemin susturduğu bilgi.
  readonly hidden: readonly Item[];
  readonly logs: number;
  readonly alarm: boolean;
}
export function outcome(p: Params): Outcome {
  const active = ACTIVE.includes(p.source);
  const items = YIELD[p.source][p.guard];
  const hidden = YIELD[p.source].yok.filter((x) => !items.includes(x));
  return { active, items, hidden, logs: LOG_LINES[p.source], alarm: p.source === 'tarama' };
}

export type Show = 'bos' | 'sorgu';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { source: 'ct', guard: 'yok' } },
  { id: 'ct', show: 'sorgu', p: { source: 'ct', guard: 'yok' } },
  { id: 'arama', show: 'sorgu', p: { source: 'arama', guard: 'yok' } },
  { id: 'tarama', show: 'sorgu', p: { source: 'tarama', guard: 'yok' } },
  { id: 'onlem', show: 'sorgu', p: { source: 'ct', guard: 'var' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'sorgu', show: 'sorgu', p },
];

export const STEP_MS = 5000;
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

// Sorgu üç parçadır: istek gider, cevap döner, bilgi deftere yazılır. Aktif keşifte istek hedefe varınca kayıt
// satırları yazılmaya başlar; port taramada uyarı en sonda gelir.
export const GO_END = 0.35;
export const BACK_END = 0.6;
export const ALARM_AT = 0.85;
// Sahnede gösterilen kayıt satırı en çok üçtür; port taramanın geri kalanı sayıyla yazılır.
export const LOG_SHOWN = 3;
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'sorgu';
  const o = outcome(stage.p);
  if (!on) return { packet: null, items: 0, logs: 0, count: 0, alarm: false, done: false };
  // Paketin yolu: 0 ile 1 arası gider, 1 ile 2 arası döner.
  const packet = q < GO_END ? q / GO_END : q < BACK_END ? 1 + (q - GO_END) / (BACK_END - GO_END) : null;
  const n = o.items.length;
  const items = q < BACK_END ? 0 : Math.min(n, Math.floor(((q - BACK_END) / (0.95 - BACK_END)) * n) + 1);
  const shown = Math.min(o.logs, LOG_SHOWN);
  const logs = !o.active || q < GO_END ? 0 : Math.min(shown, Math.floor(((q - GO_END) / (ALARM_AT - GO_END)) * shown) + 1);
  // Kayıttaki satır sayısı istek vardığından beri artar ve ALARM_AT'te tamamlanır.
  const count = !o.active || q < GO_END ? 0 : Math.round(o.logs * clamp01((q - GO_END) / (ALARM_AT - GO_END)));
  return { packet, items, logs, count, alarm: o.alarm && q >= ALARM_AT, done: q >= 1 };
}

export type Box = readonly [number, number, number, number];
export interface PasifLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda test eden, sağ üstte üçüncü taraf kaynak, sağ ortada hedef ve kaydı, altta keşif defteri.
  readonly tester: Box;
  readonly source: Box;
  readonly target: Box;
  readonly notebook: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const PASIF_WIDE: PasifLayout = {
  width: 600,
  height: 400,
  font: 13,
  tester: [14, 200, 70, 156],
  source: [290, 586, 14, 100],
  target: [290, 586, 112, 234],
  notebook: [14, 586, 244, 374],
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const PASIF_NARROW: PasifLayout = {
  width: 400,
  height: 290,
  font: 11,
  tester: [8, 132, 44, 104],
  source: [176, 392, 8, 64],
  target: [176, 392, 72, 162],
  notebook: [8, 392, 170, 268],
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: PasifLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Okun iki ucu: test edenin sağ kenarından kaynağın ya da hedefin sol kenarına.
export function arrow(v: PasifLayout, active: boolean) {
  const t = v.tester;
  const to = active ? v.target : v.source;
  return { x1: t[1], y1: (t[2] + t[3]) / 2, x2: to[0], y2: (to[2] + to[3]) / 2 };
}

// Deneyin adım metni; anahtarlar src/i18n/pasif-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  const vars = { s: `@s-${p.source}` };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${o.active ? 'aktif' : 'pasif'}`, vars), part(`onlem-${p.guard}`)] };
  const body: TextPart[] = [part(`k-${p.source}`)];
  if (o.items.length) body.push(part('bulunan', { x: o.items.map((x) => `@i-${x}`).join('|') }));
  if (o.hidden.length) body.push(part('gizlenen', { x: o.hidden.map((x) => `@i-${x}`).join('|') }));
  if (p.guard === 'var' && !o.hidden.length) body.push(part(o.active ? 'onlem-etkisiz-aktif' : 'onlem-etkisiz'));
  body.push(part(o.alarm ? 'iz-alarm' : o.active ? 'iz-kayit' : 'iz-yok', { n: o.logs }));
  return { title: part(o.active ? 'b-aktif' : 'b-pasif'), body };
}

export interface PasifLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): PasifLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
