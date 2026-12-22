import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Üç zararlı yazılım türünün altı bilgisayarlık bir ofiste yayılması. Virüs bir programa eklenir ve biri o programı
// açınca bulaşır. Solucan kimseyi beklemez: ağdaki bir açıktan girer ve bulaştığı her makineden yeni hedef dener.
// Truva atı işe yarar bir program gibi görünür, kullanıcı kendi kurar; kopyalanmaz, dışarıdaki komuta sunucusuna
// bağlanır. Yama yalnız solucanın kullandığı açığı kapatır; izin listesi onaysız programı hiç çalıştırmaz.

export const TYPES = ['virus', 'solucan', 'truva'] as const;
export type Malware = (typeof TYPES)[number];
export const GUARDS = ['yok', 'yama', 'izin'] as const;
export type Guard = (typeof GUARDS)[number];
export type Params = { readonly tur: Malware; readonly onlem: Guard };
export const ALL_PARAMS: readonly Params[] = TYPES.flatMap((tur) => GUARDS.map((onlem) => ({ tur, onlem })));

export const N = 6;
// Virüslü programı saat saat kim açtı; null o saat kimsenin açmadığını gösterir.
export const OPENS: readonly (number | null)[] = [0, 2, 3, null, 5];
// Truva atını kuranlar.
export const INSTALLS: readonly number[] = [1, 4];
// Yama dağıtılırken unutulan makine.
export const MISSED = 3;
export const VIRUS_FILE = 'hesap.exe';
export const TROJAN_FILE = 'pdfcevir.exe';
export const COMMAND = '203.0.113.9';
export const PORT = 445;
export const pcName = (i: number) => `PC${i + 1}`;

export type Result = 'bulasti' | 'yamali' | 'izinsiz';
export type Kind = 'ac' | 'bos' | 'ag' | 'kur' | 'baglan';
export interface Step {
  readonly kind: Kind;
  readonly hits: readonly { readonly pc: number; readonly result: Result }[];
  // Bu adımdan sonra bulaşmış makineler ve o ana kadar saldırıyı savuşturanlar.
  readonly infected: readonly number[];
  readonly resisted: readonly number[];
}

export function simulate(p: Params): Step[] {
  const infected: number[] = [];
  const resisted: number[] = [];
  const steps: Step[] = [];
  const attack = (pc: number): { pc: number; result: Result } => {
    const result: Result = p.onlem === 'izin' ? 'izinsiz' : p.onlem === 'yama' && p.tur === 'solucan' && pc !== MISSED ? 'yamali' : 'bulasti';
    (result === 'bulasti' ? infected : resisted).push(pc);
    return { pc, result };
  };
  const push = (kind: Kind, hits: Step['hits']) => steps.push({ kind, hits, infected: [...infected], resisted: [...resisted] });
  if (p.tur === 'virus') for (const pc of OPENS) push(pc === null ? 'bos' : 'ac', pc === null ? [] : [attack(pc)]);
  if (p.tur === 'truva')
    for (const pc of INSTALLS) {
      const hit = attack(pc);
      push('kur', [hit]);
      if (hit.result === 'bulasti') push('baglan', []);
    }
  if (p.tur === 'solucan') {
    // Ağa takılan konuk dizüstü ilk kaynaktır; her kaynak her adımda denenmemiş bir makineye saldırır.
    let next = 0;
    while (next < N) {
      const sources = 1 + infected.length;
      const hits = Array.from({ length: Math.min(sources, N - next) }, () => attack(next++));
      push('ag', hits);
    }
  }
  return steps;
}
export const infectedCount = (p: Params) => simulate(p).at(-1)!.infected.length;

const P = (tur: Malware, onlem: Guard): Params => ({ tur, onlem });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('virus', 'yok') },
  { id: 'virus', show: 'calisma', p: P('virus', 'yok') },
  { id: 'solucan', show: 'calisma', p: P('solucan', 'yok') },
  { id: 'truva', show: 'calisma', p: P('truva', 'yok') },
  { id: 'yama', show: 'calisma', p: P('solucan', 'yama') },
  { id: 'izin', show: 'calisma', p: P('truva', 'izin') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ t: N, n: infectedCount(p), k: simulate(p).length, m: pcName(MISSED), v: VIRUS_FILE, f: TROJAN_FILE, c: COMMAND });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.tur}`, v), part(`hazir-${p.onlem}`, v)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.tur}-${p.onlem}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Bulaşma ve komuta sunucusuna bağlanma kırmızı, bütün denemelerin savuşturulması yeşil.
export function markOf(x: Step): Mark {
  if (x.kind === 'baglan' || x.hits.some((h) => h.result === 'bulasti')) return 'trap';
  return x.hits.length > 0 ? 'ok' : null;
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const curMark = cur === null ? null : (markOf(cur) ?? 'new');
  const names = cur === null ? [] : cur.hits.map((h) => pcName(h.pc));
  const span = names.length > 1 ? `${names[0]}-${names.at(-1)}` : (names[0] ?? '');
  const file = p.tur === 'virus' ? VIRUS_FILE : TROJAN_FILE;

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'zararli.baslik' };
    const own = p.tur === 'solucan' ? field({ key: 'zararli.hedef' }, `${span || 'PC1'} :${PORT}`, 0) : field({ key: 'zararli.dosya' }, file, 0);
    if (cur === null) return { title, op: { key: `zararli.bekliyor.${p.tur}` }, fields: [own], result: null, mark: null };
    const op: Txt = { key: `zararli.op.${cur.kind}`, vars: { pc: span } };
    if (cur.kind === 'baglan') return { title, op, fields: [field({ key: 'zararli.disari' }, `${COMMAND} :443`, 2)], result: { key: 'zararli.sonuc.baglandi' }, mark: curMark };
    if (cur.kind === 'bos') return { title, op, fields: [own], result: { key: 'zararli.sonuc.bekler' }, mark: curMark };
    return { title, op, fields: [own], result: { key: `zararli.sonuc.${cur.hits[0]!.result}` }, mark: curMark };
  };

  const state = (i: number): 'bulasti' | 'savustu' | 'temiz' => (cur?.infected.includes(i) ? 'bulasti' : cur?.resisted.includes(i) ? 'savustu' : 'temiz');
  const now = (i: number) => cur?.hits.some((h) => h.pc === i) ?? false;
  const cells = (text: (i: number) => Txt, marks: boolean): MemCell[] =>
    Array.from({ length: N }, (_, i) => {
      const st = state(i);
      const mark: Mark = !marks || !(now(i) || done) ? null : st === 'bulasti' ? 'trap' : st === 'savustu' ? 'ok' : null;
      return { w: 1, text: text(i), owner: st === 'bulasti' ? 3 : 1, mark };
    });
  const guard = (i: number): Txt => ({ key: `zararli.koruma.${p.onlem === 'yama' ? (i === MISSED ? 'eksik' : 'yama') : p.onlem}` });
  const row = TYPES.indexOf(p.tur);

  return {
    owners: ['0', 'ofis', 'disari', 'zararli'],
    addr: addr(),
    mmu: {
      title: { key: 'zararli.tablo' },
      cols: [{ key: 'zararli.tur' }, { key: 'zararli.yayilma' }, { key: 'zararli.kullanici' }],
      rows: TYPES.map((t): Txt[] => [{ key: `zararli.ad.${t}` }, { key: `zararli.yol.${t}` }, { key: `zararli.gerek.${t}` }]),
      hit: cur === null ? null : row,
      mark: cur === null ? null : curMark,
      note: cur === null ? null : { key: `zararli.not.${p.onlem}`, vars: { m: pcName(MISSED) } },
    },
    memory: {
      title: { key: 'zararli.bellek' },
      rows: [
        { label: { key: 'zararli.makine' }, cells: cells(pcName, true) },
        { label: { key: 'zararli.halAd' }, cells: cells((i) => ({ key: `zararli.hal.${state(i)}` }), false) },
        { label: { key: 'zararli.korumaAd' }, cells: Array.from({ length: N }, (_, i) => ({ w: 1, text: guard(i), owner: null, mark: null })) },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: x.kind === 'baglan' ? { key: 'zararli.komuta' } : x.kind === 'bos' ? '-' : x.hits.length > 1 ? `${x.hits.length} PC` : pcName(x.hits[0]!.pc), mark: markOf(x) })),
      stats: cur === null ? [] : [{ key: 'zararli.sayac', vars: { n: cur.infected.length, t: N } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.hits.length > 0 ? `zararli.ev.${cur.kind}.${cur.hits[0]!.result}` : `zararli.ev.${cur.kind}`, vars: { pc: span, f: file } },
    summary: done ? { key: `zararli.bitti.${cur!.infected.length > 0 ? 'bulasti' : 'temiz'}`, vars: { n: cur!.infected.length, t: N } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (infectedCount(p) > 0 ? { key: 'bulasti', vars: { n: infectedCount(p), t: N } } : { key: 'temiz' });

export const zararliDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'tur', options: TYPES },
    { key: 'onlem', options: GUARDS },
  ],
  cell: cellOf,
};
