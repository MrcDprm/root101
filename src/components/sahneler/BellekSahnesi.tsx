import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import { addrGeometry, chartGeometry, memoryGeometry, mmuGeometry, traceGeometry, type Box, type Mark, type MemFrame, type MemLayout, type SceneLabels, type Txt } from '@/lib/bellek.ts';
import { fill } from '@/i18n/ui.ts';
import { localNumbers } from '@/lib/deney.ts';
import { THREAD_COLOR } from './ParcacikSahnesi.tsx';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#d8d5ce';

// Sahnede seçilebilen parçalar: adres, çeviri birimi, fiziksel bellek ve erişim kaydı.
export const MEM_PARTS = ['adres', 'mmu', 'bellek', 'kayit'] as const;

// Sahipler: ilki işletim sistemi ya da çekirdek, gri; sonrakiler süreçler ya da kesimler, iş parçacığı renklerinde.
export const MEM_COLOR = [{ line: '#5d6670', fill: '#e9e7e2' }, THREAD_COLOR[0], THREAD_COLOR[1], THREAD_COLOR[2], { line: '#a3366e', fill: '#f6e0eb' }] as const;
// Sonuçların renkleri: yeşil başarı, kehribar TLB ıskası, kırmızı hata ve tuzak, mavi yeni yüklenen.
export const MARK_COLOR: Readonly<Record<Exclude<Mark, null>, { line: string; fill: string }>> = {
  ok: { line: '#2d7a4b', fill: '#dcefe2' },
  hit: { line: '#2d7a4b', fill: '#dcefe2' },
  miss: { line: '#8a5a00', fill: '#fbefd5' },
  fault: { line: '#b3261e', fill: '#f9dedc' },
  trap: { line: '#b3261e', fill: '#f9dedc' },
  new: { line: HIGHLIGHT, fill: '#dde8f8' },
  gone: { line: '#4a4f57', fill: '#e6e4df' },
};

// Anahtarı sahne yazılarında bulur: adres.baslik gibi noktalı yol. Ondalık sayılar Türkçede virgülle yazılır.
// @ ile başlayan düz metin bir sahne yazısının yoludur; dile göre değişen adlar, örneğin kök sertifikasının adı, hesapta
// olduğu gibi kalıp yalnız burada çevrilir.
export function sayMem(labels: SceneLabels, t: Txt): string {
  if (typeof t === 'string') return t.startsWith('@') ? sayMem(labels, { key: t.slice(1) }) : t;
  const value = t.key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], labels);
  return typeof value === 'string' ? localNumbers(fill(value, Object.fromEntries(Object.entries(t.vars ?? {}).map(([k, v]) => [k, typeof v === 'string' ? sayMem(labels, v) : v]))), labels.lang) : t.key;
}

// Bellek yönetimi ünitesinin ortak sahnesi. Solda üstte işlemcinin ürettiği adres ve alanları, sağda üstte çeviri
// birimi ve tablosu; bu adımda bakılan satır sonucun renginde. Ortada fiziksel bellek, gerekirse disk. Altta adım adım
// erişim kaydı, durum satırı ve sayaçlar.
export default function BellekSahnesi({
  frame: f,
  fade,
  selection,
  title,
  layout: v,
  labels,
  foot,
}: {
  frame: MemFrame;
  fade: number;
  selection: Selection;
  title: string;
  layout: MemLayout;
  labels: SceneLabels;
  foot: string;
}) {
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const say = (t: Txt) => sayMem(labels, t);
  const owner = (i: number | null) => (i === null ? null : MEM_COLOR[i % MEM_COLOR.length]!);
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
  const panel = (pid: string, b: Box) => pick(pid, <rect x={b[0]} y={b[2]} width={b[1] - b[0]} height={b[3] - b[2]} rx={10} fill="#fff" stroke={LINE} />);
  const markColor = (m: Mark) => (m ? MARK_COLOR[m] : null);

  // Adres.
  const A = v.addr;
  const ag = addrGeometry(v, f.addr.fields.map((x) => say(x.value)));
  const fieldTone = ['#2f6f8f', '#2d7a4b', INK] as const;
  const resultColor = markColor(f.addr.mark)?.line ?? INK;
  const addr = (
    <>
      {panel('adres', A)}
      <g pointerEvents="none">
        {text(ag.x, ag.titleY, say(f.addr.title), { weight: 800 })}
        {f.addr.op ? text(ag.x, ag.opY, say(f.addr.op), { size: fs - 2, color: MUTED }) : null}
        {f.addr.fields.map((fl, k) => {
          const x = ag.fieldX(k);
          const fw = ag.fieldW(k);
          const tone = fieldTone[fl.tone];
          return (
            <g key={k}>
              <rect x={x} y={ag.fieldTop} width={fw} height={ag.fieldH} rx={5} fill="#fff" stroke={tone} strokeWidth={1.3} />
              {text(x + 4, ag.fieldTop + fs - 3, say(fl.name), { size: fs - 4, color: tone, weight: 700 })}
              {text(x + fw / 2, ag.fieldTop + ag.fieldH - 5, say(fl.value), { size: fs - 1, color: tone, mono: true, anchor: 'middle', weight: 800 })}
            </g>
          );
        })}
        {f.addr.result ? text(ag.x, ag.resultY, say(f.addr.result), { size: fs - 2, color: resultColor, mono: true, weight: 800 }) : null}
      </g>
      {ring('adres', A)}
    </>
  );

  // Çeviri birimi ve tablosu.
  const M = v.mmu;
  const mg = mmuGeometry(v, f.mmu.cols.length);
  const hitColor = markColor(f.mmu.mark);
  const mmu = (
    <>
      {panel('mmu', M)}
      <g pointerEvents="none">
        {text(mg.x, mg.titleY, say(f.mmu.title), { weight: 800 })}
        {f.mmu.cols.map((c, k) => (
          <g key={k}>{text(mg.x + k * mg.colW + 4, mg.rowY(0), say(c), { size: fs - 3, color: MUTED })}</g>
        ))}
        {f.mmu.rows.map((row, r) => {
          const y = mg.rowY(r + 1);
          const hit = f.mmu.hit === r && hitColor;
          return (
            <g key={r}>
              {hit ? <rect x={mg.x} y={y - fs + 1} width={mg.w} height={v.lineH - 1} rx={3} fill={hitColor.fill} stroke={hitColor.line} /> : null}
              {row.map((c, k) => (
                <g key={k}>{text(mg.x + k * mg.colW + 4, y, say(c), { size: fs - 2, mono: true, weight: hit ? 800 : 600, color: hit ? hitColor.line : INK })}</g>
              ))}
            </g>
          );
        })}
        {f.mmu.note ? text(mg.x, mg.noteY, say(f.mmu.note), { size: fs - 2, color: hitColor?.line ?? MUTED, weight: 700 }) : null}
      </g>
      {ring('mmu', M)}
    </>
  );

  // Disk kafasının yolu: solda silindir sınırları, her noktanın üstünde silindir numarası; başa dönüş kesik çizgi.
  const headChart = (c: NonNullable<MemFrame['memory']['chart']>) => {
    const g = chartGeometry(v, c.slots);
    const pts = c.points.map((p, i) => ({ ...p, x: g.px(i), y: g.py(p.at, c.max) }));
    return (
      <g pointerEvents="none">
        {text(g.x, g.top + (fs - 3) / 3, 0, { size: fs - 3, color: MUTED, mono: true })}
        {text(g.x, g.bottom + (fs - 3) / 3, c.max, { size: fs - 3, color: MUTED, mono: true })}
        <line x1={g.cellsX} y1={g.top} x2={g.cellsX} y2={g.bottom} stroke={LINE} />
        {pts.slice(1).map((p, i) => (
          <line key={i} x1={pts[i]!.x} y1={pts[i]!.y} x2={p.x} y2={p.y} stroke={p.jump ? MUTED : INK} strokeWidth={1.4} strokeDasharray={p.jump ? '4 3' : undefined} />
        ))}
        {pts.map((p, i) => {
          const m = markColor(p.mark);
          const last = i === pts.length - 1;
          // Komşuya giden çizgi etiketin yarı genişliğinde 4 pikselden çok yükseliyorsa etiketin üstünden geçer;
          // komşulardan biri yukarıda, hiçbiri aşağıda değilse etiket noktanın altına yazılır.
          const half = (String(p.at).length * (fs - 3) * 0.6) / 2 + 1;
          const near = [pts[i - 1], pts[i + 1]].filter((q) => q !== undefined);
          const below = near.some((q) => ((p.y - q.y) * half) / g.stepW > 4) && !near.some((q) => ((q.y - p.y) * half) / g.stepW > 4);
          return (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={last ? 3.6 : 2.6} fill={m?.fill ?? '#fff'} stroke={m?.line ?? INK} strokeWidth={last ? 2 : 1.2} />
              {text(p.x, below ? p.y + 5 + (fs - 3) * 0.8 : p.y - 5, p.at, { size: fs - 3, mono: true, anchor: 'middle', color: m?.line ?? MUTED })}
            </g>
          );
        })}
      </g>
    );
  };

  // Fiziksel bellek.
  const B = v.memory;
  const bg = memoryGeometry(v, f.memory.rows.length);
  const memory = (
    <>
      {panel('bellek', B)}
      <g pointerEvents="none">
        {text(bg.x, bg.titleY, say(f.memory.title), { weight: 800 })}
        {f.memory.rows.map((row, r) => {
          const top = bg.rowTop(r);
          const total = row.cells.reduce((s, c) => s + c.w, 0);
          let x = bg.cellsX;
          return (
            <g key={r}>
              {text(bg.x, top + bg.rowH / 2 + (fs - 3) / 3, say(row.label), { size: fs - 3, color: MUTED, weight: 800 })}
              {row.cells.map((c, k) => {
                const w = (c.w / total) * bg.cellsW;
                const cx = x;
                x += w;
                const o = owner(c.owner);
                const m = markColor(c.mark);
                const gone = c.mark === 'gone';
                if (c.hidden) return null;
                return (
                  <g key={k}>
                    <rect
                      x={cx + 1}
                      y={top}
                      width={Math.max(1, w - 2)}
                      height={bg.rowH}
                      rx={3}
                      fill={gone ? MARK_COLOR.gone.fill : (o?.fill ?? m?.fill ?? '#fbfaf7')}
                      stroke={m?.line ?? o?.line ?? '#c9c5bc'}
                      strokeWidth={m && !gone ? 2.2 : 1}
                      strokeDasharray={o || (m && !gone) ? undefined : '3 2'}
                    />
                    {say(c.text) ? text(cx + w / 2, top + bg.rowH / 2 + (fs - 3) / 3, say(c.text), { size: fs - 3, mono: true, anchor: 'middle', color: o?.line ?? MUTED, weight: 700 }) : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
      {f.memory.chart ? headChart(f.memory.chart) : null}
      {ring('bellek', B)}
    </>
  );

  // Erişim kaydı.
  const T = v.trace;
  const tg = traceGeometry(v, f.trace.slots);
  const status = f.summary ? say(f.summary) : f.event ? say(f.event) : fill(labels.start, {});
  const trace = (
    <>
      {panel('kayit', T)}
      <g pointerEvents="none">
        {text(tg.x, tg.statusY, status, { weight: 800, color: f.done ? MARK_COLOR.ok.line : INK })}
        {Array.from({ length: f.trace.slots }, (_, k) => {
          const it = f.trace.items[k];
          const x = tg.x + k * (tg.chipW + tg.gap);
          const m = markColor(it?.mark ?? null);
          const current = it && k === f.trace.items.length - 1;
          return (
            <g key={k}>
              <rect
                x={x}
                y={tg.chipTop}
                width={tg.chipW}
                height={tg.chipH}
                rx={4}
                fill={it ? (m?.fill ?? '#fff') : '#fbfaf7'}
                stroke={it ? (m?.line ?? '#c9c5bc') : '#d8d5ce'}
                strokeWidth={current ? 2.2 : 1}
                strokeDasharray={it ? undefined : '3 2'}
              />
              {it ? text(x + tg.chipW / 2, tg.chipTop + tg.chipH / 2 + (fs - 2) / 3, say(it.text), { size: fs - 2, mono: true, anchor: 'middle', color: m?.line ?? INK, weight: 800 }) : null}
            </g>
          );
        })}
        {f.trace.stats.map((s, k) => (
          <g key={k}>{text(tg.x, tg.statY(k), say(s), { size: fs - 2, color: MUTED, weight: 700 })}</g>
        ))}
      </g>
      {ring('kayit', T)}
    </>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={fade}>
        {addr}
        {mmu}
        {memory}
        {trace}
        <text x={narrow ? 8 : 14} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
          {foot}
        </text>
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
