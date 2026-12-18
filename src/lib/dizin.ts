import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Dosya ve dizin: çekirdek bir yolu bileşen bileşen çözer. Her adımda bir dizinin kayıtları okunur ve sıradaki ad aranır;
// bulunan kayıt bir sonraki dizinin inode numarasını verir. / ile başlayan mutlak yol kökten, öbürleri çalışma
// dizininden başlar. .. her dizinde bulunan ve üst dizini gösteren kayıttır; kökün üstü yine köktür.

export interface Entry {
  readonly name: string;
  readonly inode: number;
}
export interface Node {
  readonly inode: number;
  readonly name: string;
  readonly path: string;
  readonly dir: boolean;
  // Dizinlerin kayıtları; . ve .. dahil, diskteki sırayla.
  readonly entries: readonly Entry[];
}
const dir = (inode: number, name: string, path: string, parent: number, rest: readonly Entry[]): Node => ({
  inode,
  name,
  path,
  dir: true,
  entries: [{ name: '.', inode }, { name: '..', inode: parent }, ...rest],
});
const file = (inode: number, name: string, path: string): Node => ({ inode, name, path, dir: false, entries: [] });
export const NODES: readonly Node[] = [
  dir(2, '/', '/', 2, [
    { name: 'etc', inode: 3 },
    { name: 'home', inode: 5 },
  ]),
  dir(3, 'etc', '/etc', 2, []),
  dir(5, 'home', '/home', 2, [
    { name: 'ayse', inode: 8 },
    { name: 'ali', inode: 9 },
  ]),
  dir(8, 'ayse', '/home/ayse', 5, [
    { name: 'not.txt', inode: 12 },
    { name: 'foto', inode: 13 },
  ]),
  dir(9, 'ali', '/home/ali', 5, [{ name: 'plan.md', inode: 14 }]),
  file(12, 'not.txt', '/home/ayse/not.txt'),
  dir(13, 'foto', '/home/ayse/foto', 8, []),
  file(14, 'plan.md', '/home/ali/plan.md'),
];
export const ROOT = 2;
export const nodeOf = (inode: number) => NODES.find((n) => n.inode === inode)!;
export const byPath = (path: string) => NODES.find((n) => n.path === path)!.inode;

export const PATHS = { mutlak: '/home/ali/plan.md', goreli: 'not.txt', ust: '../ali/plan.md' } as const;
export const KINDS = ['mutlak', 'goreli', 'ust'] as const;
export type Kind = (typeof KINDS)[number];
export const CWDS = ['/home/ayse', '/home/ali', '/'] as const;
export type Cwd = (typeof CWDS)[number];
export type Params = { readonly yol: Kind; readonly dizin: Cwd };
export const ALL_PARAMS: readonly Params[] = KINDS.flatMap((yol) => CWDS.map((dizin) => ({ yol, dizin })));

export interface Step {
  // Okunan dizinin inode numarası, aranan ad ve bulunan kayıt; bulunamazsa null.
  readonly dir: number;
  readonly name: string;
  readonly found: number | null;
}
// Yolun başladığı dizin ve sırayla aranacak adlar.
export function startOf(p: Params): { start: number; names: string[] } {
  const path = PATHS[p.yol];
  const abs = path.startsWith('/');
  return { start: abs ? ROOT : byPath(p.dizin), names: path.split('/').filter((x) => x !== '') };
}
// Her adımda bir dizin okunur; ad bulunamazsa çözümleme durur.
export function resolve(start: number, names: readonly string[]): Step[] {
  const steps: Step[] = [];
  let at = start;
  for (const name of names) {
    const hit = nodeOf(at).entries.find((e) => e.name === name);
    steps.push({ dir: at, name, found: hit ? hit.inode : null });
    if (!hit) break;
    at = hit.inode;
  }
  return steps;
}
export const simulate = (p: Params) => {
  const { start, names } = startOf(p);
  return resolve(start, names);
};
// Sonuç: bulunan inode ya da bulunamayan ad; ve okunan dizin sayısı.
export function resultOf(p: Params) {
  const s = simulate(p);
  const last = s.at(-1)!;
  return { inode: last.found, missing: last.found === null ? last.name : null, reads: s.length };
}

const P = (yol: Kind, dizin: Cwd): Params => ({ yol, dizin });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('mutlak', '/home/ayse') },
  { id: 'mutlak', show: 'calisma', p: P('mutlak', '/home/ayse') },
  { id: 'goreli', show: 'calisma', p: P('goreli', '/home/ayse') },
  { id: 'ust', show: 'calisma', p: P('ust', '/home/ayse') },
  { id: 'kok', show: 'calisma', p: P('ust', '/') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const path = PATHS[p.yol];
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { y: path, d: p.dizin }), part(`hazir-${p.yol}`)] };
  const r = resultOf(p);
  const body = [r.inode !== null ? part('sonuc', { y: path, i: r.inode, n: r.reads }) : part('sonuc-yok', { c: r.missing!, d: nodeOf(simulate(p).at(-1)!.dir).path })];
  // Mutlak yol her çalışma dizininde aynı yere varır; göreli yol çalışma dizinine bağlıdır.
  const same = CWDS.every((d) => resultOf({ ...p, dizin: d }).inode === r.inode);
  body.push(part(same ? 'sonuc-ayni' : 'sonuc-farkli'));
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
  const { start } = startOf(p);
  const path = PATHS[p.yol];

  // Tablo: bu adımda okunan dizin; başlamadan önce başlangıç dizini.
  const table = nodeOf(cur ? cur.dir : start);
  const hit = cur ? table.entries.findIndex((e) => e.name === cur.name) : -1;
  const note: Txt | null =
    cur === null ? null : cur.found !== null ? { key: 'dizin.notBulundu', vars: { c: cur.name, i: cur.found } } : { key: 'dizin.notYok', vars: { c: cur.name } };

  // Disk: inode tablosu. Okunan dizinler yeşil, şimdi okunan mavi, sonunda bulunan dosya da yeşil.
  const read = new Set(shown.map((x) => x.dir));
  if (done && cur && cur.found !== null) read.add(cur.found);
  const markOf = (n: Node): MemCell['mark'] => (cur && n.inode === cur.dir && !done ? 'new' : read.has(n.inode) ? 'ok' : null);
  const cells = (text: (n: Node) => string): MemCell[] => NODES.map((n) => ({ w: 1, text: text(n), owner: n.dir ? 1 : 2, mark: markOf(n) }));

  const ev: Txt | null =
    cur === null
      ? null
      : cur.found === null
        ? { key: 'dizin.evYok', vars: { d: table.path, c: cur.name } }
        : cur.name === '..'
          ? { key: 'dizin.evUst', vars: { d: table.path, i: cur.found } }
          : { key: 'dizin.evBulundu', vars: { d: table.path, c: cur.name, i: cur.found } };
  const r = resultOf(p);
  return {
    owners: ['0', 'dizin', 'dosya'],
    addr: {
      title: { key: 'dizin.baslik' },
      op: { key: 'dizin.yol', vars: { y: path } },
      fields: cur
        ? [
            { name: { key: 'dizin.okunan' }, value: table.path, tone: 0 },
            { name: { key: 'dizin.aranan' }, value: cur.name, tone: 1 },
          ]
        : [{ name: { key: path.startsWith('/') ? 'dizin.kok' : 'dizin.calisma' }, value: nodeOf(start).path, tone: 0 }],
      result: cur === null ? null : cur.found !== null ? { key: 'dizin.inode', vars: { i: cur.found } } : { key: 'dizin.bulunamadi' },
      mark: cur === null ? null : cur.found !== null ? 'ok' : 'trap',
    },
    mmu: {
      title: { key: 'dizin.tablo', vars: { d: table.path } },
      cols: [{ key: 'dizin.ad' }, { key: 'dizin.inodeSutun' }, { key: 'dizin.tur' }],
      rows: table.entries.map((e) => [e.name, String(e.inode), { key: nodeOf(e.inode).dir ? 'dizin.turDizin' : 'dizin.turDosya' }]),
      hit: hit >= 0 ? hit : null,
      mark: cur === null ? null : cur.found !== null ? 'ok' : 'trap',
      note,
    },
    memory: {
      title: { key: 'dizin.bellek' },
      rows: [
        { label: { key: 'dizin.inodeSutun' }, cells: cells((n) => String(n.inode)) },
        { label: { key: 'dizin.ad' }, cells: cells((n) => n.name) },
      ],
    },
    trace: {
      slots: 3,
      items: shown.map((x) => ({ text: x.name, mark: x.found !== null ? 'ok' : 'trap' })),
      stats: k === 0 ? [] : [{ key: 'dizin.sayac', vars: { n: k } }],
    },
    time: k,
    event: ev,
    summary: !done ? null : r.inode !== null ? { key: 'dizin.bitti', vars: { i: r.inode, n: r.reads } } : { key: 'dizin.bittiYok', vars: { c: r.missing! } },
    done,
  };
}

export function cellOf(p: Params): Said {
  const r = resultOf(p);
  return r.inode !== null ? { key: 'inode', vars: { i: r.inode } } : { key: 'yok' };
}

export const dizinDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yol', options: KINDS },
    { key: 'dizin', options: CWDS },
  ],
  cell: cellOf,
};
