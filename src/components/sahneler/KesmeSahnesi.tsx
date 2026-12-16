import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  DEVICES,
  deviceCell,
  frameAt,
  HANDLER,
  IRQ,
  PROGRAM_RIP,
  rowY,
  SAVED,
  stackCell,
  TABLE,
  vectorOf,
  visible,
  wasted,
  type Box,
  type Device,
  type KesmeLayout,
  type Show,
  type Stage,
} from '@/lib/kesme.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
// Kesme sinyali turuncu, işleyici yeşilimsi; yığın gri tonlarında.
export const SIGNAL = '#c2571a';
const SIGNAL_FILL = '#fbeadf';
const HANDLER_FILL = '#e3f0e7';
const STACK_FILL = '#ebe9e4';

type Labels = {
  readonly devices: Readonly<Record<Device, string>>;
  readonly irq: string;
  readonly cpu: string;
  readonly states: Readonly<Record<'program' | 'kesme' | 'yoklama' | 'devam', string>>;
  readonly rip: string;
  readonly irqIn: string;
  readonly polls: string;
  readonly table: string;
  readonly stack: string;
  readonly empty: string;
  readonly handler: string;
  readonly idle: string;
  readonly actions: Readonly<Record<Device, string>>;
  readonly eoi: string;
  readonly waste: string;
  readonly wait: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: aygıtlar, işlemci, vektör tablosu, yığın ve işleyici.
export const KESME_PARTS = ['aygitlar', 'islemci', 'tablo', 'yigin', 'isleyici'] as const;

// Üstte dört aygıt ve kesme hatları. Ortada solda işlemci, sağda kesme vektör tablosu; altta solda yığın, sağda işleyici.
// Kesmede sinyal aygıttan işlemciye iner, değerler yığına birer birer yazılır, tablodaki satır yanar, işleyici çalışır
// ve dönüşte yığın birer birer boşalır. Yoklamada işlemci aygıta tekrar tekrar sorar.
export default function KesmeSahnesi({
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
  layout: KesmeLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const d = st.p.device;
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const polling = st.show === 'yoklama';
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const box = (id: string, b: Box, fillColor = '#fff') => pick(id, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill={fillColor} stroke="#d8d5ce" />);
  const heading = (b: Box, text: string) => (
    <text x={b[0] + v.pad} y={rowY(v, b, 0)} fontSize={fs} fontWeight={800} fill={INK}>
      {text}
    </text>
  );

  // Aygıtlar: her biri bir kutu; adı ve kesme hattı. Olayı bildiren aygıt renklidir.
  const D = v.devices;
  const active = st.show !== 'bos';
  const C = v.cpu;
  const cpuTop = { x: (C[0] + C[1]) / 2, y: C[2] };
  const devices = (
    <>
      {pick('aygitlar', <rect x={D[0]} y={D[2]} width={D[1] - D[0]} height={D[3] - D[2]} rx={10} fill="transparent" stroke="none" />)}
      <g pointerEvents="none" fontFamily={UI}>
        {DEVICES.map((dev, k) => {
          const [x0, x1] = deviceCell(v, k);
          const on = active && dev === d;
          return (
            <g key={dev}>
              <rect x={x0} y={D[2]} width={x1 - x0} height={D[3] - D[2]} rx={8} fill={on ? SIGNAL_FILL : '#fff'} stroke={on ? SIGNAL : '#d8d5ce'} strokeWidth={on ? 1.6 : 1} />
              <text x={(x0 + x1) / 2} y={D[2] + (D[3] - D[2]) * 0.42} textAnchor="middle" fontSize={fs} fontWeight={800} fill={INK}>
                {labels.devices[dev]}
              </text>
              <text x={(x0 + x1) / 2} y={D[2] + (D[3] - D[2]) * 0.42 + fs + 2} textAnchor="middle" fontSize={fs - 2} fontWeight={700} fill={on ? SIGNAL : MUTED} fontFamily={MONO}>
                {fill(labels.irq, { n: IRQ[dev] })}
              </text>
            </g>
          );
        })}
      </g>
      {ring('aygitlar', D)}
    </>
  );

  // Aygıtla işlemci arasındaki hat. Kesmede sinyal bir kez iner; yoklamada soru işlemciden aygıta gidip döner.
  const k = DEVICES.indexOf(d);
  const [cx0, cx1] = deviceCell(v, k);
  const devBottom = { x: (cx0 + cx1) / 2, y: D[3] };
  const along = (t: number) => ({ x: devBottom.x + (cpuTop.x - devBottom.x) * t, y: devBottom.y + (cpuTop.y - devBottom.y) * t });
  const trips = 6;
  const pollT = polling ? 1 - Math.abs(((f.q * trips) % 1) * 2 - 1) : null;
  const dotT = see.pulse !== null ? see.pulse : pollT !== null ? 1 - pollT : null;
  const dot = dotT !== null ? along(dotT) : null;
  const wire = active && (
    <g pointerEvents="none">
      <line x1={devBottom.x} y1={devBottom.y} x2={cpuTop.x} y2={cpuTop.y} stroke={polling ? MUTED : SIGNAL} strokeWidth={1.6} strokeDasharray={polling ? '4 3' : undefined} />
      {dot && <circle cx={dot.x} cy={dot.y} r={narrow ? 4 : 5.5} fill={polling ? MUTED : SIGNAL} stroke="#fff" strokeWidth={1.5} />}
    </g>
  );

  // İşlemci: durum, o an çalışan yer, gelen kesme; yoklamada soru ve olay sayısı.
  const x = C[0] + v.pad;
  const state = polling ? 'yoklama' : see.resumed ? 'devam' : see.irq ? 'kesme' : 'program';
  const stateColor = state === 'kesme' ? SIGNAL : state === 'yoklama' ? MUTED : INK;
  const cpu = (
    <>
      {box('islemci', C)}
      <g pointerEvents="none" fontFamily={UI}>
        {heading(C, labels.cpu)}
        <text x={x} y={rowY(v, C, 1)} fontSize={fs - 1} fontWeight={800} fill={stateColor}>
          {labels.states[state]}
        </text>
        <text x={x} y={rowY(v, C, 2)} fontSize={fs - 1} fontWeight={700} fill={see.inHandler ? GOOD : INK} fontFamily={MONO}>
          {fill(labels.rip, { v: see.inHandler ? HANDLER[d] : PROGRAM_RIP })}
        </text>
        {see.irq && !see.resumed && (
          <text x={x} y={rowY(v, C, 3)} fontSize={fs - 1} fontWeight={800} fill={SIGNAL}>
            {fill(labels.irqIn, { n: IRQ[d] })}
          </text>
        )}
        {polling && (
          <text x={x} y={rowY(v, C, 3)} fontSize={fs - 1} fontWeight={700} fill={INK}>
            {fill(labels.polls, { p: see.polls, e: see.events })}
          </text>
        )}
        {see.waste && (
          <text x={x} y={rowY(v, C, 4)} fontSize={fs - 1} fontWeight={800} fill={BAD}>
            {fill(labels.waste, { w: wasted(d) })}
          </text>
        )}
      </g>
      {ring('islemci', C)}
    </>
  );

  // Kesme vektör tablosu: vektör numarası ve işleyici. Kesmenin satırı yanar.
  const T = v.table;
  const tx = T[0] + v.pad;
  const table = (
    <>
      {box('tablo', T)}
      <g pointerEvents="none" fontFamily={MONO}>
        <text x={tx} y={rowY(v, T, 0)} fontSize={fs} fontWeight={800} fill={INK} fontFamily={UI}>
          {labels.table}
        </text>
        {TABLE.map((dev, i) => {
          const y = rowY(v, T, i + 1);
          const lit = see.row && dev === d;
          return (
            <g key={dev}>
              {lit && <rect x={T[0] + v.pad - 4} y={y - fs} width={T[1] - T[0] - 2 * v.pad + 8} height={fs + 6} rx={4} fill={HANDLER_FILL} stroke={GOOD} />}
              <text x={tx} y={y} fontSize={fs - 1} fontWeight={700} fill={lit ? GOOD : MUTED}>
                {vectorOf(dev)}
              </text>
              <text x={tx + (fs - 1) * 0.6 * 4} y={y} fontSize={fs - 1} fontWeight={700} fill={lit ? GOOD : INK}>
                {HANDLER[dev]}
              </text>
            </g>
          );
        })}
      </g>
      {ring('tablo', T)}
    </>
  );

  // Yığın: kaydedilen değerler birer birer alttan üste eklenir; dönüşte üstten başlayarak geri alınır. Başlık sağdadır.
  const S = v.stack;
  const sh = stackCell(v, 0)[1] + 10;
  const stack = (
    <>
      {box('yigin', S)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={sh} y={rowY(v, S, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.stack}
        </text>
        {see.saved === 0 ? (
          <text x={sh} y={rowY(v, S, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {labels.empty}
          </text>
        ) : (
          SAVED.slice(0, see.saved).map(([name, value], i) => {
            const c = stackCell(v, i);
            return (
              <g key={name}>
                <rect x={c[0]} y={c[2]} width={c[1] - c[0]} height={c[3] - c[2]} rx={3} fill={STACK_FILL} stroke="#a8a49b" />
                <text x={c[0] + 5} y={c[3] - (c[3] - c[2] - (fs - 1) * 0.72) / 2} fontSize={fs - 1} fontWeight={700} fill={INK} fontFamily={MONO}>
                  {`${name} ${value}`}
                </text>
              </g>
            );
          })
        )}
      </g>
      {ring('yigin', S)}
    </>
  );

  // İşleyici: çalışınca adı, yaptığı iş ve kesmenin bittiğinin bildirimi; yoklamada olayın bekleme süresi.
  const H = v.handler;
  const hx = H[0] + v.pad;
  const handler = (
    <>
      {box('isleyici', H, see.inHandler ? HANDLER_FILL : '#fff')}
      <g pointerEvents="none" fontFamily={UI}>
        {heading(H, labels.handler)}
        <text x={hx} y={rowY(v, H, 1)} fontSize={fs - 1} fontWeight={700} fill={see.handler ? GOOD : MUTED} fontFamily={see.handler ? MONO : UI}>
          {see.handler ? `${HANDLER[d]}()` : labels.idle}
        </text>
        {see.action && (
          <text x={hx} y={rowY(v, H, 2)} fontSize={fs - 1} fontWeight={700} fill={INK}>
            {labels.actions[d]}
          </text>
        )}
        {see.eoi && (
          <text x={hx} y={rowY(v, H, 3)} fontSize={fs - 1} fontWeight={700} fill={GOOD}>
            {labels.eoi}
          </text>
        )}
        {see.waste && (
          <text x={hx} y={rowY(v, H, 2)} fontSize={fs - 1} fontWeight={700} fill={BAD}>
            {labels.wait}
          </text>
        )}
      </g>
      {ring('isleyici', H)}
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
        {wire}
        {devices}
        {cpu}
        {table}
        {stack}
        {handler}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
