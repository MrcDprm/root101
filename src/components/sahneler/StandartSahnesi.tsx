import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  CONTROLS,
  frameAt,
  markerAt,
  PHASE_OF,
  PHASES,
  recordAt,
  recordOf,
  recordY,
  tagAt,
  tagOf,
  textWidth,
  THEME_COUNTS,
  THEME_OF,
  THEMES,
  titleY,
  type Control,
  type Incident,
  type Outcome,
  type Phase,
  type Show,
  type Stage,
  type StandartLayout,
  type Tag,
  type Theme,
} from '@/lib/standart.ts';

const MUTED = '#5d6670';
const FAINT = '#b7b3aa';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
const WARN = '#9a6a12';
// Ek A temalarının renkleri; satırın solundaki çizgi ve tema etiketi bu renktedir.
export const THEME_COLORS: Readonly<Record<Theme, string>> = { kurumsal: '#5a5fa8', insan: '#b0662e', fiziksel: '#4a7f55', teknolojik: '#2a7396' };
const TAG_COLORS: Readonly<Record<Exclude<Tag, null>, string>> = {
  secildi: INK,
  secilmedi: FAINT,
  eksik: BAD,
  eklendi: GOOD,
  onler: GOOD,
  azaltir: WARN,
  etkisiz: MUTED,
};

type Box = readonly [number, number, number, number];
type Labels = {
  readonly cycle: string;
  readonly center: string;
  readonly phases: Readonly<Record<Phase, string>>;
  readonly controlsTitle: string;
  readonly themes: Readonly<Record<Theme, string>>;
  readonly controls: Readonly<Record<Control, string>>;
  readonly tags: Readonly<Record<Exclude<Tag, null>, string>>;
  readonly record: string;
  readonly empty: string;
  readonly keys: Readonly<Record<'olay' | 'eksik' | 'onlem' | 'sonuc' | 'belge', string>>;
  readonly incidents: Readonly<Record<Incident, string>>;
  readonly outcomes: Readonly<Record<Outcome, string>>;
  readonly cert: string;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: döngü, kontroller ve olay kaydı.
export const STANDART_PARTS = ['dongu', 'kontroller', 'kayit'] as const;

// Döngünün dört kutusu saat yönünde: Planla sol üst, Uygula sağ üst, Kontrol et sağ alt, Önlem al sol alt.
export function tiles(v: StandartLayout) {
  const [x0, x1, , y1] = v.cycle;
  const gap = v.width < 500 ? 8 : 12;
  const top = titleY(v, v.cycle) + (v.width < 500 ? 6 : 10);
  const w = (x1 - x0 - 2 * v.pad - gap) / 2;
  const h = (y1 - v.pad - top - gap) / 2;
  const at = (col: number, row: number) => ({ x: x0 + v.pad + col * (w + gap), y: top + row * (h + gap), w, h });
  return [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
}
// Tema etiketleri soldan sağa dizilir, sığmayan alt satıra geçer.
export function chipLayout(themes: Readonly<Record<Theme, string>>, v: StandartLayout) {
  const [x0, x1] = v.controls;
  const fs = v.font - 2;
  const gap = 6;
  let x = x0 + v.pad;
  let y = titleY(v, v.controls) + 6;
  return THEMES.map((t) => {
    const w = textWidth(`${themes[t]} ${THEME_COUNTS[t]}`, fs) + (v.width < 500 ? 10 : 14);
    if (x + w > x1 - v.pad) {
      x = x0 + v.pad;
      y += v.chipH + gap;
    }
    const chip = { theme: t, x, y, w, h: v.chipH };
    x += w + gap;
    return chip;
  });
}
// Kontrol satırının y'si: etiketlerin altından başlar.
export function controlY(v: StandartLayout, chipsBottom: number, k: number) {
  return chipsBottom + (v.width < 500 ? 6 : 10) + v.font + k * v.lineH;
}

// Solda PUKÖ döngüsü: dört kutu, aralarında oklar ve bir işaret; etkin adım koyu görünür. Sağda Ek A: dört tema ve
// altı kontrol, her birinin bu adımdaki etiketi. Altta olay kaydı. Telefonda döngü ve kayıt yan yana, kontroller alttadır.
export default function StandartSahnesi({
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
  layout: StandartLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, b: Box) =>
    sel === id ? <rect x={b[0] - 3} y={b[2] - 3} width={b[1] - b[0] + 6} height={b[3] - b[2] + 6} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;
  const panel = (id: string, b: Box) => pick(id, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke="#d8d5ce" />);

  // Döngü: kutular, aralarında oklar, ortada BGYS ve işaret.
  const T = tiles(v);
  const active = PHASE_OF[st.show];
  const certified = st.show === 'belge';
  const m = markerAt(f);
  // İşaretin her kutudaki yeri: ortadaki daireden uzağa, dış yana ve adım adından uzağa kaymış.
  const centerOf = (k: number) => {
    const t = T[k]!;
    const out = k === 0 || k === 3 ? -1 : 1;
    const away = k < 2 ? 1 : -1;
    return { x: t.x + t.w / 2 + out * t.w * 0.2, y: t.y + t.h / 2 + away * t.h * 0.1 };
  };
  const marker = (() => {
    if (m === null) return null;
    const a = Math.floor(m) % 4;
    const b = (a + 1) % 4;
    const t = m - Math.floor(m);
    const A = centerOf(a);
    const B = centerOf(b);
    return { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t };
  })();
  const mid = { x: (T[0]!.x + T[1]!.x + T[1]!.w) / 2, y: (T[0]!.y + T[3]!.y + T[3]!.h) / 2 };
  const hub = narrow ? 17 : 26;
  // Kutular arasındaki oklar: Planla'dan Uygula'ya sağa, Uygula'dan Kontrol et'e aşağı, sonra sola ve yukarı.
  const arrow = (k: number) => {
    const a = T[k]!;
    const s = narrow ? 3.5 : 5;
    const p =
      k === 0
        ? { x: (a.x + a.w + T[1]!.x) / 2, y: a.y + 9, d: 'r' }
        : k === 1
          ? { x: a.x + a.w - 9, y: (a.y + a.h + T[2]!.y) / 2, d: 'd' }
          : k === 2
            ? { x: (T[3]!.x + T[3]!.w + a.x) / 2, y: a.y + a.h - 9, d: 'l' }
            : { x: a.x + 9, y: (T[0]!.y + T[0]!.h + a.y) / 2, d: 'u' };
    const pts =
      p.d === 'r'
        ? `${p.x - s},${p.y - s} ${p.x + s},${p.y} ${p.x - s},${p.y + s}`
        : p.d === 'd'
          ? `${p.x - s},${p.y - s} ${p.x},${p.y + s} ${p.x + s},${p.y - s}`
          : p.d === 'l'
            ? `${p.x + s},${p.y - s} ${p.x - s},${p.y} ${p.x + s},${p.y + s}`
            : `${p.x - s},${p.y + s} ${p.x},${p.y - s} ${p.x + s},${p.y + s}`;
    return <polygon key={`ok${k}`} points={pts} fill={MUTED} />;
  };
  const cycle = (
    <>
      {panel('dongu', v.cycle)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={v.cycle[0] + v.pad} y={titleY(v, v.cycle)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.cycle}
        </text>
        {PHASES.map((ph, k) => {
          const t = T[k]!;
          const on = ph === active;
          return (
            <g key={ph}>
              <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={8} fill={on ? INK : certified ? '#e4efe7' : '#f6f5f2'} stroke={certified ? GOOD : on ? INK : '#d8d5ce'} />
              <text
                x={t.x + t.w / 2}
                y={k < 2 ? t.y + (narrow ? 15 : 22) : t.y + t.h - (narrow ? 8 : 12)}
                textAnchor="middle"
                fontSize={fs - 1}
                fontWeight={800}
                fill={on ? '#fff' : INK}
              >
                {labels.phases[ph]}
              </text>
            </g>
          );
        })}
        {[0, 1, 2, 3].map(arrow)}
        <circle cx={mid.x} cy={mid.y} r={hub} fill="#fff" stroke={certified ? GOOD : '#d8d5ce'} strokeWidth={certified ? 2 : 1} />
        <text x={mid.x} y={mid.y + (fs - 2) * 0.36} textAnchor="middle" fontSize={fs - 2} fontWeight={800} fill={certified ? GOOD : INK}>
          {labels.center}
        </text>
        {marker && <circle cx={marker.x} cy={marker.y} r={narrow ? 4 : 6} fill={HIGHLIGHT} stroke="#fff" strokeWidth={2} />}
      </g>
      {ring('dongu', v.cycle)}
    </>
  );

  // Kontroller: başlık, tema etiketleri ve beş satır. Deneyde eklenen kontrolün önünde artı işareti vardır.
  const chips = chipLayout(labels.themes, v);
  const chipsBottom = Math.max(...chips.map((c) => c.y + c.h));
  const [cx0, cx1] = v.controls;
  const lab = st.lab && st.show !== 'olay';
  const controls = (
    <>
      {panel('kontroller', v.controls)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={cx0 + v.pad} y={titleY(v, v.controls)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.controlsTitle}
        </text>
        {chips.map((c) => (
          <g key={c.theme}>
            <rect x={c.x} y={c.y} width={c.w} height={c.h} rx={c.h / 2} fill="#fff" stroke={THEME_COLORS[c.theme]} />
            <text x={c.x + c.w / 2} y={c.y + c.h / 2 + (fs - 2) * 0.36} textAnchor="middle" fontSize={fs - 2} fontWeight={700} fill={THEME_COLORS[c.theme]}>
              {`${labels.themes[c.theme]} ${THEME_COUNTS[c.theme]}`}
            </text>
          </g>
        ))}
        {CONTROLS.map((c, k) => {
          const y = controlY(v, chipsBottom, k);
          const tag = f.step === 0 || f.q >= tagAt(k) ? tagOf(st, c) : tagOf(f.prev, c);
          const mine = lab && c === st.p.control;
          const codeX = cx0 + v.pad + 10;
          const codeW = narrow ? 30 : 40;
          return (
            <g key={c}>
              <rect x={cx0 + v.pad} y={y - fs + 1} width={3} height={fs + 2} rx={1.5} fill={THEME_COLORS[THEME_OF[c]]} />
              <text x={codeX} y={y} fontSize={fs - 1} fontFamily={MONO} fontWeight={700} fill={tag === 'secilmedi' ? FAINT : INK}>
                {c}
              </text>
              <text x={codeX + codeW} y={y} fontSize={fs - 1} fontWeight={mine ? 800 : 600} fill={tag === 'secilmedi' ? FAINT : INK}>
                {mine ? `+ ${labels.controls[c]}` : labels.controls[c]}
              </text>
              {tag && (
                <text x={cx1 - v.pad} y={y} textAnchor="end" fontSize={fs - 1} fontWeight={800} fill={TAG_COLORS[tag]}>
                  {labels.tags[tag]}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {ring('kontroller', v.controls)}
    </>
  );

  // Olay kaydı: satırlar sırayla gelir; kayıt yoksa soluk bir yazı.
  const rows = recordOf(st);
  const before = recordOf(f.prev).length;
  const valueOf = (r: (typeof rows)[number]): { text: string; color: string } => {
    if (r.key === 'olay') return { text: labels.incidents[r.incident], color: BAD };
    if (r.key === 'eksik') return { text: `${r.control} ${labels.controls[r.control]}`, color: BAD };
    if (r.key === 'onlem') return { text: `${r.control} ${labels.controls[r.control]}`, color: GOOD };
    if (r.key === 'sonuc') return { text: labels.outcomes[r.outcome], color: r.outcome === 'onlendi' ? GOOD : r.outcome === 'azaldi' ? WARN : BAD };
    return { text: labels.cert, color: GOOD };
  };
  const rx = v.record[0] + v.pad;
  const record = (
    <>
      {panel('kayit', v.record)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx} y={titleY(v, v.record)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.record}
        </text>
        {rows.length === 0 && (
          <text x={rx} y={recordY(v, 0)} fontSize={fs - 1} fontWeight={600} fill={FAINT}>
            {labels.empty}
          </text>
        )}
        {rows.map((r, k) => {
          // Önceki adımda olan satırlar hemen, yeniler sırayla gelir.
          const fresh = k - Math.min(before, k);
          if (f.step > 0 && k >= before && f.q < recordAt(fresh)) return null;
          const val = valueOf(r);
          return (
            <g key={r.key}>
              <text x={rx} y={recordY(v, k)} fontSize={fs - 1} fontWeight={700} fill={MUTED}>
                {labels.keys[r.key]}
              </text>
              <text x={rx + v.keyCol} y={recordY(v, k)} fontSize={fs - 1} fontWeight={800} fill={val.color}>
                {val.text}
              </text>
            </g>
          );
        })}
      </g>
      {ring('kayit', v.record)}
    </>
  );

  const foot = (
    <text x={v.cycle[0]} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[st.show]}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {cycle}
        {controls}
        {record}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
