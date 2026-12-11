import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Sızma testi nedir. Örnek bir şirkete dört günlük, 32 saatlik bir test yapılır. Şirketin üç varlığında dört gerçek
// zafiyet ve bir yanlış alarm vardır. Zafiyet taraması birkaç saatte bilinen sürümleri bulur ama hiçbirini kanıtlamaz,
// yanlış alarmı da raporlar. Sızma testinde test eden kişi önce keşif yapar, sonra bulguları sırayla dener ve kanıtlar.
//
// Kutu türü test edene verilen bilgidir. Kara kutuda yalnız şirketin adı verilir; keşif uzun sürer ve çalışan
// portalına hesap olmadan girilemez. Gri kutuda bir çalışan hesabı ve ağ çizimi, beyaz kutuda bunlara ek olarak
// kaynak kod verilir. Kod okunabildiği için SQL injection beyaz kutuda çok daha kısa sürede bulunur.
//
// Sayılar elle seçilmiş örnek değerlerdir; gerçek bir testin süresi kapsama ve ekibe göre değişir.

export const KINDS = ['tarama', 'sizma'] as const;
export type Kind = (typeof KINDS)[number];
export const BOXES = ['kara', 'gri', 'beyaz'] as const;
export type BoxType = (typeof BOXES)[number];
export const ASSETS = ['web', 'vpn', 'portal'] as const;
export type Asset = (typeof ASSETS)[number];
// Bulgular, test edenin onları denediği sırayla.
export const FINDINGS = ['eklenti', 'vpn', 'ssh', 'idor', 'sql'] as const;
export type Finding = (typeof FINDINGS)[number];
export const ASSET_OF: Readonly<Record<Finding, Asset>> = { eklenti: 'web', vpn: 'vpn', ssh: 'vpn', idor: 'portal', sql: 'portal' };
// OpenSSH'nin sürüm numarası eski görünür ama dağıtım güvenlik yamasını geri taşımıştır; zafiyet yoktur.
export const FALSE_ALARM: Finding = 'ssh';

export const BUDGET = 32;
// Keşfin süresi, saat.
export const RECON: Readonly<Record<BoxType, number>> = { kara: 16, gri: 6, beyaz: 2 };
// Bir bulguyu denemenin ve kanıtlamanın süresi, saat. null: bu kutuda bulguya ulaşılamaz; portal hesap ister.
export const COST: Readonly<Record<Finding, Readonly<Record<BoxType, number | null>>>> = {
  eklenti: { kara: 4, gri: 4, beyaz: 4 },
  vpn: { kara: 6, gri: 6, beyaz: 6 },
  ssh: { kara: 1, gri: 1, beyaz: 1 },
  idor: { kara: null, gri: 8, beyaz: 8 },
  sql: { kara: null, gri: 10, beyaz: 3 },
};
// Tarayıcı bilinen sürümleri ve kimlik bilgisiyle portaldaki SQL injection belirtisini bulur; mantık hatasını, IDOR'u
// göremez. Kimlik bilgisiyle tarama bir saat daha sürer.
export const SCAN_HOURS: Readonly<Record<BoxType, number>> = { kara: 2, gri: 3, beyaz: 3 };
export const scanFinds = (box: BoxType): readonly Finding[] => (box === 'kara' ? ['eklenti', 'vpn', 'ssh'] : ['eklenti', 'vpn', 'ssh', 'sql']);

export interface Params {
  readonly kind: Kind;
  readonly box: BoxType;
}
export const ALL_PARAMS: readonly Params[] = KINDS.flatMap((kind) => BOXES.map((box) => ({ kind, box })));

// Bir bulgunun sonda raporda nasıl göründüğü.
export type Status = 'kanitlandi' | 'olasi' | 'yanlis' | 'elendi' | 'bulunamadi';
// Süre çubuğundaki bir blok: keşif, tarama ya da bir bulgu.
export interface Block {
  readonly id: 'kesif' | 'tarama' | Finding;
  readonly start: number;
  readonly end: number;
}
// Bulgu bulunamadıysa nedeni: hesap yok ya da süre yetmedi.
export type Missing = 'hesap' | 'sure';
export interface Outcome {
  readonly blocks: readonly Block[];
  readonly status: Readonly<Record<Finding, Status>>;
  // Bulgunun sonucunun belli olduğu saat; bulunamayanlar testin sonunda belli olur.
  readonly at: Readonly<Record<Finding, number>>;
  readonly missing: Readonly<Partial<Record<Finding, Missing>>>;
  readonly hours: number;
  readonly proven: number;
  readonly possible: number;
  readonly falseInReport: number;
  readonly notFound: number;
}

export function outcome(p: Params): Outcome {
  const status = {} as Record<Finding, Status>;
  const at = {} as Record<Finding, number>;
  const missing: Partial<Record<Finding, Missing>> = {};
  const blocks: Block[] = [];
  let hours: number;
  if (p.kind === 'tarama') {
    hours = SCAN_HOURS[p.box];
    blocks.push({ id: 'tarama', start: 0, end: hours });
    const found = scanFinds(p.box);
    // Tarayıcının bulguları tarama boyunca eşit aralıklarla düşer.
    FINDINGS.forEach((x) => {
      const k = found.indexOf(x);
      status[x] = k < 0 ? 'bulunamadi' : x === FALSE_ALARM ? 'yanlis' : 'olasi';
      at[x] = k < 0 ? hours : (hours * (k + 1)) / found.length;
    });
  } else {
    let t = RECON[p.box];
    blocks.push({ id: 'kesif', start: 0, end: t });
    for (const x of FINDINGS) {
      const cost = COST[x][p.box];
      if (cost === null) {
        missing[x] = 'hesap';
        continue;
      }
      if (t + cost > BUDGET) {
        missing[x] = 'sure';
        continue;
      }
      blocks.push({ id: x, start: t, end: t + cost });
      t += cost;
      status[x] = x === FALSE_ALARM ? 'elendi' : 'kanitlandi';
      at[x] = t;
    }
    hours = t;
    for (const x of FINDINGS) {
      if (missing[x]) {
        status[x] = 'bulunamadi';
        at[x] = hours;
      }
    }
  }
  const count = (s: Status) => FINDINGS.filter((x) => status[x] === s).length;
  return {
    blocks,
    status,
    at,
    missing,
    hours,
    proven: count('kanitlandi'),
    possible: count('olasi'),
    falseInReport: count('yanlis'),
    // Gerçek zafiyetlerden bulunamayanlar; yanlış alarm bu sayıya girmez.
    notFound: FINDINGS.filter((x) => x !== FALSE_ALARM && status[x] === 'bulunamadi').length,
  };
}
// Süre yetmediği için bulunamayan bulgunun ihtiyacı ve kalan süre.
export function shortfall(p: Params): { readonly finding: Finding; readonly need: number; readonly left: number } | null {
  const o = outcome(p);
  const x = FINDINGS.find((f) => o.missing[f] === 'sure');
  if (!x) return null;
  return { finding: x, need: COST[x][p.box] ?? 0, left: BUDGET - o.hours };
}

export type Show = 'bos' | 'test';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { kind: 'sizma', box: 'gri' } },
  { id: 'tarama', show: 'test', p: { kind: 'tarama', box: 'kara' } },
  { id: 'kara', show: 'test', p: { kind: 'sizma', box: 'kara' } },
  { id: 'gri', show: 'test', p: { kind: 'sizma', box: 'gri' } },
  { id: 'beyaz', show: 'test', p: { kind: 'sizma', box: 'beyaz' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'test', show: 'test', p },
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

// Sahne o anda neyi gösterir. Saat testin harcadığı süre boyunca q ile ilerler; bulgunun sonucu kendi saatinde belli
// olur, bulunamayanlar test bitince yazılır.
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'test';
  const o = outcome(stage.p);
  const hour = on ? o.hours * q : 0;
  const done = on && q >= 1;
  const shown = (x: Finding): Status | null => {
    if (!on) return null;
    if (o.status[x] === 'bulunamadi') return done ? 'bulunamadi' : null;
    return hour >= o.at[x] ? o.status[x] : null;
  };
  const status = Object.fromEntries(FINDINGS.map((x) => [x, shown(x)])) as Record<Finding, Status | null>;
  // Şu an üzerinde çalışılan blok.
  const current = on && !done ? (o.blocks.find((b) => hour >= b.start && hour < b.end)?.id ?? null) : null;
  return { hour, done, status, current, report: done };
}

export type Box = readonly [number, number, number, number];
export interface SizmaLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Üstte süre çubuğu, ortada üç varlık, altta rapor.
  readonly timeBox: Box;
  readonly bar: Box;
  readonly assets: readonly [number, number];
  readonly assetY: readonly [number, number];
  readonly gap: number;
  readonly report: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const SIZMA_WIDE: SizmaLayout = {
  width: 600,
  height: 400,
  font: 13,
  timeBox: [14, 586, 14, 92],
  bar: [26, 574, 50, 70],
  assets: [14, 586],
  assetY: [104, 262],
  gap: 12,
  report: [14, 586, 274, 362],
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SIZMA_NARROW: SizmaLayout = {
  width: 400,
  height: 290,
  font: 11,
  timeBox: [8, 392, 8, 64],
  bar: [16, 384, 34, 48],
  assets: [8, 392],
  assetY: [72, 190],
  gap: 6,
  report: [8, 392, 198, 264],
  lineH: 17,
  pad: 8,
  footY: 282,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: SizmaLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export function assetBox(v: SizmaLayout, k: number): Box {
  const w = (v.assets[1] - v.assets[0] - 2 * v.gap) / 3;
  const x0 = v.assets[0] + k * (w + v.gap);
  return [x0, x0 + w, v.assetY[0], v.assetY[1]];
}
// Saat çubukta bir x konumuna çevrilir; çubuğun tamamı 32 saattir.
export const hourX = (v: SizmaLayout, h: number) => v.bar[0] + ((v.bar[1] - v.bar[0]) * h) / BUDGET;

// Deneyin adım metni; anahtarlar src/i18n/sizma-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.kind}`), part(`kutu-${p.box}`)] };
  const body: TextPart[] = [];
  if (p.kind === 'tarama') body.push(part('r-tarama', { h: o.hours, n: o.possible }), part(p.box === 'kara' ? 'tarama-kara' : 'tarama-kimlik'));
  else {
    body.push(part('r-sizma', { r: RECON[p.box], k: o.proven, h: o.hours, b: BUDGET }));
    const s = shortfall(p);
    if (FINDINGS.some((x) => o.missing[x] === 'hesap')) body.push(part('eksik-hesap'));
    else if (s) body.push(part('eksik-sure', { need: s.need, left: s.left }));
    else body.push(part('eksik-yok', { left: BUDGET - o.hours }));
  }
  return { title: part(`b-${p.kind}`), body };
}

export interface SizmaLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): SizmaLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
