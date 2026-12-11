import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  APPS,
  cell,
  chipBox,
  frameAt,
  HARDWARE,
  MANAGERS,
  neighbor,
  result,
  ROUTE,
  TONE,
  visible,
  type App,
  type Box,
  type Hardware,
  type IsletimLayout,
  type Manager,
  type Request,
  type Result,
  type Stage,
  type Tone,
} from '@/lib/isletim.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f2f1ee';
const LINE = '#8a8f96';
const EMPTY = '#d9d6cf';
export const APP_COLORS: Record<App, string> = { tarayici: '#3a6ea5', muzik: '#7a4fa0', editor: '#a2591c' };
export const TONE_COLORS: Record<Tone, string> = { iyi: '#2d7a4b', uyari: '#9a6a12', kotu: '#b23a2b' };
const OS_FILL = '#e9eef5';
const OS_LINE = '#9fb2c8';

type Labels = {
  readonly apps: Readonly<Record<App, string>>;
  readonly requests: Readonly<Record<Request, string>>;
  readonly os: string;
  readonly noOs: string;
  readonly managers: Readonly<Record<Manager, string>>;
  readonly hardware: Readonly<Record<Hardware, string>>;
  readonly results: Readonly<Record<Result, string>>;
  readonly result: string;
  readonly idle: string;
};

// Sahnede seçilebilen parçalar: uygulamalar, işletim sistemi ve donanım.
export const ISLETIM_PARTS = ['uygulama', 'isletim', 'donanim'] as const;

// Üstte üç uygulama, ortada işletim sistemi ve dört parçası, altta dört donanım. İstek uygulamadan parçaya, parçadan
// donanıma iner; işletim sistemi yoksa doğrudan donanıma. Donanımda isteğin izi kalır: işlemcide dilimler, RAM'de
// bölgeler, diskte bloklar, ses kartında dalga.
export default function IsletimSahnesi({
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
  layout: IsletimLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const r = result(p);
  const see = visible(st.show, p.os, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pad = narrow ? 6 : 10;
  const color = APP_COLORS[p.app];
  const route = ROUTE[p.req];
  const col = HARDWARE.indexOf(route.hw);
  const busy = st.show === 'istek';
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;

  // Uygulamalar: renkli işaret, ad ve isteyen uygulamada istek.
  const appCell = (k: number) => cell(v.apps, APPS.length, k, v.gap);
  const appX = appCell(APPS.indexOf(p.app));
  const appMid = (appX[0] + appX[1]) / 2;
  // Her uygulama bir pencere: renkli başlık çubuğunda adı, altında istek.
  const barH = fs + (narrow ? 8 : 12);
  const nameY = v.apps[2] + barH / 2 + fs * 0.35;
  const reqY = v.apps[3] - pad;
  const reqText = labels.requests[p.req];
  const apps = (
    <>
      {pick(
        'uygulama',
        <g>
          {APPS.map((a, k) => {
            const [x0, x1] = appCell(k);
            return <rect key={a} x={x0} y={v.apps[2]} width={x1 - x0} height={v.apps[3] - v.apps[2]} rx={8} fill="#fff" stroke={busy && a === p.app ? APP_COLORS[a] : '#d8d5ce'} strokeWidth={busy && a === p.app ? 1.8 : 1} />;
          })}
        </g>,
      )}
      <g pointerEvents="none" fontFamily={UI}>
        {APPS.map((a, k) => {
          const [x0, x1] = appCell(k);
          const y0 = v.apps[2];
          // Başlık çubuğu: üst köşeler yuvarlak, alt kenar düz.
          return (
            <g key={a}>
              <path d={`M ${x0} ${y0 + barH} V ${y0 + 8} Q ${x0} ${y0} ${x0 + 8} ${y0} H ${x1 - 8} Q ${x1} ${y0} ${x1} ${y0 + 8} V ${y0 + barH} Z`} fill={APP_COLORS[a]} />
              <text x={x0 + pad} y={nameY} fontSize={fs} fontWeight={800} fill="#fff">
                {labels.apps[a]}
              </text>
            </g>
          );
        })}
        {busy && (
          <text x={appX[0] + pad} y={reqY} fontSize={fs - 2} fontWeight={700} fill={color}>
            {reqText}
          </text>
        )}
      </g>
      {ring('uygulama', v.apps)}
    </>
  );

  // İşletim sistemi bandı ve parçaları; yoksa kesik çizgili boş bir bant.
  const chipOn = (m: Manager) => see.manager && m === route.manager;
  const os = (
    <>
      {pick(
        'isletim',
        <rect
          x={v.os[0]}
          y={v.os[2]}
          width={v.os[1] - v.os[0]}
          height={v.os[3] - v.os[2]}
          rx={12}
          fill={p.os ? OS_FILL : '#fff'}
          stroke={p.os ? OS_LINE : '#b7b3aa'}
          strokeDasharray={p.os ? undefined : '5 4'}
        />,
      )}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={v.os[0] + pad} y={v.os[2] + pad + fs - 2} fontSize={fs} fontWeight={800} fill={p.os ? INK : MUTED}>
          {p.os ? labels.os : labels.noOs}
        </text>
        <g opacity={p.os ? 1 : 0.25}>
          {MANAGERS.map((m, k) => {
            const b = chipBox(v, k);
            const on = chipOn(m);
            return (
              <g key={m}>
                <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={6} fill={on ? '#fff' : '#f7f9fc'} stroke={on ? color : OS_LINE} strokeWidth={on ? 2 : 1} />
                <text x={(b[0] + b[1]) / 2} y={(b[2] + b[3]) / 2 + (fs - 1) * 0.35} textAnchor="middle" fontSize={fs - 1} fontWeight={on ? 800 : 600} fill={INK}>
                  {labels.managers[m]}
                </text>
              </g>
            );
          })}
        </g>
      </g>
      {ring('isletim', v.os)}
    </>
  );

  // Donanım ve isteğin izi.
  const hwCell = (k: number) => cell(v.hw, HARDWARE.length, k, v.gap);
  const markH = narrow ? 18 : 30;
  const markY = v.hw[3] - pad - markH;
  const shows = (h: Hardware) => see.hw && h === route.hw;
  const appOrder = (start: App) => {
    const i = APPS.indexOf(start);
    return [0, 1, 2].map((d) => APPS[(i + d) % APPS.length] as App);
  };
  const mark = (h: Hardware, x0: number, x1: number): ReactNode => {
    const w = x1 - x0 - 2 * pad;
    const on = shows(h);
    if (h === 'cpu') {
      // Altı zaman dilimi: paylaşılınca uygulamalar sırayla, tekelde hep aynı uygulama.
      const order = appOrder(p.app);
      const sw = w / 6;
      return Array.from({ length: 6 }, (_, i) => {
        const owner = r === 'tekel' ? p.app : (order[i % 3] as App);
        return <rect key={i} x={x0 + pad + i * sw} y={markY} width={sw - 2} height={markH} rx={2} fill={on ? APP_COLORS[owner] : '#fff'} stroke={on ? 'none' : EMPTY} />;
      });
    }
    if (h === 'ram') {
      // Dört bölge: üç uygulamanın ve boş bir bölge. Bellek istenince boş bölge uygulamanın olur.
      const sw = w / 4;
      const nb = APPS.indexOf(neighbor(p.app));
      const me = APPS.indexOf(p.app);
      const slotX = (i: number) => x0 + pad + i * sw;
      return (
        <>
          {[0, 1, 2, 3].map((i) => {
            const owner = i < 3 ? APPS[i] : on && p.req === 'bellek' ? p.app : null;
            return <rect key={i} x={slotX(i)} y={markY} width={sw - 2} height={markH} rx={2} fill={owner ? APP_COLORS[owner as App] : '#fff'} stroke={owner ? 'none' : EMPTY} strokeDasharray={owner ? undefined : '3 2'} />;
          })}
          {on && r === 'engellendi' && (
            <g stroke={TONE_COLORS.iyi} strokeWidth={2.4} strokeLinecap="round">
              <line x1={slotX(nb) + 3} y1={markY + 3} x2={slotX(nb) + sw - 5} y2={markY + markH - 3} />
              <line x1={slotX(nb) + sw - 5} y1={markY + 3} x2={slotX(nb) + 3} y2={markY + markH - 3} />
            </g>
          )}
          {on && r === 'sizdi' && (
            <>
              <rect x={slotX(nb) - 1} y={markY - 1} width={sw} height={markH + 2} rx={3} fill="none" stroke={TONE_COLORS.kotu} strokeWidth={2.2} />
              <path
                d={`M ${slotX(nb) + sw / 2} ${markY - 2} Q ${(slotX(nb) + slotX(me) + sw) / 2} ${markY - markH} ${slotX(me) + sw / 2} ${markY - 2}`}
                fill="none"
                stroke={TONE_COLORS.kotu}
                strokeWidth={1.6}
              />
            </>
          )}
        </>
      );
    }
    if (h === 'disk') {
      // İki sıra blok; kaydedince üç blok uygulamanın rengine boyanır.
      const cols = 6;
      const bw = w / cols;
      const bh = (markH - 2) / 2;
      return Array.from({ length: 12 }, (_, i) => {
        const filled = on && i >= 3 && i < 6;
        return <rect key={i} x={x0 + pad + (i % cols) * bw} y={markY + Math.floor(i / cols) * (bh + 2)} width={bw - 2} height={bh} rx={1.5} fill={filled ? color : '#fff'} stroke={filled ? 'none' : EMPTY} />;
      });
    }
    // Ses kartı: çalınca dalga.
    const heights = [0.4, 0.9, 0.6, 1, 0.5, 0.8, 0.35];
    const bw = w / heights.length;
    return heights.map((hgt, i) => {
      const hh = on ? markH * hgt : 3;
      return <rect key={i} x={x0 + pad + i * bw + bw * 0.2} y={markY + markH - hh} width={bw * 0.6} height={hh} rx={1.5} fill={on ? color : EMPTY} />;
    });
  };
  const hw = (
    <>
      {pick(
        'donanim',
        <g>
          {HARDWARE.map((h, k) => {
            const [x0, x1] = hwCell(k);
            const on = busy && k === col && see.hw;
            return <rect key={h} x={x0} y={v.hw[2]} width={x1 - x0} height={v.hw[3] - v.hw[2]} rx={8} fill="#fff" stroke={on ? color : '#d8d5ce'} strokeWidth={on ? 1.8 : 1} />;
          })}
        </g>,
      )}
      <g pointerEvents="none" fontFamily={UI}>
        {HARDWARE.map((h, k) => {
          const [x0, x1] = hwCell(k);
          return (
            <g key={h}>
              <text x={x0 + pad} y={v.hw[2] + pad + fs - 1} fontSize={fs} fontWeight={800} fill={INK}>
                {labels.hardware[h]}
              </text>
              {mark(h, x0, x1)}
            </g>
          );
        })}
      </g>
      {ring('donanim', v.hw)}
    </>
  );

  // İsteğin yolu ve üstünde paket.
  const [cx0, cx1] = hwCell(col);
  const hwMid = (cx0 + cx1) / 2;
  const chip = chipBox(v, MANAGERS.indexOf(route.manager));
  const chipMid = (chip[0] + chip[1]) / 2;
  const legs: (readonly [number, number, number, number])[] = p.os
    ? [
        [appMid, v.apps[3], chipMid, chip[2]],
        [chipMid, chip[3], hwMid, v.hw[2]],
      ]
    : [[appMid, v.apps[3], hwMid, v.hw[2]]];
  const ps = narrow ? 10 : 13;
  const packetAt = (leg: readonly [number, number, number, number], t: number | null) => {
    if (t === null) return null;
    const x = leg[0] + (leg[2] - leg[0]) * t;
    const y = leg[1] + (leg[3] - leg[1]) * t;
    return <rect x={x - ps / 2} y={y - ps / 2} width={ps} height={ps} rx={2} fill={color} pointerEvents="none" />;
  };
  const path = busy ? (
    <g pointerEvents="none">
      {legs.map((l, i) => (
        <line key={i} x1={l[0]} y1={l[1] + 2} x2={l[2]} y2={l[3] - 2} stroke={p.os ? LINE : TONE_COLORS[TONE[r]]} strokeWidth={1.4} strokeDasharray="4 3" />
      ))}
      {p.os ? (
        <>
          {packetAt(legs[0]!, see.leg1)}
          {packetAt(legs[1]!, see.leg2)}
        </>
      ) : (
        packetAt(legs[0]!, see.direct)
      )}
    </g>
  ) : null;

  const tone = TONE_COLORS[TONE[r]];
  const foot = (
    <text x={v.apps[0]} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={see.result ? tone : INK} pointerEvents="none">
      {st.show === 'bos' ? labels.idle : see.result ? fill(labels.result, { r: labels.results[r] }) : ''}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {os}
        {apps}
        {hw}
        {path}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
