import type { EntityState, SceneState } from '@root101/cekirdek';
import { outOfView } from '@root101/cekirdek';
import { deviceOutline, rectPolygon, screenBounds, strokeParts, type Projection, type Rect, type Shape, type Vec2 } from '@root101/cizim';

// Sıra şeması: iki ya da üç cihaz yan yana, aşağı doğru akan zaman ve aralarında giden mesaj okları.
// Zaman, şemadaki satır birimidir; 1 birim bir mesajın karşıya varma süresidir.
export interface Lane {
  readonly id: string;
  readonly device: 'laptop' | 'server' | 'router';
  // Başlıktaki adres, örneğin 192.168.1.10:51514.
  readonly address: string;
}

export interface SequenceSpec {
  // İki ya da üç cihaz; üçte ortadaki çoğunlukla aradaki router'dır, örneğin NAT.
  readonly lanes: readonly [Lane, Lane] | readonly [Lane, Lane, Lane];
  // Şemanın aşağıda ulaştığı son zaman.
  readonly end: number;
  // Uzun konuşmalarda oklar arasındaki dikey boşluğu daraltır, örneğin 0,82. Verilmezse 1.
  readonly unitScale?: number;
}

// Adımların değiştirdiği varlıklar:
// message: bir mesaj oku; start çıkış, end varış zamanı, t okun ne kadarının çizildiği
//          t 0 ile 1 arasına sınırlanarak çizilir. Aynı adımda art arda iki ok için birincisi 0'dan 2'ye,
//          ikincisi -1'den 1'e gider: birincisi adımın ilk yarısında, ikincisi ikinci yarısında çizilir.
// state:   bir cihazın at zamanında girdiği durum, örneğin SYN-SENT
// wait:    bir cihazın çizgisinde bekleme süresi, örneğin TIME-WAIT'in 2MSL'si
// terminal ve frame, masa sahnesindekiyle aynıdır.
export interface MessageView {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly start: number;
  readonly end: number;
  readonly t: number;
  readonly label: string;
  readonly frame?: string;
  readonly color: string;
  // Yolda kaybolan mesaj: ok karşıya varmaz, yolun bir kısmında çarpıyla biter.
  readonly lost: boolean;
  // Etiketin ok boyunca yeri, 0 gönderen 1 alıcı ucu. Verilmezse ortası; kesişen oklarda etiketler ayrı uçlara kayar.
  readonly labelAt?: number;
}

// Kaybolan mesajın okunun çizildiği kısım.
export const LOST_AT = 0.9;
// Çarpının yarı genişliği.
export const LOST_MARK = 7;

export interface StateView {
  readonly id: string;
  readonly lane: string;
  readonly at: number;
  readonly text: string;
  readonly opacity: number;
  // Cihazın şu anki durumu; her cihazda en son girilen durum.
  readonly current: boolean;
}

export interface WaitView {
  readonly id: string;
  readonly lane: string;
  readonly start: number;
  readonly end: number;
  readonly t: number;
  readonly label: string;
  // Etiketin bekleme boyunca yeri; verilmezse ortası.
  readonly labelAt?: number;
  // Etiket şemanın dışına, çizginin ok gelmeyen tarafına yazılır; deneyde oklar her yere düşebildiği için.
  readonly outside?: boolean;
}

export interface SequenceView {
  readonly messages: readonly MessageView[];
  readonly states: readonly StateView[];
  readonly waits: readonly WaitView[];
}

const str = (e: EntityState, k: string): string | undefined => (typeof e[k] === 'string' ? (e[k] as string) : undefined);
const num = (e: EntityState, k: string): number | undefined => (typeof e[k] === 'number' ? (e[k] as number) : undefined);
const ofKind = (frame: SceneState, kind: string) => Object.entries(frame).filter(([, e]) => e.kind === kind) as [string, EntityState][];

// Okun çizilmeye başladığı an; bundan önce ok yoktur.
export const DRAWN = 0.001;

export function sequenceView(frame: SceneState): SequenceView {
  const messages = ofKind(frame, 'message').map(([id, e]): MessageView => {
    const ref = str(e, 'frame');
    return {
      id,
      from: str(e, 'from') ?? '',
      to: str(e, 'to') ?? '',
      start: num(e, 'start') ?? 0,
      end: num(e, 'end') ?? 0,
      t: Math.min(1, Math.max(0, num(e, 't') ?? 0)),
      label: str(e, 'label') ?? '',
      color: str(e, 'color') ?? '#26303a',
      lost: (num(e, 'lost') ?? 0) >= 0.5,
      ...(ref ? { frame: ref } : {}),
      ...(num(e, 'labelAt') !== undefined ? { labelAt: num(e, 'labelAt') as number } : {}),
    };
  });
  const raw = ofKind(frame, 'state').map(([id, e]) => ({
    id,
    lane: str(e, 'lane') ?? '',
    at: num(e, 'at') ?? 0,
    text: str(e, 'text') ?? '',
    opacity: num(e, 'opacity') ?? 1,
  }));
  // Geçişin ortasından sonra yeni durum şu anki durum sayılır.
  const latest = new Map<string, number>();
  for (const s of raw) if (s.opacity >= 0.5) latest.set(s.lane, Math.max(latest.get(s.lane) ?? -Infinity, s.at));
  const states = raw.map((s) => ({ ...s, current: s.opacity >= 0.5 && latest.get(s.lane) === s.at }));
  const waits = ofKind(frame, 'wait').map(([id, e]) => ({
    id,
    lane: str(e, 'lane') ?? '',
    start: num(e, 'start') ?? 0,
    end: num(e, 'end') ?? 0,
    t: num(e, 't') ?? 0,
    label: str(e, 'label') ?? '',
    ...(num(e, 'labelAt') !== undefined ? { labelAt: num(e, 'labelAt') as number } : {}),
    ...((num(e, 'outside') ?? 0) >= 0.5 ? { outside: true } : {}),
  }));
  return { messages, states, waits };
}

// Şemanın ölçüleri. Telefonda dar düzen kullanılır: yazılar küçülmesin diye şema genişliği ekrana yakındır.
export interface SequenceLayout {
  readonly width: number;
  readonly height: number;
  readonly laneX: readonly number[];
  // Zaman 0'ın y değeri ve bir zaman biriminin piksel boyu.
  readonly top: number;
  readonly unit: number;
  // Yazı boyu; mesaj etiketleri ve durumlar eş genişlikli yazıyla yazılır.
  readonly font: number;
  // Başlıktaki cihaz çiziminin yüksekliği ve cihaz adının yazı boyu.
  readonly iconHeight: number;
  readonly nameFont: number;
  readonly lifelineTop: number;
}

export const WIDE: Omit<SequenceLayout, 'height'> = { width: 680, laneX: [210, 470], top: 132, unit: 36, font: 12.5, iconHeight: 62, nameFont: 14, lifelineTop: 110 };
export const NARROW: Omit<SequenceLayout, 'height'> = { width: 350, laneX: [94, 252], top: 116, unit: 32, font: 10.5, iconHeight: 52, nameFont: 12.5, lifelineTop: 95 };

// Başlıktaki yazıların taban çizgileri: cihaz adı ve adres.
export const headerLines = (l: SequenceLayout): { name: number; address: number } => {
  const name = 8 + l.iconHeight + l.nameFont + 2;
  return { name, address: name + l.font + 3 };
};

// Üç cihazlı şemada şeritler genişliğe yayılır; iki cihazlıda yukarıdaki konumlar kullanılır.
const THREE_LANES = { wide: [100, 340, 580], narrow: [66, 176, 286] } as const;

export const sequenceLayout = (spec: SequenceSpec, narrow: boolean): SequenceLayout => {
  const base = narrow ? NARROW : WIDE;
  const unit = base.unit * (spec.unitScale ?? 1);
  const lanes = spec.lanes.length === 3 ? THREE_LANES[narrow ? 'narrow' : 'wide'] : base.laneX;
  return { ...base, laneX: lanes, unit, height: Math.round(base.top + spec.end * unit + 22) };
};

export const timeY = (l: SequenceLayout, at: number): number => l.top + at * l.unit;

// IBM Plex Mono'da her harf yazı boyunun 0,6 katı genişliktedir.
export const monoWidth = (text: string, font: number): number => text.length * font * 0.6;
const PAD = 6;
export const chipHeight = (l: SequenceLayout): number => Math.round(l.font + 8);

export function laneX(spec: SequenceSpec, l: SequenceLayout, lane: string): number {
  const i = spec.lanes.findIndex((x) => x.id === lane);
  return l.laneX[Math.max(0, i)] ?? 0;
}

// Durumlar çizginin dış tarafına yazılır: en soldaki cihazda sola, diğerlerinde sağa.
export function stateRect(spec: SequenceSpec, l: SequenceLayout, s: Pick<StateView, 'lane' | 'at' | 'text'>): Rect {
  const x = laneX(spec, l, s.lane);
  const w = monoWidth(s.text, l.font) + 2 * PAD;
  const h = chipHeight(l);
  const left = spec.lanes[0].id === s.lane;
  return { x: left ? x - 8 - w : x + 8, y: timeY(l, s.at) - h / 2, width: w, height: h };
}

export function messageEnds(spec: SequenceSpec, l: SequenceLayout, m: Pick<MessageView, 'from' | 'to' | 'start' | 'end'>): [Vec2, Vec2] {
  return [
    [laneX(spec, l, m.from), timeY(l, m.start)],
    [laneX(spec, l, m.to), timeY(l, m.end)],
  ];
}

// Etiket okun ortasında, okun üstünde durur.
// Kaybolan mesajın etiketi okun başına, gönderen tarafa yaslanır; okun ucundaki çarpı açıkta kalır.
export function labelRect(
  spec: SequenceSpec,
  l: SequenceLayout,
  m: Pick<MessageView, 'from' | 'to' | 'start' | 'end' | 'label'> & { readonly lost?: boolean; readonly labelAt?: number },
): Rect {
  const [[x1, y1], [x2, y2]] = messageEnds(spec, l, m);
  const w = monoWidth(m.label, l.font) + 2 * PAD;
  const h = chipHeight(l);
  if (!m.lost) {
    const k = m.labelAt ?? 0.5;
    return { x: x1 + (x2 - x1) * k - w / 2, y: y1 + (y2 - y1) * k - h / 2, width: w, height: h };
  }
  // Yeri verilmişse etiket okun çizilen kısmı boyunca o orana konur; verilmemişse gönderene yaslanır.
  if (m.labelAt !== undefined && m.labelAt !== 0.25) {
    const k = Math.min(m.labelAt, 0.75) * LOST_AT;
    return { x: x1 + (x2 - x1) * k - w / 2, y: y1 + (y2 - y1) * k - h / 2, width: w, height: h };
  }
  const x = x2 > x1 ? x1 + 8 : x1 - 8 - w;
  const cx = x + w / 2;
  const cy = y1 + ((cx - x1) / (x2 - x1)) * (y2 - y1);
  return { x, y: cy - h / 2, width: w, height: h };
}

// Kaybolan mesajın ucundaki çarpının kapladığı kare.
export function lostMarkRect(spec: SequenceSpec, l: SequenceLayout, m: Pick<MessageView, 'from' | 'to' | 'start' | 'end'>): Rect {
  const [[x1, y1], [x2, y2]] = messageEnds(spec, l, m);
  const x = x1 + (x2 - x1) * LOST_AT;
  const y = y1 + (y2 - y1) * LOST_AT;
  return { x: x - LOST_MARK, y: y - LOST_MARK, width: 2 * LOST_MARK, height: 2 * LOST_MARK };
}

export function waitRect(spec: SequenceSpec, l: SequenceLayout, w: Pick<WaitView, 'lane' | 'start' | 'end' | 'label'> & { readonly labelAt?: number; readonly outside?: boolean }): Rect {
  const x = laneX(spec, l, w.lane);
  // Bekleme etiketi şemanın içine doğru yazılır: en soldaki ve ortadaki cihazda sağa, en sağdakinde sola.
  // outside verilmişse en soldaki cihazda sola, en sağdakinde sağa, yani şemanın dışına yazılır.
  const inner = spec.lanes[spec.lanes.length - 1]?.id !== w.lane;
  const left = w.outside ? !(spec.lanes[0].id === w.lane) : inner;
  const width = monoWidth(w.label, l.font) + 2 * PAD;
  const h = chipHeight(l);
  const k = w.labelAt ?? 0.5;
  const y = timeY(l, w.start) + (timeY(l, w.end) - timeY(l, w.start)) * k - h / 2;
  return { x: left ? x + 16 : x - 16 - width, y, width, height: h };
}

// Başlıktaki cihaz çiziminin izdüşümü: çizim iconHeight yüksekliğe ölçeklenir, şerit çizgisinin tam üstüne ortalanır.
export function iconProjection(l: SequenceLayout, x: number, device: Lane['device']): Projection {
  const one = screenBounds(deviceOutline(device, 0, 0), { scale: 1, originX: 0, originY: 0 });
  const scale = l.iconHeight / one.height;
  const b = screenBounds(deviceOutline(device, 0, 0), { scale, originX: 0, originY: 0 });
  return { scale, originX: x - (b.x + b.width / 2), originY: 8 - b.y };
}

// Başlık: cihaz çizimi, adı ve adresi. Yükseklik çizginin başladığı yere kadardır.
export function headerRect(spec: SequenceSpec, l: SequenceLayout, lane: Lane, name: string): Rect {
  const x = laneX(spec, l, lane.id);
  const w = Math.max(monoWidth(lane.address, l.font), name.length * (l.font + 1.5) * 0.56, 70);
  return { x: x - w / 2, y: 4, width: w, height: l.lifelineTop - 10 };
}

const rectPart = (r: Rect) => rectPolygon(r);

// Sahnenin bir adımın sonundaki şekilleri; çakışma testleri bunları kullanır.
// Ok çizgisi kendi etiketinin altından geçer, bu doğaldır; başka etiketlerle ve durumlarla kesişmemelidir.
export function sequenceShapes(spec: SequenceSpec, l: SequenceLayout, view: SequenceView, names: Readonly<Record<string, string>>): Shape[] {
  const shapes: Shape[] = [];
  for (const lane of spec.lanes) {
    shapes.push({ id: `baslik-${lane.id}`, parts: [rectPart(headerRect(spec, l, lane, names[lane.id] ?? lane.id))] });
    const x = laneX(spec, l, lane.id);
    const line: Vec2[] = [
      [x, l.lifelineTop],
      [x, timeY(l, spec.end)],
    ];
    shapes.push({
      id: `cizgi-${lane.id}`,
      parts: strokeParts(line, 2),
      allow: [`baslik-${lane.id}`, ...view.messages.map((m) => m.id), ...view.waits.map((w) => w.id)],
    });
  }
  const arrows = view.messages.filter((m) => m.t > DRAWN);
  for (const m of arrows) {
    const [a, b] = messageEnds(spec, l, m);
    const k = m.lost ? LOST_AT : 1;
    shapes.push({
      id: m.id,
      parts: strokeParts([a, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]], m.lost ? 12 : 2),
      // Oklar şerit çizgilerinde başlar ve biter, birbirine orada değer.
      allow: [`etiket-${m.id}`, ...arrows.map((o) => o.id)],
    });
    shapes.push({ id: `etiket-${m.id}`, parts: [rectPart(labelRect(spec, l, m))] });
    if (m.lost) shapes.push({ id: `carpi-${m.id}`, parts: [rectPart(lostMarkRect(spec, l, m))], allow: [m.id] });
  }
  for (const s of view.states.filter((x) => x.opacity > 0)) shapes.push({ id: s.id, parts: [rectPart(stateRect(spec, l, s))] });
  for (const w of view.waits.filter((x) => x.t > DRAWN)) shapes.push({ id: w.id, parts: [rectPart(waitRect(spec, l, w))] });
  return shapes;
}

export function sequenceOutOfBounds(l: SequenceLayout, shapes: readonly Shape[]): string[] {
  return outOfView(shapes, l.width, l.height);
}

// Konu dosyasındaki hataları yakalar: olmayan cihaz, ters zaman, tanımsız çerçeve.
export function validateSequence(spec: SequenceSpec, frame: SceneState, frameRefs: readonly string[] = []): string[] {
  const errors: string[] = [];
  const lanes = new Set(spec.lanes.map((x) => x.id));
  const inRange = (n: number | undefined) => n !== undefined && n >= 0 && n <= spec.end;
  for (const [id, e] of Object.entries(frame)) {
    const kind = str(e, 'kind');
    if (kind === 'message') {
      const from = str(e, 'from') ?? '';
      const to = str(e, 'to') ?? '';
      if (!lanes.has(from) || !lanes.has(to) || from === to) errors.push(`${id}: iki ayrı cihaz arasında olmalı`);
      const start = num(e, 'start');
      const end = num(e, 'end');
      if (!inRange(start) || !inRange(end) || (start ?? 0) >= (end ?? 0)) errors.push(`${id}: zaman aralığı geçersiz`);
      const t = num(e, 't');
      if (t === undefined || t < -1 || t > 2) errors.push(`${id}: t -1 ile 2 arasında olmalı`);
      if (!str(e, 'label')) errors.push(`${id}: etiket gerekli`);
      const ref = str(e, 'frame');
      if (ref !== undefined && !frameRefs.includes(ref)) errors.push(`${id}: çerçeve tanımı yok`);
    } else if (kind === 'state') {
      if (!lanes.has(str(e, 'lane') ?? '')) errors.push(`${id}: cihaz yok`);
      if (!inRange(num(e, 'at'))) errors.push(`${id}: zaman geçersiz`);
      if (!str(e, 'text')) errors.push(`${id}: durum adı gerekli`);
    } else if (kind === 'wait') {
      if (!lanes.has(str(e, 'lane') ?? '')) errors.push(`${id}: cihaz yok`);
      const start = num(e, 'start');
      const end = num(e, 'end');
      if (!inRange(start) || !inRange(end) || (start ?? 0) >= (end ?? 0)) errors.push(`${id}: zaman aralığı geçersiz`);
    } else if (kind === 'terminal') {
      if (str(e, 'text') === undefined) errors.push(`${id}: metin gerekli`);
    } else if (kind === 'frame') {
      if (!frameRefs.includes(str(e, 'ref') ?? '')) errors.push(`${id}: çerçeve tanımı yok`);
    } else {
      errors.push(`${id}: bilinmeyen tür ${String(kind)}`);
    }
  }
  return errors;
}

// Bir durum adının bütün geçtiği yerler; dil dosyalarında her biri için açıklama olmalı.
export const stateNames = (frames: readonly SceneState[]): string[] =>
  [...new Set(frames.flatMap((f) => ofKind(f, 'state').map(([, e]) => str(e, 'text') ?? '')))].sort();
