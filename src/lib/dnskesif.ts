import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// DNS keşfi. Hedef ornek.example bölgesinde yedi ad var; test eden kişi bunları üç yolla arar:
// - Bölge aktarımı, AXFR: ad sunucusundan bölgenin tamamını ister. Sunucu yalnız kendi yedek sunucusuna izin vermeliyken
//   herkese açıksa bütün adlar, iç ağ adresleri dahil, tek sorguda gelir. Kapalıysa REFUSED cevabı döner.
// - Sözlükle deneme: sık kullanılan adları tek tek sorar. Sözlükte olmayan ad bulunamaz. Bölgede joker kayıt varsa
//   olmayan adlar da bir adres döndürür ve sahte sonuç çıkar.
// - Sertifika kayıtları: pasif kaynaktır, ad sunucusuna hiç sorgu gitmez; yalnız sertifikası olan adları verir.

export const METHODS = ['axfr', 'sozluk', 'ct'] as const;
export type Method = (typeof METHODS)[number];
export const CONFIGS = ['kapali', 'acik', 'joker'] as const;
export type Config = (typeof CONFIGS)[number];
export const NAMES = ['www', 'mail', 'vpn', 'portal', 'test', 'intranet', 'yedek-db'] as const;
export type Name = (typeof NAMES)[number];
// Bölgenin kayıtları. Adresler belgeleme bloğundandır, RFC 5737; intranet iç ağ adresidir, RFC 1918.
export const ZONE: Readonly<Record<Name, string>> = {
  www: '203.0.113.10',
  mail: '203.0.113.11',
  vpn: '203.0.113.12',
  portal: '203.0.113.13',
  test: '203.0.113.14',
  intranet: '10.0.0.5',
  'yedek-db': '203.0.113.20',
};
// Bölge aktarımı ad sunucusu kayıtlarını da getirir: iki NS, iki adres, SOA ve yedi ad.
export const ZONE_RECORDS = 12;
export const WORDLIST = ['www', 'mail', 'vpn', 'portal', 'test', 'dev'] as const;
// Sertifika kayıtlarında görünen adlar: yalnız TLS sertifikası alınmış olanlar.
export const CERTIFIED: readonly Name[] = ['www', 'vpn', 'portal', 'test'];
// Joker kayıt *.ornek.example bölgede olmayan her adı bu adrese çözer. Gerçek bir adın adresinden farklıdır; aynı
// olsaydı joker kaydı ayıklama kuralı gerçek adı da sahte sayardı.
export const WILDCARD_IP = '203.0.113.99';

export interface Params {
  readonly method: Method;
  readonly config: Config;
}
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((method) => CONFIGS.map((config) => ({ method, config })));

// Sorgunun cevabı: adres, ad yok, joker adres, aktarım reddedildi, aktarılan kayıt sayısı ya da sertifika kaydındaki ad sayısı.
export type Answer = { readonly kind: 'ip'; readonly ip: string } | { readonly kind: 'nx' } | { readonly kind: 'joker'; readonly ip: string } | { readonly kind: 'refused' } | { readonly kind: 'records'; readonly n: number } | { readonly kind: 'names'; readonly n: number };
export interface Query {
  readonly ask: string;
  readonly answer: Answer;
  // Bu sorgunun cevabıyla bulunan gerçek adlar.
  readonly finds: readonly Name[];
  // Sorgu hedefin ad sunucusuna mı gider.
  readonly touches: boolean;
}
export interface Outcome {
  readonly queries: readonly Query[];
  readonly found: readonly Name[];
  readonly missed: readonly Name[];
  // Joker kaydın ürettiği, bölgede olmayan adlar.
  readonly fake: readonly string[];
  readonly touches: number;
  readonly refused: boolean;
  // İç ağ adresi dışarıya sızdı mı.
  readonly leak: boolean;
}
export function outcome(p: Params): Outcome {
  let queries: Query[];
  if (p.method === 'axfr') {
    const open = p.config === 'acik';
    queries = [{ ask: 'AXFR ornek.example', answer: open ? { kind: 'records', n: ZONE_RECORDS } : { kind: 'refused' }, finds: open ? [...NAMES] : [], touches: true }];
  } else if (p.method === 'ct') {
    queries = [{ ask: 'CT %.ornek.example', answer: { kind: 'names', n: CERTIFIED.length }, finds: CERTIFIED, touches: false }];
  } else {
    queries = WORDLIST.map((w): Query => {
      const real = (NAMES as readonly string[]).includes(w) ? (w as Name) : null;
      const answer: Answer = real ? { kind: 'ip', ip: ZONE[real] } : p.config === 'joker' ? { kind: 'joker', ip: WILDCARD_IP } : { kind: 'nx' };
      return { ask: `A ${w}`, answer, finds: real ? [real] : [], touches: true };
    });
  }
  const found = NAMES.filter((n) => queries.some((q) => q.finds.includes(n)));
  const fake = queries.filter((q) => q.answer.kind === 'joker').map((q) => q.ask.slice(2));
  return {
    queries,
    found,
    missed: NAMES.filter((n) => !found.includes(n)),
    fake,
    touches: queries.filter((q) => q.touches).length,
    refused: queries.some((q) => q.answer.kind === 'refused'),
    leak: found.includes('intranet'),
  };
}

export type Show = 'bos' | 'sorgu';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { method: 'axfr', config: 'acik' } },
  { id: 'axfr-acik', show: 'sorgu', p: { method: 'axfr', config: 'acik' } },
  { id: 'axfr-kapali', show: 'sorgu', p: { method: 'axfr', config: 'kapali' } },
  { id: 'sozluk', show: 'sorgu', p: { method: 'sozluk', config: 'kapali' } },
  { id: 'joker', show: 'sorgu', p: { method: 'sozluk', config: 'joker' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'sorgu', show: 'sorgu', p },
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

// Sorgular ilerleyişin ilk %80'inde eşit aralıkla sorulur; her sorgunun cevabı aralığının ortasında gelir. Kaçan adlar
// ve sonuç test bitince yazılır.
export const ASK_END = 0.8;
export type NameState = 'bilinmiyor' | 'bulundu' | 'kacti';
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'sorgu';
  const o = outcome(stage.p);
  const n = o.queries.length;
  const slot = ASK_END / n;
  const asked = on ? o.queries.filter((_, k) => q >= k * slot).length : 0;
  const answered = on ? o.queries.filter((_, k) => q >= (k + 0.5) * slot).length : 0;
  const done = on && q >= 1;
  const known = new Set(o.queries.slice(0, answered).flatMap((x) => x.finds));
  const names = Object.fromEntries(NAMES.map((x) => [x, known.has(x) ? 'bulundu' : done ? 'kacti' : 'bilinmiyor'])) as Record<Name, NameState>;
  const touches = o.queries.slice(0, asked).filter((x) => x.touches).length;
  return { asked, answered, names, touches, done };
}

export type Box = readonly [number, number, number, number];
export interface DnsKesifLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda sorgular ve cevapları, sağda bölgenin adları, altta sonuç.
  readonly queries: Box;
  readonly zone: Box;
  readonly result: Box;
  readonly chipH: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const DNSKESIF_WIDE: DnsKesifLayout = {
  width: 600,
  height: 400,
  font: 13,
  queries: [14, 300, 14, 236],
  zone: [312, 586, 14, 236],
  result: [14, 586, 248, 362],
  chipH: 28,
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const DNSKESIF_NARROW: DnsKesifLayout = {
  width: 400,
  height: 290,
  font: 11,
  queries: [8, 200, 8, 176],
  zone: [208, 392, 8, 176],
  result: [8, 392, 184, 268],
  chipH: 22,
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: DnsKesifLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Bölge kutusundaki ad kartı: iki sütun, dört satır; başlık ve sorgu sayacı satırının altından başlar.
export function chip(v: DnsKesifLayout, k: number): Box {
  const z = v.zone;
  const gap = v.pad / 2;
  const w = (z[1] - z[0] - 2 * v.pad - gap) / 2;
  const top = rowY(v, z, 1) + v.pad / 2;
  const x = z[0] + v.pad + (k % 2) * (w + gap);
  const y = top + Math.floor(k / 2) * (v.chipH + gap);
  return [x, x + w, y, y + v.chipH];
}

// Deneyin adım metni; anahtarlar src/i18n/dnskesif-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.method}`), part(`ayar-${p.config}`)] };
  const body: TextPart[] = [];
  if (o.refused) body.push(part('r-refused'));
  else body.push(part('r-bulunan', { n: o.found.length, t: NAMES.length }));
  if (o.leak) body.push(part('sizinti', { ip: ZONE.intranet }));
  if (o.fake.length) body.push(part('sahte', { x: o.fake.join('|'), ip: WILDCARD_IP }));
  if (o.missed.length && !o.refused) body.push(part('kacan', { x: o.missed.join('|') }));
  body.push(part(o.touches ? 'iz-var' : 'iz-yok', { q: o.touches }));
  return { title: part(`b-${p.method}`), body };
}

export interface DnsKesifLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): DnsKesifLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
