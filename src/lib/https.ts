import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// HTTPS ve SSL sıyırma: kullanıcı adres çubuğuna yalnız banka.com yazar. Tarayıcı HSTS bilmiyorsa önce açık http ile
// gider, banka https adresine yönlendirir. Dinleyen saldırgan bu ilk isteği okur, parola şifreli gider. Araya giren
// saldırgan yönlendirmeyi kullanıcıya iletmez; bankayla https, kullanıcıyla http konuşur ve parolayı açık okur. Tarayıcı
// banka.com için HSTS kaydı tutuyorsa adresi kendisi https'e çevirir, saldırganın yakalayacağı açık bir istek olmaz.

export const HSTS = ['yok', 'var'] as const;
export type Hsts = (typeof HSTS)[number];
export const ATTACKERS = ['dinler', 'siyirir'] as const;
export type Attacker = (typeof ATTACKERS)[number];
export type Params = { readonly hsts: Hsts; readonly saldirgan: Attacker };
export const ALL_PARAMS: readonly Params[] = HSTS.flatMap((hsts) => ATTACKERS.map((saldirgan) => ({ hsts, saldirgan })));

export const SITE = 'banka.com';
export const PASSWORD = 'Ankara06';
export type Scheme = 'http' | 'https';
export type Kind = 'yaz' | 'istek' | 'yonlendir' | 'siyir' | 'hsts' | 'baglan' | 'form';
export type SeenKind = 'alan' | 'istek' | 'cevap' | 'sayfa' | 'parola';
export interface Seen {
  readonly ne: SeenKind;
  readonly deger: Txt;
  // Saldırganın bunu nereden okuduğu: açık http ya da TLS'in açık giden SNI alanı.
  readonly kaynak: 'http' | 'SNI';
}
export interface Step {
  readonly kind: Kind;
  readonly url: string;
  // Tarayıcının ve bankanın kullandığı şema; ağa çıkmayan adımda null.
  readonly user: Scheme | null;
  readonly bank: Scheme | null;
  readonly seen: readonly Seen[];
}
const st = (kind: Kind, url: string, user: Scheme | null, bank: Scheme | null, seen: readonly Seen[] = []): Step => ({ kind, url, user, bank, seen });
const HTTP_HOST: Seen = { ne: 'alan', deger: SITE, kaynak: 'http' };
// TLS'in ilk mesajında açık giden alan adı; TLS kurulan her bağlantıda dinleyen bunu görür.
const SNI: Seen = { ne: 'alan', deger: SITE, kaynak: 'SNI' };
export function simulate(p: Params): Step[] {
  const typed = st('yaz', SITE, null, null);
  if (p.hsts === 'var')
    return [typed, st('hsts', `https://${SITE}/`, null, null), st('baglan', `https://${SITE}/`, 'https', 'https', [SNI]), st('form', `https://${SITE}/giris`, 'https', 'https')];
  const first = st('istek', `http://${SITE}/`, 'http', p.saldirgan === 'dinler' ? 'http' : 'https', [HTTP_HOST, { ne: 'istek', deger: 'GET /', kaynak: 'http' }]);
  if (p.saldirgan === 'dinler')
    return [typed, first, st('yonlendir', `https://${SITE}/`, 'http', 'http', [{ ne: 'cevap', deger: '301', kaynak: 'http' }]), st('baglan', `https://${SITE}/`, 'https', 'https', [SNI]), st('form', `https://${SITE}/giris`, 'https', 'https')];
  return [
    typed,
    first,
    st('siyir', `http://${SITE}/`, 'http', 'https', [{ ne: 'sayfa', deger: { key: 'https.form' }, kaynak: 'http' }]),
    st('form', `http://${SITE}/giris`, 'http', 'https', [{ ne: 'parola', deger: PASSWORD, kaynak: 'http' }]),
  ];
}
export const seenOf = (p: Params) => simulate(p).flatMap((x) => x.seen);
export type Outcome = 'istek' | 'parola' | 'alan';
export const outcomeOf = (p: Params): Outcome => {
  const kinds = seenOf(p).map((x) => x.ne);
  return kinds.includes('parola') ? 'parola' : kinds.includes('istek') ? 'istek' : 'alan';
};

const P = (hsts: Hsts, saldirgan: Attacker): Params => ({ hsts, saldirgan });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'dinler') },
  { id: 'yonlendirme', show: 'calisma', p: P('yok', 'dinler') },
  { id: 'siyirma', show: 'calisma', p: P('yok', 'siyirir') },
  { id: 'hsts', show: 'calisma', p: P('var', 'siyirir') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ s: SITE, w: PASSWORD });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars();
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.hsts}`, v), part(`hazir-${p.saldirgan}`)] };
  const body = [part(p.hsts === 'var' ? `sonuc-hsts-${p.saldirgan}` : `sonuc-${p.saldirgan}`, v)];
  body.push(part(p.hsts === 'var' ? 'sonuc-onyukleme' : 'sonuc-ilk'));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const seen = shown.flatMap((x) => x.seen);
  // Parolayı açık taşıyan hat kırmızı, başka açık http sarı, https yeşil. Şu anki adım mavidir, kırmızı olan hariç.
  const schemeMark = (x: Step, sch: Scheme | null): Mark => (sch === null ? null : sch === 'https' ? 'ok' : x.kind === 'form' ? 'trap' : 'miss');
  const stepMark = (x: Step): Mark => (x.seen.some((y) => y.ne === 'parola') ? 'trap' : x.user === 'http' ? 'miss' : x.user === 'https' ? 'ok' : null);
  const lineRow = (side: 'user' | 'bank'): MemCell[] => {
    const cells = shown.map((x): MemCell => {
      const sch = x[side];
      return { w: 1, text: sch ?? '-', owner: sch === null ? null : side === 'user' ? 1 : 2, mark: x === cur && sch !== null && schemeMark(x, sch) !== 'trap' ? 'new' : schemeMark(x, sch) };
    });
    while (cells.length < 5) cells.push({ w: 1, text: '', owner: null, mark: null });
    return cells;
  };
  const hstsRow: MemCell[] =
    p.hsts === 'var'
      ? [{ w: 1, text: { key: 'https.hstsKayit', vars: { s: SITE } }, owner: 3, mark: cur?.kind === 'hsts' ? 'new' : null }]
      : [{ w: 1, text: { key: 'https.hstsBos' }, owner: null, mark: null }];

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'https.baslik' };
    if (cur === null) return { title, op: SITE, fields: [field({ key: 'https.sema' }, '?', 0), field('port', '?', 2)], result: null, mark: null };
    // Şema ve port hattan gelir: 301 cevabı https adresini taşısa da kendisi açık http ile, 80'den gelir.
    const sch: Scheme = cur.user ?? (cur.url.startsWith('https') ? 'https' : 'http');
    return {
      title,
      op: cur.url,
      fields: [field({ key: 'https.sema' }, cur.kind === 'yaz' ? '?' : sch, 0), field('port', cur.kind === 'yaz' ? '?' : sch === 'https' ? '443' : '80', 2)],
      result: { key: `https.sonuc.${cur.kind}` },
      mark: cur.kind === 'yaz' ? 'new' : stepMark(cur),
    };
  };
  // Son üçü, en yenisi üstte.
  const rows = seen.slice(-3).reverse().map((x): Txt[] => [{ key: `https.ne.${x.ne}` }, x.deger, x.kaynak]);
  const newSeen = cur !== null && cur.seen.length > 0;

  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.kind === 'baglan' && p.hsts === 'var') return { key: `https.ev.baglanHsts.${p.saldirgan}`, vars: { s: SITE } };
    if (cur.kind === 'form') return { key: `https.ev.form.${cur.user}`, vars: { s: SITE, w: PASSWORD } };
    return { key: `https.ev.${cur.kind}`, vars: { s: SITE, w: PASSWORD } };
  };

  return {
    owners: ['0', 'kullanici', 'banka', 'hsts'],
    addr: addr(),
    mmu: {
      title: { key: 'https.tablo' },
      cols: [{ key: 'https.ne.baslik' }, { key: 'https.deger' }, { key: 'https.kaynak' }],
      rows,
      hit: newSeen ? 0 : null,
      mark: newSeen ? (cur!.seen.some((y) => y.ne === 'parola') ? 'trap' : 'miss') : null,
      note: cur === null ? null : { key: `https.not.${p.saldirgan}` },
    },
    memory: {
      title: { key: 'https.bellek' },
      rows: [
        { label: { key: 'https.kullaniciHat' }, cells: lineRow('user') },
        { label: { key: 'https.bankaHat' }, cells: lineRow('bank') },
        { label: 'HSTS', cells: hstsRow },
      ],
    },
    trace: {
      slots: 5,
      items: shown.map((x) => ({ text: { key: `https.chip.${x.kind}` }, mark: x === cur ? (x.kind === 'yaz' ? 'new' : stepMark(x)) : stepMark(x) })),
      stats: k === 0 ? [] : [{ key: 'https.sayac', vars: { n: seen.length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `https.bitti.${outcomeOf(p)}`, vars: vars() } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const httpsDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'hsts', options: HSTS },
    { key: 'saldirgan', options: ATTACKERS },
  ],
  cell: cellOf,
};
