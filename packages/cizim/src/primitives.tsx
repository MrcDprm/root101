import { useProjection } from './context.tsx';
import { boxFaces, projectRounded, toPoints, type Box, type Vec3 } from './iso.ts';
import { CABLE, INK, SHADOW, TONES, type CableColor, type Tones } from './palette.ts';
import { polyline, smoothPath } from './path.ts';

interface PolyProps {
  readonly pts: readonly Vec3[];
  readonly fill: string;
  readonly stroke?: string | undefined;
  readonly strokeWidth?: number | undefined;
  readonly className?: string | undefined;
}

export function Poly({ pts, fill, stroke = INK, strokeWidth = 1.5, className }: PolyProps) {
  const p = useProjection();
  return (
    <polygon
      className={className}
      points={toPoints(pts, p)}
      fill={fill}
      stroke={stroke === 'none' ? 'none' : stroke}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  );
}

export function IsoBox({ box, tones, strokeWidth }: { box: Box; tones: Tones; strokeWidth?: number }) {
  const f = boxFaces(box);
  return (
    <g>
      <Poly pts={f.top} fill={tones[0]} strokeWidth={strokeWidth} />
      <Poly pts={f.front} fill={tones[1]} strokeWidth={strokeWidth} />
      <Poly pts={f.side} fill={tones[2]} strokeWidth={strokeWidth} />
    </g>
  );
}

// Cihazın masaya düşen yumuşak gölgesi: taban izinin sağ alta kaydırılmış hali.
export function Shadow({ x, y, w, d }: { x: number; y: number; w: number; d: number }) {
  return (
    <Poly
      pts={[
        [x + 0.3, y + 0.3, 0],
        [x + w + 0.35, y + 0.3, 0],
        [x + w + 0.35, y + d + 0.35, 0],
        [x + 0.3, y + d + 0.35, 0],
      ]}
      fill={SHADOW}
      stroke="none"
    />
  );
}

// İki katmanlı çizgi: altta koyu dış çizgi, üstte renk. Kablo ve anten bununla çizilir.
export function OutlinedLine({ pts, color, width, hitWidth }: { pts: readonly Vec3[]; color: string; width: number; hitWidth?: number }) {
  const p = useProjection();
  const d = 'M' + pts.map((pt) => projectRounded(pt, p).map((n) => n.toFixed(1)).join(' ')).join(' L');
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* İnce çizgiye tıklamak ve dokunmak zor; görünmeyen geniş bir alan tıklamayı yakalar. */}
      {hitWidth && <path data-hit d={d} stroke="transparent" strokeWidth={hitWidth} pointerEvents="stroke" />}
      <path d={d} stroke={INK} strokeWidth={width + 2.9} />
      <path d={d} stroke={color} strokeWidth={width} />
    </g>
  );
}

export interface CableProps {
  // Cihazdan switch portuna giden ana noktalar; yumuşatma bunlardan yapılır.
  readonly route: readonly Vec3[];
  readonly color: CableColor;
}

// Kablonun ucundaki şeffaf RJ45 fiş, kablonun son noktasına oturur.
function Plug({ at }: { at: Vec3 }) {
  const [x, y, z] = at;
  return <IsoBox box={{ x: x - 0.2, y: y - 0.42, z: z - 0.16, w: 0.4, d: 0.42, h: 0.32 }} tones={TONES.plug} />;
}

export function Cable({ route, color }: CableProps) {
  const pts = smoothPath(route);
  const end = route[route.length - 1];
  return (
    <g data-cable={color}>
      <OutlinedLine pts={pts} color={CABLE[color]} width={3.6} hitWidth={18} />
      {end && <Plug at={end} />}
    </g>
  );
}

export const cableLine = (route: readonly Vec3[]) => polyline(smoothPath(route));

// Paket etiketinin genişliği; çakışma hesabı da aynısını kullanır.
export const pillWidth = (label: string) => Math.round(16 + label.length * 6.4);
export const PACKET_SIZE = 0.5;
// Etiketin varsayılan yeri: paketin hemen üstü. Değer, etiket merkezinin küpün tepesine göre kaydırması.
export const LABEL_ABOVE: readonly [number, number] = [0, -17];

// Kablo üstünde yürüyen paket: küçük bir küp, istenirse üstünde etiket.
export function Packet({
  at,
  color,
  label,
  scale = 1,
  opacity = 1,
  labelOffset = LABEL_ABOVE,
}: {
  at: Vec3;
  color: string;
  label?: string;
  scale?: number;
  opacity?: number;
  labelOffset?: readonly [number, number];
}) {
  const p = useProjection();
  const e = PACKET_SIZE * scale;
  const box: Box = { x: at[0] - e / 2, y: at[1] - e / 2, z: at[2] + 0.12, w: e, d: e, h: e };
  const [gx, gy] = projectRounded([at[0], at[1], 0], p);
  const [tx, ty] = projectRounded([at[0], at[1], box.z + e], p);
  return (
    <g data-packet opacity={opacity < 1 ? opacity.toFixed(2) : undefined}>
      <ellipse cx={gx} cy={gy} rx={8} ry={4} fill="rgba(38, 48, 58, 0.18)" />
      <circle data-hit cx={tx} cy={ty + 8} r={14} fill="transparent" />
      <IsoBox box={box} tones={[lighten(color, 1.12), color, lighten(color, 0.8)]} strokeWidth={1.4} />
      {label && (
        <g transform={`translate(${(tx + labelOffset[0]).toFixed(1)} ${(ty + labelOffset[1]).toFixed(1)})`}>
          <rect x={-pillWidth(label) / 2} y={-9} width={pillWidth(label)} height={18} rx={9} fill={lighten(color, 1.25)} stroke={INK} strokeWidth={1.3} />
          <text x={0} y={4} textAnchor="middle" fontSize={11} fontWeight={500} fill={INK} style={{ fontFamily: 'var(--font-ui)' }}>
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

// Onaltılık rengi çarpanla açar ya da koyulaştırır.
export function lighten(hex: string, k: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.min(255, Math.max(0, Math.round(v * k)));
  return `rgb(${ch(n >> 16)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

// Cihaz etiketi: ad ve isteğe bağlı IP. scale, dar ekranda sahne küçüldüğünde etiketin okunur kalması için büyütmedir;
// etiket kendi merkezi etrafında büyür.
export function Tag({
  anchor,
  dx = 0,
  dy = 0,
  name,
  ip,
  scale = 1,
}: {
  anchor: Vec3;
  dx?: number;
  dy?: number;
  name: string;
  ip?: string;
  scale?: number;
}) {
  const p = useProjection();
  const [ax, ay] = projectRounded(anchor, p);
  const width = tagWidth(name, ip);
  const grow = scale === 1 ? '' : ` scale(${scale.toFixed(3)})`;
  return (
    <g data-tag={name} transform={`translate(${(ax + dx).toFixed(1)} ${(ay + dy).toFixed(1)})${grow}`}>
      <rect x={-width / 2} y={-11} width={width} height={22} rx={5} fill="#ffffff" stroke={INK} strokeWidth={1.3} />
      <text x={0} y={4.5} textAnchor="middle" fontSize={12} fill={INK} style={{ fontFamily: 'var(--font-ui)' }}>
        <tspan fontWeight={500}>{name}</tspan>
        {ip && (
          <tspan dx={6} fontSize={11} style={{ fontFamily: 'var(--font-mono)' }}>
            {ip}
          </tspan>
        )}
      </text>
    </g>
  );
}

// Şimdilik karakter sayısından tahmin; çakışma testi gelince gerçek yazı tipiyle ölçülecek.
export const tagWidth = (name: string, ip?: string) => 20 + name.length * 7.2 + (ip ? 6 + ip.length * 6.7 : 0);
