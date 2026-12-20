import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, hmacSha256, sha256, utf8 } from './sha256.ts';

// Kablosuz ağ parolasına sözlük saldırısı. WPA2-PSK'de bağlanırken yapılan dört yönlü el sıkışmadaki MIC, parolayla ve
// havadan okunan iki rastgele sayıyla hesaplanır; saldırgan el sıkışmayı yakalayınca her tahmin için MIC'i kendisi
// hesaplayıp yakalananla karşılaştırır, bunu ağdan uzakta ve çok hızlı yapar. WPA3-SAE'de iki taraf parolayı açık
// etmeyen bir Diffie-Hellman değişimi yapar; yakalanan mesajlar bir tahmini sınamaya yetmez, her tahmin erişim noktasıyla
// yeni bir değişim ister. Gerçekte anahtar PBKDF2 ile 4096 turda türetilir; burada kısaltılmış bir HMAC kullanılır.

export const PROTOCOLS = ['wpa2', 'wpa3'] as const;
export type Protocol = (typeof PROTOCOLS)[number];
export const STRENGTHS = ['zayif', 'guclu'] as const;
export type Strength = (typeof STRENGTHS)[number];
export type Params = { readonly protokol: Protocol; readonly parola: Strength };
export const ALL_PARAMS: readonly Params[] = PROTOCOLS.flatMap((protokol) => STRENGTHS.map((parola) => ({ protokol, parola })));

export const SSID = 'EvWifi';
export const PASSWORDS: Record<Strength, string> = { zayif: 'sifre1234', guclu: 'q7Vx2mKp9Lw4' };
// Saldırganın sözlüğü: beş yaygın parola. Gerçek sözlüklerde milyonlarca parola olur.
export const DICTIONARY = ['123456', 'qwerty', 'istanbul', 'sifre1234', 'ankara06'] as const;
const nonce = (label: string) => hexOf(sha256(utf8(label))).slice(0, 4);
export const ANONCE = nonce('erişim noktası rastgele sayısı');
export const SNONCE = nonce('istemci rastgele sayısı');
// Paroladan ve ağ adından türeyen anahtar, ondan da el sıkışmanın MIC değeri; ilk iki bayt.
export const keyOf = (pw: string) => hmacSha256(utf8(pw), utf8(SSID));
export const micOf = (pw: string) => hexOf(hmacSha256(keyOf(pw), utf8(ANONCE + SNONCE))).slice(0, 4);
export const SAE_COMMIT = nonce('SAE commit');
export const SAE_CONFIRM = nonce('SAE confirm');

export type Kind = 'yakala' | 'dene';
export interface Step {
  readonly kind: Kind;
  // Deneme adımında sözlükteki sıra.
  readonly i: number;
  readonly found: boolean;
}
export function simulate(p: Params): Step[] {
  const pw = PASSWORDS[p.parola];
  const steps: Step[] = [{ kind: 'yakala', i: -1, found: false }];
  for (let i = 0; i < DICTIONARY.length; i++) {
    const found = DICTIONARY[i] === pw;
    steps.push({ kind: 'dene', i, found });
    if (found) break;
  }
  return steps;
}
export const foundAt = (p: Params) => simulate(p).find((x) => x.found)?.i ?? null;
export type Outcome = 'kirildi' | 'dayandi' | 'cevrimici';
export const outcomeOf = (p: Params): Outcome => (foundAt(p) === null ? 'dayandi' : p.protokol === 'wpa2' ? 'kirildi' : 'cevrimici');

const P = (protokol: Protocol, parola: Strength): Params => ({ protokol, parola });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('wpa2', 'zayif') },
  { id: 'kirildi', show: 'calisma', p: P('wpa2', 'zayif') },
  { id: 'guclu', show: 'calisma', p: P('wpa2', 'guclu') },
  { id: 'wpa3', show: 'calisma', p: P('wpa3', 'zayif') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const i = foundAt(p);
  return { s: SSID, w: PASSWORDS[p.parola], i: i === null ? 0 : i + 1, m: micOf(PASSWORDS[p.parola]), t: DICTIONARY.length };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.protokol}`), part(`hazir-${p.parola}`, v)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.protokol}-${p.parola}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// WPA2'de yakalanan el sıkışma sarı, bulunan parola kırmızı; WPA3'te yakalanan değişim yeşil, AP ile bulunan parola sarı.
export const markOf = (x: Step, p: Params): Mark => {
  if (x.kind === 'yakala') return p.protokol === 'wpa2' ? 'miss' : 'ok';
  if (!x.found) return null;
  return p.protokol === 'wpa2' ? 'trap' : 'miss';
};

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const wpa2 = p.protokol === 'wpa2';
  const target = micOf(PASSWORDS[p.parola]);
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'wpa.baslik' };
    if (cur === null) return { title, op: { key: 'wpa.bekliyor' }, fields: [field('SSID', SSID, 0)], result: null, mark: null };
    if (cur.kind === 'yakala')
      return { title, op: { key: `wpa.opYakala.${p.protokol}` }, fields: [field({ key: 'wpa.sinama' }, wpa2 ? target : '-', 0)], result: { key: `wpa.sonuc.yakala.${p.protokol}` }, mark: curMark };
    const guess = DICTIONARY[cur.i]!;
    const result: Txt = { key: `wpa.sonuc.${cur.found ? 'tuttu' : 'tutmadi'}.${p.protokol}` };
    return wpa2
      ? { title, op: guess, fields: [field({ key: 'wpa.hesap' }, micOf(guess), 0), field({ key: 'wpa.yakalanan' }, target, 2)], result, mark: curMark }
      : { title, op: guess, fields: [field({ key: 'wpa.yol' }, 'AP', 0)], result, mark: curMark };
  };

  // Havadan yakalanan alanlar ve bir tahmini sınamaya yarayıp yaramadıkları.
  const caught = k > 0;
  const rows: Txt[][] = wpa2
    ? [
        ['ANonce', caught ? ANONCE : '-', { key: 'wpa.evet' }],
        ['SNonce', caught ? SNONCE : '-', { key: 'wpa.evet' }],
        ['MIC', caught ? target : '-', { key: 'wpa.evet' }],
      ]
    : [
        ['commit', caught ? SAE_COMMIT : '-', { key: 'wpa.hayir' }],
        ['confirm', caught ? SAE_CONFIRM : '-', { key: 'wpa.hayir' }],
      ];
  const mmuHit = cur === null ? null : wpa2 ? (cur.kind === 'dene' ? 2 : null) : null;

  const empty: MemCell = { w: 1, text: '', owner: null, mark: null };
  const tried = (i: number) => shown.find((x) => x.kind === 'dene' && x.i === i);
  const wordRow: MemCell[] = DICTIONARY.map((wd, i) => {
    const x = tried(i);
    return { w: 1, text: wd, owner: 3, mark: x === undefined ? null : x === cur ? curMark : x.found ? markOf(x, p) : null };
  });
  const resultRow: MemCell[] = DICTIONARY.map((wd, i) => {
    const x = tried(i);
    if (x === undefined) return empty;
    const text: Txt = wpa2 ? micOf(wd) : { key: x.found ? 'wpa.kabul' : 'wpa.red' };
    return { w: 1, text, owner: 3, mark: x.found ? markOf(x, p) : null };
  });
  const found = shown.some((x) => x.found);
  const netRow: MemCell[] = [
    { w: 2, text: SSID, owner: 1, mark: null },
    { w: 3, text: found ? PASSWORDS[p.parola] : { key: 'wpa.gizli' }, owner: 1, mark: found ? (wpa2 ? 'trap' : 'miss') : null },
  ];

  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.kind === 'yakala') return { key: `wpa.ev.yakala.${p.protokol}`, vars: { s: SSID } };
    return { key: `wpa.ev.${cur.found ? 'tuttu' : 'tutmadi'}.${p.protokol}`, vars: { w: DICTIONARY[cur.i]!, m: micOf(DICTIONARY[cur.i]!) } };
  };

  return {
    owners: ['0', 'ag', 'ap', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'wpa.tablo' },
      cols: [{ key: 'wpa.alan' }, { key: 'wpa.deger' }, { key: 'wpa.sinamaSutun' }],
      rows,
      hit: mmuHit,
      mark: mmuHit === null ? null : curMark,
      note: cur === null ? null : { key: `wpa.not.${p.protokol}` },
    },
    memory: {
      title: { key: 'wpa.bellek' },
      rows: [
        { label: { key: 'wpa.sozluk' }, cells: wordRow },
        { label: { key: wpa2 ? 'wpa.mic' : 'wpa.ap' }, cells: resultRow },
        { label: { key: 'wpa.ag' }, cells: netRow },
      ],
    },
    trace: {
      slots: DICTIONARY.length + 1,
      items: shown.map((x) => ({ text: x.kind === 'yakala' ? { key: 'wpa.chip.yakala' } : { key: 'wpa.chip.dene', vars: { n: x.i + 1 } }, mark: markOf(x, p) })),
      stats: k === 0 ? [] : [{ key: `wpa.sayac.${p.protokol}`, vars: { n: shown.filter((x) => x.kind === 'dene').length, t: DICTIONARY.length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `wpa.bitti.${outcomeOf(p)}`, vars: { w: PASSWORDS[p.parola] } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const wpaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'protokol', options: PROTOCOLS },
    { key: 'parola', options: STRENGTHS },
  ],
  cell: cellOf,
};
