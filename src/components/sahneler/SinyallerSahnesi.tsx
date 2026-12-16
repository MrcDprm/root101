import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  effective,
  exitStatus,
  frameAt,
  innerY,
  NUMBER,
  outcome,
  PID,
  rowY,
  SENDER,
  settledAt,
  setupOk,
  SIGNALS,
  visible,
  type Box,
  type Disposition,
  type ProcState,
  type Show,
  type SinyallerLayout,
  type Stage,
} from '@/lib/sinyaller.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
// Sinyalin rengi; gönderende, tabloda ve işleyiciye geçiş okunda aynıdır.
export const SIGNAL_COLOR = { line: '#b3402a', fill: '#f7dcd5' } as const;
const STATE_COLOR: Record<ProcState, string> = { calisiyor: '#2d7a4b', isleyicide: SIGNAL_COLOR.line, sonlandi: MUTED };

type Labels = {
  readonly senders: Readonly<Record<'terminal' | 'kabuk', string>>;
  readonly sending: string;
  readonly sent: string;
  readonly kernel: string;
  readonly head: { readonly signal: string; readonly pending: string; readonly action: string };
  readonly actions: Readonly<Record<Disposition, string>>;
  readonly process: string;
  readonly states: Readonly<Record<ProcState, string>>;
  readonly main: string;
  readonly file: string;
  readonly stopped: string;
  readonly handler: string;
  readonly handlerOn: string;
  readonly handlerOff: string;
  readonly ignored: string;
  readonly setup: { readonly varsayilan: string; readonly ok: string; readonly red: string };
  readonly start: string;
  readonly wait: string;
  readonly end: Readonly<Record<string, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: gönderen, çekirdeğin sinyal tablosu ve süreç.
export const SINYALLER_PARTS = ['gonderen', 'cekirdek', 'surec'] as const;

// Solda sinyali gönderen terminal ya da kabuk, sağda çekirdeğin bu süreç için tuttuğu tablo: her sinyalin bekleyen biti
// ve sürecin seçtiği eylem. Ortada süreç: ana döngü dosya kopyalar, işleyici sinyal gelince çalışır. Altta sonuç.
export default function SinyallerSahnesi({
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
  layout: SinyallerLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const e = effective(p);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (pid: string, children: ReactNode) => (
    <Pick id={pid} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (pid: string, b: Box) =>
    sel === pid ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const text = (x: number, y: number, s: string, opts: { color?: string; weight?: number; size?: number; mono?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI} textAnchor={opts.anchor}>
      {s}
    </text>
  );
  const panel = (pid: string, b: Box, fillColor = '#fff', stroke = '#d8d5ce', dash?: string) =>
    pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill={fillColor} stroke={stroke} strokeDasharray={dash} />);

  // Gönderen: terminal ya da kabuk, komut ve sinyal.
  const S = v.sender;
  const sx = S[0] + v.pad;
  const who = SENDER[p.signal];
  const sender = (
    <>
      {panel('gonderen', S)}
      <g pointerEvents="none">
        {text(sx, rowY(v, S, 0), labels.senders[who.who], { size: fs, weight: 800 })}
        <rect x={sx - 4} y={rowY(v, S, 1) - fs} width={S[1] - S[0] - 2 * v.pad + 8} height={fs + 7} rx={4} fill="#1f2328" />
        {text(sx, rowY(v, S, 1), `$ ${who.command}`, { mono: true, color: '#f2f1ee', size: fs - 1 })}
        {text(sx, rowY(v, S, 2) + 4, `${p.signal}, ${NUMBER[p.signal]}`, { mono: true, color: SIGNAL_COLOR.line, weight: 800 })}
        {st.show === 'olay' && text(sx, rowY(v, S, 3) + 4, see.sent ? labels.sent : labels.sending, { color: see.sent ? MUTED : SIGNAL_COLOR.line })}
      </g>
      {ring('gonderen', S)}
    </>
  );

  // Çekirdeğin tablosu: her sinyal için bekleyen bit ve eylem. Gönderilen sinyalin satırı vurgulanır.
  const K = v.kernel;
  const kx = K[0] + v.pad;
  const rows = SIGNALS.map((sig, i) => {
    const y = rowY(v, K, i + 2);
    const mine = sig === p.signal;
    const pend = mine && see.pending ? 1 : 0;
    const act: Disposition = mine ? e : 'varsayilan';
    return (
      <g key={sig}>
        {mine && <rect x={kx - 4} y={y - fs} width={K[1] - K[0] - 2 * v.pad + 8} height={fs + 6} rx={4} fill={(see.delivered || see.dropped) && st.show === 'olay' ? '#f6f4ef' : SIGNAL_COLOR.fill} />}
        {text(kx + v.cols[0], y, `${sig} ${NUMBER[sig]}`, { mono: true, weight: mine ? 800 : 600, size: fs - 2 })}
        {text(kx + v.cols[1], y, String(pend), { mono: true, weight: 800, color: pend ? SIGNAL_COLOR.line : MUTED, size: fs - 2 })}
        {text(kx + v.cols[2], y, labels.actions[act], { weight: mine ? 800 : 600, color: mine ? INK : MUTED })}
      </g>
    );
  });
  const kernel = (
    <>
      {panel('cekirdek', K, '#fffdf6', '#8a6d1f', '5 4')}
      <g pointerEvents="none">
        {text(kx, rowY(v, K, 0), fill(labels.kernel, { p: PID }), { size: fs, weight: 800, color: '#8a6d1f' })}
        {text(kx + v.cols[0], rowY(v, K, 1), labels.head.signal, { color: MUTED })}
        {text(kx + v.cols[1], rowY(v, K, 1), labels.head.pending, { color: MUTED })}
        {text(kx + v.cols[2], rowY(v, K, 1), labels.head.action, { color: MUTED })}
        {rows}
      </g>
      {ring('cekirdek', K)}
    </>
  );

  // Süreç: ana döngü ve işleyici. İşleyici çalışırken ana döngü durur ve ok işleyiciye gider.
  const P = v.process;
  const M = v.main;
  const H = v.handler;
  const handlerText = e === 'isleyici' ? labels.handlerOn : see.dropped ? labels.ignored : labels.handlerOff;
  const inHandler = see.state === 'isleyicide';
  const dead = see.state === 'sonlandi';
  const midY = (M[2] + M[3]) / 2;
  const box = (b: Box, active: boolean, line: string, back: string, t1: string, t2: string, c2: string) => (
    <>
      <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={8} fill={active ? back : '#fff'} stroke={line} strokeWidth={active ? 2.2 : 1.2} strokeDasharray={dead ? '4 3' : undefined} />
      {text(b[0] + v.pad, innerY(v, b, 0), t1, { size: fs, weight: 800, color: line })}
      {text(b[0] + v.pad, innerY(v, b, 1), t2, { color: c2 })}
    </>
  );
  const process = (
    <>
      {panel('surec', P)}
      <g pointerEvents="none">
        {text(P[0] + v.pad, rowY(v, P, 0), fill(labels.process, { p: PID }), { size: fs, weight: 800 })}
        {text(P[1] - v.pad, rowY(v, P, 0), labels.states[see.state], { color: STATE_COLOR[see.state], weight: 800, anchor: 'end' })}
        {box(M, see.state === 'calisiyor', '#2f6f8f', '#dbe9f0', labels.main, fill(dead ? labels.stopped : labels.file, { n: see.file }), dead ? MUTED : INK)}
        {box(H, inHandler, e === 'isleyici' ? SIGNAL_COLOR.line : '#a8a49b', SIGNAL_COLOR.fill, labels.handler, handlerText, e === 'isleyici' ? INK : MUTED)}
        {inHandler && (
          <>
            <line x1={M[1] + 2} y1={midY} x2={H[0] - 6} y2={midY} stroke={SIGNAL_COLOR.line} strokeWidth={2} />
            <path d={`M${H[0] - 2},${midY} l-7,-4 v8 z`} fill={SIGNAL_COLOR.line} />
          </>
        )}
      </g>
      {ring('surec', P)}
    </>
  );

  // Sonuç: sigaction isteğinin sonucu ve sinyalin etkisi.
  const R = v.result;
  const setup = p.disposition === 'varsayilan' ? fill(labels.setup.varsayilan, { s: p.signal }) : fill(setupOk(p) ? labels.setup.ok : labels.setup.red, { s: p.signal });
  const finished = st.show === 'olay' && see.t >= settledAt(p);
  const status =
    st.show === 'hazir' ? labels.start : finished ? fill(labels.end[outcome(p)] ?? '', { c: exitStatus(p) ?? 0, n: NUMBER[p.signal] }) : labels.wait;
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, rowY(v, R, 0), setup, { mono: p.disposition !== 'varsayilan', color: setupOk(p) ? INK : SIGNAL_COLOR.line, size: p.disposition !== 'varsayilan' ? fs - 2 : fs - 1 })}
      {text(R[0] + v.pad, rowY(v, R, 1), status, { color: finished ? (e === 'varsayilan' ? SIGNAL_COLOR.line : '#2d7a4b') : MUTED })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {sender}
        {kernel}
        {process}
        {result}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {labels.foot[st.show]}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
