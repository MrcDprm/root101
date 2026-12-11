import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ASM,
  dotAt,
  frameAt,
  memoryBar,
  outcome,
  rowY,
  touchesMemory,
  visible,
  type Box,
  type Fault,
  type KipLayout,
  type Show,
  type Stage,
} from '@/lib/kip.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
// Kullanıcı kipi mavi, çekirdek kipi koyu mor.
export const USER = '#3a6ea5';
export const KERNEL = '#5b3a8c';
const USER_FILL = '#e6eef7';
const KERNEL_FILL = '#ece6f4';

type Labels = {
  readonly apps: string;
  readonly kernel: string;
  readonly ring0: string;
  readonly cpu: string;
  readonly mode: string;
  readonly modes: Readonly<Record<'kullanici' | 'cekirdek', string>>;
  readonly results: Readonly<Record<'calisti' | 'gecis' | 'dogrudan', string>>;
  readonly faults: Readonly<Record<Fault, string>>;
  readonly handled: Readonly<Record<'tuzak' | 'gecis', string>>;
  readonly back: string;
  readonly process: string;
  readonly states: Readonly<Record<'calisiyor' | 'sonlandi', string>>;
  readonly memory: string;
  readonly user: string;
  readonly kernelSpace: string;
  readonly pages: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: halkalar, işlemci ve bellek.
export const KIP_PARTS = ['halkalar', 'islemci', 'bellek'] as const;

// Solda ayrıcalık halkaları: dışta uygulamaların halka 3'ü, ortada çekirdeğin halka 0'ı; aradaki 1 ve 2 kullanılmaz.
// Nokta işlemcinin o anki halkasıdır. Sağ üstte işlemci kipi, komutu ve sonucu; sağ altta bellek, kullanıcı ve
// çekirdek alanı olarak ikiye ayrılır.
export default function KipSahnesi({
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
  layout: KipLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(p, st.show, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const inKernel = see.ring < 1.5;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;

  // Halkalar: dıştan içe 3, 2, 1, 0.
  const [r3, r2, r1, r0] = v.radii;
  const ringBox: Box = [v.cx - r3, v.cx + r3, v.cy - r3, v.cy + r3];
  const dot = dotAt(v, see.ring);
  const rings = (
    <>
      {pick('halkalar', <circle cx={v.cx} cy={v.cy} r={r3} fill={USER_FILL} stroke={USER} strokeWidth={1.4} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <circle cx={v.cx} cy={v.cy} r={r2} fill={PAPER} stroke="#b7b3aa" strokeDasharray="4 3" />
        <circle cx={v.cx} cy={v.cy} r={r1} fill={PAPER} stroke="#b7b3aa" strokeDasharray="4 3" />
        <circle cx={v.cx} cy={v.cy} r={r0} fill={KERNEL_FILL} stroke={KERNEL} strokeWidth={1.4} />
        <text x={v.cx} y={v.cy - (r3 + r2) / 2 + fs * 0.35} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={USER}>
          {labels.apps}
        </text>
        {[
          [r3, r2, '3'],
          [r2, r1, '2'],
          [r1, r0, '1'],
        ].map(([a, b, n]) => (
          <text key={n as string} x={v.cx + ((a as number) + (b as number)) / 2} y={v.cy + fs * 0.35} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={n === '3' ? USER : '#9a968e'}>
            {n}
          </text>
        ))}
        <text x={v.cx} y={v.cy - 2} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={KERNEL}>
          {labels.kernel}
        </text>
        <text x={v.cx} y={v.cy + fs} textAnchor="middle" fontSize={fs - 2} fontWeight={700} fill={KERNEL}>
          {labels.ring0}
        </text>
        <circle cx={dot.x} cy={dot.y} r={dot.r} fill={inKernel ? KERNEL : USER} stroke="#fff" strokeWidth={2} />
      </g>
      {ring('halkalar', ringBox)}
    </>
  );

  // İşlemci: başlık, kip, komut, sonuç, çekirdeğin yaptığı ve süreç.
  const C = v.cpu;
  const x = C[0] + v.pad;
  const xr = C[1] - v.pad;
  const resultText = o.result === 'tuzak' ? labels.faults[o.fault as Fault] : labels.results[o.result];
  const resultColor = o.result === 'tuzak' ? BAD : GOOD;
  // Çekirdeğin yaptığı; sistem çağrısında dönüşten sonra dönüş yazar.
  const handled = see.back ? labels.back : see.kernel ? labels.handled[o.result === 'tuzak' ? 'tuzak' : 'gecis'] : null;
  const cpu = (
    <>
      {pick('islemci', <rect x={C[0]} y={C[2]} width={C[1] - C[0]} height={C[3] - C[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={x} y={rowY(v, C, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.cpu}
        </text>
        <text x={x} y={rowY(v, C, 1)} fontSize={fs - 1} fontWeight={800} fill={inKernel ? KERNEL : USER}>
          {fill(labels.mode, { m: labels.modes[inKernel ? 'cekirdek' : 'kullanici'] })}
        </text>
        {see.check && st.show === 'komut' && !see.result && <rect x={x - 4} y={rowY(v, C, 1) - fs} width={xr - x + 8} height={fs + 6} rx={4} fill="none" stroke={inKernel ? KERNEL : USER} strokeWidth={1.4} />}
        {see.instr && (
          <text x={x} y={rowY(v, C, 2)} fontSize={fs - 1} fontWeight={700} fill={INK} fontFamily={MONO}>
            {ASM[p.instr]}
          </text>
        )}
        {see.result && (
          <text x={x} y={rowY(v, C, 3)} fontSize={fs - 1} fontWeight={800} fill={resultColor}>
            {resultText}
          </text>
        )}
        {handled && (
          <text x={x} y={rowY(v, C, 4)} fontSize={fs - 1} fontWeight={700} fill={KERNEL}>
            {handled}
          </text>
        )}
        <text x={x} y={rowY(v, C, 5)} fontSize={fs - 1} fontWeight={700} fill={see.killed ? BAD : MUTED}>
          {fill(labels.process, { s: labels.states[see.killed ? 'sonlandi' : 'calisiyor'] })}
        </text>
      </g>
      {ring('islemci', C)}
    </>
  );

  // Bellek: iki alan. Halka 3'teyken çekirdek alanında kilit vardır; bellek okuyan komut hedef alanı işaretler.
  const M = v.memory;
  const bar = memoryBar(v);
  const target = touchesMemory(p.instr) && see.check ? (p.instr === 'kendi' ? 'user' : 'kernel') : null;
  const blocked = see.result && o.fault === 'sayfa';
  const tx = target === 'user' ? (bar.x0 + bar.split) / 2 : (bar.split + bar.x1) / 2;
  // Yazılar çubuğun ortasında; kilit çekirdek alanının sağ üst köşesinin üstünde.
  const midY = bar.y0 + (bar.y1 - bar.y0) / 2;
  const lockX = bar.x1 - 8;
  const lockY = bar.y0 - 9;
  const memory = (
    <>
      {pick('bellek', <rect x={M[0]} y={M[2]} width={M[1] - M[0]} height={M[3] - M[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={M[0] + v.pad} y={rowY(v, M, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.memory}
        </text>
        <rect x={bar.x0} y={bar.y0} width={bar.split - bar.x0} height={bar.y1 - bar.y0} rx={4} fill={USER_FILL} stroke={USER} />
        <rect x={bar.split} y={bar.y0} width={bar.x1 - bar.split} height={bar.y1 - bar.y0} rx={4} fill={KERNEL_FILL} stroke={KERNEL} />
        <text x={bar.x0 + 6} y={midY + (fs - 2) * 0.35} fontSize={fs - 2} fontWeight={700} fill={USER}>
          {labels.user}
        </text>
        <text x={bar.split + 6} y={midY + (fs - 2) * 0.35} fontSize={fs - 2} fontWeight={700} fill={KERNEL}>
          {labels.kernelSpace}
        </text>
        <text x={bar.x0} y={bar.y1 + fs + 4} fontSize={fs - 2} fontWeight={600} fill={MUTED}>
          {labels.pages}
        </text>
        {!inKernel && (
          <g transform={`translate(${lockX} ${lockY})`} fill={KERNEL}>
            <rect x={-5} y={-2} width={10} height={8} rx={1.5} />
            <path d="M -3 -2 V -5 A 3 3 0 0 1 3 -5 V -2" fill="none" stroke={KERNEL} strokeWidth={1.6} />
          </g>
        )}
        {target && (
          <>
            <path d={`M ${tx} ${bar.y0 - 3} L ${tx - 6} ${bar.y0 - 12} L ${tx + 6} ${bar.y0 - 12} Z`} fill={blocked ? BAD : INK} />
            {see.result && (
              <rect
                x={(target === 'user' ? bar.x0 : bar.split) - 2}
                y={bar.y0 - 2}
                width={(target === 'user' ? bar.split - bar.x0 : bar.x1 - bar.split) + 4}
                height={bar.y1 - bar.y0 + 4}
                rx={5}
                fill="none"
                stroke={blocked ? BAD : GOOD}
                strokeWidth={2.2}
              />
            )}
          </>
        )}
      </g>
      {ring('bellek', M)}
    </>
  );

  const foot = (
    <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[st.show]}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {rings}
        {cpu}
        {memory}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
