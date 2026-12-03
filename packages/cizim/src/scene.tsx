import type { KeyboardEvent, ReactNode } from 'react';
import { IsoProvider } from './context.tsx';
import { Desk, deviceOutline, Laptop, Mug, Notebook, Router, Server, Switch8, type DeviceKind, type LedState, type ScreenMode } from './devices.tsx';
import { project, type Projection, type Rect, type Vec2, type Vec3 } from './iso.ts';
import { outline, rectPolygon, shapesIntersect, strokeParts, type Shape } from './layout.ts';
import type { CableColor } from './palette.ts';
import { pointAt, smoothPath, polyline } from './path.ts';
import { Cable, LABEL_ABOVE, Packet, PACKET_SIZE, pillWidth, Tag, tagWidth } from './primitives.tsx';

// Neredeyse tamamen saydam paketler çizilmez ve çakışma hesabına girmez.
const visible = (pk: PacketSpec) => (pk.opacity ?? 1) > 0.01 && (pk.scale ?? 1) > 0.01;
// Belirmekte ya da solmakta olan paketin etiketi gösterilmez; yalnızca tam görünen paket etiket taşır.
const labelOf = (pk: PacketSpec) => ((pk.opacity ?? 1) >= 0.99 ? pk.label : undefined);

export interface DeviceSpec {
  readonly id: string;
  readonly kind: DeviceKind;
  readonly x: number;
  readonly y: number;
  readonly leds?: readonly LedState[];
  readonly screen?: ScreenMode;
  readonly power?: boolean;
  // Switch kasası hub olarak çizilir; hub ve switch karşılaştırmasında aynı yerde ikisi de görünür.
  readonly model?: 'hub';
}

export interface CableSpec {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly route: readonly Vec3[];
  readonly color: CableColor;
  // Kablonun takılı olduğu switch portu; bilgi kartında gösterilir.
  readonly port?: number;
}

export interface TagSpec {
  readonly id: string;
  readonly anchor: Vec3;
  readonly dx?: number;
  readonly dy?: number;
  readonly name: string;
  readonly ip?: string;
  // Etiketin ait olduğu cihaz; kamera o cihaza odaklanınca etiket de görüntüde kalır.
  readonly for?: string;
  // Dar ekranda etiket büyüdüğü için yer değiştirmesi gerekirse kullanılan kaydırma.
  readonly narrow?: { readonly dx: number; readonly dy: number };
  // Etiket bir kablonun üstüne yazılmışsa, örneğin bağlantı maliyeti, o kabloyla üst üste gelmesi doğaldır.
  readonly on?: string;
}

export interface PacketSpec {
  readonly id: string;
  readonly cable: string;
  readonly t: number;
  readonly color: string;
  readonly label?: string;
  readonly scale?: number;
  readonly opacity?: number;
}

export interface SceneSpec {
  readonly width: number;
  readonly height: number;
  readonly projection: Projection;
  // Masa yoksa cihazlar düz zeminde durur; birçok router'dan oluşan ağ haritalarında kullanılır.
  readonly desk?: { readonly w: number; readonly d: number };
  // Kablolar cihazların altından geçsin; cihazlar arasında doğrudan bağlantı olan ağlarda kablo uçları cihazın altında kalır.
  readonly cablesUnder?: boolean;
  // Cihazların durumu: current o an işlenen, done tamamlanan.
  readonly marks?: Readonly<Record<string, 'current' | 'done'>>;
  readonly devices: readonly DeviceSpec[];
  readonly cables: readonly CableSpec[];
  readonly packets: readonly PacketSpec[];
  readonly tags: readonly TagSpec[];
}

// Masada önde duran, kabloların üstüne çizilmesi gerekenler.
const drawnAfterCables = (k: DeviceKind) => k === 'laptop' || k === 'notebook' || k === 'mug';
const depth = (d: DeviceSpec) => d.x + d.y;

function DeviceView({ d }: { d: DeviceSpec }) {
  switch (d.kind) {
    case 'switch':
      return <Switch8 x={d.x} y={d.y} leds={d.leds ?? []} hub={d.model === 'hub'} />;
    case 'router':
      return <Router x={d.x} y={d.y} />;
    case 'server':
      return <Server x={d.x} y={d.y} power={d.power ?? true} />;
    case 'laptop':
      return <Laptop x={d.x} y={d.y} screen={d.screen ?? 'idle'} />;
    case 'notebook':
      return <Notebook x={d.x} y={d.y} />;
    case 'mug':
      return <Mug x={d.x} y={d.y} />;
  }
}

export const cableOf = (spec: SceneSpec, id: string) => {
  const c = spec.cables.find((x) => x.id === id);
  if (!c) throw new RangeError(`Kablo yok: ${id}`);
  return polyline(smoothPath(c.route));
};

// Sahne verisinden çizim. Sıra: masa, arkadaki cihazlar, kablolar, öndeki cihazlar, paketler, etiketler.
// Masa eşyaları sahneye canlılık katar, seçilmez.
const PROPS: readonly DeviceKind[] = ['notebook', 'mug'];
export const isSelectable = (spec: SceneSpec, id: string): boolean =>
  spec.devices.some((d) => d.id === id && !PROPS.includes(d.kind)) ||
  spec.cables.some((c) => c.id === id) ||
  spec.packets.some((p) => p.id === id && visible(p));

export interface Selection {
  readonly selected?: string | null | undefined;
  readonly onSelect: (id: string) => void;
  // Ekran okuyucunun okuyacağı adlar; adı olmayan parça seçilemez.
  readonly names: Readonly<Record<string, string>>;
}

// Seçilebilir parça: tıklanır, Tab ile odaklanır, Enter ya da boşlukla seçilir.
export function Pick({ id, selection, children }: { id: string; selection: Selection | undefined; children: ReactNode }) {
  const name = selection?.names[id];
  if (!selection || !name) return <>{children}</>;
  const choose = () => selection.onSelect(id);
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    choose();
  };
  return (
    <g
      data-id={id}
      className="secilebilir"
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-pressed={selection.selected === id}
      onClick={choose}
      onKeyDown={onKeyDown}
    >
      {children}
    </g>
  );
}

// Seçili parçanın çevresindeki vurgu; parçanın üstüne, tıklamayı engellemeden çizilir.
function Highlight({ spec, id, color = HIGHLIGHT }: { spec: SceneSpec; id: string; color?: string }) {
  const shape = sceneShapes(spec).find((s) => s.id === id);
  if (!shape) return null;
  const cable = spec.cables.find((c) => c.id === id);
  if (cable) {
    const d = 'M' + smoothPath(cable.route).map((pt) => project(pt, spec.projection).map((n) => n.toFixed(1)).join(' ')).join(' L');
    return <path d={d} fill="none" stroke={color} strokeWidth={9} strokeOpacity={0.45} strokeLinecap="round" pointerEvents="none" />;
  }
  return (
    <g pointerEvents="none">
      {shape.parts.map((part, i) => (
        <polygon
          key={i}
          points={part.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
          fill={color}
          fillOpacity={0.12}
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
}

const HIGHLIGHT = '#2f6fd0';
const MARK_COLORS = { current: '#e09b1a', done: '#2f9e57' } as const;

// Cihazın durumu, altındaki zemine renkli bir taban olarak çizilir; cihazın kendisini örtmez.
function Pad({ spec, id, state }: { spec: SceneSpec; id: string; state: 'current' | 'done' }) {
  const d = spec.devices.find((x) => x.id === id);
  if (!d) return null;
  const pts = deviceOutline(d.kind, d.x, d.y);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const m = 0.45;
  const [x0, x1, y0, y1] = [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...ys) - m, Math.max(...ys) + m];
  const corners: Vec3[] = [
    [x0, y0, 0],
    [x1, y0, 0],
    [x1, y1, 0],
    [x0, y1, 0],
  ];
  const color = MARK_COLORS[state];
  return (
    <polygon
      data-isaret={state}
      points={corners.map((c) => project(c, spec.projection).map((n) => n.toFixed(1)).join(',')).join(' ')}
      fill={color}
      fillOpacity={0.22}
      stroke={color}
      strokeWidth={2}
      strokeLinejoin="round"
      pointerEvents="none"
    />
  );
}

export function Scene({
  spec,
  title,
  view,
  tagScale = 1,
  selection,
}: {
  spec: SceneSpec;
  title: string;
  view?: Rect | undefined;
  tagScale?: number;
  selection?: Selection | undefined;
}) {
  const labels = placeLabels(spec, tagScale);
  const selected = selection?.selected && isSelectable(spec, selection.selected) ? selection.selected : null;
  const box = view ?? { x: 0, y: 0, width: spec.width, height: spec.height };
  const back = spec.devices.filter((d) => !drawnAfterCables(d.kind)).sort((a, b) => depth(a) - depth(b));
  const front = spec.devices.filter((d) => drawnAfterCables(d.kind)).sort((a, b) => depth(a) - depth(b));
  const cables = spec.cables.map((c) => (
    <Pick key={c.id} id={c.id} selection={selection}>
      <Cable route={c.route} color={c.color} />
    </Pick>
  ));
  return (
    <svg
      viewBox={`${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.width.toFixed(1)} ${box.height.toFixed(1)}`}
      role={selection ? 'group' : 'img'}
      aria-label={title}
      style={{ display: 'block', width: '100%', height: 'auto' }}
    >
      <IsoProvider projection={spec.projection}>
        {spec.desk && <Desk w={spec.desk.w} d={spec.desk.d} />}
        {Object.entries(spec.marks ?? {}).map(([id, state]) => (
          <Pad key={`isaret-${id}`} spec={spec} id={id} state={state} />
        ))}
        {spec.cablesUnder && cables}
        {back.map((d) => (
          <Pick key={d.id} id={d.id} selection={selection}>
            <DeviceView d={d} />
          </Pick>
        ))}
        {!spec.cablesUnder && cables}
        {front.map((d) => (
          <Pick key={d.id} id={d.id} selection={PROPS.includes(d.kind) ? undefined : selection}>
            <DeviceView d={d} />
          </Pick>
        ))}
        {spec.packets.filter(visible).map((pk) => (
          <Pick key={pk.id} id={pk.id} selection={selection}>
            <Packet
              at={pointAt(cableOf(spec, pk.cable), pk.t)}
              color={pk.color}
              scale={pk.scale ?? 1}
              opacity={pk.opacity ?? 1}
              labelOffset={labels.get(pk.id) ?? LABEL_ABOVE}
              {...(labelOf(pk) ? { label: labelOf(pk) as string } : {})}
            />
          </Pick>
        ))}
        {selected && <Highlight spec={spec} id={selected} />}
        {spec.tags.map((t) => {
          const [dx, dy] = tagOffset(t, tagScale);
          const tag = <Tag key={t.id} anchor={t.anchor} dx={dx} dy={dy} name={t.name} scale={tagScale} {...(t.ip ? { ip: t.ip } : {})} />;
          // Kablonun üstündeki etikete, örneğin maliyete, tıklamak kabloyu seçer. Klavye ve ekran okuyucu için düğme
          // kablonun kendisidir; etiket yalnızca fareyle ve dokunarak daha kolay tutturulan bir hedeftir.
          const on = t.on;
          if (!on || !selection?.names[on]) return tag;
          return (
            <g key={t.id} className="etiket-hedefi" onClick={() => selection.onSelect(on)}>
              {tag}
            </g>
          );
        })}
      </IsoProvider>
    </svg>
  );
}

// Etiketin kaydırması: dar ekranda büyütülmüşse varsa ona özel kaydırma kullanılır.
export function tagOffset(t: TagSpec, scale = 1): [number, number] {
  if (scale > 1 && t.narrow) return [t.narrow.dx, t.narrow.dy];
  return [t.dx ?? 0, t.dy ?? 0];
}

export function tagRect(t: TagSpec, p: Projection, scale = 1): Rect {
  const [ax, ay] = project(t.anchor, p);
  const [dx, dy] = tagOffset(t, scale);
  const w = tagWidth(t.name, t.ip) * scale;
  const h = 22 * scale;
  return { x: ax + dx - w / 2, y: ay + dy - h / 2, width: w, height: h };
}

// Cihaz, kablo ve etiketlerin şekilleri: sahnenin hareket etmeyen kısmı.
function fixedShapes(spec: SceneSpec, tagScale = 1): Shape[] {
  const p = spec.projection;
  const shapes: Shape[] = [];
  for (const d of spec.devices) shapes.push({ id: d.id, parts: [outline(deviceOutline(d.kind, d.x, d.y), p)] });
  for (const c of spec.cables) {
    const pts = smoothPath(c.route).map((pt) => project(pt, p));
    const end = c.route[c.route.length - 1] as Vec3;
    const plug = outline(
      [0, 0.4].flatMap((dx) => [0, -0.42].flatMap((dy) => [-0.16, 0.16].map((dz): Vec3 => [end[0] - 0.2 + dx, end[1] + dy, end[2] + dz]))),
      p,
    );
    shapes.push({ id: c.id, parts: [...strokeParts(pts, 6.5), plug], allow: [c.from, c.to] });
  }
  for (const t of spec.tags) shapes.push({ id: t.id, parts: [rectPolygon(tagRect(t, p, tagScale), 2)], ...(t.on ? { allow: [t.on] } : {}) });
  return shapes;
}

// Paket küpünün şekli ve etiketin yerleştiği tepe noktası.
function packetGeometry(spec: SceneSpec, pk: PacketSpec): { shape: Shape; top: Vec2 } {
  const p = spec.projection;
  const cable = spec.cables.find((c) => c.id === pk.cable);
  const at = pointAt(cableOf(spec, pk.cable), pk.t);
  const e = (PACKET_SIZE * (pk.scale ?? 1)) / 2;
  const cube = outline(
    [-e, e].flatMap((dx) => [-e, e].flatMap((dy) => [0.12, 0.12 + 2 * e].map((dz): Vec3 => [at[0] + dx, at[1] + dy, at[2] + dz]))),
    p,
  );
  // Paket kablonun ucunda cihazın yanında durabilir; etiketi ise hiçbir cihaza binemez.
  const shape: Shape = { id: pk.id, parts: [cube], allow: [pk.cable, ...(cable ? [cable.from, cable.to] : [])] };
  return { shape, top: project([at[0], at[1], at[2] + 0.12 + 2 * e], p) };
}

const PILL_HEIGHT = 18;

function pillShape(pk: PacketSpec, top: Vec2, offset: readonly [number, number]): Shape {
  const w = pillWidth(pk.label ?? '');
  const rect = { x: top[0] + offset[0] - w / 2, y: top[1] + offset[1] - PILL_HEIGHT / 2, width: w, height: PILL_HEIGHT };
  return { id: `${pk.id}-etiket`, parts: [rectPolygon(rect)], allow: [pk.id, pk.cable] };
}

// Paket etiketleri için aday yerler: üst, sağ, sol, alt ve çaprazlar.
function labelCandidates(w: number): (readonly [number, number])[] {
  const side = w / 2 + 12;
  return [LABEL_ABOVE, [side, -4], [-side, -4], [0, 24], [side - 4, -22], [-(side - 4), -22], [side, 14], [-side, 14]];
}

// Her etiketli pakete, hiçbir şeye binmeyen ilk aday yeri seçer. Boş yer yoksa üstte kalır ve çakışma testi bunu yakalar.
export function placeLabels(spec: SceneSpec, tagScale = 1): Map<string, readonly [number, number]> {
  const packets = spec.packets.filter(visible).map((pk) => ({ pk, ...packetGeometry(spec, pk) }));
  const obstacles: Shape[] = [...fixedShapes(spec, tagScale), ...packets.map((x) => x.shape)];
  const placed = new Map<string, readonly [number, number]>();
  for (const { pk, top } of packets) {
    const label = labelOf(pk);
    if (!label) continue;
    const fits = (offset: readonly [number, number]) => {
      const pill = pillShape(pk, top, offset);
      const inside = pill.parts.every((part) => part.every(([x, y]) => x >= 0 && y >= 0 && x <= spec.width && y <= spec.height));
      return inside && obstacles.every((o) => pill.allow?.includes(o.id) || !shapesIntersect(pill, o));
    };
    const offset = labelCandidates(pillWidth(label)).find(fits) ?? LABEL_ABOVE;
    placed.set(pk.id, offset);
    obstacles.push(pillShape(pk, top, offset));
  }
  return placed;
}

// Sahnenin çakışma hesabındaki şekilleri.
export function sceneShapes(spec: SceneSpec, tagScale = 1): Shape[] {
  const labels = placeLabels(spec, tagScale);
  const shapes = fixedShapes(spec, tagScale);
  for (const pk of spec.packets.filter(visible)) {
    const { shape, top } = packetGeometry(spec, pk);
    shapes.push(shape);
    if (labelOf(pk)) shapes.push(pillShape(pk, top, labels.get(pk.id) ?? LABEL_ABOVE));
  }
  return shapes;
}

// Sahne sınırının dışına taşan şekiller.
export function outOfBounds(spec: SceneSpec, shapes: readonly Shape[]): string[] {
  return shapes
    .filter((s) => s.parts.some((part) => part.some(([x, y]) => x < 0 || y < 0 || x > spec.width || y > spec.height)))
    .map((s) => s.id);
}

export interface FocusOptions {
  // Odak bölgesinin çevresine bırakılan boşluk, sahne biriminde.
  readonly padding?: number;
  // Bölge bundan dar olmaz; çok yakın çekim bağlamı kaybettirir.
  readonly minWidth?: number;
  // Genişlik bölü yükseklik; görüntü alanının oranı.
  readonly aspect: number;
  // Etiketlerin büyütmesi; bölge büyütülmüş etiketleri kapsar.
  readonly tagScale?: number;
}

// Verilen cihaz ve kabloları, bu kablolardaki paketleri ve cihazların etiketlerini kapsayan görüntü bölgesi.
// Bölge istenen orana genişletilir ve sahnenin dışına taşmayacak şekilde kaydırılır.
export function focusRect(spec: SceneSpec, ids: readonly string[], options: FocusOptions): Rect {
  const full: Rect = { x: 0, y: 0, width: spec.width, height: spec.height };
  const wanted = new Set(ids);
  const cables = new Set(spec.cables.filter((c) => wanted.has(c.id)).map((c) => c.id));
  const shapes = sceneShapes(spec, options.tagScale ?? 1).filter((s) => {
    if (wanted.has(s.id)) return true;
    const pk = spec.packets.find((p) => p.id === s.id || `${p.id}-etiket` === s.id);
    if (pk) return cables.has(pk.cable);
    const tag = spec.tags.find((t) => t.id === s.id);
    return !!tag?.for && wanted.has(tag.for);
  });
  const pts = shapes.flatMap((s) => s.parts.flat());
  if (pts.length === 0) return full;

  const pad = options.padding ?? 16;
  let x0 = Math.min(...pts.map((p) => p[0])) - pad;
  let x1 = Math.max(...pts.map((p) => p[0])) + pad;
  let y0 = Math.min(...pts.map((p) => p[1])) - pad;
  let y1 = Math.max(...pts.map((p) => p[1])) + pad;

  const grow = (lo: number, hi: number, size: number): [number, number] => {
    const extra = Math.max(0, size - (hi - lo)) / 2;
    return [lo - extra, hi + extra];
  };
  [x0, x1] = grow(x0, x1, options.minWidth ?? 0);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w / h < options.aspect) [x0, x1] = grow(x0, x1, h * options.aspect);
  else [y0, y1] = grow(y0, y1, w / options.aspect);

  // Sahneden büyükse sahnenin kendisi; değilse içeri kaydırılır.
  const fit = (lo: number, hi: number, max: number): [number, number] => {
    const size = hi - lo;
    if (size >= max) return [(max - size) / 2, (max + size) / 2];
    if (lo < 0) return [0, size];
    if (hi > max) return [max - size, max];
    return [lo, hi];
  };
  [x0, x1] = fit(x0, x1, spec.width);
  [y0, y1] = fit(y0, y1, spec.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
