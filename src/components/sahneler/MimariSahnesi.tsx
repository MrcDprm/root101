import { INK, Pick, type Selection } from '@root101/cizim';
import {
  boxOf,
  centerOf,
  COMPONENTS,
  frameAt,
  outcome,
  PATH,
  textWidth,
  visible,
  type Arch,
  type Box,
  type Component,
  type MimariLayout,
  type Result,
  type Show,
  type Stage,
} from '@/lib/mimari.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
// Kullanıcı alanı mavi, çekirdek alanı koyu mor; çekirdek ve kullanıcı kipi konusundakiyle aynı. İstek turuncudur.
const USER = '#3a6ea5';
const KERNEL = '#5b3a8c';
const USER_FILL = '#e6eef7';
const KERNEL_FILL = '#ece6f4';
const TOKEN = '#c2571a';
const BAD_FILL = '#f6e1de';
const GOOD_FILL = '#e3f0e7';

type Labels = {
  readonly user: string;
  readonly kernel: string;
  readonly names: Readonly<Record<Exclude<Component, 'cekirdek'>, string>>;
  readonly core: Readonly<Record<Arch, string>>;
  readonly coreRole: Readonly<Record<Arch, string>>;
  readonly crashed: string;
  readonly restarted: string;
  readonly panic: string;
  readonly crossings: string;
  readonly messages: string;
  readonly results: Readonly<Record<Result, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: iki alan, çekirdeğin özü ve disk sürücüsü.
export const MIMARI_PARTS = ['kullanici', 'cekirdek', 'oz', 'surucu'] as const;

// Üstte kullanıcı alanı, altta çekirdek alanı. Parçalar mimariye göre bir alandan ötekine taşınır. İstek turuncu bir
// nokta olarak duraktan durağa gider; arkasında yolu kesik çizgiyle görünür. Altta kip geçişi ve mesaj sayısı birikir.
export default function MimariSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: MimariLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const arch = p.arch;
  const o = outcome(p);
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const path = PATH[arch][p.event];
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;

  const band = (id: 'kullanici' | 'cekirdek', b: Box, label: string, color: string, bg: string) => (
    <>
      <Pick id={id} selection={selection}>
        <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill={bg} stroke={color} strokeWidth={1.4} />
      </Pick>
      <text x={b[0] + v.pad} y={b[2] + v.labelH - (narrow ? 5 : 7)} fontFamily={UI} fontSize={fs - 2} fontWeight={800} fill={color} pointerEvents="none">
        {label}
      </text>
      {ring(id, b)}
    </>
  );

  // İsteğin yolu: duraklar arası kesik çizgi, kutuların altında kalır.
  const route =
    st.show === 'istek' ? (
      <g pointerEvents="none" stroke={TOKEN} strokeWidth={1.4} strokeDasharray="4 4" opacity={0.55}>
        {path.slice(1).map((c, i) => {
          const [x1, y1] = centerOf(boxOf(v, arch, path[i]!));
          const [x2, y2] = centerOf(boxOf(v, arch, c));
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>
    ) : null;

  // Bir parçanın kutusu. İsteğin o an bulunduğu durak turuncu çerçevelidir; disk sürücüsü çöküşü ve yeniden başlamayı
  // gösterir; panikte çekirdeğin özü kırmızıdır.
  const here = see.token ? see.token.from : see.done ? path.at(-1) : null;
  const component = (c: Component) => {
    const b = boxOf(v, arch, c);
    const [cx, cy] = centerOf(b);
    const isCore = c === 'cekirdek';
    const isDisk = c === 'disk';
    const diskDown = isDisk && see.crashed && !see.restarted;
    const diskBack = isDisk && see.restarted;
    const panic = isCore && see.panic;
    const bad = diskDown || panic || (isDisk && see.panic);
    const name = isCore ? labels.core[arch] : labels.names[c];
    const sub = panic ? labels.panic : isCore ? labels.coreRole[arch] : diskDown || (isDisk && see.panic) ? labels.crashed : diskBack ? labels.restarted : null;
    const kernelSide = b[2] >= v.kernel[2];
    const rect = (
      <rect
        x={b[0]}
        y={b[2]}
        width={b[1] - b[0]}
        height={b[3] - b[2]}
        rx={8}
        fill={bad ? BAD_FILL : diskBack ? GOOD_FILL : '#fff'}
        stroke={bad ? BAD : here === c && st.show === 'istek' ? TOKEN : kernelSide ? KERNEL : USER}
        strokeWidth={bad || (here === c && st.show === 'istek') ? 2 : 1}
        strokeDasharray={diskDown ? '5 3' : undefined}
      />
    );
    const id = isCore ? 'oz' : isDisk ? 'surucu' : null;
    return (
      <g key={c}>
        {id ? (
          <Pick id={id} selection={selection}>
            {rect}
          </Pick>
        ) : (
          <g pointerEvents="none">{rect}</g>
        )}
        <g pointerEvents="none" fontFamily={UI} textAnchor="middle">
          <text x={cx} y={sub ? cy - 1 : cy + fs * 0.35} fontSize={fs - 1} fontWeight={800} fill={INK}>
            {name}
          </text>
          {sub && (
            <text x={cx} y={cy + fs} fontSize={fs - 2} fontWeight={700} fill={bad ? BAD : diskBack ? GOOD : MUTED}>
              {sub}
            </text>
          )}
        </g>
        {id && ring(id, b)}
      </g>
    );
  };

  // İstek: iki durak arasında hareket eden nokta.
  const token = see.token
    ? (() => {
        const [x1, y1] = centerOf(boxOf(v, arch, see.token.from));
        const [x2, y2] = centerOf(boxOf(v, arch, see.token.to));
        const t = see.token.frac;
        return <circle cx={x1 + (x2 - x1) * t} cy={y1 + (y2 - y1) * t} r={narrow ? 5 : 7} fill={TOKEN} stroke="#fff" strokeWidth={2} pointerEvents="none" />;
      })()
    : null;

  // Sayaçlar ve sonuç.
  const x0 = narrow ? 8 : 14;
  const cross = fill(labels.crossings, { k: see.crossings });
  const crossW = textWidth(fill(labels.crossings, { k: 10 }), fs - 1);
  const ended = see.done || see.panic;
  const stats =
    st.show === 'istek' ? (
      <g pointerEvents="none" fontFamily={UI} fontSize={fs - 1} fontWeight={800}>
        <text x={x0} y={v.statsY} fill={INK}>
          {cross}
        </text>
        <text x={x0 + crossW + 12} y={v.statsY} fill={INK}>
          {fill(labels.messages, { m: see.messages })}
        </text>
        {ended && (
          <text x={v.width - x0} y={v.statsY} textAnchor="end" fill={o.result === 'panik' ? BAD : GOOD}>
            {labels.results[o.result]}
          </text>
        )}
      </g>
    ) : null;

  const foot = (
    <text x={x0} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[st.show]}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {band('kullanici', v.user, labels.user, USER, USER_FILL)}
        {band('cekirdek', v.kernel, labels.kernel, see.panic ? BAD : KERNEL, see.panic ? BAD_FILL : KERNEL_FILL)}
        {route}
        {COMPONENTS.map(component)}
        {token}
        {stats}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
