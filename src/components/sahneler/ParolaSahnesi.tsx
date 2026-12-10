import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  crack,
  exponentOf,
  fallen,
  frameAt,
  GUESSES,
  METHODS,
  passwordOf,
  resultAt,
  rowAt,
  rowY,
  shortValue,
  textWidth,
  USERS,
  valueChars,
  type Bucket,
  type Method,
  type ParolaLayout,
  type Stage,
  type User,
} from '@/lib/parola.ts';

const MUTED = '#5d6670';
const FAINT = '#b7b3aa';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
const WARN = '#9a6a12';
const SAME = '#f3e2b8';
// Güç çubuğunun sonu: 10 üzeri 24 deneme.
const BAR_MAX = 24;

type Labels = {
  readonly methods: Readonly<Record<Method, string>>;
  readonly db: string;
  readonly leaked: string;
  readonly userCol: string;
  readonly valueCol: string;
  readonly people: Readonly<Record<User, string>>;
  readonly attacker: string;
  readonly idle: string;
  readonly failed: string;
  readonly speeds: Readonly<Record<Method, string>>;
  readonly results: Readonly<Record<'acik' | 'tablo' | Bucket, string>>;
  readonly card: string;
  readonly guesses: string;
  readonly weak: string;
  readonly strong: string;
  readonly foot: Readonly<Record<'bos' | Method, string>>;
};

// Sahnede seçilebilen parçalar: yöntem düğmeleri, veritabanı, saldırgan ve Deniz'in parolası.
export const PAROLA_PARTS = ['yontem', 'veritabani', 'saldirgan', 'parola'] as const;
// Yöntem düğmesinin genişliği yazıdan gelir.
export const chipWidth = (text: string, v: ParolaLayout) => textWidth(text, v.font - 1) + (v.width < 500 ? 16 : 22);

// Üstte dört saklama yolunun düğmesi. Solda sunucunun veritabanı: her kullanıcının saklanan değeri, Web Crypto ile
// hesaplanmış. Sağda sızıntıdan sonra saldırgan: hızı ve her parolayı ne kadar sürede bulduğu, aynı satır hizasında.
// Altta Deniz'in parolası, tahmini deneme sayısı ve güç çubuğu.
export default function ParolaSahnesi({
  stages,
  now,
  selection,
  title,
  layout: v,
  labels,
  values,
}: {
  stages: readonly Stage[];
  now: number;
  selection: Selection;
  title: string;
  layout: ParolaLayout;
  labels: Labels;
  // Kullanıcının saklanan değeri; henüz hesaplanmadıysa yok, hesap hata verdiyse null.
  values: Readonly<Partial<Record<User, string | null>>>;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const sel = selection.selected;
  const fs = v.font;
  const method: Method | null = st.show === 'bos' ? null : p.method;
  const attacked = st.show === 'saldiri';
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, x: number, y: number, w: number, h: number) =>
    sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;
  const box = (b: readonly [number, number, number, number]) => ({ x: b[0], y: b[2], w: b[1] - b[0], h: b[3] - b[2] });

  // Yöntem düğmeleri.
  const [chx, chy, chh, chg] = v.chips;
  const widths = METHODS.map((m) => chipWidth(labels.methods[m], v));
  const chipsW = widths.reduce((a, b) => a + b, 0) + (METHODS.length - 1) * chg;
  // Her düğmenin solu: önceki düğmelerin genişliği ve aralıklar.
  const xs = widths.map((_, k) => chx + widths.slice(0, k).reduce((a, b) => a + b, 0) + k * chg);
  const chips = (
    <>
      {pick('yontem', <rect x={chx - 2} y={chy - 2} width={chipsW + 4} height={chh + 4} rx={8} fill="transparent" />)}
      <g pointerEvents="none" fontFamily={UI}>
        {METHODS.map((m, k) => {
          const on = m === method;
          const x = xs[k]!;
          return (
            <g key={m}>
              <rect x={x} y={chy} width={widths[k]} height={chh} rx={chh / 2} fill={on ? INK : '#fff'} stroke={on ? INK : '#d8d5ce'} />
              <text x={x + widths[k]! / 2} y={chy + chh / 2 + (fs - 1) * 0.36} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={on ? '#fff' : MUTED}>
                {labels.methods[m]}
              </text>
            </g>
          );
        })}
      </g>
      {ring('yontem', chx - 2, chy - 2, chipsW + 4, chh + 4)}
    </>
  );

  // Veritabanı: başlık, sütun adları ve dört satır. Aynı değeri saklayan satırların değeri aynı renkle vurgulanır.
  const D = box(v.db);
  const vx = D.x + v.pad + v.userCol;
  const chars = valueChars(v);
  const shown = USERS.map((u, k) => (method !== null && f.q >= rowAt(k) ? values[u] : undefined));
  const dup = (k: number) => typeof shown[k] === 'string' && shown.some((x, j) => j !== k && x === shown[k]);
  const leakedW = textWidth(labels.leaked, fs - 2) + 12;
  const db = (
    <>
      {pick('veritabani', <rect x={D.x} y={D.y} width={D.w} height={D.h} rx={10} fill="#fff" stroke={attacked ? BAD : '#d8d5ce'} strokeDasharray={attacked ? '5 3' : undefined} />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={D.x + v.pad} y={rowY(v, v.db, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.db}
        </text>
        {attacked && (
          <g>
            <rect x={D.x + D.w - v.pad - leakedW} y={rowY(v, v.db, 0) - fs + 1} width={leakedW} height={fs + 2} rx={3} fill="#f6dcd6" />
            <text x={D.x + D.w - v.pad - leakedW / 2} y={rowY(v, v.db, 0) - 1} textAnchor="middle" fontSize={fs - 2} fontWeight={800} fill={BAD}>
              {labels.leaked}
            </text>
          </g>
        )}
        <text x={D.x + v.pad} y={rowY(v, v.db, 1)} fontSize={fs - 2} fontWeight={700} fill={MUTED}>
          {labels.userCol}
        </text>
        <text x={vx} y={rowY(v, v.db, 1)} fontSize={fs - 2} fontWeight={700} fill={MUTED}>
          {labels.valueCol}
        </text>
        {USERS.map((u, k) => {
          const y = rowY(v, v.db, k + 2);
          const val = shown[k];
          const text =
            val === undefined ? (method === null || f.q < rowAt(k) ? '' : '…') : val === null ? labels.failed : shortValue(p.method, val, chars);
          return (
            <g key={u}>
              <line x1={D.x + v.pad} x2={D.x + D.w - v.pad} y1={y - v.lineH + fs * 0.55} y2={y - v.lineH + fs * 0.55} stroke="#ecebe6" />
              {dup(k) && <rect x={vx - 3} y={y - fs + 1} width={textWidth(text, fs - 2) + 6} height={fs + 2} rx={3} fill={SAME} />}
              <text x={D.x + v.pad} y={y} fontSize={fs - 1} fontWeight={700} fill={INK}>
                {labels.people[u]}
              </text>
              <text x={vx} y={y} fontSize={fs - 2} fontFamily={MONO} fill={val === null ? FAINT : p.method === 'duz' ? BAD : INK}>
                {text}
              </text>
            </g>
          );
        })}
      </g>
      {ring('veritabani', D.x, D.y, D.w, D.h)}
    </>
  );

  // Saldırgan: başlık, hızı ve her kullanıcının satırı hizasında sonucu.
  const A = box(v.attacker);
  const attacker = (
    <>
      {pick('saldirgan', <rect x={A.x} y={A.y} width={A.w} height={A.h} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={A.x + v.pad} y={rowY(v, v.attacker, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.attacker}
        </text>
        <text x={A.x + v.pad} y={rowY(v, v.attacker, 1)} fontSize={fs - 2} fontWeight={700} fill={attacked ? BAD : FAINT}>
          {attacked ? labels.speeds[p.method] : labels.idle}
        </text>
        {attacked &&
          USERS.map((u, k) => {
            if (f.q < resultAt(k)) return null;
            const c = crack(p.method, passwordOf(u, p.deniz));
            const label = c.kind === 'sure' ? labels.results[c.bucket] : labels.results[c.kind];
            const color = fallen(c) ? BAD : c.kind === 'sure' && c.bucket === 'yillar' ? WARN : GOOD;
            const y = rowY(v, v.attacker, k + 2);
            return (
              <g key={u}>
                <text x={A.x + v.pad} y={y} fontSize={fs - 1} fontWeight={600} fill={MUTED}>
                  {labels.people[u]}
                </text>
                <text x={A.x + A.w - v.pad} y={y} textAnchor="end" fontSize={fs - 1} fontWeight={800} fill={color}>
                  {label}
                </text>
              </g>
            );
          })}
      </g>
      {ring('saldirgan', A.x, A.y, A.w, A.h)}
    </>
  );

  // Deniz'in parolası: parola, tahmini deneme sayısı ve güç çubuğu. Çubuk deneme sayısının on üzeri kaçı olduğunu
  // gösterir; rengi seçili yolla parolanın düşüp düşmediğidir.
  const C = box(v.card);
  const narrow = v.width < 500;
  const step = fs + (narrow ? 4 : 10);
  const c0 = C.y + v.pad + fs;
  const e = exponentOf(p.deniz);
  const barY = c0 + step + (narrow ? 7 : 10);
  const barH = narrow ? 7 : 10;
  const barW = C.w - 2 * v.pad;
  const strength = Math.min(1, Math.log10(GUESSES[p.deniz] ?? 1) / BAR_MAX);
  const down = fallen(crack(method ?? 'yavas', p.deniz));
  const cardX = C.x + v.pad + textWidth(labels.card, fs - 1) + 6;
  const card = (
    <>
      {pick('parola', <rect x={C.x} y={C.y} width={C.w} height={C.h} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={C.x + v.pad} y={c0} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
          {labels.card}
        </text>
        <text x={cardX} y={c0} fontSize={fs} fontWeight={800} fontFamily={MONO} fill={INK}>
          {p.deniz}
        </text>
        <text x={C.x + v.pad} y={c0 + step} fontSize={fs - 1} fontWeight={600} fill={INK}>
          {labels.guesses}
          {/* Üs aynı yazının içinde, yukarı kaydırılmış küçük bir parça olarak durur. */}
          <tspan dy={-fs * 0.45} fontSize={fs - 3} fontWeight={800}>
            {e}
          </tspan>
        </text>
        <rect x={C.x + v.pad} y={barY} width={barW} height={barH} rx={barH / 2} fill="#ecebe6" />
        <rect x={C.x + v.pad} y={barY} width={Math.max(barH, barW * strength)} height={barH} rx={barH / 2} fill={method === null ? FAINT : down ? BAD : GOOD} />
        <text x={C.x + v.pad} y={barY + barH + fs - 1} fontSize={fs - 2} fontWeight={700} fill={MUTED}>
          {labels.weak}
        </text>
        <text x={C.x + C.w - v.pad} y={barY + barH + fs - 1} textAnchor="end" fontSize={fs - 2} fontWeight={700} fill={MUTED}>
          {labels.strong}
        </text>
      </g>
      {ring('parola', C.x, C.y, C.w, C.h)}
    </>
  );

  const foot = (
    <text x={chx} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[method ?? 'bos']}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {chips}
        {db}
        {attacker}
        {card}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
