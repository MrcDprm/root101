import type { SceneState, Step, Timeline } from '@root101/cekirdek';

// CSMA/CD: ortak bir kabloda iki gönderen, A sol uçta, B sağ uçta; ikisi de ortadaki C'ye çerçeve gönderir.
// Bütün süreler bit süresidir: 10 Mbit/s Ethernet'te bir bit süresi 0,1 µs. Sinyal kabloda saniyede 200 000 km
// gider, yani bir bit süresinde 20 m. Tekrarlayıcıların gecikmesi ve çerçeveler arası boşluk bu modelde yoktur.
export const METERS_PER_BIT = 20;
export const SLOT = 512;
export const JAM = 32;

export type Station = 'a' | 'b';
export const STATIONS: readonly Station[] = ['a', 'b'];
export const LENGTHS = [500, 2500] as const;
export const FRAMES = [16, 32, 64] as const;
// İlk çakışmadan sonra A'nın ve B'nin seçtiği k; ikisi de 0 ya da 1 seçebilir.
export const PICKS = [
  [0, 1],
  [1, 0],
  [0, 0],
  [1, 1],
] as const;

export interface CsmaParams {
  readonly length: (typeof LENGTHS)[number];
  readonly frame: (typeof FRAMES)[number];
  readonly pick: (typeof PICKS)[number];
}

export const CSMA_LESSON: CsmaParams = { length: 2500, frame: 64, pick: [0, 1] };

// İkinci çakışmadan sonra k 0 ile 3 arasından seçilir. Deney bu seçimi değiştirmez; A 2, B 0 seçer.
const SECOND_PICK: Readonly<Record<Station, number>> = { a: 2, b: 0 };

export interface Transmission {
  readonly station: Station;
  readonly attempt: number;
  readonly start: number;
  // Gönderenin kablodan çekildiği an; çakışma duyulduysa jam sinyalinin sonu.
  readonly end: number;
  // Gönderenin çakışmayı duyduğu an; duymadıysa null.
  readonly detect: number | null;
  // C'de başka bir sinyalle üst üste geldi; C çerçeveyi bozuk aldı.
  readonly corrupted: boolean;
}

export interface Backoff {
  readonly station: Station;
  readonly round: number;
  readonly k: number;
  // Jam'in bittiği an ve bekleme süresinin dolduğu an.
  readonly from: number;
  readonly ready: number;
}

// Gönderen ready anında hazırdı ama kablo doluydu; start anında boşaldı.
export interface Defer {
  readonly station: Station;
  readonly ready: number;
  readonly start: number;
}

export interface CsmaRun {
  readonly params: CsmaParams;
  // Sinyalin kablonun bir ucundan öbürüne varma süresi.
  readonly tau: number;
  readonly transmissions: readonly Transmission[];
  readonly backoffs: readonly Backoff[];
  readonly defers: readonly Defer[];
  // Şemanın aşağıda ulaştığı son an: son gönderimin sinyali kablonun öbür ucuna varınca.
  readonly end: number;
}

export const tauOf = (length: number) => length / METERS_PER_BIT;
// B, A'nın sinyali ona varmadan 10 bit süresi önce kabloyu dinler ve boş bulur.
export const bStartOf = (length: number) => tauOf(length) - 10;
export const frameBits = (bytes: number) => bytes * 8;

// İstasyonun ready anından sonra kabloyu boş bulduğu ilk an. Kablo, öbür gönderenin sinyali oradayken doludur;
// sinyal öbür uçtan tau sonra gelir ve gönderen kablodan çekildikten tau sonra biter. Bu, 1-persistent dinlemedir.
export function sense(transmissions: readonly Transmission[], station: Station, ready: number, tau: number): number {
  let t = ready;
  for (let moved = true; moved; ) {
    moved = false;
    for (const tx of transmissions) {
      if (tx.station === station) continue;
      if (tx.start + tau <= t && t < tx.end + tau) {
        t = tx.end + tau;
        moved = true;
      }
    }
  }
  return t;
}

const pickOf = (p: CsmaParams, station: Station, round: number) => {
  if (round === 1) return p.pick[station === 'a' ? 0 : 1];
  if (round === 2) return SECOND_PICK[station];
  throw new Error(`Üçüncü çakışma modelde yok: ${station}`);
};

export function simulate(params: CsmaParams): CsmaRun {
  const tau = tauOf(params.length);
  const bits = frameBits(params.frame);
  const ready: Record<Station, number> = { a: 0, b: bStartOf(params.length) };
  const done: Record<Station, boolean> = { a: false, b: false };
  const attempts: Record<Station, number> = { a: 0, b: 0 };
  const rounds: Record<Station, number> = { a: 0, b: 0 };
  const transmissions: Transmission[] = [];
  const backoffs: Backoff[] = [];
  const defers: Defer[] = [];

  const begin = (s: Station, at: number) => {
    if (at > ready[s]) defers.push({ station: s, ready: ready[s], start: at });
    attempts[s] += 1;
  };

  for (let guard = 0; !(done.a && done.b); guard++) {
    if (guard > 10) throw new Error('CSMA/CD benzetimi bitmedi');
    const live = STATIONS.filter((s) => !done[s]);
    const cand = Object.fromEntries(live.map((s) => [s, sense(transmissions, s, ready[s], tau)])) as Record<Station, number>;
    const [x, y] = [...live].sort((p, q) => cand[p] - cand[q]) as [Station, Station | undefined];
    if (y !== undefined && cand[y] < cand[x] + tau) {
      // y, x'in sinyali ona varmadan kabloyu boş buldu; ikisi de gönderir ve sinyaller kabloda çakışır.
      const sx = cand[x];
      const sy = cand[y];
      begin(x, sx);
      begin(y, sy);
      // Her gönderen, öbürünün sinyali kendisine vardığında hala gönderiyorsa çakışmayı duyar.
      const dx = sy + tau < sx + bits ? sy + tau : null;
      const dy = sx + tau < sy + bits ? sx + tau : null;
      const ex = dx === null ? sx + bits : dx + JAM;
      const ey = dy === null ? sy + bits : dy + JAM;
      // C ortada: iki sinyal de ona tau/2 sonra varır; aralıklar üst üste biniyorsa C bozuk sinyal alır.
      const corrupted = sx < ey && sy < ex;
      for (const [s, start, end, detect] of [
        [x, sx, ex, dx],
        [y, sy, ey, dy],
      ] as const) {
        transmissions.push({ station: s, attempt: attempts[s], start, end, detect, corrupted });
        if (detect === null) {
          done[s] = true;
          continue;
        }
        rounds[s] += 1;
        const k = pickOf(params, s, rounds[s]);
        ready[s] = end + k * SLOT;
        backoffs.push({ station: s, round: rounds[s], k, from: end, ready: ready[s] });
      }
    } else {
      // x kabloyu tek başına kullanır; y, x'in sinyali ona varınca kabloyu dolu bulacak.
      begin(x, cand[x]);
      transmissions.push({ station: x, attempt: attempts[x], start: cand[x], end: cand[x] + bits, detect: null, corrupted: false });
      done[x] = true;
    }
  }

  const last = Math.max(...transmissions.map((t) => t.start));
  return { params, tau, transmissions, backoffs, defers, end: last + tau + JAM };
}

// Adımlar: her adım şemadaki saati bir sonraki olaya götürür. Kimlikler işe göre değişen anlatımı seçer;
// sayfa adım metnini kimliğin sonundaki -sayı atılmış haliyle aradığı için kimlikler sayıyla bitmez.
export interface CsmaStory {
  readonly steps: readonly { readonly id: string; readonly now: number }[];
  readonly vars: Readonly<Record<string, string>>;
}

const letter = (s: Station) => s.toUpperCase();

export function story(run: CsmaRun): CsmaStory {
  const { tau, params } = run;
  const bits = frameBits(params.frame);
  const tb = bStartOf(params.length);
  const [a1, b1, ...rest] = run.transmissions;
  if (a1?.station !== 'a' || b1?.station !== 'b' || b1.detect === null) throw new Error('İlk çakışma beklenen biçimde değil');
  const steps: { id: string; now: number }[] = [
    { id: 'dinle', now: 0 },
    { id: 'b-dinler', now: tb },
    { id: 'b-algilar', now: b1.end },
    a1.detect === null ? { id: 'a-fark-etmez', now: tb + tau } : { id: 'a-algilar', now: a1.end },
  ];
  const vars: Record<string, string | number> = {
    uzunluk: params.length,
    tau,
    bBasla: tb,
    carpismaYeri: ((tau + tb) / 2) * METERS_PER_BIT,
    cerceve: bits,
    bayt: params.frame,
    bJam: b1.end,
    aAlgilar: tb + tau,
    aJam: a1.end,
    enAz: 2 * tau,
    enAzBayt: Math.ceil((2 * tau) / 8),
  };

  const first = run.backoffs.filter((b) => b.round === 1);
  for (const b of first) {
    vars[`k1${b.station}`] = b.k;
    vars[`bekle1${b.station}`] = b.k * SLOT;
  }
  const next = rest[0];
  if (!next) throw new Error('Geri çekilmeden sonra gönderim yok');
  steps.push({ id: first.length === 2 ? 'geri-cekilme' : 'geri-cekilme-tek', now: next.start });

  let finals = rest;
  const [r1, r2] = rest;
  if (r1 && r2 && r1.detect !== null && r2.detect !== null) {
    steps.push({ id: 'yine-carpisir', now: Math.max(r1.end, r2.end) });
    for (const b of run.backoffs.filter((x) => x.round === 2)) {
      vars[`k2${b.station}`] = b.k;
      vars[`bekle2${b.station}`] = b.k * SLOT;
    }
    const after = rest[2];
    if (!after) throw new Error('İkinci geri çekilmeden sonra gönderim yok');
    steps.push({ id: 'ikinci-geri-cekilme', now: after.start });
    finals = rest.slice(2);
  }
  if (finals.some((t) => t.detect !== null || t.corrupted)) throw new Error('Son gönderimler temiz değil');

  const last = finals.at(-1);
  if (!last) throw new Error('Son gönderim yok');
  const [s1, s2] = finals;
  if (s1 && s2) {
    vars.ilk = letter(s1.station);
    vars.ikinci = letter(s2.station);
    // Saat, ilk çerçevenin sonu ortadaki C'ye varınca durur; ertelenen gönderim ancak tau sonra başlar.
    steps.push({ id: 'ilk-basari', now: s1.end + tau / 2 });
    const waited = run.defers.find((d) => d.station === s2.station && d.start === s2.start);
    if (waited) {
      vars.hazir = waited.ready;
      vars.basla = waited.start;
      steps.push({ id: 'erteler', now: s2.start });
    }
  }
  vars.son = letter(last.station);
  steps.push({ id: 'son-gonderim', now: run.end });
  return { steps, vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])) };
}

// O adımdaki saat; şema bu ana kadar çizilir.
export function clockOf(frame: SceneState): number {
  const c = Object.values(frame).find((e) => e.kind === 'clock');
  return typeof c?.now === 'number' ? c.now : 0;
}

export interface CsmaLab {
  readonly run: CsmaRun;
  readonly timeline: Timeline;
  readonly vars: Readonly<Record<string, string>>;
}

export function csma(params: CsmaParams): CsmaLab {
  const run = simulate(params);
  const s = story(run);
  const steps: Step[] = s.steps.map((st, i) => ({ id: st.id, ...(i > 0 ? { duration: 1500 } : {}), patch: { saat: { now: st.now } } }));
  return {
    run,
    vars: s.vars,
    timeline: { initial: { degerler: { kind: 'vars', ...s.vars }, saat: { kind: 'clock', now: 0 } }, steps },
  };
}

export const CSMA_VARIANTS: readonly CsmaParams[] = LENGTHS.flatMap((length) => FRAMES.flatMap((frame) => PICKS.map((pick) => ({ length, frame, pick }))));

export const sameParams = (p: CsmaParams, q: CsmaParams) => p.length === q.length && p.frame === q.frame && p.pick[0] === q.pick[0] && p.pick[1] === q.pick[1];

// Uzay-zaman şeması: yatayda kablo boyunca konum, aşağı doğru zaman. Her gönderim, sinyalin kabloda yayılmasıyla
// eğik bir şerit olur; A'nınki sağa, B'ninki sola iner. İki şeridin kesiştiği yer kablodaki çakışmadır.
export type Point = readonly [number, number];

// Masaüstünde şema geniştir, sahnenin kutusuna yatay oturur; telefonda dardır, zaman ekseni uzar ve sahne aşağı kayar.
export interface CsmaView {
  readonly width: number;
  readonly left: number;
  readonly right: number;
  readonly cableY: number;
  readonly top: number;
  readonly height: number;
  readonly bottom: number;
  readonly tickFont: number;
  readonly labelFont: number;
  // Zaman ekseninde en fazla bu kadar çentik olur.
  readonly maxTicks: number;
}

export const CSMA_WIDE: CsmaView = { width: 680, left: 64, right: 656, cableY: 42, top: 80, height: 312, bottom: 18, tickFont: 11, labelFont: 12, maxTicks: 6 };
export const CSMA_NARROW: CsmaView = { width: 400, left: 58, right: 382, cableY: 40, top: 80, height: 540, bottom: 22, tickFont: 11, labelFont: 12, maxTicks: 8 };
export const viewHeightOf = (v: CsmaView) => v.top + v.height + v.bottom;

export const positionOf = (s: Station | 'c', length: number) => (s === 'a' ? 0 : s === 'b' ? length : length / 2);

// Gönderimin kablodaki şeridi, metre ve bit süresi cinsinden: veri kısmı ve varsa jam kısmı.
export function bands(tx: Transmission, length: number, tau: number): { data: Point[]; jam: Point[] | null } {
  const from = positionOf(tx.station, length);
  const to = length - from;
  const band = (t0: number, t1: number): Point[] => [
    [from, t0],
    [to, t0 + tau],
    [to, t1 + tau],
    [from, t1],
  ];
  return tx.detect === null ? { data: band(tx.start, tx.end), jam: null } : { data: band(tx.start, tx.detect), jam: band(tx.detect, tx.end) };
}

// Çokgeni bir yarı düzleme kırpar: inside(p) doğru olan noktalar kalır, kenarın kesildiği yer cut ile bulunur.
function clipHalf(poly: readonly Point[], inside: (p: Point) => boolean, cut: (p: Point, q: Point) => Point): Point[] {
  const out: Point[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length] as Point;
    if (inside(p)) {
      out.push(p);
      if (!inside(q)) out.push(cut(p, q));
    } else if (inside(q)) out.push(cut(p, q));
  });
  return out;
}

// Şeridin now anına kadar çizilen kısmı.
export function clipTime(poly: readonly Point[], now: number): Point[] {
  return clipHalf(
    poly,
    (p) => p[1] <= now,
    (p, q) => {
      const k = (now - p[1]) / (q[1] - p[1]);
      return [p[0] + (q[0] - p[0]) * k, now];
    },
  );
}

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const area = (poly: readonly Point[]) => poly.reduce((s, p, i) => s + cross([0, 0], p, poly[(i + 1) % poly.length] as Point), 0) / 2;

// İki dışbükey çokgenin kesişimi; şeritler paralelkenar olduğu için yeterlidir.
export function intersect(subject: readonly Point[], clipper: readonly Point[]): Point[] {
  const ccw = area(clipper) > 0 ? clipper : [...clipper].reverse();
  let out: Point[] = [...subject];
  ccw.forEach((a, i) => {
    const b = ccw[(i + 1) % ccw.length] as Point;
    out = clipHalf(
      out,
      (p) => cross(a, b, p) >= 0,
      (p, q) => {
        const k = cross(a, b, p) / (cross(a, b, p) - cross(a, b, q));
        return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
      },
    );
  });
  return Math.abs(area(out)) > 1e-6 ? out : [];
}

const whole = (tx: Transmission, length: number, tau: number) => {
  const b = bands(tx, length, tau);
  return b.jam ? [b.data[0], b.data[1], b.jam[2], b.jam[3]] as Point[] : b.data;
};

// Kablodaki çakışmalar: A'nın ve B'nin şeritlerinin kesiştiği bölgeler.
export function collisions(run: CsmaRun): Point[][] {
  const { length } = run.params;
  const of = (s: Station) => run.transmissions.filter((t) => t.station === s);
  return of('a').flatMap((a) => of('b').map((b) => intersect(whole(a, length, run.tau), whole(b, length, run.tau)))).filter((p) => p.length > 0);
}

// Zaman ekseninin çentikleri: düzenin izin verdiği kadar, okunur bir aralıkla.
export function ticks(end: number, v: CsmaView): number[] {
  const step = [50, 100, 200, 250, 500].find((s) => end / s <= v.maxTicks) ?? 1000;
  return Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step);
}

export const toView = (p: Point, length: number, end: number, v: CsmaView): Point => [v.left + (p[0] / length) * (v.right - v.left), v.top + (p[1] / end) * v.height];

// Tablodaki olaylar: zaman sırasıyla, saat ilerledikçe görünür. who c ise alıcıdır.
export type EventKind = 'start' | 'detect' | 'stop' | 'finish' | 'backoff' | 'defer' | 'garbled' | 'received';
export interface CsmaEvent {
  readonly t: number;
  readonly who: Station | 'c';
  readonly kind: EventKind;
  readonly k?: number;
  readonly wait?: number;
}

const ORDER: Readonly<Record<EventKind, number>> = { detect: 0, stop: 1, finish: 2, garbled: 3, received: 4, backoff: 5, defer: 6, start: 7 };

export function events(run: CsmaRun): CsmaEvent[] {
  const half = run.tau / 2;
  const list: CsmaEvent[] = [];
  for (const tx of run.transmissions) {
    list.push({ t: tx.start, who: tx.station, kind: 'start' });
    if (tx.detect !== null) list.push({ t: tx.detect, who: tx.station, kind: 'detect' }, { t: tx.end, who: tx.station, kind: 'stop' });
    else list.push({ t: tx.end, who: tx.station, kind: 'finish' });
    if (!tx.corrupted) list.push({ t: tx.end + half, who: 'c', kind: 'received' });
  }
  // Her çakışmada C bozuk sinyali, ikinci sinyal kendisine vardığında almaya başlar.
  const pairs = new Set<number>();
  run.transmissions.forEach((tx, i) => {
    if (!tx.corrupted) return;
    const other = run.transmissions.findIndex((o, j) => j !== i && o.corrupted && o.station !== tx.station && o.start < tx.end && tx.start < o.end);
    const key = Math.min(i, other);
    if (other < 0 || pairs.has(key)) return;
    pairs.add(key);
    list.push({ t: Math.max(tx.start, run.transmissions[other]?.start ?? 0) + half, who: 'c', kind: 'garbled' });
  });
  for (const b of run.backoffs) list.push({ t: b.from, who: b.station, kind: 'backoff', k: b.k, wait: b.k * SLOT });
  for (const d of run.defers) list.push({ t: d.ready, who: d.station, kind: 'defer' });
  return list.sort((p, q) => p.t - q.t || ORDER[p.kind] - ORDER[q.kind]);
}
