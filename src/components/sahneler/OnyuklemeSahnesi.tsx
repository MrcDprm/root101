import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  frameAt,
  outcome,
  rowY,
  STAGES,
  stageBox,
  visible,
  type BootStage,
  type Box,
  type Check,
  type OnyuklemeLayout,
  type Result,
  type Secure,
  type Show,
  type Stage,
  type State,
} from '@/lib/onyukleme.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
const RUN = '#c2571a';
const WARN = '#a1661c';
const GOOD_FILL = '#e3f0e7';
const BAD_FILL = '#f6e1de';
const RUN_FILL = '#fff4d6';
const WARN_FILL = '#fbeadf';
// Ekran koyu zeminde açık yazıdır.
const SCREEN = '#1d2229';
const SCREEN_TEXT = '#d6e4d3';
const SCREEN_ERROR = '#ff9b8c';

type Labels = {
  readonly stages: Readonly<Record<BootStage, { readonly name: string; readonly sub: string }>>;
  readonly tampered: string;
  readonly secure: string;
  readonly states: Readonly<Record<Secure, string>>;
  readonly loaderRow: string;
  readonly kernelRow: string;
  readonly checks: Readonly<Record<Check, string>>;
  readonly screen: string;
  readonly lines: Readonly<Record<BootStage, string>>;
  readonly errors: Readonly<Record<Extract<Result, 'aygit-yok' | 'ihlal'>, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: dört aşama ve Güvenli Önyükleme.
export const ONYUKLEME_PARTS = ['uefi', 'onyukleyici', 'cekirdek', 'init', 'guvenli'] as const;

const CHECK_COLOR: Readonly<Record<Check, string>> = { gecerli: GOOD, gecersiz: BAD, denetlenmedi: WARN, yok: BAD };
const STATE_STYLE: Readonly<Record<State, { fill: string; stroke: string; width: number }>> = {
  bekliyor: { fill: '#fff', stroke: '#d8d5ce', width: 1 },
  calisiyor: { fill: RUN_FILL, stroke: RUN, width: 2 },
  bitti: { fill: GOOD_FILL, stroke: GOOD, width: 1.4 },
  durdu: { fill: BAD_FILL, stroke: BAD, width: 2 },
  atlandi: { fill: PAPER, stroke: '#c9c5bd', width: 1 },
};

// Üstte açılış zinciri: altı aşama, iki sıra; her aşama bir sonrakini yükler. Çalışan aşama turuncu, biten yeşil,
// açılışın durduğu aşama kırmızıdır. Altta solda Güvenli Önyükleme ve imza denetimleri, sağda ekrana düşen satırlar.
export default function OnyuklemeSahnesi({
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
  layout: OnyuklemeLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (id: string | null, children: ReactNode) =>
    id ? (
      <Pick id={id} selection={selection}>
        {children}
      </Pick>
    ) : (
      <g pointerEvents="none">{children}</g>
    );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;

  // Aşamalar arasındaki oklar; sonraki aşama başlayınca yeşillenir. Üçüncüden dördüncüye ok aşağı kıvrılır.
  const arrowColor = (k: number) => (see.states[k] === 'bekliyor' || see.states[k] === 'atlandi' ? '#b7b3aa' : GOOD);
  const head = (x: number, y: number, dir: 'right' | 'down', color: string) => {
    const s = narrow ? 4 : 5;
    const d = dir === 'right' ? `M ${x} ${y} L ${x - s * 1.4} ${y - s} L ${x - s * 1.4} ${y + s} Z` : `M ${x} ${y} L ${x - s} ${y - s * 1.4} L ${x + s} ${y - s * 1.4} Z`;
    return <path d={d} fill={color} />;
  };
  const arrows = (
    <g pointerEvents="none" strokeWidth={1.8} fill="none">
      {STAGES.slice(1).map((_, i) => {
        const k = i + 1;
        const a = stageBox(v, k - 1);
        const b = stageBox(v, k);
        const color = arrowColor(k);
        if (k === 3) {
          const midY = (a[3] + b[2]) / 2;
          const ax = (a[0] + a[1]) / 2;
          const bx = (b[0] + b[1]) / 2;
          return (
            <g key={k}>
              <path d={`M ${ax} ${a[3]} V ${midY} H ${bx} V ${b[2] - 2}`} stroke={color} />
              {head(bx, b[2], 'down', color)}
            </g>
          );
        }
        const y = (a[2] + a[3]) / 2;
        return (
          <g key={k}>
            <line x1={a[1]} y1={y} x2={b[0] - 2} y2={y} stroke={color} />
            {head(b[0], y, 'right', color)}
          </g>
        );
      })}
    </g>
  );

  const chain = STAGES.map((id, k) => {
    const b = stageBox(v, k);
    const state = see.states[k]!;
    // Değiştirilmiş önyükleyici: çalışırsa turuncu uyarı, imzası reddedilirse kırmızı; ikisinde de adı yerine bu yazılır.
    const rejected = id === 'onyukleyici' && see.rejected;
    const tampered = (id === 'onyukleyici' && see.tampered) || rejected;
    const style = rejected ? STATE_STYLE.durdu : tampered ? { fill: WARN_FILL, stroke: RUN, width: 2 } : STATE_STYLE[state];
    const cx = (b[0] + b[1]) / 2;
    const cy = (b[2] + b[3]) / 2;
    const partId = (ONYUKLEME_PARTS as readonly string[]).includes(id) ? id : null;
    return (
      <g key={id} opacity={state === 'atlandi' && !rejected ? 0.55 : 1}>
        {pick(
          partId,
          <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={8} fill={style.fill} stroke={style.stroke} strokeWidth={style.width} strokeDasharray={state === 'atlandi' && !rejected ? '4 3' : undefined} />,
        )}
        <g pointerEvents="none" fontFamily={UI} textAnchor="middle">
          <text x={cx} y={cy - 2} fontSize={fs - 1} fontWeight={800} fill={INK}>
            {labels.stages[id].name}
          </text>
          <text x={cx} y={cy + fs - 1} fontSize={fs - 2} fontWeight={700} fill={rejected ? BAD : tampered ? RUN : MUTED} fontFamily={tampered ? UI : MONO}>
            {tampered ? labels.tampered : labels.stages[id].sub}
          </text>
        </g>
        {partId && ring(partId, b)}
      </g>
    );
  });

  // Güvenli Önyükleme: açık mı, önyükleyicinin ve çekirdeğin imza denetimi.
  const S = v.secure;
  const sx = S[0] + v.pad;
  const on = p.secure === 'acik';
  const shieldX = S[1] - v.pad - (narrow ? 12 : 16);
  const shieldY = rowY(v, S, 0) - fs * 0.8;
  const shield = narrow ? 12 : 16;
  const secure = (
    <>
      {pick('guvenli', <rect x={S[0]} y={S[2]} width={S[1] - S[0]} height={S[3] - S[2]} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={sx} y={rowY(v, S, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.secure}
        </text>
        <path
          d={`M ${shieldX + shield / 2} ${shieldY} L ${shieldX + shield} ${shieldY + shield * 0.2} V ${shieldY + shield * 0.55} Q ${shieldX + shield} ${shieldY + shield} ${shieldX + shield / 2} ${shieldY + shield * 1.15} Q ${shieldX} ${shieldY + shield} ${shieldX} ${shieldY + shield * 0.55} V ${shieldY + shield * 0.2} Z`}
          fill={on ? GOOD : '#fff'}
          stroke={on ? GOOD : MUTED}
          strokeWidth={1.4}
          strokeDasharray={on ? undefined : '3 2'}
        />
        <text x={sx} y={rowY(v, S, 1)} fontSize={fs - 1} fontWeight={800} fill={on ? GOOD : MUTED}>
          {labels.states[p.secure]}
        </text>
        {see.loaderCheck && (
          <text x={sx} y={rowY(v, S, 2)} fontSize={fs - 1} fontWeight={700} fill={CHECK_COLOR[see.loaderCheck]}>
            {fill(labels.loaderRow, { c: labels.checks[see.loaderCheck] })}
          </text>
        )}
        {see.kernelCheck && (
          <text x={sx} y={rowY(v, S, 3)} fontSize={fs - 1} fontWeight={700} fill={CHECK_COLOR[see.kernelCheck]}>
            {fill(labels.kernelRow, { c: labels.checks[see.kernelCheck] })}
          </text>
        )}
      </g>
      {ring('guvenli', S)}
    </>
  );

  // Ekran: biten her aşama bir satır yazar; açılış durursa son satır hatadır.
  const E = v.screen;
  const ex = E[0] + v.pad;
  const lineY = (k: number) => E[2] + v.pad + fs + k * v.screenLineH;
  const error = see.stopped && (o.result === 'aygit-yok' || o.result === 'ihlal') ? labels.errors[o.result] : null;
  const screen = (
    <g pointerEvents="none">
      <rect x={E[0]} y={E[2]} width={E[1] - E[0]} height={E[3] - E[2]} rx={10} fill={SCREEN} />
      <text x={ex} y={lineY(0)} fontFamily={UI} fontSize={fs - 2} fontWeight={800} fill="#9aa4ad">
        {labels.screen}
      </text>
      {STAGES.slice(0, see.lines).map((id, k) => (
        <text key={id} x={ex} y={lineY(k + 1)} fontFamily={MONO} fontSize={fs - 2} fontWeight={600} fill={SCREEN_TEXT}>
          {labels.lines[id]}
        </text>
      ))}
      {error && (
        <text x={ex} y={lineY(see.lines + 1)} fontFamily={MONO} fontSize={fs - 2} fontWeight={700} fill={SCREEN_ERROR}>
          {error}
        </text>
      )}
    </g>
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
        {arrows}
        {chain}
        {secure}
        {screen}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
