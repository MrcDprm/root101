import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// inode ve bağlantılar: dosyanın türü, bağ sayısı ve veri bloklarının yeri inode'dadır; adı dizin kaydındadır. Sert bağlantı aynı
// inode'a ikinci bir addır ve bağ sayısını artırır; inode, bağ sayısı sıfıra inince serbest kalır. Sembolik bağlantı
// içinde bir yol yazan ayrı bir dosyadır; okunurken o yol yeniden çözülür, ad silinir ya da taşınırsa bağlantı kırılır.

export const TYPES = ['sert', 'sembolik'] as const;
export type LinkType = (typeof TYPES)[number];
export const EVENTS = ['yok', 'tasi', 'sil'] as const;
export type Event = (typeof EVENTS)[number];
export type Params = { readonly tur: LinkType; readonly olay: Event };
export const ALL_PARAMS: readonly Params[] = TYPES.flatMap((tur) => EVENTS.map((olay) => ({ tur, olay })));

export const DIR = '/home/ayse';
export const FILE = 12;
export const SYMLINK = 15;
export interface Entry {
  readonly name: string;
  readonly inode: number;
}
export interface Inode {
  readonly inode: number;
  readonly kind: 'dosya' | 'sembolik';
  readonly links: number;
  // Sembolik bağlantının içinde yazan yol; dosyanın verisi sahnede dile göre yazılır.
  readonly target: string | null;
  readonly free: boolean;
}
export const START_DIR: readonly Entry[] = [
  { name: '.', inode: 8 },
  { name: '..', inode: 5 },
  { name: 'not.txt', inode: FILE },
];
export const START_INODES: readonly Inode[] = [{ inode: FILE, kind: 'dosya', links: 1, target: null, free: false }];

export type Cmd = 'ln' | 'mv' | 'rm' | 'cat';
export interface Step {
  readonly cmd: Cmd;
  readonly line: string;
  // Komuttan sonraki dizin ve inode tablosu.
  readonly dir: readonly Entry[];
  readonly inodes: readonly Inode[];
  // Komutun değiştirdiği ya da okuduğu ad ve inode.
  readonly name: string;
  readonly inode: number | null;
  // cat için: okuma başarılı mı.
  readonly ok: boolean;
}

const lookup = (dir: readonly Entry[], name: string) => dir.find((e) => e.name === name)?.inode ?? null;

export function simulate(p: Params): Step[] {
  let dir = START_DIR;
  let inodes = START_INODES;
  const steps: Step[] = [];
  const setLinks = (n: number, d: number) =>
    inodes.map((x) => (x.inode === n ? { ...x, links: x.links + d, free: x.links + d === 0 } : x));

  // 1. bağlantı kurulur.
  if (p.tur === 'sert') {
    dir = [...dir, { name: 'kopya', inode: FILE }];
    inodes = setLinks(FILE, 1);
  } else {
    dir = [...dir, { name: 'kopya', inode: SYMLINK }];
    inodes = [...inodes, { inode: SYMLINK, kind: 'sembolik', links: 1, target: 'not.txt', free: false }];
  }
  steps.push({ cmd: 'ln', line: p.tur === 'sert' ? 'ln not.txt kopya' : 'ln -s not.txt kopya', dir, inodes, name: 'kopya', inode: lookup(dir, 'kopya'), ok: true });

  // 2. asıl ad taşınır ya da silinir.
  if (p.olay === 'tasi') {
    dir = dir.map((e) => (e.name === 'not.txt' ? { ...e, name: 'eski.txt' } : e));
    steps.push({ cmd: 'mv', line: 'mv not.txt eski.txt', dir, inodes, name: 'eski.txt', inode: FILE, ok: true });
  } else if (p.olay === 'sil') {
    dir = dir.filter((e) => e.name !== 'not.txt');
    inodes = setLinks(FILE, -1);
    steps.push({ cmd: 'rm', line: 'rm not.txt', dir, inodes, name: 'not.txt', inode: FILE, ok: true });
  }

  // 3. kopya okunur; sembolik bağlantıda içindeki yol aynı dizinde yeniden çözülür.
  const via = lookup(dir, 'kopya')!;
  const node = inodes.find((x) => x.inode === via)!;
  const data = node.kind === 'sembolik' ? lookup(dir, node.target!) : via;
  steps.push({ cmd: 'cat', line: 'cat kopya', dir, inodes, name: 'kopya', inode: data, ok: data !== null });
  return steps;
}
export const readOk = (p: Params) => simulate(p).at(-1)!.ok;
export const linksOf = (p: Params) => simulate(p).at(-1)!.inodes.find((x) => x.inode === FILE)!.links;

// Çözümlü soru: doğrudan ve tek dolaylı göstergelerle ulaşılan en büyük dosya, KB. Dolaylı blok, blok boyu bölü
// gösterge boyu kadar gösterge tutar.
export const reachKb = (direct: number, blockKb: number, pointerBytes: number) => direct * blockKb + ((blockKb * 1024) / pointerBytes) * blockKb;

const P = (tur: LinkType, olay: Event): Params => ({ tur, olay });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('sert', 'sil') },
  { id: 'sert', show: 'calisma', p: P('sert', 'sil') },
  { id: 'sembolik', show: 'calisma', p: P('sembolik', 'yok') },
  { id: 'kirik', show: 'calisma', p: P('sembolik', 'sil') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.tur}`), part(`hazir-${p.olay}`)] };
  const body = [part(readOk(p) ? `sonuc-${p.tur}` : 'sonuc-kirik', { n: linksOf(p) })];
  if (p.olay === 'sil') body.push(part(linksOf(p) === 0 ? 'sonuc-bosaldi' : 'sonuc-duruyor'));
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
  const dir = cur ? cur.dir : START_DIR;
  const inodes = cur ? cur.inodes : START_INODES;
  const hit = cur ? dir.findIndex((e) => e.name === cur.name) : -1;
  const failed = cur !== null && !cur.ok;

  // Komutun sonucu ve olayı.
  const node = (n: number) => inodes.find((x) => x.inode === n)!;
  let result: Txt | null = null;
  let note: Txt | null = null;
  let ev: Txt | null = null;
  if (cur?.cmd === 'ln') {
    const sym = p.tur === 'sembolik';
    result = { key: sym ? 'inode.resYeni' : 'inode.resBag', vars: { i: cur.inode! } };
    note = { key: sym ? 'inode.notYeni' : 'inode.notAyni', vars: { i: cur.inode! } };
    ev = { key: sym ? 'inode.evSembolik' : 'inode.evSert', vars: { i: cur.inode! } };
  } else if (cur?.cmd === 'mv') {
    result = { key: 'inode.resTasi', vars: { i: FILE } };
    note = { key: 'inode.notTasi' };
    ev = { key: 'inode.evTasi', vars: { i: FILE } };
  } else if (cur?.cmd === 'rm') {
    const n = node(FILE).links;
    result = { key: n === 0 ? 'inode.resBosaldi' : 'inode.resSil', vars: { n, i: FILE } };
    note = { key: 'inode.notSil' };
    ev = { key: n === 0 ? 'inode.evBosaldi' : 'inode.evSil', vars: { i: FILE } };
  } else if (cur?.cmd === 'cat') {
    const sym = p.tur === 'sembolik';
    result = cur.ok ? { key: 'inode.resOkundu' } : { key: 'inode.resHata' };
    note = !cur.ok ? { key: 'inode.notHata' } : sym ? { key: 'inode.notIzle', vars: { i: SYMLINK, j: FILE } } : { key: 'inode.notDogrudan', vars: { i: FILE } };
    ev = cur.ok ? { key: 'inode.evOkundu' } : { key: 'inode.evKirik' };
  }

  // Disk: her inode bir satır; bu adımda değişen ya da okunan inode mavi, serbest kalan gri. Sembolik bağlantı okunurken
  // önce bağlantının kendi inode'u okunur; bağlantı kırıksa o kırmızı olur.
  const touched = (n: number) => cur !== null && (cur.inode === n || (cur.cmd === 'cat' && p.tur === 'sembolik' && n === SYMLINK));
  const rows = inodes.map((x) => {
    const mark: MemCell['mark'] = x.free ? 'gone' : touched(x.inode) ? (failed ? 'trap' : 'new') : null;
    const owner = x.inode === FILE ? 1 : 2;
    const cells: MemCell[] = x.free
      ? [{ w: 4, text: { key: 'inode.serbest' }, owner: null, mark }]
      : [
          { w: 1, text: { key: x.kind === 'dosya' ? 'inode.turDosya' : 'inode.turSembolik' }, owner, mark },
          { w: 1, text: { key: 'inode.bag', vars: { n: x.links } }, owner, mark },
          { w: 2, text: x.kind === 'dosya' ? { key: 'inode.veriDosya' } : { key: 'inode.veriYol', vars: { y: x.target! } }, owner, mark },
        ];
    return { label: { key: 'inode.satir', vars: { i: x.inode } } as Txt, cells };
  });

  return {
    owners: ['0', 'dosya', 'sembolik'],
    addr: {
      title: { key: 'inode.baslik' },
      op: cur ? { key: 'inode.sira', vars: { k, n: s.length } } : null,
      fields: cur ? [{ name: { key: 'inode.komut' }, value: cur.line, tone: 0 }] : [],
      result,
      mark: cur === null ? null : failed ? 'trap' : 'ok',
    },
    mmu: {
      title: { key: 'inode.tablo', vars: { d: DIR } },
      cols: [{ key: 'inode.ad' }, { key: 'inode.inodeSutun' }],
      rows: dir.map((e) => [e.name, String(e.inode)]),
      hit: hit >= 0 ? hit : null,
      mark: cur === null ? null : failed ? 'trap' : 'ok',
      note,
    },
    memory: { title: { key: 'inode.bellek' }, rows },
    trace: {
      slots: 3,
      items: shown.map((x) => ({ text: x.cmd, mark: x.ok ? 'ok' : 'trap' })),
      stats: k === 0 ? [] : [{ key: 'inode.sayac', vars: { i: FILE, n: node(FILE).links } }],
    },
    time: k,
    event: ev,
    summary: !done ? null : readOk(p) ? { key: 'inode.bitti' } : { key: 'inode.bittiKirik' },
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: readOk(p) ? 'okundu' : 'kirik' };
}

export const inodeDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'tur', options: TYPES },
    { key: 'olay', options: EVENTS },
  ],
  cell: cellOf,
};
