import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { digest16, open, sign, type Key } from './imza.ts';

// Sertifika zinciri: tarayıcı banka.com'a bağlanınca sunucunun sertifikasını sırayla denetler. Önce ad ve geçerlilik
// tarihi, sonra zincirdeki her imza bir üstteki sertifikanın açık anahtarıyla, en sonda zincirin kökünün tarayıcının kök
// deposunda olup olmadığı. İlk başarısız denetimde durur. Saldırganın sertifikası kendi kökünce imzalanmıştır; imzası
// matematik olarak doğrudur, ama kök depoda değilse reddedilir. Saldırgan kendi kökünü depoya ekletebilirse kabul edilir.
// İmzalar dijital imza konusundaki küçük RSA ile, sertifika içeriğinin SHA-256 özetinin ilk 16 bitine atılır.

export const CERTS = ['gercek', 'suresi', 'ad', 'sahte'] as const;
export type CertKind = (typeof CERTS)[number];
export const STORES = ['temiz', 'ekli'] as const;
export type Store = (typeof STORES)[number];
export type Params = { readonly sertifika: CertKind; readonly depo: Store };
export const ALL_PARAMS: readonly Params[] = CERTS.flatMap((sertifika) => STORES.map((depo) => ({ sertifika, depo })));

export const SITE = 'banka.com';
export const TODAY = '20.12.2026';
// Kök ve ara sertifikanın anahtarları; saldırganın kökü 59 × 61.
export const ROOT_KEY: Key = { n: 3233, e: 17, d: 2753 };
export const MID_KEY: Key = { n: 2773, e: 17, d: 157 };
export const FAKE_KEY: Key = { n: 3599, e: 17, d: 1433 };
export const ROOT = 'Kök CA';
export const MID = 'Ara CA';
export const FAKE = 'Sahte Kök';
// Sertifikalardaki ad imzanın hesabına girer, bu yüzden dile göre değişmez; ekranda karşılığı yazılır.
const SHOWN: Readonly<Record<string, string>> = { [ROOT]: 'kok', [MID]: 'ara', [FAKE]: 'sahte' };
export const onScene = (name: string) => (SHOWN[name] ? `@pki.kim.${SHOWN[name]}` : name);
const inText = (name: string) => (SHOWN[name] ? `@${SHOWN[name]}` : name);

export interface Cert {
  readonly ad: string;
  readonly veren: string;
  readonly bitis: string;
  // Karşılaştırılan bitiş, yyyymmdd.
  readonly son: number;
  readonly issuerKey: Key;
}
// Hesap kutusundaki kısa tarih: gg.aa.yy.
export const short = (d: string) => d.slice(0, 6) + d.slice(8);
export const contentOf = (c: Cert) => `${c.ad}|${c.veren}|${c.bitis}`;
export const hashOf = (c: Cert) => digest16(contentOf(c)) % c.issuerKey.n;
export const sigOf = (c: Cert) => sign(contentOf(c), c.issuerKey);
export const checkOf = (c: Cert) => open(sigOf(c), c.issuerKey);

const leaf = (ad: string, veren: string, bitis: string, son: number, issuerKey: Key): Cert => ({ ad, veren, bitis, son, issuerKey });
const MIDCERT = leaf(MID, ROOT, '01.01.2030', 20300101, ROOT_KEY);
const FAKEROOT = leaf(FAKE, FAKE, '01.01.2036', 20360101, FAKE_KEY);
// Kendi kendini imzalayan kök sertifikası; imzası güven kanıtlamaz, yalnız depoda olup olmadığına bakılır.
export const selfSigned = (c: Cert) => c.ad === c.veren;
// Sunucunun gönderdiği zincir, yapraktan köke doğru. Gerçek kökün sertifikası zincirde değil, depodadır; saldırgan kendi
// imzaladığı kök sertifikasını zincire koyar, tarayıcı imzayı onun anahtarıyla açar.
export function chainOf(p: Params): readonly Cert[] {
  switch (p.sertifika) {
    case 'gercek':
      return [leaf(SITE, MID, '01.06.2027', 20270601, MID_KEY), MIDCERT];
    case 'suresi':
      return [leaf(SITE, MID, '01.10.2026', 20261001, MID_KEY), MIDCERT];
    case 'ad':
      return [leaf('banka.net', MID, '01.06.2027', 20270601, MID_KEY), MIDCERT];
    case 'sahte':
      return [leaf(SITE, FAKE, '01.06.2027', 20270601, FAKE_KEY), FAKEROOT];
  }
}
export const storeOf = (p: Params): readonly string[] => (p.depo === 'temiz' ? [ROOT] : [ROOT, FAKE]);

export type Kind = 'ad' | 'tarih' | 'imza' | 'kok';
export interface Step {
  readonly kind: Kind;
  // İmza denetiminde zincirdeki sertifikanın sırası.
  readonly i: number;
  readonly ok: boolean;
}
const NOW = 20261220;
export function simulate(p: Params): Step[] {
  const chain = chainOf(p);
  const all: Step[] = [
    { kind: 'ad', i: 0, ok: chain[0]!.ad === SITE },
    { kind: 'tarih', i: 0, ok: chain[0]!.son >= NOW },
    ...chain.flatMap((c, i): Step[] => (selfSigned(c) ? [] : [{ kind: 'imza', i, ok: checkOf(c) === hashOf(c) }])),
    { kind: 'kok', i: chain.length - 1, ok: storeOf(p).includes(chain.at(-1)!.veren) },
  ];
  const fail = all.findIndex((x) => !x.ok);
  return fail < 0 ? all : all.slice(0, fail + 1);
}
export type Outcome = 'kabul' | 'red-ad' | 'red-tarih' | 'red-kok' | 'sahte';
export function outcomeOf(p: Params): Outcome {
  const last = simulate(p).at(-1)!;
  if (!last.ok) return last.kind === 'ad' ? 'red-ad' : last.kind === 'tarih' ? 'red-tarih' : 'red-kok';
  return p.sertifika === 'sahte' ? 'sahte' : 'kabul';
}

const P = (sertifika: CertKind, depo: Store): Params => ({ sertifika, depo });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('gercek', 'temiz') },
  { id: 'zincir', show: 'calisma', p: P('gercek', 'temiz') },
  { id: 'sure', show: 'calisma', p: P('suresi', 'temiz') },
  { id: 'sahte', show: 'calisma', p: P('sahte', 'temiz') },
  { id: 'kok', show: 'calisma', p: P('sahte', 'ekli') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const l = chainOf(p)[0]!;
  return { s: SITE, a: l.ad, b: l.bitis, t: TODAY, v: inText(l.veren), h: hashOf(l), x: sigOf(l), y: checkOf(l) };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.sertifika}`, v), part(`hazir-${p.depo}`)] };
  const o = outcomeOf(p);
  const body = [part(`sonuc-${o}`, v)];
  if (p.sertifika === 'sahte') body.push(part(`sonuc-depo-${p.depo}`));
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
  const chain = chainOf(p);
  const store = storeOf(p);
  const o = outcomeOf(p);
  // Başarısız denetim kırmızı; sahte sertifikayı geçiren son denetim de kırmızı, çünkü yanlış kabul edilmiştir.
  const markOf = (x: Step): Mark => (!x.ok || (o === 'sahte' && x.kind === 'kok') ? 'trap' : 'ok');
  const stepOf = (kind: Kind, i: number) => shown.find((x) => x.kind === kind && x.i === i);
  const cellMark = (x: Step | undefined): Mark => (x === undefined ? null : x === cur ? markOf(x) : x.ok && !(o === 'sahte' && x.kind === 'kok') ? null : markOf(x));
  const cell = (text: Txt, owner: number | null, mark: Mark = null): MemCell => ({ w: 1, text: owner === null ? '' : text, owner, mark });
  const certRow = (c: Cert | undefined, i: number, owner: number): MemCell[] =>
    c === undefined
      ? [cell('', null), cell('', null), cell('', null)]
      : [
          cell(onScene(c.ad), owner, i === 0 ? cellMark(stepOf('ad', 0)) : null),
          cell(c.bitis, owner, i === 0 ? cellMark(stepOf('tarih', 0)) : null),
          cell(selfSigned(c) ? { key: 'pki.oz' } : `s = ${sigOf(c)}`, owner, cellMark(stepOf('imza', i))),
        ];
  const kokStep = stepOf('kok', chain.length - 1);
  const storeRow: MemCell[] = [ROOT, FAKE, ''].map((name) =>
    name === '' || !store.includes(name) ? cell('', null) : cell(onScene(name), name === FAKE ? 3 : 1, kokStep && chain.at(-1)!.veren === name ? cellMark(kokStep) : null),
  );

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'pki.baslik' };
    if (cur === null) return { title, op: { key: 'pki.bekliyor' }, fields: [field({ key: 'pki.adres' }, SITE, 0), field({ key: 'pki.bugun' }, short(TODAY), 2)], result: null, mark: null };
    const c = chain[cur.i]!;
    const result: Txt = { key: cur.ok ? 'pki.tuttu' : 'pki.tutmadi' };
    const mark = markOf(cur);
    switch (cur.kind) {
      case 'ad':
        return { title, op: { key: 'pki.opAd' }, fields: [field({ key: 'pki.adres' }, SITE, 0), field({ key: 'pki.sertifikada' }, onScene(c.ad), 2)], result, mark };
      case 'tarih':
        return { title, op: { key: 'pki.opTarih' }, fields: [field({ key: 'pki.bugun' }, short(TODAY), 0), field({ key: 'pki.bitis' }, short(c.bitis), 2)], result, mark };
      case 'imza':
        return { title, op: `${sigOf(c)}^${c.issuerKey.e} mod ${c.issuerKey.n}`, fields: [field({ key: 'pki.imzadan' }, String(checkOf(c)), 0), field({ key: 'pki.ozetten' }, String(hashOf(c)), 2)], result, mark };
      case 'kok':
        return { title, op: { key: 'pki.opKok' }, fields: [field({ key: 'pki.kok' }, onScene(c.veren), 0), field({ key: 'pki.depoda' }, cur.ok ? onScene(c.veren) : '-', 2)], result, mark };
    }
  };
  const chainRows = chain.map((c): Txt[] => [onScene(c.ad), onScene(c.veren), String(c.issuerKey.n)]);
  const hit = cur === null ? null : cur.i;

  const chip = (x: Step): { text: Txt; mark: Mark } => ({ text: { key: `pki.chip.${x.kind}` }, mark: markOf(x) });
  const event = (): Txt | null => {
    if (cur === null) return null;
    const c = chain[cur.i]!;
    const vv = { a: onScene(c.ad), s: SITE, b: c.bitis, t: TODAY, v: onScene(c.veren), x: checkOf(c), h: hashOf(c) };
    return { key: `pki.ev.${cur.kind}.${cur.ok ? 'evet' : 'hayir'}`, vars: vv };
  };

  return {
    owners: ['0', 'gercek', 'ara', 'sahte'],
    addr: addr(),
    mmu: {
      title: { key: 'pki.tablo' },
      cols: [{ key: 'pki.sahibi' }, { key: 'pki.veren' }, { key: 'pki.anahtar' }],
      rows: chainRows,
      hit,
      mark: cur === null ? null : markOf(cur),
      note: cur === null ? null : { key: `pki.not.${p.depo}` },
    },
    memory: {
      title: { key: 'pki.bellek' },
      rows: [
        { label: { key: 'pki.yaprak' }, cells: certRow(chain[0], 0, p.sertifika === 'sahte' ? 3 : 1) },
        { label: { key: chain[1] !== undefined && selfSigned(chain[1]) ? 'pki.kokSert' : 'pki.ara' }, cells: certRow(chain[1], 1, p.sertifika === 'sahte' ? 3 : 2) },
        { label: { key: 'pki.depo' }, cells: storeRow },
      ],
    },
    trace: {
      slots: 5,
      items: shown.map(chip),
      stats: k === 0 ? [] : [{ key: 'pki.sayac', vars: { n: shown.filter((x) => x.ok).length, t: k } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `pki.bitti.${o}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const pkiDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'sertifika', options: CERTS },
    { key: 'depo', options: STORES },
  ],
  cell: cellOf,
};
