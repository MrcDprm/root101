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
}

export interface CableSpec {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly route: readonly Vec3[];
  readonly color: CableColor;
}

export interface TagSpec {
  readonly id: string;
  readonly anchor: Vec3;
  readonly dx?: number;
  readonly dy?: number;
  readonly name: string;
  readonly ip?: string;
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
  readonly desk: { readonly w: number; readonly d: number };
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
      return <Switch8 x={d.x} y={d.y} leds={d.leds ?? []} />;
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
export function Scene({ spec, title }: { spec: SceneSpec; title: string }) {
  const labels = placeLabels(spec);
  const back = spec.devices.filter((d) => !drawnAfterCables(d.kind)).sort((a, b) => depth(a) - depth(b));
  const front = spec.devices.filter((d) => drawnAfterCables(d.kind)).sort((a, b) => depth(a) - depth(b));
  return (
    <svg viewBox={`0 0 ${spec.width} ${spec.height}`} role="img" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <IsoProvider projection={spec.projection}>
        <Desk w={spec.desk.w} d={spec.desk.d} />
        {back.map((d) => (
          <DeviceView key={d.id} d={d} />
        ))}
        {spec.cables.map((c) => (
          <Cable key={c.id} route={c.route} color={c.color} />
        ))}
        {front.map((d) => (
          <DeviceView key={d.id} d={d} />
        ))}
        {spec.packets.filter(visible).map((pk) => (
          <Packet
            key={pk.id}
            at={pointAt(cableOf(spec, pk.cable), pk.t)}
            color={pk.color}
            scale={pk.scale ?? 1}
            opacity={pk.opacity ?? 1}
            labelOffset={labels.get(pk.id) ?? LABEL_ABOVE}
            {...(labelOf(pk) ? { label: labelOf(pk) as string } : {})}
          />
        ))}
        {spec.tags.map((t) => (
          <Tag key={t.id} anchor={t.anchor} dx={t.dx ?? 0} dy={t.dy ?? 0} name={t.name} {...(t.ip ? { ip: t.ip } : {})} />
        ))}
      </IsoProvider>
    </svg>
  );
}

export function tagRect(t: TagSpec, p: Projection): Rect {
  const [ax, ay] = project(t.anchor, p);
  const w = tagWidth(t.name, t.ip);
  return { x: ax + (t.dx ?? 0) - w / 2, y: ay + (t.dy ?? 0) - 11, width: w, height: 22 };
}

// Cihaz, kablo ve etiketlerin şekilleri: sahnenin hareket etmeyen kısmı.
function fixedShapes(spec: SceneSpec): Shape[] {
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
  for (const t of spec.tags) shapes.push({ id: t.id, parts: [rectPolygon(tagRect(t, p), 2)] });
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
export function placeLabels(spec: SceneSpec): Map<string, readonly [number, number]> {
  const packets = spec.packets.filter(visible).map((pk) => ({ pk, ...packetGeometry(spec, pk) }));
  const obstacles: Shape[] = [...fixedShapes(spec), ...packets.map((x) => x.shape)];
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
export function sceneShapes(spec: SceneSpec): Shape[] {
  const labels = placeLabels(spec);
  const shapes = fixedShapes(spec);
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
