import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CHECKS,
  DOC_ROWS,
  frameAt,
  IN_SCOPE,
  outcome,
  rowY,
  sectionOf,
  visible,
  type Action,
  type Box,
  type Check,
  type CheckState,
  type KapsamLayout,
  type Section,
  type Stage,
  type Target,
  type Time,
  type Verdict,
} from '@/lib/kapsam.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';
const LOOK = '#c2571a';
const GO = '#2d7a4b';
const STOP = '#b23a2b';
const MARK_COLORS: Readonly<Record<CheckState, string>> = { bekliyor: MUTED, bakiliyor: LOOK, gecti: GO, kaldi: STOP, atlandi: MUTED };

type Labels = {
  readonly doc: Readonly<Record<'title' | Section, string>>;
  readonly values: Readonly<Record<string, string>>;
  readonly request: string;
  readonly rows: Readonly<Record<'target' | 'action' | 'time', string>>;
  readonly targets: Readonly<Record<Target, string>>;
  readonly actions: Readonly<Record<Action, string>>;
  readonly clock: Readonly<Record<Time, string>>;
  readonly checks: string;
  readonly questions: Readonly<Record<Check, string>>;
  readonly marks: Readonly<Record<Exclude<CheckState, 'bekliyor'>, string>>;
  readonly result: string;
  readonly go: string;
  readonly stop: string;
  readonly todo: Readonly<Record<Verdict, string>>;
  readonly waiting: string;
  readonly foot: Readonly<Record<'bos' | 'denetim', string>>;
};

// Sahnede seçilebilen parçalar: kapsam belgesi, istek, denetimler ve karar.
export const KAPSAM_PARTS = ['belge', 'istek', 'denetimler', 'karar'] as const;

// Belgenin değer satırı isteğin bir parçasıyla eşleşiyorsa o satırı denetleyen denetimin sırası döner: imza birinci,
// hedefin adresi ikinci, eylemin izinli ya da yasak satırı üçüncü, saat satırı dördüncü denetimdir. Eşleşmiyorsa -1.
export function checkOf(key: string, stage: Stage): number {
  const p = stage.p;
  if (key === 'imza') return 0;
  if (key === p.target) return 1;
  if (key === 'izinli' || key === 'yasak') return sectionOf('eylem', p) === key ? 2 : -1;
  return key === 'saatler' ? 3 : -1;
}

// Solda kapsam belgesi, sağda test edenin isteği, dört denetim ve karar. Denetim sırasında belgenin bakılan bölümü
// vurgulanır; ilk hayır cevabında kalan denetimlere bakılmaz.
export default function KapsamSahnesi({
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
  layout: KapsamLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st, f.q);
  const on = st.show === 'denetim';
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const failed = on && see.verdict !== null && o.failAt !== null ? sectionOf(CHECKS[o.failAt]!, p) : null;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const frame = (id: string, b: Box) => pick(id, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={LINE} />);

  // Kapsam belgesi: bölüm başlıkları ve değerleri. Bakılan bölümün arkası turuncu, kalınan bölümün arkası kırmızı.
  const D = v.doc;
  const dx = D[0] + v.pad;
  const band = (section: Section) => {
    const rows = DOC_ROWS.map((r, k) => ({ ...r, k })).filter((r) => r.section === section);
    const top = rowY(v, D, rows[0]!.k) - fs - 2;
    const bottom = rowY(v, D, rows.at(-1)!.k) + 5;
    return [top, bottom] as const;
  };
  const shade = (section: Section, color: string) => {
    const [top, bottom] = band(section);
    return <rect x={D[0] + 4} y={top} width={D[1] - D[0] - 8} height={bottom - top} rx={6} fill={color} opacity={0.14} />;
  };
  const doc = (
    <>
      {frame('belge', D)}
      <g pointerEvents="none" fontFamily={UI}>
        {see.section && shade(see.section, LOOK)}
        {failed && shade(failed, STOP)}
        {DOC_ROWS.map((r, k) => {
          const y = rowY(v, D, k);
          if (r.kind === 'baslik')
            return (
              <text key={k} x={dx} y={y} fontSize={fs} fontWeight={800} fill={INK}>
                {labels.doc.title}
              </text>
            );
          if (r.kind === 'bolum')
            return (
              <text key={k} x={dx} y={y} fontSize={fs - 2} fontWeight={800} fill={MUTED} letterSpacing={0.3}>
                {labels.doc[r.key as Section]}
              </text>
            );
          // Satır yalnız denetimi ona bakınca kalınlaşır; bakılmayan denetimin satırı silik kalır.
          const k2 = on ? checkOf(r.key, st) : -1;
          const hit = k2 >= 0 && ['bakiliyor', 'gecti', 'kaldi'].includes(see.states[k2]!);
          return (
            <text key={k} x={dx} y={y} fontSize={fs - 1} fontWeight={hit ? 800 : 600} fill={hit ? INK : MUTED} fontStyle={r.key === 'imza' ? 'italic' : undefined}>
              {labels.values[r.key]}
            </text>
          );
        })}
      </g>
      {ring('belge', D)}
    </>
  );

  // İstek: hedef, eylem ve saat. Hedef kapsam dışındaysa adı kırmızıdır; bu ancak denetimde belli olur.
  const Q = v.request;
  const qx = Q[0] + v.pad;
  const out = on && see.states[1] === 'kaldi' && !IN_SCOPE.includes(p.target);
  const request = (
    <>
      {frame('istek', Q)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={qx} y={rowY(v, Q, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.request}
        </text>
        <text x={qx} y={rowY(v, Q, 1)} fontSize={fs - 1} fontWeight={700} fill={out ? STOP : INK}>
          {fill(labels.rows.target, { x: labels.targets[p.target] })}
        </text>
        <text x={qx} y={rowY(v, Q, 2)} fontSize={fs - 1} fontWeight={700} fill={on && see.states[2] === 'kaldi' ? STOP : INK}>
          {fill(labels.rows.action, { x: labels.actions[p.action] })}
        </text>
        <text x={qx} y={rowY(v, Q, 3)} fontSize={fs - 1} fontWeight={700} fill={on && see.states[3] === 'kaldi' ? STOP : INK}>
          {fill(labels.rows.time, { x: labels.clock[p.time] })}
        </text>
      </g>
      {ring('istek', Q)}
    </>
  );

  // Denetimler: soru solda, cevap sağda. Bakılmayan denetimin sorusu silik kalır.
  const C = v.checks;
  const cx = C[0] + v.pad;
  const checks = (
    <>
      {frame('denetimler', C)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={cx} y={rowY(v, C, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.checks}
        </text>
        {CHECKS.map((c, k) => {
          const s = see.states[k]!;
          const y = rowY(v, C, k + 1);
          return (
            <g key={c}>
              <text x={cx} y={y} fontSize={fs - 1} fontWeight={700} fill={s === 'atlandi' || s === 'bekliyor' ? MUTED : INK}>
                {labels.questions[c]}
              </text>
              {s !== 'bekliyor' && (
                <text x={C[1] - v.pad} y={y} fontSize={fs - 1} fontWeight={800} fill={MARK_COLORS[s]} textAnchor="end">
                  {labels.marks[s]}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {ring('denetimler', C)}
    </>
  );

  // Karar: devam ya da dur, altında ne yapılacağı.
  const R = v.result;
  const rx = R[0] + v.pad;
  const verdict = see.verdict;
  const go = verdict === 'izinli';
  const result = (
    <>
      {pick('karar', <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={10} fill="#fff" stroke={verdict ? (go ? GO : STOP) : LINE} strokeWidth={verdict ? 2 : 1} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={rowY(v, R, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.result}
        </text>
        {verdict ? (
          <>
            <text x={rx} y={rowY(v, R, 1) + 2} fontSize={fs + 3} fontWeight={800} fill={go ? GO : STOP}>
              {go ? labels.go : labels.stop}
            </text>
            <text x={rx} y={rowY(v, R, 2) + 2} fontSize={fs - 1} fontWeight={700} fill={INK}>
              {labels.todo[verdict]}
            </text>
          </>
        ) : (
          <text x={rx} y={rowY(v, R, 1)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
            {labels.waiting}
          </text>
        )}
      </g>
      {ring('karar', R)}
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
        {doc}
        {request}
        {checks}
        {result}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
