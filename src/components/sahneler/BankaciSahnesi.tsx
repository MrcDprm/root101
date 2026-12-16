import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ASK,
  boxLineH,
  frameAt,
  KINDS,
  MAX,
  need,
  PROCS,
  rowY,
  TOTAL,
  visible,
  type Act,
  type BankaLayout,
  type Box,
  type Show,
  type Stage,
  type Vec,
} from '@/lib/bankaci.ts';
import { fill } from '@/i18n/ui.ts';
import { SYNC_COLOR } from './senkron-renk.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const RED = '#b3402a';
const GREEN = '#2d7a4b';
const OCHRE = '#9a6a12';
const ROW_FILL = '#f6f4ef';
const KIND_NAME = ['A', 'B'] as const;

type Group = 'tutar' | 'max' | 'kalan';
type Labels = {
  readonly proc: string;
  readonly groups: Readonly<Record<Group, string>>;
  readonly status: { readonly sira: string; readonly bitti: string; readonly bitemez: string; readonly ister: string };
  readonly total: string;
  readonly avail: string;
  readonly work: string;
  readonly none: string;
  readonly request: string;
  readonly noRequest: string;
  readonly order: string;
  readonly noOrder: string;
  readonly stuck: string;
  readonly start: string;
  readonly acts: Readonly<Record<Act, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: süreç tablosu, kaynak vektörleri ve istekle bulunan sıra.
export const BANKACI_PARTS = ['tablo', 'vektor', 'sira'] as const;

// Sonuç satırının rengi: güvenli ve biten iş yeşil, bekleme koyu sarı, kilitlenme kırmızı.
const ACT_COLOR: Partial<Record<Act, string>> = {
  guvenli: GREEN,
  ver: GREEN,
  tamam: GREEN,
  guvensiz: OCHRE,
  geri: OCHRE,
  yetersiz: OCHRE,
  kilit: RED,
};

// Üstte her sürecin tuttuğu, en çok isteyebileceği ve kalan ihtiyacı. Denetimde kalanın iş vektörüne sığan kısmı
// yeşil, sığmayan kısmı kırmızıdır. Altta solda toplam, boş ve iş vektörleri, sağda gelen istek ve bulunan sıra.
export default function BankaciSahnesi({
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
  layout: BankaLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const see = visible(st, f.q);
  const s = see.now;
  const r = see.run;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const ask = p.request === 'yok' ? null : ASK[p.request];
  const pName = (i: number) => `P${i + 1}`;
  const pick = (pid: string, children: ReactNode) => (
    <Pick id={pid} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (pid: string, b: Box) =>
    sel === pid ? (
      <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={10} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" />
    ) : null;
  const text = (x: number, y: number, t: string | number, opts: { color?: string; weight?: number; size?: number; mono?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) => (
    <text x={x} y={y} fontSize={opts.size ?? fs - 1} fontWeight={opts.weight ?? 700} fill={opts.color ?? INK} fontFamily={opts.mono ? MONO : UI} textAnchor={opts.anchor}>
      {t}
    </text>
  );
  const panel = (pid: string, b: Box) => pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke="#d8d5ce" />);

  // Denetimde kalan iş vektörüyle, doğrudan yöntemin çalışmasında boş kaynakla karşılaştırılır.
  const against: Vec | null = s.work ?? (p.policy === 'dogrudan' && see.k > 0 && !s.finished ? s.avail : null);
  const stuckShown = s.finished && r.stuck.length > 0;
  const focus = see.event?.proc ?? null;

  // Süreç tablosu.
  const T = v.table;
  const c = v.cols;
  const groups: [Group, number][] = [
    ['tutar', c.tutar],
    ['max', c.max],
    ['kalan', c.kalan],
  ];
  const rowTop = (k: number) => rowY(v, T, k) - fs - (v.lineH - fs) / 2 + 2;
  const status = (i: number): [string, string] | null => {
    const at = s.order.indexOf(i);
    if (at >= 0) return p.policy === 'dogrudan' ? [labels.status.bitti, GREEN] : [fill(labels.status.sira, { k: at + 1 }), GREEN];
    if (stuckShown && r.stuck.includes(i)) return [labels.status.bitemez, RED];
    if (ask && ask.proc === i) return [labels.status.ister, OCHRE];
    return null;
  };
  const table = (
    <>
      {panel('tablo', T)}
      <g pointerEvents="none">
        {text(c.name, rowY(v, T, 0), labels.proc, { color: MUTED })}
        {groups.map(([g, x]) => (
          <g key={g}>
            {text(x, rowY(v, T, 0), labels.groups[g], { color: MUTED })}
            {KINDS.map((kind) => (
              <g key={kind}>{text(x + kind * v.gap, rowY(v, T, 1), KIND_NAME[kind], { color: MUTED, mono: true })}</g>
            ))}
          </g>
        ))}
        {PROCS.map((i) => {
          const y = rowY(v, T, i + 2);
          const held = s.alloc[i]!;
          const done = s.order.includes(i) && p.policy === 'dogrudan';
          const rest: Vec = done ? [0, 0] : need(s.alloc, i);
          const fresh = s.order.includes(i);
          const mark = status(i);
          return (
            <g key={i}>
              {focus === i ? <rect x={T[0] + 4} y={rowTop(i + 2)} width={T[1] - T[0] - 8} height={v.lineH - 4} rx={5} fill={ROW_FILL} stroke={HIGHLIGHT} /> : null}
              {text(c.name, y, pName(i), { weight: 800, color: SYNC_COLOR[i]!.line })}
              {KINDS.map((kind) => {
                const changed = ask && ask.proc === i && kind === 0 && held[0] !== r.initial.alloc[i]![0];
                const ok = against && !fresh ? rest[kind]! <= against[kind]! : null;
                return (
                  <g key={kind}>
                    {text(c.tutar + kind * v.gap, y, held[kind]!, { mono: true, color: changed ? OCHRE : INK, weight: changed ? 800 : 700 })}
                    {text(c.max + kind * v.gap, y, MAX[i]![kind]!, { mono: true, color: MUTED })}
                    {text(c.kalan + kind * v.gap, y, rest[kind]!, { mono: true, weight: 800, color: ok === null ? (fresh ? MUTED : INK) : ok ? GREEN : RED })}
                  </g>
                );
              })}
              {mark ? text(c.status, y, mark[0], { anchor: 'end', weight: 800, color: mark[1] }) : null}
            </g>
          );
        })}
      </g>
      {ring('tablo', T)}
    </>
  );

  // Vektörler.
  const V = v.vector;
  const bl = boxLineH(v);
  const vx = V[0] + v.pad;
  const labelW = Math.max(...[labels.total, labels.avail, labels.work].map((t) => [...t].length)) * (fs - 1) * 0.6 + fs;
  const vecRow = (k: number, name: string, vec: Vec | null, color: string) => (
    <g key={name}>
      {text(vx, rowY(v, V, k, bl), name, { color })}
      {vec
        ? KINDS.map((kind) => <g key={kind}>{text(vx + labelW + kind * 4.5 * fs, rowY(v, V, k, bl), `${KIND_NAME[kind]} ${vec[kind]}`, { mono: true, weight: 800, color })}</g>)
        : text(vx + labelW, rowY(v, V, k, bl), labels.none, { color: MUTED, weight: 600 })}
    </g>
  );
  const vectors = (
    <>
      {panel('vektor', V)}
      <g pointerEvents="none">
        {vecRow(0, labels.total, TOTAL, MUTED)}
        {vecRow(1, labels.avail, s.avail, INK)}
        {vecRow(2, labels.work, s.work, s.work ? HIGHLIGHT : MUTED)}
      </g>
      {ring('vektor', V)}
    </>
  );

  // İstek ve sıra.
  const O = v.order;
  const ox = O[0] + v.pad;
  const orderBox = (
    <>
      {panel('sira', O)}
      <g pointerEvents="none">
        {text(ox, rowY(v, O, 0, bl), ask ? fill(labels.request, { p: ask.proc + 1, x: ask.amount[0] }) : labels.noRequest, { color: ask ? OCHRE : MUTED, weight: 800 })}
        {text(ox, rowY(v, O, 1, bl), s.order.length > 0 ? fill(labels.order, { o: s.order.map(pName).join(' > ') }) : labels.noOrder, { color: s.order.length > 0 ? GREEN : MUTED, weight: 800 })}
        {stuckShown ? text(ox, rowY(v, O, 2, bl), fill(labels.stuck, { k: r.stuck.map(pName).join(', ') }), { color: RED, weight: 800 }) : null}
      </g>
      {ring('sira', O)}
    </>
  );

  // Sonuç satırı: o anki olay.
  const R = v.result;
  const ev = see.event;
  const current = ev ? fill(labels.acts[ev.act], { p: (ev.proc ?? 0) + 1, x: ask ? ask.amount[0] : 0 }) : labels.start;
  const result = (
    <g pointerEvents="none">
      <rect x={R[0]} y={R[2]} width={R[1] - R[0]} height={R[3] - R[2]} rx={8} fill="#fff" stroke="#d8d5ce" />
      {text(R[0] + v.pad, (R[2] + R[3]) / 2 + (fs - 1) / 3, current, { color: ev ? (ACT_COLOR[ev.act] ?? INK) : MUTED, weight: 800 })}
    </g>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {table}
        {vectors}
        {orderBox}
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
