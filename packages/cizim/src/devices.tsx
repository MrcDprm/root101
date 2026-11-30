import { useProjection } from './context.tsx';
import { faceRect, projectRounded, type Box, type Vec3 } from './iso.ts';
import { INK, SIGNAL, TONES } from './palette.ts';
import { IsoBox, OutlinedLine, Poly, Shadow } from './primitives.tsx';

export type LedState = 'off' | 'on' | 'blink';

const ledColor = (s: LedState) => (s === 'blink' ? SIGNAL.ledBlink : s === 'on' ? SIGNAL.ledOn : SIGNAL.ledOff);

// Masa: kalınlığı olan bir tabla ve tek yönde uzanan tahta birleşim çizgileri.
export function Desk({ w, d }: { w: number; d: number }) {
  const p = useProjection();
  const seams = [];
  for (let x = 4; x < w; x += 4) {
    const [x1, y1] = projectRounded([x, 0, 0], p);
    const [x2, y2] = projectRounded([x, d, 0], p);
    seams.push(<line key={x} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#d9dfe4" strokeWidth={1} />);
  }
  return (
    <g data-desk>
      <IsoBox box={{ x: 0, y: 0, z: -0.55, w, d, h: 0.55 }} tones={TONES.desk} />
      {seams}
    </g>
  );
}

// Üst yüze basılmış yazı: metin x ekseni boyunca uzanır, y ekseni boyunca eğilir.
function TopLabel({ x, y, z, text }: { x: number; y: number; z: number; text: string }) {
  const p = useProjection();
  const [ox, oy] = projectRounded([x, y, z], p);
  const k = p.scale / 24;
  const c = Math.cos(Math.PI / 6) * k;
  const s = 0.5 * k;
  return (
    <text
      transform={`matrix(${c.toFixed(3)} ${s.toFixed(3)} ${(-c).toFixed(3)} ${s.toFixed(3)} ${ox.toFixed(1)} ${oy.toFixed(1)})`}
      y={-3}
      fontSize={11.5}
      fontWeight={600}
      letterSpacing={0.5}
      fill="#2b343d"
      style={{ fontFamily: 'var(--font-ui)' }}
    >
      {text}
    </text>
  );
}

// 8 portlu switch. Port i, ön yüzde soldan sağa sıralanır. Aynı kasa hub olarak da çizilir.
export const SWITCH_SIZE = { w: 6, d: 2.2, h: 0.8 } as const;
const portU = (i: number) => 0.6 + i * 0.7;

export function switchPort(x: number, y: number, i: number): Vec3 {
  return [x + portU(i), y + SWITCH_SIZE.d + 0.42, 0.3];
}

export function Switch8({ x, y, leds = [], hub = false }: { x: number; y: number; leds?: readonly LedState[]; hub?: boolean }) {
  const box: Box = { x, y, z: 0, ...SWITCH_SIZE };
  const vent = hub ? '#8c8164' : '#3c454e';
  const vents = [];
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 9; k++)
      vents.push(<Poly key={`${r}-${k}`} pts={faceRect(box, 'top', 3.2 + k * 0.3, 3.35 + k * 0.3, 0.35 + r * 0.42, 0.6 + r * 0.42)} fill={vent} stroke="none" />);
  return (
    <g data-device="switch" data-model={hub ? 'hub' : 'switch'}>
      <Shadow x={x} y={y} w={box.w} d={box.d} />
      <IsoBox box={box} tones={hub ? TONES.hub : TONES.switch} />
      {vents}
      <Poly pts={faceRect(box, 'top', 0.35, 2.95, 0.5, 1.4)} fill="#e9edf0" strokeWidth={1.1} />
      <TopLabel x={x + 0.6} y={y + 1.18} z={box.h} text={hub ? 'HUB' : 'SWITCH'} />
      {Array.from({ length: 8 }, (_, i) => {
        const u = portU(i);
        return (
          <g key={i} data-port={i + 1}>
            <Poly pts={faceRect(box, 'front', u - 0.24, u + 0.24, 0.12, 0.5)} fill="#161b20" strokeWidth={1} />
            <Poly pts={faceRect(box, 'front', u - 0.15, u + 0.15, 0.44, 0.47)} fill="#d8ad3c" stroke="none" />
            <Poly
              pts={faceRect(box, 'front', u - 0.22, u - 0.04, 0.58, 0.69)}
              fill={ledColor(leds[i] ?? 'off')}
              strokeWidth={0.9}
              className={leds[i] === 'blink' ? 'led-blink' : undefined}
            />
            <Poly pts={faceRect(box, 'front', u + 0.04, u + 0.22, 0.58, 0.69)} fill="#4a4026" strokeWidth={0.9} />
          </g>
        );
      })}
    </g>
  );
}

// Dizüstü bilgisayar. Ekran, kapağın taban arka kenarından geriye eğik yükselir.
export const LAPTOP_SIZE = { w: 3, d: 2.2, h: 0.16 } as const;
export type ScreenMode = 'idle' | 'busy' | 'done';

export function laptopPort(x: number, y: number, side: 'left' | 'right'): Vec3 {
  return [side === 'right' ? x + LAPTOP_SIZE.w + 0.02 : x - 0.02, y + 1.2, 0.08];
}

export function Laptop({ x, y, screen = 'idle' }: { x: number; y: number; screen?: ScreenMode }) {
  const p = useProjection();
  const box: Box = { x, y, z: 0, ...LAPTOP_SIZE };
  const lid = (u: number, v: number): Vec3 => [x + u, y + 0.05 - 0.42 * v, LAPTOP_SIZE.h + 1.9 * v];
  const keyRows = [1, 2, 3].map((r) => {
    const [x1, y1] = projectRounded([x + 0.2, y + 0.5 + r * 0.225, box.h], p);
    const [x2, y2] = projectRounded([x + 2.8, y + 0.5 + r * 0.225, box.h], p);
    return <line key={`r${r}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#555e68" strokeWidth={0.8} />;
  });
  const keyCols = Array.from({ length: 11 }, (_, i) => {
    const kx = x + 0.2 + (i + 1) * (2.6 / 12);
    const [x1, y1] = projectRounded([kx, y + 0.5, box.h], p);
    const [x2, y2] = projectRounded([kx, y + 1.4, box.h], p);
    return <line key={`c${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#555e68" strokeWidth={0.8} />;
  });
  const highlight = screen === 'busy' ? SIGNAL.request : screen === 'done' ? SIGNAL.reply : '#3c5466';
  const bars: [number, number][] = [
    [0.78, 1.6],
    [0.6, 2.3],
    [0.42, 1.2],
    [0.24, 1.9],
  ];
  return (
    <g data-device="laptop">
      <Shadow x={x} y={y} w={box.w} d={box.d} />
      <IsoBox box={box} tones={TONES.laptop} />
      <Poly pts={faceRect(box, 'top', 0.2, 2.8, 0.5, 1.4)} fill="#2d343b" strokeWidth={1.1} />
      {keyRows}
      {keyCols}
      <Poly pts={faceRect(box, 'top', 1.05, 1.95, 1.6, 2.02)} fill="#d6dce2" strokeWidth={1} />
      <Poly pts={[lid(0, 0), lid(3, 0), lid(3, 1), lid(0, 1)]} fill="#232a31" />
      <Poly pts={[lid(0.13, 0.07), lid(2.87, 0.07), lid(2.87, 0.93), lid(0.13, 0.93)]} fill="#0f1a24" strokeWidth={0.8} />
      {bars.map(([v, len], i) => (
        <Poly
          key={i}
          pts={[lid(0.25, v), lid(0.25 + len, v), lid(0.25 + len, v - 0.08), lid(0.25, v - 0.08)]}
          fill={i === 1 ? highlight : '#3c5466'}
          stroke="none"
        />
      ))}
    </g>
  );
}

// Router: beyaz gövde, önde LED sırası, arkada iki anten.
export const ROUTER_SIZE = { w: 3, d: 2, h: 0.55 } as const;

export function routerPort(x: number, y: number): Vec3 {
  return [x + 1.5, y + ROUTER_SIZE.d + 0.05, 0.15];
}

export function Router({ x, y }: { x: number; y: number }) {
  const box: Box = { x, y, z: 0, ...ROUTER_SIZE };
  const antennas: [Vec3, Vec3][] = [
    [
      [x + 0.45, y + 0.3, box.h],
      [x + 0.25, y + 0.2, 2.45],
    ],
    [
      [x + 2.55, y + 0.3, box.h],
      [x + 2.75, y + 0.2, 2.45],
    ],
  ];
  return (
    <g data-device="router">
      <Shadow x={x} y={y} w={box.w} d={box.d} />
      <IsoBox box={box} tones={TONES.router} />
      {[0, 1, 2, 3].map((i) => (
        <Poly key={i} pts={faceRect(box, 'front', 0.5 + i * 0.45, 0.75 + i * 0.45, 0.22, 0.34)} fill={SIGNAL.ledOn} strokeWidth={1} />
      ))}
      {antennas.map((a, i) => (
        <OutlinedLine key={i} pts={a} color="#47515b" width={3} />
      ))}
    </g>
  );
}

// Kule sunucu: dar ön panelde delikli havalandırma, iki sürücü yuvası ve güç ışığı.
export const SERVER_SIZE = { w: 1.6, d: 2.6, h: 3.6 } as const;

export function serverPort(x: number, y: number): Vec3 {
  return [x + 0.8, y + SERVER_SIZE.d + 0.02, 0.4];
}

export function Server({ x, y, power = true }: { x: number; y: number; power?: boolean }) {
  const p = useProjection();
  const box: Box = { x, y, z: 0, ...SERVER_SIZE };
  const holes = [];
  for (let r = 0; r < 6; r++)
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = projectRounded([x + 0.3 + k * 0.33, y + box.d, 0.35 + r * 0.27], p);
      holes.push(<circle key={`${r}-${k}`} cx={cx} cy={cy} r={1.6} fill="#2b3239" />);
    }
  const [px, py] = projectRounded([x + 1.3, y + box.d, 3.35], p);
  return (
    <g data-device="server">
      <Shadow x={x} y={y} w={box.w} d={box.d} />
      <IsoBox box={box} tones={TONES.server} />
      <Poly pts={faceRect(box, 'front', 0.15, 1.45, 2.6, 3.05)} fill="#3a434c" strokeWidth={1.1} />
      <Poly pts={faceRect(box, 'front', 0.15, 1.45, 2.05, 2.5)} fill="#3a434c" strokeWidth={1.1} />
      {holes}
      <Poly pts={faceRect(box, 'side', 0.3, 2.3, 0.4, 3.2)} fill="none" stroke="#2e363e" strokeWidth={0.8} />
      <circle cx={px} cy={py} r={3.2} fill={power ? SIGNAL.power : '#2b3239'} stroke={INK} strokeWidth={1} />
    </g>
  );
}

// Masadaki küçük eşyalar.
export function Notebook({ x, y }: { x: number; y: number }) {
  const p = useProjection();
  const box: Box = { x, y, z: 0, w: 2, d: 1.6, h: 0.08 };
  const lines = [0, 1, 2, 3, 4].map((i) => {
    const [x1, y1] = projectRounded([x + 0.25, y + 0.25 + i * 0.26, box.h], p);
    const [x2, y2] = projectRounded([x + 1.75, y + 0.25 + i * 0.26, box.h], p);
    return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#b8c7d6" strokeWidth={1} />;
  });
  return (
    <g data-prop="notebook">
      <IsoBox box={box} tones={TONES.notebook} />
      {lines}
      <OutlinedLine
        pts={[
          [x + 0.3, y + 1.7, 0.12],
          [x + 1.8, y + 1.45, 0.12],
        ]}
        color="#c0453f"
        width={2.4}
      />
    </g>
  );
}

export function Mug({ x, y }: { x: number; y: number }) {
  const p = useProjection();
  const [cx, cy] = projectRounded([x, y, 0], p);
  const rx = 13;
  const ry = 7.5;
  const h = 22;
  const handle = `M${cx + rx - 1} ${cy - h + 6} q12 1 9 9 q-2 6 -9 5`;
  return (
    <g data-prop="mug">
      <ellipse cx={cx + 3} cy={cy + 2} rx={rx + 3} ry={ry + 2} fill="rgba(38, 48, 58, 0.13)" />
      <path d={handle} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
      <path d={handle} fill="none" stroke="#f4f6f8" strokeWidth={2.2} strokeLinecap="round" />
      <path
        d={`M${cx - rx} ${cy - h} L${cx - rx} ${cy} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy} L${cx + rx} ${cy - h}`}
        fill="#e9edf1"
        stroke={INK}
        strokeWidth={1.5}
      />
      <ellipse cx={cx} cy={cy - h} rx={rx} ry={ry} fill="#f7f9fa" stroke={INK} strokeWidth={1.5} />
      <ellipse cx={cx} cy={cy - h + 1} rx={rx - 3} ry={ry - 2} fill="#5b3a24" />
    </g>
  );
}

// Çakışma hesabı için cihazların ekranda kapladığı alanı belirleyen 3B noktalar.
const corners = (b: Box): Vec3[] => {
  const out: Vec3[] = [];
  for (const dx of [0, b.w]) for (const dy of [0, b.d]) for (const dz of [0, b.h]) out.push([b.x + dx, b.y + dy, b.z + dz]);
  return out;
};

export function deviceOutline(kind: DeviceKind, x: number, y: number): Vec3[] {
  switch (kind) {
    case 'switch':
      return corners({ x, y, z: 0, ...SWITCH_SIZE });
    case 'router':
      return [...corners({ x, y, z: 0, ...ROUTER_SIZE }), [x + 0.25, y + 0.2, 2.45], [x + 2.75, y + 0.2, 2.45]];
    case 'server':
      return corners({ x, y, z: 0, ...SERVER_SIZE });
    case 'laptop': {
      const lid = (u: number, v: number): Vec3 => [x + u, y + 0.05 - 0.42 * v, LAPTOP_SIZE.h + 1.9 * v];
      return [...corners({ x, y, z: 0, ...LAPTOP_SIZE }), lid(0, 1), lid(3, 1)];
    }
    case 'notebook':
      return corners({ x, y, z: 0, w: 2, d: 1.8, h: 0.12 });
    case 'mug':
      return corners({ x: x - 0.6, y: y - 0.6, z: 0, w: 1.5, d: 1.2, h: 0.95 });
  }
}

export type DeviceKind = 'switch' | 'router' | 'server' | 'laptop' | 'notebook' | 'mug';
