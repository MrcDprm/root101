import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// TLS el sıkışması: istemci ile sunucu arasındaki mesajlar, tek yön 25 ms, gidiş dönüş 50 ms. TLS 1.2'de tam el sıkışma iki
// gidiş dönüş sürer, istemci uygulama verisini 100. ms'de yollar. TLS 1.3 anahtar payını ilk mesaja koyduğu için bir gidiş
// dönüşte bitirir, sertifika da şifreli gider. Yeniden bağlanırken oturum bileti ile 1.2 bir, 1.3 sıfır gidiş dönüş ister;
// 1.3'ün ilk mesajla giden 0-RTT verisi kayıt edilip yeniden yollanabilir.

export const VERSIONS = ['12', '13'] as const;
export type Version = (typeof VERSIONS)[number];
export const CONNS = ['ilk', 'yeniden'] as const;
export type Conn = (typeof CONNS)[number];
export type Params = { readonly surum: Version; readonly baglanti: Conn };
export const ALL_PARAMS: readonly Params[] = VERSIONS.flatMap((surum) => CONNS.map((baglanti) => ({ surum, baglanti })));

export const ONE_WAY = 25;
export const RTT = 2 * ONE_WAY;
export type Side = 'c' | 's';
export interface Msg {
  readonly ad: string;
  readonly kisa: string;
  readonly from: Side;
  // Gönderildiği an, ms.
  readonly t: number;
  readonly enc: boolean;
  readonly data?: boolean;
}
const m = (ad: string, kisa: string, from: Side, t: number, enc: boolean, data = false): Msg => ({ ad, kisa, from, t, enc, data });
const DATA = (t: number, enc = true) => m('uygulama verisi', 'veri', 'c', t, enc, true);
export function simulate(p: Params): Msg[] {
  if (p.surum === '12' && p.baglanti === 'ilk')
    return [
      m('ClientHello', 'CH', 'c', 0, false),
      m('ServerHello', 'SH', 's', 25, false),
      m('Certificate', 'Cert', 's', 25, false),
      m('ServerKeyExchange', 'SKE', 's', 25, false),
      m('ServerHelloDone', 'SHD', 's', 25, false),
      m('ClientKeyExchange', 'CKE', 'c', 50, false),
      m('ChangeCipherSpec', 'CCS', 'c', 50, false),
      m('Finished', 'Fin', 'c', 50, true),
      m('ChangeCipherSpec', 'CCS', 's', 75, false),
      m('Finished', 'Fin', 's', 75, true),
      DATA(100),
    ];
  if (p.surum === '12')
    return [
      m('ClientHello', 'CH', 'c', 0, false),
      m('ServerHello', 'SH', 's', 25, false),
      m('ChangeCipherSpec', 'CCS', 's', 25, false),
      m('Finished', 'Fin', 's', 25, true),
      m('ChangeCipherSpec', 'CCS', 'c', 50, false),
      m('Finished', 'Fin', 'c', 50, true),
      DATA(50),
    ];
  if (p.baglanti === 'ilk')
    return [
      m('ClientHello', 'CH', 'c', 0, false),
      m('ServerHello', 'SH', 's', 25, false),
      m('EncryptedExtensions', 'EE', 's', 25, true),
      m('Certificate', 'Cert', 's', 25, true),
      m('CertificateVerify', 'CV', 's', 25, true),
      m('Finished', 'Fin', 's', 25, true),
      m('Finished', 'Fin', 'c', 50, true),
      DATA(50),
    ];
  return [
    m('ClientHello', 'CH', 'c', 0, false),
    DATA(0),
    m('ServerHello', 'SH', 's', 25, false),
    m('EncryptedExtensions', 'EE', 's', 25, true),
    m('Finished', 'Fin', 's', 25, true),
    m('EndOfEarlyData', 'EOED', 'c', 50, true),
    m('Finished', 'Fin', 'c', 50, true),
  ];
}
// İstemcinin uygulama verisini yolladığı an ve kaç gidiş dönüş sonra olduğu.
export const dataTime = (p: Params) => simulate(p).find((x) => x.data)!.t;
export const roundTrips = (p: Params) => dataTime(p) / RTT;
export const earlyData = (p: Params) => p.surum === '13' && p.baglanti === 'yeniden';
// Açık giden mesaj sayısı; dinleyen bunları okur.
export const plainCount = (p: Params) => simulate(p).filter((x) => !x.enc).length;
export const certPlain = (p: Params) => simulate(p).some((x) => x.kisa === 'Cert' && !x.enc);
export const certSent = (p: Params) => simulate(p).some((x) => x.kisa === 'Cert');

const P = (surum: Version, baglanti: Conn): Params => ({ surum, baglanti });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('12', 'ilk') },
  { id: 'tls12', show: 'calisma', p: P('12', 'ilk') },
  { id: 'tls13', show: 'calisma', p: P('13', 'ilk') },
  { id: 'bilet', show: 'calisma', p: P('12', 'yeniden') },
  { id: 'sifir', show: 'calisma', p: P('13', 'yeniden') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// El sıkışma mesajları, uygulama verisi hariç.
export const handshakeCount = (p: Params) => simulate(p).filter((x) => !x.data).length;
const vars = (p: Params) => ({ t: dataTime(p), r: roundTrips(p), n: handshakeCount(p), a: plainCount(p), d: RTT });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.surum}`), part(`hazir-${p.baglanti}`)] };
  const body = [part(`sonuc-${p.surum}-${p.baglanti}`, v)];
  body.push(part(earlyData(p) ? 'sonuc-tekrar' : !certSent(p) ? 'sonuc-sertifika-yok' : certPlain(p) ? 'sonuc-sertifika-acik' : 'sonuc-sertifika-gizli'));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Zaman ekseninin yuvaları: 0, 25, 50, 75 ve 100 ms.
export const SLOTS = [0, 25, 50, 75, 100] as const;

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  // Açık mesaj işaretsiz, şifreli yeşil, tekrar edilebilen 0-RTT verisi sarı.
  const markOf = (x: Msg): Mark => (x.data && x.t === 0 ? 'miss' : x.enc ? 'ok' : null);
  const label = (x: Msg): Txt => (x.data ? { key: 'tls.veri' } : x.kisa);

  // Bir tarafın bir yuvada yolladıkları: ilk mesajın kısa adı ve kalanların sayısı. Yuvada veri varsa ad veriden
  // başlar, yoksa veri başka mesajların sayısına karışıp görünmez. Bitince mavi kalmaz, verinin rengi görünür.
  const slotCell = (side: Side, t: number): MemCell => {
    const xs = shown.filter((x) => x.from === side && x.t === t);
    if (xs.length === 0) return { w: 1, text: '', owner: null, mark: null };
    const data = xs.find((x) => x.data);
    const first = label(data ?? xs[0]!);
    const text: Txt = xs.length === 1 ? first : typeof first === 'string' ? `${first} +${xs.length - 1}` : { key: 'tls.veriArti', vars: { n: xs.length - 1 } };
    const mark: Mark = !done && cur !== null && xs.includes(cur) ? 'new' : data !== undefined ? markOf(data) : null;
    return { w: 1, text, owner: side === 'c' ? 1 : 2, mark };
  };
  const axis: MemCell[] = SLOTS.map((t) => ({ w: 1, text: `${t} ms`, owner: null, mark: null }));

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'tls.baslik' };
    if (cur === null) return { title, op: { key: `tls.ad.${p.surum}` }, fields: [field({ key: 'tls.tek' }, `${ONE_WAY} ms`, 0), field({ key: 'tls.tur' }, `${RTT} ms`, 2)], result: null, mark: null };
    return {
      title,
      op: cur.data ? { key: 'tls.veriAdi' } : cur.ad,
      fields: [field({ key: 'tls.zaman' }, `${cur.t} ms`, 0), field({ key: 'tls.varis' }, `${cur.t + ONE_WAY} ms`, 2)],
      result: { key: `tls.yon.${cur.from}.${cur.enc ? 'sifreli' : 'acik'}` },
      mark: cur.data ? markOf(cur) : 'new',
    };
  };
  // Uçuşlar: aynı anda aynı taraftan yola çıkan mesajlar. Son üçü, en yenisi üstte gösterilir.
  const flights: { from: Side; t: number; n: number }[] = [];
  for (const x of shown) {
    const last = flights.at(-1);
    if (last && last.from === x.from && last.t === x.t) last.n++;
    else flights.push({ from: x.from, t: x.t, n: 1 });
  }
  const rows = flights.slice(-3).reverse().map((f): Txt[] => [{ key: `tls.taraf.${f.from}` }, { key: 'tls.mesajSayisi', vars: { n: f.n } }, `${f.t + ONE_WAY} ms`]);
  const sent = shown.some((x) => x.data);

  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.data) return { key: cur.t === 0 ? 'tls.ev.erken' : 'tls.ev.veri', vars: { t: cur.t, r: cur.t / RTT } };
    return { key: `tls.ev.${cur.enc ? 'sifreli' : 'acik'}`, vars: { m: cur.ad, t: cur.t } };
  };

  return {
    owners: ['0', 'istemci', 'sunucu'],
    addr: addr(),
    mmu: {
      title: { key: 'tls.tablo' },
      cols: [{ key: 'tls.gonderen' }, { key: 'tls.mesaj' }, { key: 'tls.varis' }],
      rows,
      hit: rows.length === 0 ? null : 0,
      mark: cur === null ? null : cur.data ? markOf(cur) : 'new',
      note: cur === null ? null : { key: `tls.not.${p.surum}` },
    },
    memory: {
      title: { key: 'tls.bellek' },
      rows: [
        { label: { key: 'tls.taraf.c' }, cells: SLOTS.map((t) => slotCell('c', t)) },
        { label: { key: 'tls.taraf.s' }, cells: SLOTS.map((t) => slotCell('s', t)) },
        { label: { key: 'tls.eksen' }, cells: axis },
      ],
    },
    trace: {
      slots: 11,
      items: shown.map((x) => ({ text: label(x), mark: x === cur ? (x.data ? markOf(x) : 'new') : markOf(x) })),
      stats: sent ? [{ key: 'tls.sayac', vars: { t: dataTime(p), r: roundTrips(p) } }] : [],
    },
    time: k,
    event: event(),
    summary: done ? { key: earlyData(p) ? 'tls.bitti.erken' : 'tls.bitti.normal', vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'ms', vars: { t: dataTime(p) } });

export const tlsDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'surum', options: VERSIONS },
    { key: 'baglanti', options: CONNS },
  ],
  cell: cellOf,
};
