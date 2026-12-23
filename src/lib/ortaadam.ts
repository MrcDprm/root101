import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, sha256, utf8 } from './sha256.ts';

// Ortadaki adam testi. Test eden kendi erişim noktasını kurar, telefonun trafiği ondan geçer. Araya girmek tek başına
// içeriği vermez: ya trafik açık olmalı, ya da telefon test edenin sertifikasını kabul etmelidir. Sertifika, telefonun
// kök deposuna test edenin kökü eklenmişse kabul edilir. Sertifikayı sabitleyen uygulama kök denetimiyle yetinmez,
// gelen anahtarın bankanın bilinen anahtarı olmasını da ister.

export const LINKS = ['http', 'https', 'sabit'] as const;
export type Link = (typeof LINKS)[number];
export const CERTS = ['yok', 'sahte', 'kok'] as const;
export type Cert = (typeof CERTS)[number];
export type Params = { readonly baglanti: Link; readonly sertifika: Cert };
export const ALL_PARAMS: readonly Params[] = LINKS.flatMap((baglanti) => CERTS.map((sertifika) => ({ baglanti, sertifika })));

export const SITE = 'banka.com';
export const SENT = 'alici=TR12 tutar=900';
export const FORGED = 'alici=TR66 tutar=900';
const keyId = (name: string) => hexOf(sha256(utf8(name))).slice(0, 8);
export const BANK_KEY = keyId('banka.com açık anahtarı');
export const TESTER_KEY = keyId('test edenin açık anahtarı');
export const CIPHER = hexOf(sha256(utf8(`tls|${SENT}`))).slice(0, 16);

// Telefona sunulan anahtar: aracı sertifika sunmuyorsa bankanınki değişmeden geçer. Açık bağlantıda sertifika yoktur.
export const offeredKey = (p: Params) => (p.baglanti === 'http' ? null : p.sertifika === 'yok' ? BANK_KEY : TESTER_KEY);
// Kök deposu bankanın kökünü tanır; test edenin kökünü yalnız depoya eklendiyse.
export const rooted = (p: Params) => offeredKey(p) === BANK_KEY || p.sertifika === 'kok';
export function accepts(p: Params): boolean {
  const key = offeredKey(p);
  if (key === null) return true;
  return rooted(p) && (p.baglanti !== 'sabit' || key === BANK_KEY);
}
export type Outcome = 'okudu' | 'sifreli' | 'kesildi';
export function outcomeOf(p: Params): Outcome {
  if (!accepts(p)) return 'kesildi';
  return offeredKey(p) === BANK_KEY ? 'sifreli' : 'okudu';
}
export type Kind = 'konum' | 'baglan' | 'denetle' | 'veri' | 'banka';
// Kabul edilmeyen bağlantıda veri hiç yollanmaz; açık bağlantıda denetlenecek sertifika yoktur.
export function simulate(p: Params): readonly Kind[] {
  const o = outcomeOf(p);
  return (['konum', 'baglan', 'denetle', 'veri', 'banka'] as const).filter((k) => (k === 'denetle' ? p.baglanti !== 'http' : k === 'veri' || k === 'banka' ? o !== 'kesildi' : true));
}

const P = (baglanti: Link, sertifika: Cert): Params => ({ baglanti, sertifika });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('http', 'yok') },
  { id: 'http', show: 'calisma', p: P('http', 'yok') },
  { id: 'https', show: 'calisma', p: P('https', 'yok') },
  { id: 'sahte', show: 'calisma', p: P('https', 'sahte') },
  { id: 'kok', show: 'calisma', p: P('https', 'kok') },
  { id: 'sabit', show: 'calisma', p: P('sabit', 'kok') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ s: SITE, m: SENT, f: FORGED });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars();
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.baglanti}`), part(`hazir-${p.sertifika}`)] };
  const o = outcomeOf(p);
  return { title: part('b-calisma'), body: [part(p.baglanti === 'http' ? 'sonuc-http' : o === 'sifreli' ? 'sonuc-sifreli' : `sonuc-${p.baglanti}-${p.sertifika}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Okunan ve değiştirilen veri kırmızı; şifreli geçen veri ve reddedilen sertifika yeşil; araya girmek tek başına sarı.
export function markOf(kind: Kind, p: Params): Mark {
  if (kind === 'konum') return 'miss';
  if (kind === 'baglan') return null;
  const o = outcomeOf(p);
  return o === 'okudu' ? 'trap' : 'ok';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const did = (kind: Kind) => s.slice(0, k).includes(kind);
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const o = outcomeOf(p);
  const key = offeredKey(p);

  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'ortaadam.baslik' };
    const one = (name: string, value: string, tone: 0 | 1 | 2 = 0) => [{ name: { key: `ortaadam.alan.${name}` }, value, tone }];
    if (cur === null) return { title, op: { key: 'ortaadam.bekliyor' }, fields: one('site', SITE), result: null, mark: null };
    const op: Txt = { key: `ortaadam.op.${cur}` };
    if (cur === 'konum') return { title, op, fields: one('ag', 'KafeWifi'), result: { key: 'ortaadam.sonuc.konum' }, mark: curMark };
    if (cur === 'baglan') return { title, op, fields: one('site', SITE), result: { key: `ortaadam.sonuc.baglan.${p.baglanti === 'http' ? 'acik' : 'tls'}` }, mark: curMark };
    if (cur === 'denetle') return { title, op, fields: one('anahtar', key!, 1), result: { key: `ortaadam.sonuc.denetle.${o === 'kesildi' ? 'red' : 'kabul'}` }, mark: curMark };
    if (cur === 'veri') return { title, op, fields: one('gorulen', o === 'okudu' ? SENT : CIPHER), result: { key: `ortaadam.sonuc.veri.${o}` }, mark: curMark };
    return { title, op, fields: one('gelen', o === 'okudu' ? FORGED : SENT, 2), result: { key: `ortaadam.sonuc.banka.${o}` }, mark: curMark };
  };

  // Telefonun sertifika için sorduğu sorular; kökü her uygulama, bilinen anahtarı yalnız sabitleyen uygulama sorar.
  const root: Txt = key === null ? '-' : { key: `ortaadam.${rooted(p) ? 'evet' : 'hayir'}` };
  const pinned: Txt = p.baglanti === 'sabit' ? { key: `ortaadam.${key === BANK_KEY ? 'evet' : 'hayir'}` } : { key: 'ortaadam.bakilmaz' };
  const seen = did('denetle');
  const rows: Txt[][] = [
    [{ key: 'ortaadam.soru.tls' }, cur === null ? '-' : { key: `ortaadam.${p.baglanti === 'http' ? 'hayir' : 'evet'}` }],
    [{ key: 'ortaadam.soru.kok' }, seen ? root : '-'],
    [{ key: 'ortaadam.soru.sabit' }, seen ? pinned : '-'],
  ];
  const hit = cur === 'baglan' ? 0 : cur === 'denetle' ? (p.baglanti === 'sabit' && rooted(p) ? 2 : 1) : null;

  const cell = (text: Txt, owner: number | null, mark: Mark = null): MemCell[] => [{ w: 1, text, owner, mark }];
  const blank = cell('', null);

  return {
    owners: ['0', 'telefon', 'banka', 'arada'],
    addr: addr(),
    mmu: {
      title: { key: 'ortaadam.tablo' },
      cols: [{ key: 'ortaadam.soruAd' }, { key: 'ortaadam.cevapAd' }],
      rows,
      hit,
      mark: hit === null ? null : curMark,
      note: cur === null ? null : { key: `ortaadam.not.${p.baglanti === 'http' ? 'http' : p.sertifika}` },
    },
    memory: {
      title: { key: 'ortaadam.bellek' },
      rows: [
        { label: { key: 'ortaadam.telefon' }, cells: did('veri') ? cell(SENT, 1) : did('denetle') && o === 'kesildi' ? cell({ key: 'ortaadam.yollamadi' }, 1, 'ok') : blank },
        { label: { key: 'ortaadam.arada' }, cells: did('veri') ? (o === 'okudu' ? cell(did('banka') ? FORGED : SENT, 3, 'trap') : cell({ key: 'ortaadam.sifreli', vars: { s: SITE, c: CIPHER } }, 3, 'ok')) : done ? cell({ key: 'ortaadam.yalnizad', vars: { s: SITE } }, 3, 'ok') : blank },
        { label: { key: 'ortaadam.banka' }, cells: did('banka') ? cell(o === 'okudu' ? FORGED : SENT, 2, curMark) : blank },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: { key: `ortaadam.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: `ortaadam.sayac.${p.baglanti}` }],
    },
    time: k,
    event: cur === null ? null : { key: `ortaadam.ev.${cur}${cur === 'konum' ? '' : cur === 'baglan' ? `.${p.baglanti === 'http' ? 'acik' : 'tls'}` : cur === 'denetle' ? `.${p.baglanti}.${p.sertifika}` : `.${o}`}`, vars: { s: SITE } },
    summary: done ? { key: `ortaadam.bitti.${o}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const ortaAdamDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'baglanti', options: LINKS },
    { key: 'sertifika', options: CERTS },
  ],
  cell: cellOf,
};
