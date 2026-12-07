import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Ağ türleri: dört ölçek iç içe çizilir. Kişinin çevresi PAN, evi LAN, şehri MAN, ülkeler WAN. Her ölçek kendi 400 birimlik
// karesinde çizilir ve bir üst ölçeğin içinde on kat küçük durur; kamera adımdan adıma bu kareler arasında yakınlaşır ya da
// uzaklaşır. Sonra telefondan çıkan bir mesaj hedefine giderken geçtiği her ağ bir adım olur.

export type Kind = 'wan' | 'man' | 'lan' | 'pan';
// Büyükten küçüğe; her ölçek bir öncekinin içindedir.
export const KINDS: readonly Kind[] = ['wan', 'man', 'lan', 'pan'];
export const ZOOM = 10;
export const FRAME = 400;

// Bir ölçeğin karesinin içindeki alt ölçeğin merkezi, yerel koordinatta: İstanbul WAN haritasında, ev şehirde, kişi evde.
export const SPOT: Readonly<Record<Exclude<Kind, 'wan'>, readonly [number, number]>> = { man: [292, 236], lan: [118, 268], pan: [96, 300] };

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}
// Her ölçeğin karesinin dünya koordinatındaki yeri; WAN dünyanın kendisidir.
export function frameOf(kind: Kind): Rect {
  if (kind === 'wan') return { x: 0, y: 0, size: FRAME };
  const parent = frameOf(KINDS[KINDS.indexOf(kind) - 1] as Kind);
  const [sx, sy] = SPOT[kind];
  const size = parent.size / ZOOM;
  return { x: parent.x + (sx / FRAME) * parent.size - size / 2, y: parent.y + (sy / FRAME) * parent.size - size / 2, size };
}
// Bir ölçeğin yerel noktasının dünya koordinatı.
export function worldOf(kind: Kind, p: readonly [number, number]): readonly [number, number] {
  const f = frameOf(kind);
  return [f.x + (p[0] / FRAME) * f.size, f.y + (p[1] / FRAME) * f.size];
}

// Sahnedeki yerler, kendi ölçeklerinin yerel koordinatında.
export const PLACES = {
  // PAN: kişi, elinde telefon, bileğinde saat, kulağında kulaklık.
  telefon: ['pan', [262, 236]],
  saat: ['pan', [142, 252]],
  kulaklik: ['pan', [236, 122]],
  // LAN: evdeki yönlendirici, dizüstü ve yazıcı; yönlendiricinin dışarı çıkan hattı.
  yonlendirici: ['lan', [200, 120]],
  dizustu: ['lan', [214, 262]],
  yazici: ['lan', [318, 246]],
  // Yönlendiriciden yazıcıya giden kablonun köşesi; yol kabloyu izler.
  kablo: ['lan', [318, 120]],
  evCikis: ['lan', [200, 34]],
  // MAN: merkezi RING, yarıçapı RING_R olan şehir halkası üzerindeki dört dağıtım noktası, ev, okul ve şehrin üstünden
  // omurgaya çıkış. Çıkış üstte olduğu için WAN'daki hatlar şehrin içinden geçmez.
  pop1: ['man', [99, 202]],
  pop2: ['man', [201, 102]],
  pop3: ['man', [309, 190]],
  pop4: ['man', [214, 314]],
  ev: ['man', [118, 268]],
  okul: ['man', [300, 70]],
  cikis: ['man', [200, 22]],
  // WAN: şehirler ve veri merkezleri.
  istanbul: ['wan', [292, 236]],
  ankara: ['wan', [358, 272]],
  frankfurt: ['wan', [144, 116]],
  londra: ['wan', [62, 88]],
  sofya: ['wan', [238, 196]],
  viyana: ['wan', [196, 152]],
} as const satisfies Record<string, readonly [Kind, readonly [number, number]]>;
export const RING: readonly [number, number] = [205, 208];
export const RING_R = 106;
export type Place = keyof typeof PLACES;
export const placeWorld = (p: Place) => worldOf(PLACES[p][0], PLACES[p][1]);
// Bir yerin başka bir ölçeğin yerel koordinatındaki karşılığı; içteki ölçeğin yerleri dıştakinde çizilirken kullanılır.
export function placeIn(kind: Kind, p: Place): readonly [number, number] {
  const f = frameOf(kind);
  const [x, y] = placeWorld(p);
  return [((x - f.x) / f.size) * FRAME, ((y - f.y) / f.size) * FRAME];
}

// Mesajın hedefleri; kaynak hep telefondur.
export type Target = 'kulaklik' | 'yazici' | 'okul' | 'ankara' | 'frankfurt';
export const TARGETS: readonly Target[] = ['kulaklik', 'yazici', 'okul', 'ankara', 'frankfurt'];
export const DEFAULT_TARGET: Target = 'frankfurt';

export type Tech = 'bluetooth' | 'wifi' | 'ethernet' | 'fiber' | 'omurga';
// Yolun bir ağdan geçen parçası: ağın türü, hangi ölçekte çizildiği, geçtiği yerler, teknolojiler, sahibi ve uzunluğu.
export interface Segment {
  readonly kind: Kind;
  readonly view: Kind;
  readonly via: readonly Place[];
  readonly techs: readonly Tech[];
  readonly owner: 'sen' | 'ev' | 'iss' | 'operator' | 'okul' | 'sirket';
  // Kablonun ya da sinyalin yaklaşık uzunluğu ve bunun havadan, telsizle giden kısmı, metre.
  readonly meters: number;
  readonly air: number;
  // Segmentin sonunda paketin vardığı yer; adım metninde kullanılır.
  readonly place: 'kulaklik' | 'yazici' | 'yonlendirici' | 'cikis' | 'okul' | 'ankara' | 'frankfurt';
}

// Her segment bir öncekinin bittiği yerden başlar: ev ağı evin çıkışında, şehir ağı omurgaya çıkışta biter.
const HOME_LAN: Segment = { kind: 'lan', view: 'lan', via: ['telefon', 'yonlendirici', 'evCikis'], techs: ['wifi'], owner: 'ev', meters: 12, air: 12, place: 'yonlendirici' };
const CITY: Segment = { kind: 'man', view: 'man', via: ['evCikis', 'pop1', 'pop2', 'cikis'], techs: ['fiber'], owner: 'iss', meters: 24_000, air: 0, place: 'cikis' };

export const ROUTES: Readonly<Record<Target, readonly Segment[]>> = {
  kulaklik: [{ kind: 'pan', view: 'pan', via: ['telefon', 'kulaklik'], techs: ['bluetooth'], owner: 'sen', meters: 0.4, air: 0.4, place: 'kulaklik' }],
  yazici: [{ kind: 'lan', view: 'lan', via: ['telefon', 'yonlendirici', 'kablo', 'yazici'], techs: ['wifi', 'ethernet'], owner: 'ev', meters: 18, air: 12, place: 'yazici' }],
  okul: [
    HOME_LAN,
    { kind: 'man', view: 'man', via: ['evCikis', 'pop1', 'pop2', 'okul'], techs: ['fiber'], owner: 'iss', meters: 15_000, air: 0, place: 'okul' },
    { kind: 'lan', view: 'man', via: ['okul'], techs: ['ethernet'], owner: 'okul', meters: 150, air: 0, place: 'okul' },
  ],
  ankara: [
    HOME_LAN,
    CITY,
    { kind: 'wan', view: 'wan', via: ['cikis', 'ankara'], techs: ['omurga'], owner: 'operator', meters: 450_000, air: 0, place: 'ankara' },
    { kind: 'lan', view: 'wan', via: ['ankara'], techs: ['ethernet'], owner: 'sirket', meters: 200, air: 0, place: 'ankara' },
  ],
  frankfurt: [
    HOME_LAN,
    CITY,
    { kind: 'wan', view: 'wan', via: ['cikis', 'sofya', 'viyana', 'frankfurt'], techs: ['omurga'], owner: 'operator', meters: 2_500_000, air: 0, place: 'frankfurt' },
    { kind: 'lan', view: 'wan', via: ['frankfurt'], techs: ['ethernet'], owner: 'sirket', meters: 200, air: 0, place: 'frankfurt' },
  ],
};

// Sinyal havada, Wi-Fi ve Bluetooth'ta, yaklaşık saniyede 300000 km gider; fiberde ve bakır kabloda yaklaşık 200000 km.
// Birimi metre bölü milisaniye.
export const AIR_M_PER_MS = 300_000;
export const WIRE_M_PER_MS = 200_000;
export const segmentMs = (s: Segment) => s.air / AIR_M_PER_MS + (s.meters - s.air) / WIRE_M_PER_MS;

export interface AgRun {
  readonly target: Target;
  readonly route: readonly Segment[];
  readonly meters: number;
  readonly ms: number;
}
export function simulate(target: Target): AgRun {
  const route = ROUTES[target];
  const meters = route.reduce((s, r) => s + r.meters, 0);
  return { target, route, meters, ms: route.reduce((s, r) => s + segmentMs(r), 0) };
}

// Adımlar: önce dört ölçek, sonra yolun her ağı, en sonda özet.
export const INTRO: readonly Kind[] = ['pan', 'lan', 'man', 'wan'];
export const stepIds = (r: AgRun) => [...INTRO, ...r.route.map((_, i) => `yol${i + 1}`), 'ozet'];
export const STEP_MS = 2600;

const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export function lesson() {
  const run = simulate(DEFAULT_TARGET);
  return { run, timeline: clockTimeline(stepIds(run)) };
}

// Bir adımın kamerası: tanıtımda o ölçeğin karesi; yolda segmentin çizildiği ölçek; özette bütün yolu gösteren en büyük
// ölçek.
export function stepView(r: AgRun, step: number): Kind {
  if (step < INTRO.length) return INTRO[step] as Kind;
  const seg = r.route[step - INTRO.length];
  if (seg) return seg.view;
  return r.route.reduce<Kind>((k, s) => (KINDS.indexOf(s.view) < KINDS.indexOf(k) ? s.view : k), 'pan');
}

// Kamera adımın ilk ZOOM_PART kısmında önceki kareden yenisine geçer; yol adımlarında paket kalan kısımda ilerler.
export const ZOOM_PART = 0.45;
export interface AgFrame {
  readonly step: number;
  readonly camera: Rect;
  // Yoldaki paket: hangi segmentte ve segmentin ne kadarında; yol başlamadıysa null.
  readonly seg: number | null;
  readonly segAt: number;
  // Tamamlanan segment sayısı.
  readonly done: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
// İki kare arasında yakınlaşma: boyut logaritmik değişir, merkez boyutla orantılı kayar; böylece hareket sabit bir
// noktanın çevresinde yakınlaşma gibi görünür.
export function zoomBetween(a: Rect, b: Rect, q: number): Rect {
  if (a.size === b.size) return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, size: a.size };
  const size = Math.exp(Math.log(a.size) + (Math.log(b.size) - Math.log(a.size)) * q);
  const k = (size - a.size) / (b.size - a.size);
  const ca = [a.x + a.size / 2, a.y + a.size / 2];
  const cb = [b.x + b.size / 2, b.y + b.size / 2];
  const cx = (ca[0] as number) + ((cb[0] as number) - (ca[0] as number)) * k;
  const cy = (ca[1] as number) + ((cb[1] as number) - (ca[1] as number)) * k;
  return { x: cx - size / 2, y: cy - size / 2, size };
}
const ease = (q: number) => q * q * (3 - 2 * q);

export function frameAt(r: AgRun, now: number): AgFrame {
  const last = INTRO.length + r.route.length;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const p = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const from = frameOf(stepView(r, Math.max(0, step - 1)));
  const to = frameOf(stepView(r, step));
  const camera = step === 0 ? to : zoomBetween(from, to, ease(clamp01(p / ZOOM_PART)));
  const k = step - INTRO.length;
  if (k < 0) return { step, camera, seg: null, segAt: 0, done: 0 };
  if (k >= r.route.length) return { step, camera, seg: null, segAt: 0, done: r.route.length };
  const segAt = clamp01((p - ZOOM_PART) / (1 - ZOOM_PART));
  return { step, camera, seg: k, segAt, done: segAt >= 1 ? k + 1 : k };
}

// Ölçeğin kameraya göre görünürlüğü. ratio, ölçeğin karesinin kameraya oranıdır: 1 tam ekran, 0,1 bir içteki, 10 bir
// dıştaki. Dıştaki ölçek kamera uzaklaşırken belirir; içteki ölçek ekranda bir leke kadar küçülünce silinir.
export const ratioOf = (kind: Kind, camera: Rect) => frameOf(kind).size / camera.size;
export function levelOpacity(ratio: number): number {
  if (ratio > 1) return clamp01((3 - ratio) / 2);
  return clamp01((ratio - 0.02) / 0.05);
}
// Yazılar yalnız ölçek ekranı neredeyse doldururken; içteki küçük ölçekte yazı okunmaz, gizlenir.
export const showText = (ratio: number) => ratio > 0.45 && ratio < 2.2;
// Seçilebilen parçalar yalnız ekranı dolduran ölçekte.
export const interactive = (ratio: number) => ratio > 0.7 && ratio < 1.5;

// Segmentin çizgisi dünya koordinatında. Halkadaki iki dağıtım noktası arasında paket halkanın kısa yayını izler; fiber
// şehrin içinden kestirme geçmez.
const POPS: readonly Place[] = ['pop1', 'pop2', 'pop3', 'pop4'];
const ARC_STEPS = 16;
export function routePoints(seg: Segment): (readonly [number, number])[] {
  const out: (readonly [number, number])[] = [];
  seg.via.forEach((p, i) => {
    const prev = seg.via[i - 1];
    if (prev && POPS.includes(prev) && POPS.includes(p)) {
      const angle = (q: Place) => Math.atan2(PLACES[q][1][1] - RING[1], PLACES[q][1][0] - RING[0]);
      const a0 = angle(prev);
      // Açı farkı -π ile π arasına çekilir; böylece kısa yay seçilir.
      const d = Math.atan2(Math.sin(angle(p) - a0), Math.cos(angle(p) - a0));
      for (let k = 1; k < ARC_STEPS; k++) {
        const t = a0 + (d * k) / ARC_STEPS;
        out.push(worldOf('man', [RING[0] + RING_R * Math.cos(t), RING[1] + RING_R * Math.sin(t)]));
      }
    }
    out.push(placeWorld(p));
  });
  return out;
}
export function along(pts: readonly (readonly [number, number])[], u: number): readonly [number, number] {
  if (pts.length === 1) return pts[0] as readonly [number, number];
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - (pts[i] as readonly [number, number])[0], p[1] - (pts[i] as readonly [number, number])[1]));
  const total = lens.reduce((s, x) => s + x, 0);
  let rest = clamp01(u) * total;
  for (let i = 0; i < lens.length; i++) {
    const d = lens[i] as number;
    if (rest <= d || i === lens.length - 1) {
      const a = pts[i] as readonly [number, number];
      const b = pts[i + 1] as readonly [number, number];
      const k = d === 0 ? 0 : Math.min(1, rest / d);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    rest -= d;
  }
  return pts[pts.length - 1] as readonly [number, number];
}

// Sayılar dile bağlı olmadan yazılır; Türkçede ondalık ayırıcıyı localNumbers değiştirir.
export const distanceText = (m: number) => (m >= 100_000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${Math.round(m / 100) / 10} km` : `${Math.round(m * 10) / 10} m`);
// Kısa yolların süresi nanosaniye, şehir içi mikrosaniye, uzun yollar milisaniye.
export const delayText = (ms: number) =>
  ms < 0.001 ? `${Math.round(ms * 1e6)} ns` : ms < 1 ? `${Math.round(ms * 1e5) / 100} µs` : `${Math.round(ms * 100) / 100} ms`;

// Deneyin adım metinleri. Anahtarlar src/i18n/agturleri-deney.ts'tedir; @ ile başlayan değerler yerlerin adı olur.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function segmentText(r: AgRun, i: number): LabText {
  const s = r.route[i] as Segment;
  const vars = { dist: distanceText(s.meters), delay: delayText(segmentMs(s)) };
  const last = i === r.route.length - 1;
  const body: TextPart[] = [];
  if (s.kind === 'pan') body.push(part('yol-pan', vars));
  else if (s.kind === 'lan' && i === 0) body.push(part(s.place === 'yazici' ? 'yol-lan-yazici' : 'yol-lan-ev', vars));
  else if (s.kind === 'lan') body.push(s.place === 'okul' ? part('yol-lan-okul', vars) : part('yol-lan-dc', { ...vars, place: `@${s.place}` }));
  else if (s.kind === 'man') body.push(part(s.place === 'okul' ? 'yol-man-okul' : 'yol-man', vars));
  else body.push(part('yol-wan', { ...vars, place: `@${s.place}` }));
  if (last) body.push(part('yol-vardi'));
  return { title: part(`b-yol-${s.kind}`), body };
}

function stageText(r: AgRun, step: number): LabText {
  if (step < INTRO.length) {
    const kind = INTRO[step] as Kind;
    return { title: part(`b-${kind}`), body: [part(kind)] };
  }
  const k = step - INTRO.length;
  if (k < r.route.length) return segmentText(r, k);
  const kinds = r.route.map((s) => s.kind.toUpperCase());
  return {
    title: part('b-ozet'),
    body: [
      part(r.route.length === 1 ? 'ozet-tek' : 'ozet', { list: kinds.join('|'), dist: distanceText(r.meters), delay: delayText(r.ms), count: r.route.length }),
      part(r.route.some((s) => s.kind === 'wan') ? 'ozet-internet' : r.route.length === 1 ? 'ozet-yerel' : 'ozet-sehir'),
    ],
  };
}

export interface AgLab {
  readonly run: AgRun;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(target: Target, prefix = 'deney-'): AgLab {
  const run = simulate(target);
  const ids = stepIds(run);
  return { run, timeline: clockTimeline(ids.map((s) => `${prefix}${s}`)), texts: ids.map((_, i) => stageText(run, i)) };
}

// Sahnenin yerleşimi: ölçek merdiveni ve yakınlaşan görünüm. Geniş ekranda merdiven solda, görünüm FRAME boyunda bir
// kare. Telefonda merdiven üstte bir sıra; görünüm yatay bir penceredir, kareye biraz uzaktan bakar ve her ölçekte
// çizimin dolu kısmına kayar ki sahne ekranın yarısını geçmesin.
export interface AgLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Görünümün sol üst köşesi ve ekrandaki genişliği ile yüksekliği.
  readonly view: readonly [number, number];
  readonly viewSize: readonly [number, number];
  // Ekrandaki bir birimin kaç kare birimi gösterdiği; genişte 1.
  readonly zoom: number;
  // Pencerenin ortası her ölçeğin karesinde hangi yükseklikte; genişte yok, kare bütünüyle görünür.
  readonly focus: Readonly<Record<Kind, number>> | null;
  // Merdivenin basamakları, büyükten küçüğe: x, y, genişlik, yükseklik.
  readonly rungs: readonly (readonly [number, number, number, number])[];
  readonly target: readonly [number, number, number, number];
  readonly vertical: boolean;
}

export const AG_WIDE: AgLayout = {
  width: 566,
  height: 400,
  font: 13,
  view: [166, 0],
  viewSize: [FRAME, FRAME],
  zoom: 1,
  focus: null,
  rungs: [
    [4, 8, 150, 62],
    [4, 78, 150, 62],
    [4, 148, 150, 62],
    [4, 218, 150, 62],
  ],
  target: [4, 300, 150, 92],
  vertical: true,
};

export const AG_NARROW: AgLayout = {
  width: 400,
  height: 290,
  font: 12,
  view: [0, 44],
  viewSize: [400, 246],
  zoom: 0.8,
  // Çizimlerin dolu kısmı: WAN'da şehirler, MAN'da omurgaya çıkıştan evin adına, LAN'da evin çıkışından kişiye, PAN'da
  // kulaklıktan menzil yazısına.
  focus: { wan: 196, man: 168, lan: 181, pan: 214 },
  rungs: [
    [2, 2, 64, 38],
    [70, 2, 64, 38],
    [138, 2, 64, 38],
    [206, 2, 64, 38],
  ],
  target: [276, 2, 122, 38],
  vertical: false,
};

export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Kameranın karesinden görünümün viewBox'ı. Kare görünümde kameranın kendisidir. Telefonda pencere kareden geniş ve
// kısadır; dikeyde ortası ölçeklerin odaklarının, kameranın her ölçeğe yakınlığıyla ağırlıklı ortalamasıdır. Komşu
// ölçekler on kat farklı olduğundan iki ölçek arasında ağırlık logaritmik ölçekte doğrusal geçer.
export function viewBoxOf(cam: Rect, v: AgLayout): { readonly x: number; readonly y: number; readonly width: number; readonly height: number } {
  const w = (cam.size * v.viewSize[0]) / v.zoom / FRAME;
  const h = (cam.size * v.viewSize[1]) / v.zoom / FRAME;
  let fy = FRAME / 2;
  if (v.focus) {
    const focus = v.focus;
    let sum = 0;
    let total = 0;
    for (const k of KINDS) {
      const weight = Math.max(0, 1 - Math.abs(Math.log10(ratioOf(k, cam))));
      sum += weight * focus[k];
      total += weight;
    }
    if (total > 0) fy = sum / total;
  }
  return { x: cam.x + cam.size / 2 - w / 2, y: cam.y + (cam.size * fy) / FRAME - h / 2, width: w, height: h };
}
