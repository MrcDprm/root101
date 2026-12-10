import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ATTACK_AT,
  DEFENSES,
  frameAt,
  has,
  outcome,
  PILLARS,
  RESULT_AT,
  type Attack,
  type Defense,
  type Pillar,
  type PillarState,
  type Received,
  type Stage,
  type UcluLayout,
} from '@/lib/uclu.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f3f1ec';
const LINE = '#56606b';
const BAD = '#b23a2b';
const GOOD = '#2d7a4b';
const ATTACKER = '#7a3b8f';
// İlke durumlarının renkleri: yazı ve zemin.
const STATE: Record<PillarState, { readonly ink: string; readonly tint: string }> = {
  saglam: { ink: '#4b5560', tint: '#ffffff' },
  bozuldu: { ink: BAD, tint: '#f6dcd6' },
  korundu: { ink: GOOD, tint: '#dcefe2' },
};

type Labels = {
  readonly title: string;
  readonly attack: string;
  readonly noAttack: string;
  readonly attacks: Readonly<Record<Attack, string>>;
  readonly pillars: Readonly<Record<Pillar, string>>;
  readonly states: Readonly<Record<PillarState, string>>;
  readonly doctor: string;
  readonly server: string;
  readonly attacker: string;
  readonly patient: string;
  readonly dose: string;
  readonly waiting: string;
  readonly received: Readonly<Record<Received, string>>;
  readonly serverDown: string;
  readonly serverBackup: string;
  readonly seen: {
    readonly idle: string;
    readonly listen: string;
    readonly readPlain: string;
    readonly readCipher: string;
    readonly changePlain: string;
    readonly changeCipher: string;
    readonly flood: string;
  };
  readonly packetPlain: string;
  readonly packetChanged: string;
  readonly packetCipher: string;
  readonly packetCipherChanged: string;
  readonly mac: string;
  readonly defenses: Readonly<Record<Defense, string>>;
  readonly on: string;
  readonly off: string;
  readonly result: Readonly<Record<Received, string>>;
};

// Sahnede seçilebilen parçalar: ilkeler, doktor, saldırgan, sunucu ve önlemler.
export const UCLU_PARTS = ['ilkeler', 'doktor', 'saldirgan', 'sunucu', 'onlemler'] as const;

// Kayıt sunucudan çıkar ve hattın üstünde doktora kayar. Yolun ortasında saldırgan dinler, kaydı değiştirir ya da
// sunucuya sahte istekler yağdırır. Üstte üç ilkenin kartı kayıt vardıktan sonra durumunu gösterir; altta açık olan
// önlemler ve doktorun eline geçenin özeti.
export default function UcluSahnesi({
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
  layout: UcluLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  // Sonuç adımında her şey baştan son halindedir.
  const q = st.id === 'sonuc' ? 1 : f.q;
  const attacked = q >= ATTACK_AT;
  const done = q >= RESULT_AT;
  const enc = has(p, 'sifreleme');
  const mac = has(p, 'mac');
  const down = p.attack === 'engelleme' && !has(p, 'yedek');

  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, x: number, y: number, w: number, h: number) =>
    sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={7} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;

  const head = (
    <g pointerEvents="none" fontFamily={UI}>
      <text x={v.labelX} y={v.headY} fontSize={fs} fontWeight={800} fill={INK}>
        {labels.title}
      </text>
      <text x={v.width - v.labelX} y={v.headY} textAnchor="end" fontSize={fs - 1} fontWeight={700} fill={p.attack === 'yok' ? MUTED : ATTACKER}>
        {p.attack === 'yok' ? labels.noAttack : fill(labels.attack, { a: labels.attacks[p.attack] })}
      </text>
    </g>
  );

  // Üç ilke kartı yan yana; durum kayıt vardıktan sonra görünür.
  const [py0, py1] = v.pillars;
  const rowW = v.width - 2 * v.labelX;
  const cardW = (rowW - 2 * 8) / 3;
  const pillars = (
    <>
      {pick('ilkeler', <rect x={v.labelX} y={py0} width={rowW} height={py1 - py0} rx={6} fill="transparent" />)}
      <g pointerEvents="none" fontFamily={UI}>
        {PILLARS.map((x, i) => {
          const state: PillarState = done ? o.pillars[x] : 'saglam';
          const c = STATE[state];
          const cx = v.labelX + i * (cardW + 8);
          return (
            <g key={x}>
              <rect x={cx} y={py0} width={cardW} height={py1 - py0} rx={6} fill={c.tint} stroke={state === 'saglam' ? '#d6d3cb' : c.ink} strokeWidth={state === 'saglam' ? 1 : 1.6} />
              <text x={cx + 8} y={py0 + fs + (narrow ? 2 : 6)} fontSize={fs} fontWeight={800} fill={INK}>
                {labels.pillars[x]}
              </text>
              <text x={cx + 8} y={py1 - (narrow ? 6 : 10)} fontSize={fs - 1} fontWeight={700} fill={c.ink}>
                {labels.states[state]}
              </text>
            </g>
          );
        })}
      </g>
      {ring('ilkeler', v.labelX, py0, rowW, py1 - py0)}
    </>
  );

  // Doktor ve sunucu kutuları; kutuların içinde ad, hasta ve son satırda durum.
  const [by0, by1] = v.boxes;
  const [dx0, dx1] = v.doctor;
  const [sx0, sx1] = v.server;
  const lineH = fs + (narrow ? 3 : 6);
  const box = (id: string, x0: number, x1: number, name: string, rows: { text: string; color: string; strong?: boolean }[], extra?: ReactNode) => (
    <>
      {pick(id, <rect x={x0} y={by0} width={x1 - x0} height={by1 - by0} rx={8} fill="#fff" stroke="#d6d3cb" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={x0 + 8} y={by0 + fs + 6} fontSize={fs} fontWeight={800} fill={INK}>
          {name}
        </text>
        {rows.map((r, i) => (
          <text key={i} x={x0 + 8} y={by0 + fs + 6 + (i + 1) * lineH + (narrow ? 2 : 6)} fontSize={fs - 1} fontWeight={r.strong ? 800 : 600} fill={r.color} fontFamily={i === 0 ? UI : MONO}>
            {r.text}
          </text>
        ))}
        {extra}
      </g>
      {ring(id, x0, by0, x1 - x0, by1 - by0)}
    </>
  );

  // Kayıt sunucudan çıkıp yolun %80'inde doktora varır. Sunucu boğulmuşsa hiç çıkmaz.
  const arrive = 0.8;
  const arrived = !down && q >= arrive;
  const got: { text: string; color: string; strong?: boolean } = !arrived
    ? done && down
      ? { text: labels.received.ulasmadi, color: BAD, strong: true }
      : { text: labels.waiting, color: MUTED }
    : { text: labels.received[o.received], color: o.received === 'dogru' ? GOOD : BAD, strong: true };
  const doctor = box('doktor', dx0, dx1, labels.doctor, [{ text: labels.patient, color: MUTED }, got]);

  const serverRows: { text: string; color: string; strong?: boolean }[] = [
    { text: labels.patient, color: MUTED },
    { text: labels.dose, color: INK },
  ];
  if (p.attack === 'engelleme' && attacked) serverRows.push(down ? { text: labels.serverDown, color: BAD, strong: true } : { text: labels.serverBackup, color: GOOD, strong: true });
  const server = box('sunucu', sx0, sx1, labels.server, serverRows);

  // Hat; şifreleme açıksa hattın ortasında bir kilit.
  const ly = v.lineY;
  const midX = (dx1 + sx0) / 2;
  const lock = enc ? (
    <g pointerEvents="none" transform={`translate(${midX - 6}, ${ly - (narrow ? 22 : 26)})`}>
      <path d="M 2.5 7 V 4.5 a 3.5 3.5 0 0 1 7 0 V 7" fill="none" stroke={GOOD} strokeWidth={1.6} />
      <rect x={0} y={7} width={12} height={9} rx={2} fill={GOOD} />
    </g>
  ) : null;

  // Kaydın kutucuğu: şifreliyse baytlar, değiştirildiyse kırmızı; bütünlük kodu açıksa yanında MAC etiketi.
  const pw = narrow ? 40 : 50;
  const ph = narrow ? 16 : 20;
  const t = Math.min(1, q / arrive);
  const px = sx0 - pw - 4 - t * (sx0 - dx1 - pw - 8);
  const changed = p.attack === 'degistirme' && attacked;
  const packetText = enc ? (changed ? labels.packetCipherChanged : labels.packetCipher) : changed ? labels.packetChanged : labels.packetPlain;
  const packet = down ? null : (
    <g pointerEvents="none" fontFamily={MONO}>
      <rect x={px} y={ly - ph / 2} width={pw} height={ph} rx={4} fill={changed ? '#f6dcd6' : enc ? '#e3efe6' : '#fff'} stroke={changed ? BAD : LINE} strokeWidth={1.4} />
      <text x={px + pw / 2} y={ly + fs * 0.35} textAnchor="middle" fontSize={fs - 2} fontWeight={700} fill={changed ? BAD : INK}>
        {packetText}
      </text>
      {mac && (
        <text x={px + pw / 2} y={ly + ph / 2 + fs - 1} textAnchor="middle" fontSize={fs - 4} fontWeight={800} fill={GOOD}>
          {labels.mac}
        </text>
      )}
    </g>
  );

  // Saldırgan: hattın altında; dinlerken ve değiştirirken hatta kesikli bir uçla bağlıdır, engellerken sunucuya sahte
  // istekler gönderir.
  const [ax0, ax1, ay0, ay1] = v.attacker;
  const acx = (ax0 + ax1) / 2;
  const onLine = p.attack === 'dinleme' || p.attack === 'degistirme';
  const seenText =
    p.attack === 'yok'
      ? labels.seen.idle
      : p.attack === 'engelleme'
        ? labels.seen.flood
        : !attacked
          ? labels.seen.listen
          : p.attack === 'dinleme'
            ? enc
              ? labels.seen.readCipher
              : labels.seen.readPlain
            : enc
              ? labels.seen.changeCipher
              : labels.seen.changePlain;
  // Sahte istekler saldırganın ucundan hatta çıkar ve hat boyunca sunucuya akar.
  const up = ay0 - ly;
  const across = sx0 - acx;
  const flood =
    p.attack === 'engelleme'
      ? Array.from({ length: 10 }, (_, i) => {
          const d = ((q * 3 + i / 10) % 1) * (up + across);
          const x = d < up ? acx : acx + (d - up);
          const y = d < up ? ay0 - d : ly;
          return <circle key={i} cx={x} cy={y} r={narrow ? 2.4 : 3} fill={ATTACKER} opacity={0.8} />;
        })
      : null;
  const attacker = (
    <>
      {pick('saldirgan', <rect x={ax0} y={ay0} width={ax1 - ax0} height={ay1 - ay0} rx={8} fill={p.attack === 'yok' ? '#f7f6f2' : '#f3e8f6'} stroke={p.attack === 'yok' ? '#d6d3cb' : ATTACKER} strokeDasharray={p.attack === 'yok' ? '3 3' : undefined} />)}
      <g pointerEvents="none" fontFamily={UI}>
        {(onLine || p.attack === 'engelleme') && <line x1={acx} y1={ay0} x2={acx} y2={onLine ? ly + ph / 2 + 2 : ly} stroke={ATTACKER} strokeWidth={1.4} strokeDasharray="4 3" />}
        <text x={ax0 + 8} y={ay0 + fs + 6} fontSize={fs} fontWeight={800} fill={p.attack === 'yok' ? MUTED : ATTACKER}>
          {labels.attacker}
        </text>
        <text x={ax0 + 8} y={ay0 + fs + 6 + lineH + (narrow ? 2 : 6)} fontSize={fs - 1} fontWeight={700} fill={p.attack === 'yok' ? MUTED : INK} fontFamily={MONO}>
          {seenText}
        </text>
        {flood}
      </g>
      {ring('saldirgan', ax0, ay0, ax1 - ax0, ay1 - ay0)}
    </>
  );

  // Önlemler: üç kutucuk, açık olan renkli.
  const [dy0, dy1] = v.defenses;
  const defenses = (
    <>
      {pick('onlemler', <rect x={v.labelX} y={dy0} width={rowW} height={dy1 - dy0} rx={6} fill="transparent" />)}
      <g pointerEvents="none" fontFamily={UI}>
        {DEFENSES.map((d, i) => {
          const on = has(p, d);
          const cx = v.labelX + i * (cardW + 8);
          return (
            <g key={d}>
              <rect x={cx} y={dy0} width={cardW} height={dy1 - dy0} rx={6} fill={on ? '#dcefe2' : '#fff'} stroke={on ? GOOD : '#d6d3cb'} strokeWidth={on ? 1.6 : 1} />
              <text x={cx + 8} y={dy0 + fs + (narrow ? 2 : 6)} fontSize={fs - 1} fontWeight={800} fill={INK}>
                {labels.defenses[d]}
              </text>
              <text x={cx + 8} y={dy1 - (narrow ? 5 : 9)} fontSize={fs - 2} fontWeight={700} fill={on ? GOOD : MUTED}>
                {on ? labels.on : labels.off}
              </text>
            </g>
          );
        })}
      </g>
      {ring('onlemler', v.labelX, dy0, rowW, dy1 - dy0)}
    </>
  );

  const result = done ? (
    <text x={v.width / 2} y={v.resultY} textAnchor="middle" fontFamily={UI} fontSize={fs} fontWeight={800} fill={o.received === 'dogru' ? GOOD : BAD} pointerEvents="none">
      {labels.result[o.received]}
    </text>
  ) : null;

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {head}
        {pillars}
        <line x1={dx1} y1={ly} x2={sx0} y2={ly} stroke={LINE} strokeWidth={narrow ? 1.6 : 2} pointerEvents="none" />
        {lock}
        {doctor}
        {server}
        {attacker}
        {packet}
        {defenses}
        {result}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
