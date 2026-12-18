import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { decrypt, encrypt } from './feistel.ts';
import { gmul } from './aes.ts';

// Çalışma kipleri: blok şifre tek bir bloğu şifreler; uzun mesajın bloklarının nasıl bağlanacağını kip belirler. Blok
// şifre olarak Feistel konusunun 4 turluk 8 bitlik şifresi kullanılır, her harf bir bloktur. ECB her bloğu ayrı
// şifreler; aynı düz blok aynı şifreli bloğu verir. CBC her bloğu şifrelemeden önce bir önceki şifreli blokla XOR'lar,
// ilk blok için IV kullanır. CTR sayacı şifreleyip çıkan akışı mesajla XOR'lar; blok şifre akış şifresi gibi çalışır.
// GCM, CTR'ye bir doğrulama etiketi ekler. Saldırgan yolda ikinci şifreli bloğun son bitini çevirirse ECB'de o blok,
// CBC'de o blok ve sonraki bloğun bir biti bozulur; CTR'de yalnız aynı bit değişir; GCM'de etiket tutmaz ve mesaj
// reddedilir.

export const MODES = ['ecb', 'cbc', 'ctr', 'gcm'] as const;
export type Mode = (typeof MODES)[number];
export const ATTACKS = ['yok', 'bit'] as const;
export type Attack = (typeof ATTACKS)[number];
export type Params = { readonly kip: Mode; readonly saldiri: Attack };
export const ALL_PARAMS: readonly Params[] = MODES.flatMap((kip) => ATTACKS.map((saldiri) => ({ kip, saldiri })));

export const MESSAGE = 'EVET';
export const ROUNDS = 4;
export const IV = 0x3a;
export const NONCE = 0x70;
// Saldırganın çevirdiği bit: ikinci şifreli bloğun son biti.
export const FLIP_AT = 1;
export const FLIP = 0x01;
export const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
export const E = (b: number) => encrypt(b, ROUNDS);
export const D = (b: number) => decrypt(b, ROUNDS);
const plain = [...MESSAGE].map((c) => c.charCodeAt(0));
// Çözülen bayt harfse harf, değilse soru işareti.
export const letter = (b: number) => (b >= 0x41 && b <= 0x5a ? String.fromCharCode(b) : '?');

// Şifreleme: her blok için E'ye giren değer ve şifreli blok.
export function encryptAll(kip: Mode): { input: number; c: number }[] {
  const out: { input: number; c: number }[] = [];
  plain.forEach((pb, i) => {
    const prev = i === 0 ? IV : out[i - 1]!.c;
    if (kip === 'ecb') out.push({ input: pb, c: E(pb) });
    else if (kip === 'cbc') out.push({ input: pb ^ prev, c: E(pb ^ prev) });
    else out.push({ input: NONCE + 1 + i, c: pb ^ E(NONCE + 1 + i) });
  });
  return out;
}
// GCM etiketi: H = E(0) ile GF(2^8)'de çokterimli özet, sonra E(sayaç 0) ile maskelenir.
export function tagOf(cs: readonly number[]): number {
  const h = E(0);
  return cs.reduce((x, c) => gmul(x ^ c, h), 0) ^ E(NONCE);
}
export const sent = (p: Params) => encryptAll(p.kip).map((x) => x.c);
export const received = (p: Params) => sent(p).map((c, i) => (p.saldiri === 'bit' && i === FLIP_AT ? c ^ FLIP : c));
export const tagOk = (p: Params) => tagOf(received(p)) === tagOf(sent(p));
export function decryptAll(p: Params): number[] {
  const cs = received(p);
  return cs.map((c, i) => {
    const prev = i === 0 ? IV : cs[i - 1]!;
    if (p.kip === 'ecb') return D(c);
    if (p.kip === 'cbc') return D(c) ^ prev;
    return c ^ E(NONCE + 1 + i);
  });
}
export const rejected = (p: Params) => p.kip === 'gcm' && !tagOk(p);
export const resultOf = (p: Params) => (rejected(p) ? null : decryptAll(p).map(letter).join(''));

export type Step = { readonly phase: 'sifre'; readonly i: number } | { readonly phase: 'etiket' } | { readonly phase: 'coz'; readonly i: number };
export function simulate(p: Params): Step[] {
  const enc: Step[] = plain.map((_, i) => ({ phase: 'sifre', i }));
  const dec: Step[] = plain.map((_, i) => ({ phase: 'coz', i }));
  if (p.kip !== 'gcm') return [...enc, ...dec];
  return [...enc, { phase: 'etiket' }, ...(tagOk(p) ? dec : [])];
}
// Ekranda tekrar eden şifreli bloklar: ECB'de aynı düz blok aynı şifreli bloğu verir. Bir blok, yalnız kendinden
// önce aynı şifreli blok çıkmışsa tekrardır; ilk çıkan blok o anda henüz tekrar değildir.
export const repeats = (cs: readonly number[]) => cs.map((c, i) => cs.slice(0, i).includes(c));
// Ekranda gösterilen ilk n blok arasında eşi olan bloklar: tekrar görününce iki blok da işaretlenir.
export const pairedIn = (cs: readonly number[], n: number) => cs.map((c, i) => i < n && cs.slice(0, n).some((d, j) => j !== i && d === c));

const P = (kip: Mode, saldiri: Attack): Params => ({ kip, saldiri });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ecb', 'yok') },
  { id: 'ecb', show: 'calisma', p: P('ecb', 'yok') },
  { id: 'cbc', show: 'calisma', p: P('cbc', 'bit') },
  { id: 'ctr', show: 'calisma', p: P('ctr', 'bit') },
  { id: 'gcm', show: 'calisma', p: P('gcm', 'bit') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const hexes = (xs: readonly number[]) => xs.map(hex).join(' ');
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { m: MESSAGE }), part(`hazir-${p.kip}`, { v: hex(IV), n: hex(NONCE + 1) }), part(`hazir-${p.saldiri}`)] };
  const r = resultOf(p);
  const body = [part('sonuc', { c: hexes(sent(p)) })];
  if (p.kip === 'ecb' && repeats(sent(p)).some(Boolean)) body.push(part('sonuc-tekrar'));
  body.push(r === null ? part('sonuc-red') : part(r === MESSAGE ? 'sonuc-ayni' : `sonuc-bozuk-${p.kip}`, { r }));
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
  const enc = encryptAll(p.kip);
  const cs = sent(p);
  const rs = received(p);
  const ds = decryptAll(p);
  const encDone = shown.filter((x) => x.phase === 'sifre').length;
  const decDone = shown.filter((x) => x.phase === 'coz').length;
  const tagShown = shown.some((x) => x.phase === 'etiket');
  // Saldırı şifreleme bitince, yolda olur.
  const attacked = p.saldiri === 'bit' && encDone === plain.length;
  const rep = repeats(cs);
  const decOk = (i: number) => ds[i] === plain[i];
  const curMark = cur === null ? null : cur.phase === 'sifre' ? (p.kip === 'ecb' && rep[cur.i] ? 'miss' : 'ok') : cur.phase === 'etiket' ? (tagOk(p) ? 'ok' : 'trap') : decOk(cur.i) ? 'ok' : 'trap';
  const inputName = p.kip === 'ecb' ? 'P' : p.kip === 'cbc' ? 'P ⊕ C' : 'N';
  // CBC'de ilk blok önceki şifreli blokla değil IV ile XOR'lanır.
  const fieldName = (i: number) => (p.kip === 'cbc' && i === 0 ? 'P ⊕ IV' : inputName);
  const pairs = pairedIn(cs, encDone);
  const blank = (): MemCell => ({ w: 1, text: '', owner: null, mark: null });

  const fields = (): MemFrame['addr']['fields'] => {
    if (cur === null) return [{ name: { key: 'kip.kip' }, value: p.kip.toUpperCase(), tone: 1 }];
    if (cur.phase === 'etiket')
      return [
        { name: { key: 'kip.gelen' }, value: hex(tagOf(sent(p))), tone: 0 },
        { name: { key: 'kip.hesap' }, value: hex(tagOf(rs)), tone: 2 },
      ];
    if (cur.phase === 'sifre')
      return [
        { name: 'P', value: hex(plain[cur.i]!), tone: 0 },
        { name: fieldName(cur.i), value: hex(enc[cur.i]!.input), tone: 1 },
        { name: 'C', value: hex(cs[cur.i]!), tone: 2 },
      ];
    return [
      { name: 'C', value: hex(rs[cur.i]!), tone: 0 },
      { name: { key: 'kip.cikan' }, value: hex(ds[cur.i]!), tone: 2 },
    ];
  };
  const result = (): Txt | null => {
    if (cur === null) return null;
    if (cur.phase === 'etiket') return { key: tagOk(p) ? 'kip.etiketTamam' : 'kip.etiketRed' };
    if (cur.phase === 'sifre') return { key: `kip.formul.${p.kip}` };
    return { key: decOk(cur.i) ? 'kip.cozuldu' : 'kip.bozuk', vars: { h: letter(ds[cur.i]!) } };
  };

  return {
    owners: ['0', 'duz', 'sifreli', 'cozulen'],
    addr: {
      title: { key: 'kip.baslik', vars: { k: p.kip.toUpperCase() } },
      op: cur ? (cur.phase === 'etiket' ? { key: 'kip.etiket' } : { key: cur.phase === 'sifre' ? 'kip.sifreleniyor' : 'kip.cozuluyor', vars: { i: cur.i + 1 } }) : { key: 'kip.bekliyor', vars: { m: MESSAGE } },
      fields: fields(),
      result: result(),
      mark: curMark,
    },
    mmu: {
      title: { key: 'kip.tablo' },
      cols: [{ key: 'kip.blok' }, inputName, { key: 'kip.giden' }, { key: 'kip.gelen' }],
      rows: plain.map((_, i): Txt[] => [String(i + 1), i < encDone ? hex(enc[i]!.input) : '', i < encDone ? hex(cs[i]!) : '', attacked ? hex(rs[i]!) : '']),
      hit: cur && cur.phase !== 'etiket' ? cur.i : null,
      mark: curMark,
      note: { key: `kip.not.${p.kip}` },
    },
    memory: {
      title: { key: 'kip.bellek', vars: { m: MESSAGE } },
      rows: [
        { label: 'P', cells: [...MESSAGE].map((t, i): MemCell => ({ w: 1, text: t, owner: 1, mark: cur && cur.phase === 'sifre' && cur.i === i ? 'new' : null })) },
        {
          label: 'C',
          cells: cs.map((c, i): MemCell =>
            i < encDone ? { w: 1, text: hex(attacked ? rs[i]! : c), owner: 2, mark: attacked && rs[i] !== c ? 'trap' : p.kip === 'ecb' && pairs[i] ? 'miss' : null } : blank(),
          ),
        },
        {
          label: { key: 'kip.cozulen' },
          cells: ds.map((d, i): MemCell => (i < decDone ? { w: 1, text: letter(d), owner: 3, mark: decOk(i) ? 'ok' : 'trap' } : blank())),
        },
      ],
    },
    trace: {
      slots: plain.length * 2 + 1,
      items: shown.map((x) =>
        x.phase === 'sifre'
          ? { text: hex(cs[x.i]!), mark: p.kip === 'ecb' && rep[x.i] ? 'miss' : 'ok' }
          : x.phase === 'etiket'
            ? { text: { key: 'kip.etiketKutu' }, mark: tagOk(p) ? 'ok' : 'trap' }
            : { text: letter(ds[x.i]!), mark: decOk(x.i) ? 'ok' : 'trap' },
      ),
      stats: k === 0 ? [] : [{ key: 'kip.sayac', vars: { s: encDone, c: decDone } }, ...(tagShown ? [{ key: tagOk(p) ? 'kip.etiketSayac' : 'kip.redSayac' }] : [])],
    },
    time: k,
    event:
      cur === null
        ? null
        : cur.phase === 'etiket'
          ? { key: tagOk(p) ? 'kip.evEtiket' : 'kip.evRed' }
          : cur.phase === 'sifre'
            ? { key: p.kip === 'ecb' && rep[cur.i] ? 'kip.evTekrar' : 'kip.evSifre', vars: { i: cur.i + 1, c: hex(cs[cur.i]!) } }
            : { key: decOk(cur.i) ? 'kip.evCoz' : 'kip.evBozuk', vars: { i: cur.i + 1, h: letter(ds[cur.i]!) } },
    summary: done ? (rejected(p) ? { key: 'kip.bittiRed' } : { key: 'kip.bitti', vars: { r: resultOf(p)! } }) : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (rejected(p) ? { key: 'red' } : { key: 'metin', vars: { r: resultOf(p)! } });

export const kiplerDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'kip', options: MODES },
    { key: 'saldiri', options: ATTACKS },
  ],
  cell: cellOf,
};
