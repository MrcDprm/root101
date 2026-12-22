import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Olay müdahalesi. Saldırgan yaması eksik bir eklentiden web sunucusuna girer, veritabanı sunucusunda gizli bir hesap
// açar, veri kopyalar ve sunucudaki kayıtları siler. Ekip ya sunucuyu hemen silip yeniden kurar, ya da ağdan ayırıp
// bellek ve disk kopyasını alır. Kayıtlar ya yalnız sunucularda durur, ya da merkezi bir yere de gider. Hangi soruların
// cevaplanabildiği elde kalan kanıta bağlıdır; bulunamayan yol kapatılamaz ve saldırgan oradan geri döner.

export const MOVES = ['sil', 'yalit'] as const;
export type Move = (typeof MOVES)[number];
export const LOGS = ['yerel', 'merkezi'] as const;
export type Logs = (typeof LOGS)[number];
export type Params = { readonly hamle: Move; readonly kayit: Logs };
export const ALL_PARAMS: readonly Params[] = MOVES.flatMap((hamle) => LOGS.map((kayit) => ({ hamle, kayit })));

// Olayın gerçek saatleri, dakika olarak.
export const ENTRY = 2 * 60 + 10;
export const ALARM = 9 * 60;
export const MOVE_AT = 9 * 60 + 20;
export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`;

// İncelemenin üç sorusu: nasıl girdi, içeride ne bıraktı, ne götürdü.
export const QUESTIONS = ['giris', 'hesap', 'veri'] as const;
export type Question = (typeof QUESTIONS)[number];
export type Evidence = 'kopya' | 'kayit';
// Her sorunun cevabının durduğu kanıtlar. Merkeze web ve ağ kayıtları gider; gizli hesap yalnız disk kopyasında görünür,
// giden verinin miktarı yalnız ağ kaydında.
export const ANSWERED_BY: Record<Question, readonly Evidence[]> = { giris: ['kayit', 'kopya'], hesap: ['kopya'], veri: ['kayit'] };
export const evidenceOf = (p: Params): readonly Evidence[] => [...(p.kayit === 'merkezi' ? (['kayit'] as const) : []), ...(p.hamle === 'yalit' ? (['kopya'] as const) : [])];
export const sourceOf = (p: Params, x: Question): Evidence | null => ANSWERED_BY[x].find((e) => evidenceOf(p).includes(e)) ?? null;
export const found = (p: Params) => QUESTIONS.filter((x) => sourceOf(p, x) !== null);
// Saldırganın dönebileceği iki yol: açık ve gizli hesap. Bulunan kapatılır, bulunmayan açık kalır.
export const PATHS = ['giris', 'hesap'] as const;
export type Path = (typeof PATHS)[number];
export const openPath = (p: Params): Path | null => PATHS.find((x) => sourceOf(p, x) === null) ?? null;

export type Kind = 'tespit' | 'hamle' | 'inceleme' | 'temizlik' | 'izleme' | 'ders';
export const KINDS: readonly Kind[] = ['tespit', 'hamle', 'inceleme', 'temizlik', 'izleme', 'ders'];
export type Outcome = 'acik' | 'hesap' | 'belirsiz' | 'tamam';
export function outcomeOf(p: Params): Outcome {
  const open = openPath(p);
  if (open !== null) return open === 'giris' ? 'acik' : 'hesap';
  return sourceOf(p, 'veri') === null ? 'belirsiz' : 'tamam';
}

const P = (hamle: Move, kayit: Logs): Params => ({ hamle, kayit });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('sil', 'yerel') },
  { id: 'sil', show: 'calisma', p: P('sil', 'yerel') },
  { id: 'merkezi', show: 'calisma', p: P('sil', 'merkezi') },
  { id: 'yalit', show: 'calisma', p: P('yalit', 'yerel') },
  { id: 'ikisi', show: 'calisma', p: P('yalit', 'merkezi') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ e: clock(ENTRY), a: clock(ALARM), h: clock(MOVE_AT), n: found(p).length, t: QUESTIONS.length });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.hamle}`, v), part(`hazir-${p.kayit}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${outcomeOf(p)}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Alarm sarı; kanıtı yok eden hamle ve eksik kalan iş sarı, saldırganın dönmesi kırmızı, tamamlanan adım yeşil.
export function markOf(kind: Kind, p: Params): Mark {
  switch (kind) {
    case 'tespit':
      return 'miss';
    case 'hamle':
      return p.hamle === 'yalit' ? 'ok' : 'miss';
    case 'inceleme':
    case 'ders':
      return found(p).length === QUESTIONS.length ? 'ok' : 'miss';
    case 'temizlik':
      return openPath(p) === null ? 'ok' : 'miss';
    case 'izleme':
      return openPath(p) === null ? 'ok' : 'trap';
  }
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const k = shownTicks(stage.show, KINDS.length, q);
  const cur = k > 0 ? KINDS[k - 1]! : null;
  const done = stage.show === 'calisma' && k === KINDS.length;
  const curMark = cur === null ? null : markOf(cur, p);
  const did = (kind: Kind) => KINDS.indexOf(kind) < k;
  const open = openPath(p);
  const o = outcomeOf(p);
  const closed = PATHS.filter((x) => sourceOf(p, x) !== null).length;

  const field = (name: string, value: string, tone: 0 | 1 | 2 = 0) => [{ name: { key: `olay.alan.${name}` }, value, tone }];
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'olay.baslik' };
    if (cur === null) return { title, op: { key: 'olay.bekliyor' }, fields: field('saat', clock(ENTRY)), result: null, mark: null };
    const fields: Record<Kind, MemFrame['addr']['fields']> = {
      tespit: field('saat', clock(ALARM)),
      hamle: field('saat', clock(MOVE_AT)),
      inceleme: field('cevap', `${found(p).length} / ${QUESTIONS.length}`, 1),
      temizlik: field('kapanan', `${closed} / ${PATHS.length}`, 1),
      izleme: field('donus', open === null ? '0' : '1', 2),
      ders: field('eksik', `${QUESTIONS.length - found(p).length}`, 1),
    };
    const detail = cur === 'tespit' ? 'tespit' : cur === 'hamle' ? `hamle.${p.hamle}` : cur === 'inceleme' ? `inceleme.${found(p).length === QUESTIONS.length ? 'tam' : 'eksik'}` : cur === 'ders' ? 'ders' : `${cur}.${open === null ? 'temiz' : 'acik'}`;
    return { title, op: { key: `olay.op.${cur === 'hamle' ? `hamle.${p.hamle}` : cur}` }, fields: fields[cur], result: { key: `olay.sonuc.${detail}` }, mark: curMark };
  };

  const rows: Txt[][] = QUESTIONS.map((x) => {
    const src = did('inceleme') ? sourceOf(p, x) : null;
    return [{ key: `olay.soru.${x}` }, src === null ? '-' : { key: `olay.kaynak.${src === 'kayit' && x === 'veri' ? 'ag' : src}` }, did('inceleme') ? { key: `olay.cevap.${src === null ? 'yok' : 'var'}` } : '-'];
  });
  const missing = QUESTIONS.findIndex((x) => sourceOf(p, x) === null);
  const hit = cur === 'inceleme' || cur === 'ders' ? (missing < 0 ? 0 : missing) : (cur === 'temizlik' || cur === 'izleme') && open !== null ? QUESTIONS.indexOf(open) : null;

  type Host = 'elegecti' | 'yalitildi' | 'silindi' | 'yamali' | 'yamasiz' | 'gizli' | 'temiz' | 'dondu';
  // Web sunucusunun ve veritabanı sunucusunun o anki hali.
  const web = (): Host => (did('izleme') && open === 'giris' ? 'dondu' : did('temizlik') ? (sourceOf(p, 'giris') === null ? 'yamasiz' : 'yamali') : did('hamle') ? (p.hamle === 'sil' ? 'silindi' : 'yalitildi') : 'elegecti');
  // Açıktan dönen saldırgan gizli hesabı kullanmaz; o hesap yine de yerinde durur.
  const db = (): Host => (did('izleme') && open === 'hesap' ? 'dondu' : did('temizlik') && sourceOf(p, 'hesap') !== null ? 'temiz' : 'gizli');
  const hostMark = (h: Host, now: boolean): Mark => (h === 'dondu' ? 'trap' : (h === 'yamali' || h === 'temiz') && (now || done) ? 'ok' : (h === 'yamasiz' || h === 'gizli') && done ? 'miss' : null);
  const bad = (h: Host) => h === 'elegecti' || h === 'gizli' || h === 'dondu';
  const hostRow = (h: Host): MemCell[] => [{ w: 1, text: { key: `olay.hal.${h}` }, owner: bad(h) ? 3 : 1, mark: hostMark(h, cur === 'temizlik') }];
  // Kanıtlar: bellek ve disk kopyası hamlede, kayıtlar saldırgan sildiği için baştan belli.
  const copyState = !did('hamle') ? 'bekler' : p.hamle === 'yalit' ? 'alindi' : 'yok';
  const logState = p.kayit === 'merkezi' ? 'merkezde' : 'silinmis';
  const evidence: MemCell[] = [
    { w: 1, text: { key: `olay.kopya.${copyState}` }, owner: copyState === 'alindi' ? 2 : null, mark: copyState === 'alindi' ? 'ok' : copyState === 'yok' ? 'miss' : null },
    { w: 1, text: { key: `olay.log.${logState}` }, owner: logState === 'merkezde' ? 2 : null, mark: cur === null ? null : logState === 'merkezde' ? 'ok' : 'miss' },
  ];

  return {
    owners: ['0', 'sunucu', 'kanit', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'olay.tablo' },
      cols: [{ key: 'olay.soruAd' }, { key: 'olay.kaynakAd' }, { key: 'olay.cevapAd' }],
      rows,
      hit,
      mark: hit === null ? null : curMark,
      note: cur === null ? null : { key: `olay.not.${p.kayit}` },
    },
    memory: {
      title: { key: 'olay.bellek' },
      rows: [
        { label: 'web', cells: hostRow(web()) },
        { label: { key: 'olay.db' }, cells: hostRow(db()) },
        { label: { key: 'olay.kanit' }, cells: evidence },
      ],
    },
    trace: {
      slots: KINDS.length,
      items: KINDS.slice(0, k).map((x) => ({ text: { key: `olay.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: 'olay.sayac', vars: { n: did('inceleme') ? found(p).length : 0, t: QUESTIONS.length } }],
    },
    time: k,
    // Olay, saldırı çoktan olduktan sonra başlar; ünitenin ortak başlangıç yazısı burada yanlış olurdu.
    event: cur === null ? { key: 'olay.basla' } : { key: `olay.ev.${cur === 'hamle' ? `hamle.${p.hamle}` : cur === 'tespit' || cur === 'ders' ? cur : `${cur}.${o}`}`, vars: { n: found(p).length, t: QUESTIONS.length } },
    summary: done ? { key: `olay.bitti.${o}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const olayDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'hamle', options: MOVES },
    { key: 'kayit', options: LOGS },
  ],
  cell: cellOf,
};
