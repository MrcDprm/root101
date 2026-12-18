import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Akış şifreleri: kısa bir anahtardan uzun bir anahtar akışı üretilir ve mesaj bit bit bu akışla XOR'lanır. Buradaki
// üreteç 4 bitlik doğrusal geri beslemeli kaydırma yazmacıdır, LFSR. Her adımda en sağdaki bit akışa çıkar, seçilen
// iki bitin XOR'u sola girer. Yazmaç 4 bit olduğu için en fazla 15 farklı sıfırdan farklı duruma girebilir; durum
// tekrar edince akış da baştan tekrar eder. b3 ⊕ b4 geri beslemesi bütün 15 durumu dolaşır; b2 ⊕ b4 başlangıç
// değerine göre 6 ya da 3 adımda başa döner. Tekrar eden akış, aynı anahtarın iki kez kullanılması gibidir.

export const TAPS = ['34', '24'] as const;
export type Taps = (typeof TAPS)[number];
export const SEEDS = ['1000', '0110'] as const;
export type Seed = (typeof SEEDS)[number];
export type Params = { readonly besleme: Taps; readonly tohum: Seed };
export const ALL_PARAMS: readonly Params[] = TAPS.flatMap((besleme) => SEEDS.map((tohum) => ({ besleme, tohum })));

export const SHIFTS = 16;
// Şifrelenen mesaj: OK, iki bayt, 16 bit.
export const MESSAGE = 'OK';
export const messageBits = [...MESSAGE].map((c) => c.charCodeAt(0).toString(2).padStart(8, '0')).join('');
// Geri beslemeye giren bitlerin sırası, soldan 0 ile başlayarak; b3 ⊕ b4 için 2 ve 3.
export const tapIndexes = (t: Taps) => [...t].map((d) => Number(d) - 1);

export interface Step {
  readonly n: number;
  readonly before: string;
  readonly out: number;
  readonly fb: number;
  readonly after: string;
  // Yazmaç başlangıç değerine döndü.
  readonly back: boolean;
}
export function simulate(p: Params): Step[] {
  const out: Step[] = [];
  let s: string = p.tohum;
  for (let n = 1; n <= SHIFTS; n++) {
    const fb = tapIndexes(p.besleme).reduce((a, i) => a ^ Number(s[i]), 0);
    const after = `${fb}${s.slice(0, 3)}`;
    out.push({ n, before: s, out: Number(s[3]), fb, after, back: after === p.tohum });
    s = after;
  }
  return out;
}
export const periodOf = (p: Params) => simulate(p).find((s) => s.back)!.n;
export const streamOf = (p: Params) => simulate(p).map((s) => s.out).join('');
export const cipherBits = (p: Params) => [...streamOf(p)].map((b, i) => Number(b) ^ Number(messageBits[i])).join('');
const nibble = (s: string) => parseInt(s, 2).toString(16).toUpperCase();

const P = (besleme: Taps, tohum: Seed): Params => ({ besleme, tohum });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('34', '1000') },
  { id: 'tam', show: 'calisma', p: P('34', '1000') },
  { id: 'kisa', show: 'calisma', p: P('24', '1000') },
  { id: 'tohum', show: 'calisma', p: P('24', '0110') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const tapName = (t: Taps) => [...t].map((d) => `b${d}`).join(' ⊕ ');
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { s: p.tohum, f: tapName(p.besleme), m: MESSAGE }), part('hazir-adim', { n: SHIFTS })] };
  const t = periodOf(p);
  return { title: part('b-calisma'), body: [part('sonuc', { a: streamOf(p), t }), part(t === 15 ? 'sonuc-tam' : 'sonuc-kisa', { t, n: SHIFTS })] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const state = cur ? cur.after : p.tohum;
  const taps = tapIndexes(p.besleme);
  const found = shown.find((x) => x.back);
  const mark = cur === null ? null : cur.back ? 'miss' : 'ok';
  const lastRows = shown.slice(-4);
  const bitCell = (t: string, owner: number, m: MemCell['mark']): MemCell => ({ w: 1, text: t, owner, mark: m });
  const later = (i: number) => i >= k;

  return {
    owners: ['0', 'yazmac', 'akis', 'sifreli'],
    addr: {
      title: { key: 'akis.baslik' },
      op: cur ? { key: 'akis.kaydirma', vars: { n: cur.n } } : { key: 'akis.bekliyor', vars: { s: p.tohum } },
      fields: cur
        ? [
            { name: { key: 'akis.yazmac' }, value: cur.before, tone: 0 },
            { name: { key: 'akis.giren' }, value: String(cur.fb), tone: 1 },
            { name: { key: 'akis.cikan' }, value: String(cur.out), tone: 2 },
          ]
        : [{ name: { key: 'akis.besleme' }, value: tapName(p.besleme), tone: 1 }],
      result: cur === null ? null : cur.back ? { key: 'akis.basa', vars: { t: cur.n } } : { key: 'akis.yeni', vars: { s: cur.after } },
      mark,
    },
    mmu: {
      title: { key: 'akis.tablo', vars: { f: tapName(p.besleme) } },
      cols: [{ key: 'akis.adim' }, { key: 'akis.once' }, { key: 'akis.cikan' }, { key: 'akis.sonra' }],
      rows: lastRows.map((x): Txt[] => [String(x.n), x.before, String(x.out), x.after]),
      hit: cur ? lastRows.length - 1 : null,
      mark,
      note: { key: 'akis.not', vars: { s: p.tohum } },
    },
    memory: {
      title: { key: 'akis.bellek' },
      rows: [
        { label: { key: 'akis.yazmac' }, cells: [...state].map((b, i) => bitCell(b, 1, taps.includes(i) ? 'new' : null)) },
        { label: { key: 'akis.akis' }, cells: s.map((x, i) => (later(i) ? bitCell('', 0, null) : bitCell(String(x.out), 2, i === k - 1 ? 'ok' : null))) },
        { label: { key: 'akis.mesaj' }, cells: [...messageBits].map((b) => bitCell(b, 0, null)) },
        { label: { key: 'akis.sifreli' }, cells: [...cipherBits(p)].map((b, i) => (later(i) ? bitCell('', 0, null) : bitCell(b, 3, null))) },
      ],
    },
    trace: {
      slots: SHIFTS,
      items: shown.map((x) => ({ text: nibble(x.after), mark: x.back ? 'miss' : 'ok' })),
      stats: k === 0 ? [] : [found ? { key: 'akis.periyot', vars: { t: found.n } } : { key: 'akis.sayac', vars: { n: k } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.back ? 'akis.evBasa' : 'akis.ev', vars: { o: cur.out, f: cur.fb, s: cur.after, t: cur.n } },
    summary: done ? { key: 'akis.bitti', vars: { t: periodOf(p) } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'periyot', vars: { t: periodOf(p) } });

export const akisDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'besleme', options: TAPS },
    { key: 'tohum', options: SEEDS },
  ],
  cell: cellOf,
};
