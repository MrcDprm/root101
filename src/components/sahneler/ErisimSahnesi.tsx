import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  aclOf,
  attrsOf,
  decide,
  decisionAt,
  frameAt,
  LEVELS,
  MODELS,
  ROLE_RIGHTS,
  ROLES,
  textWidth,
  userLines,
  userRow,
  USERS,
  type ErisimLayout,
  type Level,
  type Model,
  type Right,
  type Role,
  type Stage,
  type User,
} from '@/lib/erisim.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const FAINT = '#b7b3aa';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const PAPER = '#f2f1ee';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
const FILE = '#8a6a2a';
export const USER_COLORS: Record<User, string> = { ali: '#3a6ea5', ece: '#7a5aa0', can: '#3d8a7a' };

type Labels = {
  readonly models: Readonly<Record<Model, string>>;
  readonly titles: Readonly<Record<Model, string>>;
  readonly noModel: string;
  readonly file: string;
  readonly owner: string;
  readonly label: string;
  readonly levels: Readonly<Record<Level, string>>;
  readonly people: Readonly<Record<User, string>>;
  readonly ownerTag: string;
  readonly roles: Readonly<Record<Role, string>>;
  readonly depts: Readonly<Record<'muhasebe' | 'satis', string>>;
  readonly roleDept: string;
  readonly level: string;
  readonly read: Readonly<Record<'yes' | 'no', string>>;
  readonly write: Readonly<Record<'yes' | 'no', string>>;
  readonly acl: string;
  readonly rights: Readonly<Record<'iki' | 'oku' | 'yok', string>>;
  readonly mac: readonly string[];
  readonly abac: readonly string[];
  readonly time: string;
  readonly times: Readonly<Record<'mesai' | 'gece', string>>;
  readonly place: string;
  readonly places: Readonly<Record<'ofis' | 'ev', string>>;
  readonly foot: Readonly<Record<'bos' | Model, string>>;
};

// Sahnede seçilebilen parçalar: model düğmeleri, dosya, kural kutusu ve üç kişi.
export const ERISIM_PARTS = ['model', 'dosya', 'kural', ...USERS] as const;

const rightsKey = (r: readonly Right[]) => (r.length === 2 ? 'iki' : r.length === 1 ? 'oku' : 'yok');
// Kural kutusunun satırları: model ne söylüyorsa o. Satırın rengi, o satırın bir kişiye hak verip vermediğini gösterir.
export function ruleLines(model: Model | null, p: Parameters<typeof decide>[0], labels: Labels): { text: string; tone: 'ink' | 'good' | 'bad' | 'muted' }[] {
  if (model === 'dac') {
    const acl = aclOf(p);
    return USERS.map((u) => ({ text: fill(labels.acl, { u: labels.people[u], h: labels.rights[rightsKey(acl[u])] }), tone: acl[u].length ? 'ink' : 'muted' }));
  }
  if (model === 'mac') return labels.mac.map((text) => ({ text, tone: 'ink' as const }));
  if (model === 'rbac')
    return ROLES.map((r) => ({ text: fill(labels.acl, { u: labels.roles[r], h: labels.rights[rightsKey(ROLE_RIGHTS[r])] }), tone: ROLE_RIGHTS[r].length ? 'ink' : 'muted' }));
  if (model === 'abac')
    return [
      ...labels.abac.map((text) => ({ text, tone: 'ink' as const })),
      { text: fill(labels.time, { t: labels.times[p.time] }), tone: p.time === 'mesai' ? 'good' : 'bad' },
      { text: fill(labels.place, { y: labels.places[p.place] }), tone: p.place === 'ofis' ? 'good' : 'bad' },
    ];
  return [];
}

// Üstte dört modelin düğmesi; solda dosya ve seçili modelin kuralı; sağda üç kişi, nitelikleri ve kararlar. Model hangi
// niteliğe bakıyorsa o nitelik koyu yazılır.
export default function ErisimSahnesi({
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
  layout: ErisimLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const model: Model | null = st.show === 'bos' ? null : p.model;
  const sel = selection.selected;
  const fs = v.font;
  const narrow = v.width < 500;
  const pick = (id: string, children: ReactNode) => (
    <Pick id={id} selection={selection}>
      {children}
    </Pick>
  );
  const ring = (id: string, x: number, y: number, w: number, h: number) =>
    sel === id ? <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={8} fill="none" stroke={HIGHLIGHT} strokeWidth={2.2} pointerEvents="none" /> : null;

  // Model düğmeleri.
  const [chx, chy, chw, chh, chg] = v.chips;
  const chipsW = MODELS.length * chw + (MODELS.length - 1) * chg;
  const chips = (
    <>
      {pick('model', <rect x={chx - 2} y={chy - 2} width={chipsW + 4} height={chh + 4} rx={8} fill="transparent" />)}
      <g pointerEvents="none" fontFamily={UI}>
        {MODELS.map((m, k) => {
          const on = m === model;
          const x = chx + k * (chw + chg);
          return (
            <g key={m}>
              <rect x={x} y={chy} width={chw} height={chh} rx={chh / 2} fill={on ? INK : '#fff'} stroke={on ? INK : '#d8d5ce'} />
              <text x={x + chw / 2} y={chy + chh / 2 + (fs - 1) * 0.36} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={on ? '#fff' : MUTED}>
                {labels.models[m]}
              </text>
            </g>
          );
        })}
      </g>
      {ring('model', chx - 2, chy - 2, chipsW + 4, chh + 4)}
    </>
  );

  // Dosya kartı: belge çizimi, ad, sahibi ve etiketi.
  const [fx0, fx1, fy0, fy1] = v.file;
  const iconW = narrow ? 14 : 20;
  const iconH = iconW * 1.3;
  const fileLine = (narrow ? 15 : 22) as number;
  const tx = fx0 + v.pad + iconW + (narrow ? 7 : 10);
  const fileTop = fy0 + v.pad + fs;
  const file = (
    <>
      {pick('dosya', <rect x={fx0} y={fy0} width={fx1 - fx0} height={fy1 - fy0} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <path
          d={`M ${fx0 + v.pad} ${fy0 + v.pad} h ${iconW * 0.7} l ${iconW * 0.3} ${iconW * 0.3} v ${iconH - iconW * 0.3} h ${-iconW} Z`}
          fill="#fbf3df"
          stroke={FILE}
          strokeWidth={1.2}
        />
        {[0.45, 0.62, 0.79].map((k) => (
          <line key={k} x1={fx0 + v.pad + iconW * 0.2} x2={fx0 + v.pad + iconW * 0.8} y1={fy0 + v.pad + iconH * k} y2={fy0 + v.pad + iconH * k} stroke={FILE} strokeWidth={0.9} />
        ))}
        <text x={tx} y={fileTop} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.file}
        </text>
        <text x={tx} y={fileTop + fileLine} fontSize={fs - 1} fontWeight={model === 'dac' ? 800 : 500} fill={model === 'dac' ? INK : MUTED}>
          {labels.owner}
        </text>
        <text x={tx} y={fileTop + 2 * fileLine} fontSize={fs - 1} fontWeight={model === 'mac' ? 800 : 500} fill={model === 'mac' ? INK : MUTED}>
          {fill(labels.label, { l: labels.levels[p.label] })}
        </text>
      </g>
      {ring('dosya', fx0, fy0, fx1 - fx0, fy1 - fy0)}
    </>
  );

  // Kural kutusu: modelin adı ve kuralı; MAC'te altında seviye merdiveni.
  const [rx0, rx1, ry0, ry1] = v.rule;
  const lines = ruleLines(model, p, labels);
  const tone = { ink: INK, good: GOOD, bad: BAD, muted: MUTED };
  const lineY = (k: number) => ry0 + v.pad + fs + (k + 1) * v.ruleLine;
  const ladderTop = lineY(lines.length) + (narrow ? 6 : 10);
  const ladder =
    model === 'mac'
      ? [...LEVELS].reverse().map((l, k) => {
          const y = ladderTop + k * v.ruleLine;
          const here = USERS.filter((u) => attrsOf(u, p).level === l).map((u) => labels.people[u]);
          const isLabel = l === p.label;
          return (
            <g key={l}>
              {isLabel && <rect x={rx0 + 4} y={y - fs + 1} width={rx1 - rx0 - 8} height={fs + 4} rx={3} fill="#fbf3df" stroke={FILE} strokeWidth={0.9} />}
              <text x={rx0 + v.pad} y={y} fontSize={fs - 2} fontWeight={isLabel ? 800 : 600} fill={isLabel ? FILE : MUTED}>
                {labels.levels[l]}
              </text>
              <text x={rx1 - v.pad} y={y} textAnchor="end" fontSize={fs - 2} fontWeight={700} fill={INK}>
                {here.join(', ')}
              </text>
            </g>
          );
        })
      : null;
  const rule = (
    <>
      {pick('kural', <rect x={rx0} y={ry0} width={rx1 - rx0} height={ry1 - ry0} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={rx0 + v.pad} y={ry0 + v.pad + fs} fontSize={fs - 1} fontWeight={800} fill={model ? INK : FAINT}>
          {model ? labels.titles[model] : labels.noModel}
        </text>
        {lines.map((l, k) => (
          <text key={k} x={rx0 + v.pad} y={lineY(k)} fontSize={fs - 2} fontWeight={l.tone === 'ink' ? 600 : 700} fill={tone[l.tone]}>
            {l.text}
          </text>
        ))}
        {ladder}
      </g>
      {ring('kural', rx0, ry0, rx1 - rx0, ry1 - ry0)}
    </>
  );

  // Kişiler: satır başına avatar, ad, rol ve departman, seviye; sağda iki karar etiketi.
  const badgeW = (text: string) => textWidth(text, fs - 2) + 12;
  const people = USERS.map((u, k) => {
    const r = userRow(v, k);
    const L = userLines(v, r.h);
    const a = attrsOf(u, p);
    const d = decide(p, u);
    const shown = st.show === 'karar' && f.q >= decisionAt(k);
    const av = narrow ? 9 : 12;
    const nx = r.x + v.pad + 2 * av + (narrow ? 6 : 8);
    const nameW = textWidth(labels.people[u], fs);
    const roleOn = model === 'rbac' || model === 'abac';
    const levelOn = model === 'mac';
    const readText = labels.read[d.read ? 'yes' : 'no'];
    const writeText = labels.write[d.write ? 'yes' : 'no'];
    // Etiketin solu: genişte sağa yaslı, darda adın hizasından yan yana.
    const badgeX = (first: boolean, w: number) => (L.side ? r.x + r.w - v.pad - w : first ? nx : nx + badgeW(readText) + 6);
    const badge = (y: number, ok: boolean, text: string, first: boolean) => {
      const w = badgeW(text);
      const x = badgeX(first, w);
      return (
        <g>
          <rect x={x} y={r.y + y} width={w} height={L.badgeH} rx={L.badgeH / 2} fill={ok ? '#dcefe2' : '#f6dcd6'} />
          <text x={x + w / 2} y={r.y + y + L.badgeH / 2 + (fs - 2) * 0.36} textAnchor="middle" fontSize={fs - 2} fontWeight={800} fill={ok ? GOOD : BAD}>
            {text}
          </text>
        </g>
      );
    };
    return (
      <g key={u}>
        {pick(u, <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={10} fill="#fff" stroke="#d8d5ce" />)}
        <g pointerEvents="none" fontFamily={UI}>
          <circle cx={r.x + v.pad + av} cy={r.y + L.name - fs * 0.35} r={av} fill={USER_COLORS[u]} />
          <text x={r.x + v.pad + av} y={r.y + L.name - fs * 0.35 + (fs - 1) * 0.36} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill="#fff">
            {labels.people[u].slice(0, 1)}
          </text>
          <text x={nx} y={r.y + L.name} fontSize={fs} fontWeight={800} fill={INK}>
            {labels.people[u]}
          </text>
          {a.owner && (
            <g>
              <rect x={nx + nameW + 6} y={r.y + L.name - fs + 1} width={badgeW(labels.ownerTag)} height={fs + 2} rx={3} fill={model === 'dac' ? '#fbf3df' : '#efede8'} stroke={model === 'dac' ? FILE : 'none'} strokeWidth={0.9} />
              <text x={nx + nameW + 6 + badgeW(labels.ownerTag) / 2} y={r.y + L.name - 1} textAnchor="middle" fontSize={fs - 2} fontWeight={800} fill={model === 'dac' ? FILE : MUTED}>
                {labels.ownerTag}
              </text>
            </g>
          )}
          <text x={nx} y={r.y + L.line2} fontSize={fs - 2} fontWeight={roleOn ? 800 : 500} fill={roleOn ? INK : MUTED}>
            {fill(labels.roleDept, { r: labels.roles[a.role], d: labels.depts[a.dept] })}
          </text>
          <text x={nx} y={r.y + L.line3} fontSize={fs - 2} fontWeight={levelOn ? 800 : 500} fill={levelOn ? INK : MUTED}>
            {fill(labels.level, { l: labels.levels[a.level] })}
          </text>
          {shown && badge(L.badge1, d.read, readText, true)}
          {shown && badge(L.badge2, d.write, writeText, false)}
        </g>
        {ring(u, r.x, r.y, r.w, r.h)}
      </g>
    );
  });

  const foot = (
    <text x={v.chips[0]} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[model ?? 'bos']}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {chips}
        {file}
        {rule}
        {people}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
