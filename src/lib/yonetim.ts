import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Anahtar yönetimi: veri hızlı simetrik şifreyle, her oturumun kendi anahtarıyla şifrelenir. Oturum anahtarı ya
// sunucunun uzun süreli RSA anahtarıyla şifrelenip taşınır, ya da her oturumda yeni geçici Diffie-Hellman ile kurulur
// ve uzun süreli anahtar yalnız imza atar. Saldırgan bütün trafiği kaydeder, sonunda sunucunun o anki uzun süreli gizli
// anahtarını çalar. RSA ile taşımada o anahtarla taşınmış her oturum çözülür; anahtar yenilendiyse yalnız yenilemeden
// sonrakiler. Geçici anahtarlar oturum bitince silindiği için Diffie-Hellman'da hiçbir geçmiş oturum çözülmez.

export const TRANSPORTS = ['rsa', 'dh'] as const;
export type Transport = (typeof TRANSPORTS)[number];
export const ROTATIONS = ['yok', 'uc'] as const;
export type Rotation = (typeof ROTATIONS)[number];
export type Params = { readonly tasima: Transport; readonly yenileme: Rotation };
export const ALL_PARAMS: readonly Params[] = TRANSPORTS.flatMap((tasima) => ROTATIONS.map((yenileme) => ({ tasima, yenileme })));

// Oturum anahtarlarının ilk iki baytı; her oturumun anahtarı rastgele ve farklıdır.
export const SESSION_KEYS = ['3FA1', '9C07', '52E8', 'D41B', '7A6D', 'E2C9'] as const;
export const SESSIONS = SESSION_KEYS.length;
// Yenileme varsa uzun süreli anahtar her üç oturumda bir değişir.
export const EVERY = 3;
export const longTermOf = (p: Params, i: number) => `U${p.yenileme === 'uc' ? Math.floor(i / EVERY) + 1 : 1}`;
export const stolen = (p: Params) => longTermOf(p, SESSIONS - 1);
// Sızıntıdan sonra çözülebilen oturumlar: RSA ile taşınmış ve çalınan anahtarla şifrelenmiş olanlar.
export const readable = (p: Params) => Array.from({ length: SESSIONS }, (_, i) => p.tasima === 'rsa' && longTermOf(p, i) === stolen(p));
export const readableCount = (p: Params) => readable(p).filter(Boolean).length;

export type Step = { readonly kind: 'oturum'; readonly i: number } | { readonly kind: 'sizinti' };
export const simulate = (_p: Params): Step[] => [...Array.from({ length: SESSIONS }, (_, i): Step => ({ kind: 'oturum', i })), { kind: 'sizinti' }];

const P = (tasima: Transport, yenileme: Rotation): Params => ({ tasima, yenileme });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('rsa', 'yok') },
  { id: 'rsa', show: 'calisma', p: P('rsa', 'yok') },
  { id: 'yenileme', show: 'calisma', p: P('rsa', 'uc') },
  { id: 'dh', show: 'calisma', p: P('dh', 'yok') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const n = readableCount(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { s: SESSIONS }), part(`hazir-${p.tasima}`), part(`hazir-${p.yenileme}`, { e: EVERY })] };
  const tail = p.tasima === 'dh' ? 'sonuc-dh' : p.yenileme === 'uc' ? 'sonuc-yenileme' : 'sonuc-rsa';
  return { title: part('b-calisma'), body: [part('sonuc', { u: stolen(p), s: SESSIONS, n }), part(tail, { n })] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const sessions = s.slice(0, k).filter((x): x is Extract<Step, { kind: 'oturum' }> => x.kind === 'oturum');
  const leaked = cur?.kind === 'sizinti';
  const open = readable(p);
  const dh = p.tasima === 'dh';
  const carrier = (i: number) => (dh ? `DH, ${longTermOf(p, i)}` : longTermOf(p, i));
  const nowAt = (i: number) => cur?.kind === 'oturum' && cur.i === i;

  const keyRow: MemCell[] = SESSION_KEYS.map((key, i) => {
    const seen = i < sessions.length;
    const mark: Mark = leaked && open[i] ? 'trap' : nowAt(i) ? 'new' : null;
    return { w: 1, text: seen ? key : '', owner: seen ? 1 : null, mark };
  });
  const carrierRow: MemCell[] = SESSION_KEYS.map((_, i) => {
    const seen = i < sessions.length;
    const hit = leaked && open[i];
    return { w: 1, text: seen ? carrier(i) : '', owner: seen ? (longTermOf(p, i) === 'U1' ? 2 : 3) : null, mark: seen && hit ? 'trap' : nowAt(i) ? 'new' : null };
  });

  const recent = sessions.slice(-3);
  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'yonetim.baslik' };
    if (cur === null) return { title, op: { key: 'yonetim.bekliyor', vars: { s: SESSIONS } }, fields: [field({ key: 'yonetim.tasiyan' }, dh ? 'DH' : 'RSA', 0), field({ key: 'yonetim.yenilemeAlan' }, p.yenileme === 'uc' ? `${EVERY}` : '-', 1)], result: null, mark: null };
    if (cur.kind === 'sizinti')
      return {
        title,
        op: { key: 'yonetim.opSizinti' },
        fields: [field({ key: 'yonetim.calinan' }, stolen(p), 0), field({ key: 'yonetim.acilan' }, String(readableCount(p)), 2)],
        result: { key: 'yonetim.sonucSizinti', vars: { n: readableCount(p) } },
        mark: readableCount(p) > 0 ? 'trap' : 'ok',
      };
    const u = longTermOf(p, cur.i);
    return {
      title,
      op: { key: 'yonetim.opOturum', vars: { i: cur.i + 1 } },
      fields: [field({ key: 'yonetim.oturumAnahtari' }, SESSION_KEYS[cur.i]!, 0), field({ key: 'yonetim.tasiyan' }, dh ? 'DH' : u, 1)],
      result: { key: dh ? 'yonetim.sonucDh' : 'yonetim.sonucRsa', vars: { u } },
      mark: 'new',
    };
  };
  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.kind === 'sizinti') return { key: readableCount(p) > 0 ? 'yonetim.evSizinti' : 'yonetim.evGizli', vars: { u: stolen(p), n: readableCount(p) } };
    const vars = { i: cur.i + 1, k: SESSION_KEYS[cur.i]!, u: longTermOf(p, cur.i) };
    const renewed = cur.i > 0 && longTermOf(p, cur.i) !== longTermOf(p, cur.i - 1);
    return { key: `yonetim.ev${renewed ? 'Yeni' : ''}${dh ? 'Dh' : 'Rsa'}`, vars };
  };

  return {
    owners: ['0', 'oturum', 'u1', 'u2'],
    addr: addr(),
    mmu: {
      title: { key: 'yonetim.tablo' },
      cols: [{ key: 'yonetim.oturum' }, { key: 'yonetim.anahtar' }, { key: 'yonetim.tasiyan' }],
      rows: recent.map((x): Txt[] => [String(x.i + 1), SESSION_KEYS[x.i]!, carrier(x.i)]),
      hit: cur?.kind === 'oturum' ? recent.length - 1 : null,
      mark: cur?.kind === 'oturum' ? 'new' : null,
      note: cur === null ? null : { key: dh ? 'yonetim.notDh' : 'yonetim.notRsa' },
    },
    memory: {
      title: { key: leaked ? 'yonetim.bellekSizinti' : 'yonetim.bellek' },
      rows: [
        { label: { key: 'yonetim.oturumSatir' }, cells: keyRow },
        { label: { key: 'yonetim.tasiyanSatir' }, cells: carrierRow },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) =>
        x.kind === 'sizinti' ? { text: { key: 'yonetim.sizintiKutu' }, mark: readableCount(p) > 0 ? 'trap' : 'ok' } : { text: String(x.i + 1), mark: leaked && open[x.i] ? 'trap' : null },
      ),
      stats: k === 0 ? [] : [leaked ? { key: 'yonetim.sayacSizinti', vars: { n: readableCount(p), s: SESSIONS } } : { key: 'yonetim.sayac', vars: { n: sessions.length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: 'yonetim.bitti', vars: { n: readableCount(p), s: SESSIONS } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'okunur', vars: { n: readableCount(p) } });

export const yonetimDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'tasima', options: TRANSPORTS },
    { key: 'yenileme', options: ROTATIONS },
  ],
  cell: cellOf,
};
