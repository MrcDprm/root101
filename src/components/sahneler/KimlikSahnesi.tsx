import type { ReactNode } from 'react';
import { INK, Pick, type Selection } from '@root101/cizim';
import {
  ACTIONS,
  allowed,
  frameAt,
  hasPhone,
  outcome,
  PASSWORD,
  personRows,
  rowY,
  textWidth,
  visible,
  type Action,
  type Check,
  type KimlikLayout,
  type Person,
  type Role,
  type Show,
  type Stage,
  type Status,
} from '@/lib/kimlik.ts';
import { fill } from '@/i18n/ui.ts';

const MUTED = '#5d6670';
const HIGHLIGHT = '#2f6fd0';
const UI = 'var(--font-ui)';
const MONO = 'var(--font-mono)';
const PAPER = '#f2f1ee';
const LINE = '#8a8f96';
const GOOD = '#2d7a4b';
const BAD = '#b23a2b';
const WARN = '#9a6a12';
export const PERSON_COLORS: Record<Person, string> = { ayse: '#3a6ea5', saldirgan: '#9b2c1e', tahminci: '#7a6f5e' };
const CHECK_COLORS: Record<Check, string> = { gecti: GOOD, gecmedi: BAD, kapali: MUTED, sorulmadi: MUTED };
export const STATUS_COLORS: Record<Status, string> = { izin: GOOD, yasak: BAD, oturumsuz: WARN };
const COOKIE = { fill: '#f3e2b8', ink: '#7a5a12' };

type Labels = {
  readonly people: Readonly<Record<Person, string>>;
  readonly account: string;
  readonly role: string;
  readonly roles: Readonly<Record<Role, string>>;
  readonly password: string;
  readonly passwords: Readonly<Record<'dogru' | 'calinti' | 'yanlis', string>>;
  readonly phone: string;
  readonly phones: Readonly<Record<'var' | 'yok', string>>;
  readonly cookie: string;
  readonly noCookie: string;
  readonly auth: string;
  readonly f1: string;
  readonly f2: string;
  readonly checks: Readonly<Record<Check, string>>;
  readonly login: Readonly<Record<'acik' | 'red', string>>;
  readonly app: string;
  readonly actions: Readonly<Record<Action, string>>;
  readonly perms: Readonly<Record<'izinli' | 'izinsiz', string>>;
  readonly status: Readonly<Record<Status, string>>;
  readonly foot: Readonly<Record<Show, string>>;
};

// Sahnede seçilebilen parçalar: kişi, giriş sunucusu, oturum çerezi ve uygulama.
export const KIMLIK_PARTS = ['kisi', 'giris', 'cerez', 'uygulama'] as const;

// Solda Ayşe'nin hesabına girmeye çalışan kişi: elindeki parola, telefon ve girişten sonra oturum çerezi. Sağ üstte
// giriş sunucusu iki adımı sırayla dener; sağ altta uygulama istenen işlemi hesabın rolüne göre ya yapar ya reddeder.
export default function KimlikSahnesi({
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
  layout: KimlikLayout;
  labels: Labels;
}) {
  const f = frameAt(stages, now);
  const st = f.stage;
  const p = st.p;
  const o = outcome(p);
  const see = visible(st.show, f.q);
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
  const box = (b: readonly [number, number, number, number]) => ({ x: b[0], y: b[2], w: b[1] - b[0], h: b[3] - b[2] });

  // Kişi kartı ve çizimi.
  const P = box(v.person);
  const cx = P.x + P.w / 2;
  const color = PERSON_COLORS[p.who];
  const rows = personRows(v);
  const headY = P.y + v.fig * 1.4;
  const headR = v.fig * 0.5;
  const pw = PASSWORD[p.who];
  const cookieOn = o.session && see.result;
  const cookieText = cookieOn ? labels.cookie : labels.noCookie;
  const cookieW = textWidth(cookieText, fs - 2) + 14;
  const cookieY = rows.cookie - fs + 1;
  const person = (
    <>
      {pick('kisi', <rect x={P.x} y={P.y} width={P.w} height={P.h} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI} textAnchor="middle">
        <circle cx={cx} cy={headY} r={headR} fill={color} />
        <path d={`M ${cx - v.fig * 0.95} ${P.y + v.fig * 2.95} Q ${cx} ${P.y + v.fig * 1.35} ${cx + v.fig * 0.95} ${P.y + v.fig * 2.95} Z`} fill={color} />
        {p.who === 'saldirgan' && <rect x={cx - headR} y={headY - headR * 0.32} width={headR * 2} height={headR * 0.42} rx={headR * 0.2} fill="#1d2024" />}
        {p.who === 'tahminci' && (
          <text x={cx + headR + v.fig * 0.45} y={headY + fs * 0.1} fontSize={fs + 4} fontWeight={800} fill={color}>
            ?
          </text>
        )}
        <text x={cx} y={rows.name} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.people[p.who]}
        </text>
        <text x={cx} y={rows.account} fontSize={fs - 1} fill={MUTED} fontFamily={MONO}>
          {labels.account}
        </text>
        <text x={cx} y={rows.role} fontSize={fs - 1} fontWeight={600} fill={INK}>
          {fill(labels.role, { r: labels.roles[p.role] })}
        </text>
        <text x={cx} y={rows.password} fontSize={fs - 1} fontWeight={700} fill={pw === 'dogru' ? GOOD : BAD}>
          {fill(labels.password, { v: labels.passwords[pw] })}
        </text>
        <text x={cx} y={rows.phone} fontSize={fs - 1} fontWeight={700} fill={hasPhone(p.who) ? GOOD : MUTED}>
          {fill(labels.phone, { v: labels.phones[hasPhone(p.who) ? 'var' : 'yok'] })}
        </text>
      </g>
      {ring('kisi', P.x, P.y, P.w, P.h)}
      {pick(
        'cerez',
        <rect
          x={cx - cookieW / 2}
          y={cookieY}
          width={cookieW}
          height={fs + 5}
          rx={(fs + 5) / 2}
          fill={cookieOn ? COOKIE.fill : '#fff'}
          stroke={cookieOn ? COOKIE.ink : '#b7b3aa'}
          strokeDasharray={cookieOn ? undefined : '3 2'}
        />,
      )}
      <text x={cx} y={rows.cookie} textAnchor="middle" fontFamily={UI} fontSize={fs - 2} fontWeight={800} fill={cookieOn ? COOKIE.ink : MUTED} pointerEvents="none">
        {cookieText}
      </text>
      {ring('cerez', cx - cookieW / 2, cookieY, cookieW, fs + 5)}
    </>
  );

  // Kişiden sunucuya ve uygulamaya giden oklar; üstünde yol alan paket.
  const A = box(v.auth);
  const B = box(v.app);
  const ax = P.x + P.w;
  const arrow = (y: number, x1: number) => (
    <g pointerEvents="none">
      <line x1={ax + 4} y1={y} x2={x1 - 6} y2={y} stroke={LINE} strokeWidth={1.4} />
      <path d={`M ${x1 - 2} ${y} L ${x1 - 9} ${y - 4} L ${x1 - 9} ${y + 4} Z`} fill={LINE} />
    </g>
  );
  const ay = A.y + A.h / 2;
  const by = B.y + B.h / 2;
  const packet = (t: number | null, y: number, x1: number, withCookie: boolean) => {
    if (t === null) return null;
    const w = narrow ? 14 : 18;
    const x = ax + 4 + (x1 - ax - 10 - w) * t;
    return (
      <g pointerEvents="none">
        <rect x={x} y={y - w * 0.35} width={w} height={w * 0.7} rx={2} fill={color} />
        {withCookie && <circle cx={x + w} cy={y - w * 0.35} r={w * 0.22} fill={COOKIE.fill} stroke={COOKIE.ink} strokeWidth={1} />}
      </g>
    );
  };

  // Giriş sunucusu: başlık, iki adım ve sonuç.
  const status = (shown: boolean, check: Check) => (check === 'kapali' ? check : shown ? check : null);
  const f1 = status(see.f1, o.f1);
  const f2 = status(see.f2, o.f2);
  // Sunucunun bir adım satırı: solda adım, sağda sonucu; sonuç henüz yoksa üç nokta.
  const row = (k: number, label: string, value: string | null, valueColor: string, dim = false) => (
    <g key={k}>
      <text x={A.x + v.pad} y={rowY(v, v.auth, k)} fontSize={fs - 1} fontWeight={600} fill={dim ? MUTED : INK}>
        {label}
      </text>
      <text x={A.x + A.w - v.pad} y={rowY(v, v.auth, k)} textAnchor="end" fontSize={fs - 1} fontWeight={800} fill={value === null ? '#b7b3aa' : valueColor}>
        {value ?? '…'}
      </text>
    </g>
  );
  const auth = (
    <>
      {pick('giris', <rect x={A.x} y={A.y} width={A.w} height={A.h} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={A.x + v.pad} y={rowY(v, v.auth, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.auth}
        </text>
        {row(1, labels.f1, f1 && labels.checks[f1], f1 ? CHECK_COLORS[f1] : MUTED)}
        {row(2, labels.f2, f2 && labels.checks[f2], f2 ? CHECK_COLORS[f2] : MUTED, !p.mfa)}
        {see.result && (
          <text x={A.x + v.pad} y={rowY(v, v.auth, 3)} fontSize={fs} fontWeight={800} fill={o.session ? GOOD : BAD}>
            {o.session ? labels.login.acik : labels.login.red}
          </text>
        )}
      </g>
      {ring('giris', A.x, A.y, A.w, A.h)}
    </>
  );

  // Uygulama: üç işlem ve hesabın rolüne göre izinleri; istenen işlem çerçevelenir, sonuçta durum kodu yazar.
  const app = (
    <>
      {pick('uygulama', <rect x={B.x} y={B.y} width={B.w} height={B.h} rx={10} fill="#fff" stroke="#d8d5ce" />)}
      <g pointerEvents="none" fontFamily={UI}>
        <text x={B.x + v.pad} y={rowY(v, v.app, 0)} fontSize={fs} fontWeight={800} fill={INK}>
          {labels.app}
        </text>
        {ACTIONS.map((a, n) => {
          const y = rowY(v, v.app, n + 1);
          const ok = allowed(p.role, a);
          const target = see.target && a === p.action;
          return (
            <g key={a}>
              {target && <rect x={B.x + 4} y={y - fs - 1} width={B.w - 8} height={fs + 7} rx={4} fill="none" stroke={STATUS_COLORS[o.status]} strokeWidth={1.6} />}
              <text x={B.x + v.pad} y={y} fontSize={fs - 1} fontWeight={600} fill={INK}>
                {labels.actions[a]}
              </text>
              <text x={B.x + B.w - v.pad} y={y} textAnchor="end" fontSize={fs - 1} fontWeight={700} fill={ok ? GOOD : MUTED}>
                {labels.perms[ok ? 'izinli' : 'izinsiz']}
              </text>
            </g>
          );
        })}
        {see.status && (
          <text x={B.x + v.pad} y={rowY(v, v.app, 4) + (narrow ? 2 : 4)} fontSize={fs} fontWeight={800} fill={STATUS_COLORS[o.status]} fontFamily={MONO}>
            {labels.status[o.status]}
          </text>
        )}
      </g>
      {ring('uygulama', B.x, B.y, B.w, B.h)}
    </>
  );

  const foot = (
    <text x={P.x} y={v.footY} fontFamily={UI} fontSize={fs - 1} fontWeight={700} fill={INK} pointerEvents="none">
      {labels.foot[st.show]}
    </text>
  );

  return (
    <svg viewBox={`0 0 ${v.width} ${v.height}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect x={0} y={0} width={v.width} height={v.height} rx={12} fill={PAPER} />
      <g opacity={f.step === 0 ? 1 : Math.max(0.35, f.fade)}>
        {arrow(ay, A.x)}
        {arrow(by, B.x)}
        {person}
        {auth}
        {app}
        {packet(see.loginPacket, ay, A.x, false)}
        {packet(see.reqPacket, by, B.x, o.session)}
        {foot}
      </g>
      {/* Telefonda sahnenin tamamı odaktır. */}
      <rect data-odak="" x={0} y={0} width={v.width} height={v.height} fill="none" pointerEvents="none" />
    </svg>
  );
}
