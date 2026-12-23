import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Web uygulama testinde sunucu denetimi. Test eden, tarayıcı ile sunucu arasına bir aracı koyar, normal isteği tutar,
// bir yerini değiştirip yollar. Arayüzde gizlenen ya da kilitlenen şey sunucuyu bağlamaz; denetimi sunucu yapmazsa
// değiştirilmiş istek de kabul edilir. Sunucunun kararı küçük bir sunucu işleviyle gerçekten hesaplanır.

export const CHANGES = ['numara', 'fiyat', 'sayfa'] as const;
export type Change = (typeof CHANGES)[number];
export const CHECKS = ['arayuz', 'sunucu'] as const;
export type Check = (typeof CHECKS)[number];
export type Params = { readonly deneme: Change; readonly denetim: Check };
export const ALL_PARAMS: readonly Params[] = CHANGES.flatMap((deneme) => CHECKS.map((denetim) => ({ deneme, denetim })));

export const USER = { ad: 'deniz', rol: 'uye' } as const;
export const INVOICES: Readonly<Record<string, string>> = { '1042': 'deniz', '1043': 'bora' };
export const PRICE = 900;
export const REQUESTS: Record<Change, { readonly asil: string; readonly degisen: string }> = {
  numara: { asil: 'GET /fatura/1042', degisen: 'GET /fatura/1043' },
  fiyat: { asil: 'POST /odeme urun=7 fiyat=900', degisen: 'POST /odeme urun=7 fiyat=1' },
  sayfa: { asil: 'GET /hesabim', degisen: 'GET /yonetim' },
};
export interface Response {
  readonly code: number;
  // Cevabın anlamı; sahne yazısının anahtarıdır.
  readonly body: 'kendi' | 'baskasi' | 'tutar' | 'hesabim' | 'yonetim' | 'yasak';
  readonly tutar?: number;
}
// Oturum her istekte denetlenir; fark, istenen şeyin bu kişiye ait olup olmadığına bakılmasıdır.
export function serve(request: string, check: Check): Response {
  const invoice = /^GET \/fatura\/(\d+)$/.exec(request);
  if (invoice) {
    const owner = INVOICES[invoice[1]!];
    if (owner === USER.ad) return { code: 200, body: 'kendi' };
    return check === 'sunucu' ? { code: 403, body: 'yasak' } : { code: 200, body: 'baskasi' };
  }
  const pay = /^POST \/odeme urun=\d+ fiyat=(\d+)$/.exec(request);
  if (pay) return { code: 200, body: 'tutar', tutar: check === 'sunucu' ? PRICE : Number(pay[1]) };
  if (request === 'GET /yonetim') return check === 'sunucu' ? { code: 403, body: 'yasak' } : { code: 200, body: 'yonetim' };
  return { code: 200, body: 'hesabim' };
}
export const normal = (p: Params) => serve(REQUESTS[p.deneme].asil, p.denetim);
export const changed = (p: Params) => serve(REQUESTS[p.deneme].degisen, p.denetim);
// Açık: değiştirilmiş istek, kullanıcının hakkı olmayan bir sonuca yol açtıysa vardır.
export function isOpen(p: Params) {
  const r = changed(p);
  return r.body === 'baskasi' || r.body === 'yonetim' || (r.body === 'tutar' && r.tutar !== PRICE);
}
export type Outcome = 'numara' | 'fiyat' | 'sayfa' | 'yasak' | 'tutar';
export const outcomeOf = (p: Params): Outcome => (isOpen(p) ? p.deneme : p.deneme === 'fiyat' ? 'tutar' : 'yasak');

export type Kind = 'normal' | 'tut' | 'degistir' | 'denetle' | 'cevap';
export const KINDS: readonly Kind[] = ['normal', 'tut', 'degistir', 'denetle', 'cevap'];

const P = (deneme: Change, denetim: Check): Params => ({ deneme, denetim });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('numara', 'arayuz') },
  { id: 'numara', show: 'calisma', p: P('numara', 'arayuz') },
  { id: 'fiyat', show: 'calisma', p: P('fiyat', 'arayuz') },
  { id: 'sayfa', show: 'calisma', p: P('sayfa', 'arayuz') },
  { id: 'sunucu', show: 'calisma', p: P('numara', 'sunucu') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ a: REQUESTS[p.deneme].asil, d: REQUESTS[p.deneme].degisen, u: USER.ad, o: INVOICES['1043']!, f: PRICE, x: changed(p).tutar ?? 0, c: changed(p).code });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.deneme}`, v), part(`hazir-${p.denetim}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.deneme}-${p.denetim}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Normal istek ve tutma renksiz; sunucunun bakmadığı ve kabul ettiği değişiklik kırmızı, yakaladığı yeşil.
export function markOf(kind: Kind, p: Params): Mark {
  if (kind === 'denetle' || kind === 'cevap') return isOpen(p) ? 'trap' : 'ok';
  return null;
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const k = shownTicks(stage.show, KINDS.length, q);
  const cur = k > 0 ? KINDS[k - 1]! : null;
  const done = stage.show === 'calisma' && k === KINDS.length;
  const did = (kind: Kind) => KINDS.indexOf(kind) < k;
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const req = REQUESTS[p.deneme];
  const open = isOpen(p);
  const server = p.denetim === 'sunucu';
  const res = cur === null ? null : did('cevap') ? changed(p) : normal(p);

  // Değişen kısım: iki isteğin ortak başından sonrası.
  const split = [...req.asil].findIndex((c, i) => c !== req.degisen[i]);
  const cut = req.asil.lastIndexOf(p.deneme === 'fiyat' ? '=' : '/', split) + 1;
  const small = (r: string) => r.slice(cut);

  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'webtest.baslik' };
    const one = (name: string, value: string, tone: 0 | 1 | 2 = 0) => ({ name: { key: `webtest.alan.${name}` }, value, tone });
    if (cur === null) return { title, op: { key: 'webtest.bekliyor' }, fields: [one(p.deneme, small(req.asil))], result: null, mark: null };
    const op: Txt = { key: `webtest.op.${cur}` };
    if (cur === 'normal') return { title, op, fields: [one('kod', `${normal(p).code}`, 2)], result: { key: 'webtest.sonuc.normal' }, mark: curMark };
    if (cur === 'tut') return { title, op, fields: [one(p.deneme, small(req.asil))], result: { key: 'webtest.sonuc.tut' }, mark: curMark };
    if (cur === 'degistir') return { title, op, fields: [one(p.deneme, small(req.degisen), 1)], result: { key: 'webtest.sonuc.degistir' }, mark: curMark };
    if (cur === 'denetle') return { title, op, fields: [one(p.deneme, small(req.degisen), 1)], result: { key: `webtest.sonuc.denetle.${server ? 'bakti' : 'bakmadi'}` }, mark: curMark };
    return { title, op, fields: [one('kod', `${changed(p).code}`, 2)], result: { key: `webtest.sonuc.cevap.${outcomeOf(p)}` }, mark: curMark };
  };

  const checked = did('denetle');
  const rows: Txt[][] = [
    [{ key: 'webtest.soru.oturum' }, cur === null ? '-' : { key: 'webtest.cevap.oturum' }],
    [{ key: `webtest.soru.${p.deneme}` }, checked ? { key: server ? `webtest.cevap.${p.deneme}` : 'webtest.cevap.bakmadi', vars: vars(p) } : '-'],
    [{ key: 'webtest.soru.karar' }, checked ? { key: `webtest.karar.${open ? 'kabul' : p.deneme === 'fiyat' ? 'kendi' : 'red'}` } : '-'],
  ];
  const cell = (text: Txt, owner: number | null, mark: Mark = null): MemCell => ({ w: 1, text, owner, mark });
  const answer = (r: Response): Txt => ({ key: `webtest.yanit.${r.body}`, vars: { c: r.code, x: r.tutar ?? 0, o: INVOICES['1043']!, u: USER.ad } });

  return {
    owners: ['0', 'tarayici', 'sunucu', 'araci'],
    addr: addr(),
    mmu: {
      title: { key: 'webtest.tablo' },
      cols: [{ key: 'webtest.soruAd' }, { key: 'webtest.cevapAd' }],
      rows,
      hit: cur === 'denetle' ? 1 : cur === 'cevap' ? 2 : null,
      mark: cur === 'denetle' || cur === 'cevap' ? curMark : null,
      note: cur === null ? null : { key: `webtest.not.${p.denetim}` },
    },
    memory: {
      title: { key: 'webtest.bellek' },
      rows: [
        { label: { key: 'webtest.tarayici' }, cells: [cur === null ? cell('', null) : cell(req.asil, 1)] },
        { label: { key: 'webtest.araci' }, cells: [did('degistir') ? cell(req.degisen, 3, cur === 'degistir' ? 'new' : null) : did('tut') ? cell(req.asil, 3) : cell('', null)] },
        { label: { key: 'webtest.sunucu' }, cells: [res === null || (did('tut') && !did('cevap')) ? cell('', null) : cell(answer(res), 2, did('cevap') ? curMark : null)] },
      ],
    },
    trace: {
      slots: KINDS.length,
      items: KINDS.slice(0, k).map((x) => ({ text: { key: `webtest.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: `webtest.sayac.${checked ? (open ? 'var' : 'yok') : 'suruyor'}` }],
    },
    time: k,
    event: cur === null ? null : { key: `webtest.ev.${cur}${cur === 'normal' || cur === 'tut' ? '' : cur === 'degistir' ? `.${p.deneme}` : cur === 'denetle' ? (server ? '.sunucu' : `.arayuz.${p.deneme}`) : `.${outcomeOf(p)}`}`, vars: vars(p) },
    summary: done ? { key: `webtest.bitti.${outcomeOf(p)}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p), vars: vars(p) });

export const webTestDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'deneme', options: CHANGES },
    { key: 'denetim', options: CHECKS },
  ],
  cell: cellOf,
};
