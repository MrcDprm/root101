import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Gizlilik, bütünlük, erişilebilirlik: bilgi güvenliğinin üç ilkesi. Doktor hastanın kaydını sunucudan ister; kayıt
// ağdan geçerken araya bir saldırgan girebilir. Dinleme gizliliği, kaydı değiştirmek bütünlüğü, sunucuyu sahte
// isteklerle boğmak erişilebilirliği bozar. Her ilkenin kendi önlemi vardır: şifreleme, bütünlük kodu ve yedek sunucu.
// Bir önlem yalnız kendi ilkesini korur; şifreleme tek başına değiştirmeyi engellemez. Bugünkü akış şifrelerinde
// saldırgan şifreli bir baytı çevirince açık metinde aynı yer değişir; doz 5 mg'den 8 mg'ye döner.

export const ATTACKS = ['yok', 'dinleme', 'degistirme', 'engelleme'] as const;
export type Attack = (typeof ATTACKS)[number];
export const DEFENSES = ['sifreleme', 'mac', 'yedek'] as const;
export type Defense = (typeof DEFENSES)[number];
export const PILLARS = ['gizlilik', 'butunluk', 'erisilebilirlik'] as const;
export type Pillar = (typeof PILLARS)[number];
// Sağlam: saldırı bu ilkeye dokunmadı. Bozuldu: saldırı başardı. Korundu: saldırı oldu ama önlem durdurdu.
export type PillarState = 'saglam' | 'bozuldu' | 'korundu';
// Saldırganın gördüğü: hiçbir şey, açık kayıt ya da şifreli baytlar.
export type Seen = 'yok' | 'acik' | 'sifreli';
// Doktorun eline geçen: doğru kayıt, değiştirilmiş kayıt, kodu tutmadığı için reddedilen kayıt ya da hiç gelmeyen
// yanıt.
export type Received = 'dogru' | 'degismis' | 'reddedildi' | 'ulasmadi';
// Sunucu: normal, sahte isteklerle boğulmuş ya da yükü yedekle paylaşmış.
export type ServerState = 'normal' | 'dusmus' | 'yedek';

export interface Params {
  readonly attack: Attack;
  readonly defenses: readonly Defense[];
}
export interface Outcome {
  readonly pillars: Readonly<Record<Pillar, PillarState>>;
  readonly seen: Seen;
  readonly received: Received;
  readonly server: ServerState;
}

// Önlemleri her zaman aynı sırada tutar; aynı ayar tek biçimde yazılır.
export const normalize = (defenses: readonly Defense[]): Defense[] => DEFENSES.filter((d) => defenses.includes(d));
export const has = (p: Params, d: Defense) => p.defenses.includes(d);

export function outcome(p: Params): Outcome {
  const enc = has(p, 'sifreleme');
  const mac = has(p, 'mac');
  const backup = has(p, 'yedek');
  const pillars: Record<Pillar, PillarState> = { gizlilik: 'saglam', butunluk: 'saglam', erisilebilirlik: 'saglam' };
  if (p.attack === 'yok') return { pillars, seen: 'yok', received: 'dogru', server: 'normal' };
  if (p.attack === 'engelleme') {
    pillars.erisilebilirlik = backup ? 'korundu' : 'bozuldu';
    return { pillars, seen: 'yok', received: backup ? 'dogru' : 'ulasmadi', server: backup ? 'yedek' : 'dusmus' };
  }
  // Dinleyen de değiştiren de hattın ortasındadır; kayıt şifresizse ikisi de okur.
  pillars.gizlilik = enc ? 'korundu' : 'bozuldu';
  const seen: Seen = enc ? 'sifreli' : 'acik';
  if (p.attack === 'dinleme') return { pillars, seen, received: 'dogru', server: 'normal' };
  // Değiştirme: bütünlük kodu değişikliği yakalar. Kod yoksa kayıt değişmiş haliyle gelir; şifreli kayıtta saldırgan
  // içeriği okumadan dozun baytını çevirir. İkisinde de doktor değişikliği fark etmez.
  pillars.butunluk = mac ? 'korundu' : 'bozuldu';
  return { pillars, seen, received: mac ? 'reddedildi' : 'degismis', server: 'normal' };
}

export interface Stage {
  readonly id: string;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', p: { attack: 'yok', defenses: [] } },
  { id: 'dinleme', p: { attack: 'dinleme', defenses: [] } },
  { id: 'degistirme', p: { attack: 'degistirme', defenses: [] } },
  { id: 'engelleme', p: { attack: 'engelleme', defenses: [] } },
  { id: 'sifreleme', p: { attack: 'dinleme', defenses: ['sifreleme'] } },
  { id: 'butunluk-kodu', p: { attack: 'degistirme', defenses: ['sifreleme', 'mac'] } },
  { id: 'yedek', p: { attack: 'engelleme', defenses: ['sifreleme', 'mac', 'yedek'] } },
];
// Deney iki adımdır: kaydın yolculuğu ve saldırı, sonra üç ilkenin durumu.
export const experimentStages = (p: Params): Stage[] => [
  { id: 'saldiri', p },
  { id: 'sonuc', p },
];
// Deneyin bütün ayarları: dört saldırı ve önlemlerin sekiz birleşimi.
export const ALL_PARAMS: readonly Params[] = ATTACKS.flatMap((attack) =>
  Array.from({ length: 2 ** DEFENSES.length }, (_, mask) => ({ attack, defenses: DEFENSES.filter((_, i) => mask & (1 << i)) })),
);

export const STEP_MS = 4000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
// Kayıt yolun yarısına gelince saldırı olur; ilkelerin durumu kayıt doktora vardıktan sonra görünür.
export const ATTACK_AT = 0.45;
export const RESULT_AT = 0.85;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  // Adımın ilerleyişi, 0 ile 1 arası; kurulum adımında 1.
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (1 - FADE)) };
}

export interface UcluLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly labelX: number;
  // Başlık satırının y'si.
  readonly headY: number;
  // İlke kartlarının üstü ve altı.
  readonly pillars: readonly [number, number];
  // Doktor ve sunucu kutularının x aralıkları, kutuların üstü ve altı, hattın y'si.
  readonly doctor: readonly [number, number];
  readonly server: readonly [number, number];
  readonly boxes: readonly [number, number];
  readonly lineY: number;
  // Saldırgan kutusu: x aralığı, üst ve alt.
  readonly attacker: readonly [number, number, number, number];
  // Önlem satırı: üst ve alt.
  readonly defenses: readonly [number, number];
  // Sonuç satırının y'si.
  readonly resultY: number;
}
export const UCLU_WIDE: UcluLayout = {
  width: 600,
  height: 400,
  font: 13,
  labelX: 14,
  headY: 24,
  pillars: [38, 92],
  doctor: [14, 196],
  server: [404, 586],
  boxes: [106, 262],
  lineY: 138,
  attacker: [214, 386, 186, 262],
  defenses: [276, 330],
  resultY: 366,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const UCLU_NARROW: UcluLayout = {
  width: 400,
  height: 286,
  font: 11,
  labelX: 8,
  headY: 17,
  pillars: [26, 62],
  doctor: [8, 134],
  server: [266, 392],
  boxes: [70, 184],
  lineY: 94,
  attacker: [138, 262, 130, 184],
  defenses: [192, 228],
  resultY: 254,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/uclu-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { attack } = stage.p;
  const o = outcome(stage.p);
  if (stage.id === 'saldiri') {
    const body = [part(`s-${attack}`)];
    if (attack === 'dinleme' || attack === 'degistirme') body.push(part(o.seen === 'sifreli' ? 'gorur-sifreli' : 'gorur-acik'));
    // Şifreli kaydın değişmesi ayrı anlatılır: saldırgan okumadan çevirir.
    if (attack !== 'yok') body.push(part(o.received === 'degismis' && o.seen === 'sifreli' ? 'al-sifreli-degismis' : `al-${o.received}`));
    return { title: part(`b-${attack}`), body };
  }
  // Sonuç: her ilke için bir cümle; bozulan ilkeler önce.
  const order = [...PILLARS].sort((a, b) => rank(o.pillars[a]) - rank(o.pillars[b]));
  return { title: part('b-sonuc'), body: order.map((x) => part(`${x}-${o.pillars[x]}`)) };
}
const rank = (s: PillarState) => (s === 'bozuldu' ? 0 : s === 'korundu' ? 1 : 2);

export interface UcluLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): UcluLab {
  const q = { attack: p.attack, defenses: normalize(p.defenses) };
  const stages = experimentStages(q);
  return { p: q, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
