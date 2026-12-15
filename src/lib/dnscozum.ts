import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// DNS çözümlemesi. İstemci adı ağındaki çözümleyiciye sorar ve cevabın tamamını ister; çözümleyici gerekirse kök
// sunucuya, com sunucusuna ve example.com'un yetkili sunucusuna sırayla sorar. Kök ve com cevabı bilmez, bir alt
// basamağın ad sunucularını gösterir. Gelen her kayıt çözümleyicinin önbelleğinde TTL süresi kadar kalır; geçerli
// bir kayıt varsa o basamak atlanır.
// Deneyde iki ayar var: çözümleyicinin www.example.com'u ne kadar önce çözdüğü ve sorulan adın var olup olmadığı.
// Adresler belgeleme bloklarındandır, RFC 5737; istemci ev ağında, RFC 1918. Gerçek kök ve com sunucularının adresleri
// farklıdır. Süreler örnek gidiş dönüş süreleridir.

export const NODES = ['istemci', 'cozumleyici', 'kok', 'tld', 'yetkili'] as const;
export type Node = (typeof NODES)[number];
export const SERVERS = ['kok', 'tld', 'yetkili'] as const;
export type Server = (typeof SERVERS)[number];
export const ADDRESS: Readonly<Record<Node, string>> = {
  istemci: '192.168.1.10',
  cozumleyici: '192.0.2.53',
  kok: '198.51.100.1',
  tld: '198.51.100.30',
  yetkili: '203.0.113.53',
};
// Çözümleyiciyle aradaki gidiş dönüş süresi, milisaniye.
export const RTT: Readonly<Record<'istemci' | Server, number>> = { istemci: 10, kok: 15, tld: 25, yetkili: 40 };

export const ELAPSED = ['hic', '1dk', '10dk', '36sa'] as const;
export type Elapsed = (typeof ELAPSED)[number];
// Önceki çözümlemeden bu yana geçen saniye; hic, çözümleyicinin bu adları hiç sormadığı, önbelleğin boş olduğu durum.
export const SECONDS: Readonly<Record<Elapsed, number | null>> = { hic: null, '1dk': 60, '10dk': 600, '36sa': 129600 };
export const KINDS = ['var', 'yok'] as const;
export type Kind = (typeof KINDS)[number];
export const QNAME: Readonly<Record<Kind, string>> = { var: 'www.example.com', yok: 'eski.example.com' };
export const ANSWER_IP = '203.0.113.10';

// Önbellekteki kayıtlar ve TTL'leri. com'un NS kaydı kök bölgesinden gelir, 2 gün; www'nin adresi 5 dakika.
// example.com'un NS kaydı için 1 gün örnek değerdir: yönlendirmedeki NS kaydının TTL'sini üst bölge koyar, com'da bu
// 2 gündür. Farklı süreler her ayarın farklı bir basamaktan başlamasını gösterir. Olmayan adın cevabı da saklanır; süresi bölgenin SOA kaydından gelir, RFC 2308.
export const RECORDS = ['com', 'alan', 'www', 'eski'] as const;
export type RecordKey = (typeof RECORDS)[number];
export const RECORD: Readonly<Record<RecordKey, { readonly text: string; readonly ttl: number }>> = {
  com: { text: 'com NS', ttl: 172800 },
  alan: { text: 'example.com NS', ttl: 86400 },
  www: { text: `www.example.com A ${ANSWER_IP}`, ttl: 300 },
  eski: { text: 'eski.example.com NXDOMAIN', ttl: 3600 },
};
// Önceki çözümlemede, www.example.com sorulduğunda önbelleğe giren kayıtlar.
const PRIOR: readonly RecordKey[] = ['com', 'alan', 'www'];

export interface Params {
  readonly gecen: Elapsed;
  readonly ad: Kind;
}
export const ALL_PARAMS: readonly Params[] = ELAPSED.flatMap((gecen) => KINDS.map((ad) => ({ gecen, ad })));

// Mesaj türü: soru, alt basamağı gösteren yönlendirme, adres cevabı ya da adın olmadığı cevabı.
export type MsgKind = 'sorgu' | 'yonlendirme' | 'cevap' | 'yok';
export interface Msg {
  readonly from: Node;
  readonly to: Node;
  readonly kind: MsgKind;
  readonly label: string;
  // Bu cevapla önbelleğe giren kayıt.
  readonly adds?: RecordKey;
}
export type Start = 'kok' | 'tld' | 'yetkili' | 'onbellek';
export interface Cached {
  readonly key: RecordKey;
  // Kalan saniye; 0 ya da altıysa kaydın süresi dolmuştur.
  readonly left: number;
}
export interface Outcome {
  readonly name: string;
  readonly msgs: readonly Msg[];
  readonly start: Start;
  readonly before: readonly Cached[];
  readonly expired: readonly RecordKey[];
  readonly found: boolean;
  readonly ms: number;
  // Çözümleyiciden kök, com ve yetkili sunucuya giden sorgu sayısı.
  readonly outside: number;
}

export function outcome(p: Params): Outcome {
  const e = SECONDS[p.gecen];
  const name = QNAME[p.ad];
  const before: Cached[] = e === null ? [] : PRIOR.map((key) => ({ key, left: RECORD[key].ttl - e }));
  const valid = (key: RecordKey) => before.some((c) => c.key === key && c.left > 0);
  const answerKey: RecordKey = p.ad === 'var' ? 'www' : 'eski';
  const answer = p.ad === 'var' ? `A ${ANSWER_IP}` : 'NXDOMAIN';
  const answerKind: MsgKind = p.ad === 'var' ? 'cevap' : 'yok';
  const start: Start = valid(answerKey) ? 'onbellek' : valid('alan') ? 'yetkili' : valid('com') ? 'tld' : 'kok';
  const ask = `A? ${name}`;
  const msgs: Msg[] = [{ from: 'istemci', to: 'cozumleyici', kind: 'sorgu', label: ask }];
  let ms = RTT.istemci;
  if (start !== 'onbellek') {
    const visit = (s: Server, reply: Msg) => {
      msgs.push({ from: 'cozumleyici', to: s, kind: 'sorgu', label: ask }, reply);
      ms += RTT[s];
    };
    if (start === 'kok') visit('kok', { from: 'kok', to: 'cozumleyici', kind: 'yonlendirme', label: 'com NS', adds: 'com' });
    if (start === 'kok' || start === 'tld') visit('tld', { from: 'tld', to: 'cozumleyici', kind: 'yonlendirme', label: 'example.com NS', adds: 'alan' });
    visit('yetkili', { from: 'yetkili', to: 'cozumleyici', kind: answerKind, label: answer, adds: answerKey });
  }
  msgs.push({ from: 'cozumleyici', to: 'istemci', kind: answerKind, label: answer });
  return {
    name,
    msgs,
    start,
    before,
    expired: before.filter((c) => c.left <= 0).map((c) => c.key),
    found: p.ad === 'var',
    ms,
    outside: msgs.filter((m) => m.from === 'cozumleyici' && m.to !== 'istemci').length,
  };
}

export type Show = 'hazir' | 'sorgu';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: { gecen: 'hic', ad: 'var' } },
  { id: 'bos', show: 'sorgu', p: { gecen: 'hic', ad: 'var' } },
  { id: 'onbellek', show: 'sorgu', p: { gecen: '1dk', ad: 'var' } },
  { id: 'suresi-dolan', show: 'sorgu', p: { gecen: '10dk', ad: 'var' } },
  { id: 'olmayan', show: 'sorgu', p: { gecen: '1dk', ad: 'yok' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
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

// Mesajlar ilerleyişin ilk %85'inde eşit aralıkla gönderilir; her mesaj aralığının %80'inde karşıya varır. Cevapla
// gelen kayıt varınca önbelleğe girer. Sonuç ilerleyiş bitince yazılır.
export const SEND_END = 0.85;
export const TRAVEL = 0.8;
export type RowState = 'gecerli' | 'doldu' | 'yeni';
export interface Row {
  readonly key: RecordKey;
  readonly state: RowState;
  readonly left: number;
}
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'sorgu';
  const o = outcome(stage.p);
  const n = o.msgs.length;
  const slot = SEND_END / n;
  const started = on ? o.msgs.filter((_, k) => q >= k * slot).length : 0;
  const arrived = on ? o.msgs.filter((_, k) => q >= (k + TRAVEL) * slot).length : 0;
  const current = started - 1;
  const travel = current < 0 ? 0 : clamp01((q - current * slot) / (TRAVEL * slot));
  const added = new Set(o.msgs.slice(0, arrived).flatMap((m) => (m.adds ? [m.adds] : [])));
  // Satırlar sabit sırada; önceden olan ya da bu çözümlemede gelecek her kayıt için bir yer ayrılır.
  const slots = RECORDS.filter((k) => o.before.some((c) => c.key === k) || o.msgs.some((m) => m.adds === k));
  const rows: (Row | null)[] = slots.map((key) => {
    if (added.has(key)) return { key, state: 'yeni', left: RECORD[key].ttl };
    const c = o.before.find((x) => x.key === key);
    if (!c) return null;
    return { key, state: c.left > 0 ? 'gecerli' : 'doldu', left: Math.max(0, c.left) };
  });
  const used = new Set(o.msgs.slice(0, started).flatMap((m) => [m.from, m.to]));
  return { started, arrived, current, travel, rows, used, done: on && q >= 1 };
}

export type Box = readonly [number, number, number, number];
export interface DnsCozumLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Üstte ağ: durum satırı, istemci, çözümleyici ve üç sunucu; altta önbellek ve sonuç.
  readonly net: Box;
  readonly nodes: Readonly<Record<Node, Box>>;
  readonly cache: Box;
  readonly result: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const DNSCOZUM_WIDE: DnsCozumLayout = {
  width: 600,
  height: 400,
  font: 13,
  net: [14, 586, 14, 228],
  nodes: {
    istemci: [30, 150, 114, 160],
    cozumleyici: [222, 352, 114, 160],
    kok: [416, 572, 54, 100],
    tld: [416, 572, 114, 160],
    yetkili: [416, 572, 174, 220],
  },
  cache: [14, 360, 240, 372],
  result: [372, 586, 240, 372],
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const DNSCOZUM_NARROW: DnsCozumLayout = {
  width: 400,
  height: 290,
  font: 11,
  net: [8, 392, 8, 168],
  nodes: {
    istemci: [16, 108, 82, 118],
    cozumleyici: [148, 240, 82, 118],
    kok: [272, 386, 38, 74],
    tld: [272, 386, 82, 118],
    yetkili: [272, 386, 126, 162],
  },
  cache: [8, 256, 176, 270],
  result: [264, 392, 176, 270],
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: DnsCozumLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Cihaz kutusunda ad ve adres satırı.
export const nameY = (b: Box) => (b[2] + b[3]) / 2 - 2;
export const addressY = (v: DnsCozumLayout, b: Box) => (b[2] + b[3]) / 2 + v.font - 1;
// İki cihaz arasındaki çizgi: soldakinin sağ kenarından sağdakinin sol kenarına.
export function link(v: DnsCozumLayout, a: Node, b: Node): readonly [number, number, number, number] {
  const [l, r] = v.nodes[a][0] < v.nodes[b][0] ? [v.nodes[a], v.nodes[b]] : [v.nodes[b], v.nodes[a]];
  return [l[1], (l[2] + l[3]) / 2, r[0], (r[2] + r[3]) / 2];
}

// Deneyin adım metni; anahtarlar src/i18n/dnscozum-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const names = (keys: readonly RecordKey[]) => keys.map((k) => `@kayit-${k}`).join('|');
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'hazir') {
    const body = [p.gecen === 'hic' ? part('hazir-bos') : part('hazir-dolu', { sure: `@sure-${p.gecen}` })];
    if (o.expired.length) body.push(part(o.expired.length === 1 ? 'hazir-doldu-1' : 'hazir-doldu', { x: names(o.expired) }));
    body.push(part('hazir-ad', { ad: o.name }));
    return { title: part('b-hazir'), body };
  }
  const body: TextPart[] = [];
  const cached = o.before.find((c) => c.key === 'www');
  if (o.start === 'onbellek') body.push(part('yol-onbellek', { kalan: cached?.left ?? 0 }));
  else body.push(part(`yol-${o.start}`));
  if (!o.found) body.push(part('cevap-yok', { ttl: RECORD.eski.ttl }));
  else if (o.start === 'onbellek') body.push(part('cevap-onbellek', { ip: ANSWER_IP }));
  else body.push(part('cevap-var', { ip: ANSWER_IP, ttl: RECORD.www.ttl }));
  const m = o.msgs.length;
  body.push(o.outside > 1 ? part('olcum', { m, ms: o.ms, d: o.outside }) : part(o.outside ? 'olcum-1' : 'olcum-ic', { m, ms: o.ms }));
  return { title: part(`b-${o.start}`), body };
}

export interface DnsCozumLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): DnsCozumLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
