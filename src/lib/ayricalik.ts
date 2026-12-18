import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemFrame, MemTopicDef } from './bellek.ts';
import { bitOn, symbolic } from './izin.ts';

// Kullanıcılar ve ayrıcalıklar: her sürecin gerçek ve etkin kullanıcısı vardır; izin denetimi etkin kullanıcıyla yapılır.
// Program dosyasının setuid biti açıksa süreç, çalıştıranın değil dosya sahibinin kimliğiyle çalışır. root, yani
// kullanıcı numarası 0, okuma denetimine takılmaz. ali, sahibi root ya da ayse olan bir yedekleme programını çalıştırır;
// program üç dosyayı okumak ister.

export const SETUID = ['yok', 'var'] as const;
export type Setuid = (typeof SETUID)[number];
export const OWNERS = ['root', 'ayse'] as const;
export type Owner = (typeof OWNERS)[number];
export type Params = { readonly setuid: Setuid; readonly sahip: Owner };
export const ALL_PARAMS: readonly Params[] = SETUID.flatMap((setuid) => OWNERS.map((sahip) => ({ setuid, sahip })));

export const RUNNER = 'ali';
export const UIDS: Readonly<Record<string, number>> = { root: 0, ayse: 1000, ali: 1001 };
export interface FileInfo {
  readonly name: string;
  readonly owner: string;
  readonly mode: string;
}
export const FILES: readonly FileInfo[] = [
  { name: 'shadow', owner: 'root', mode: '640' },
  { name: 'not.txt', owner: 'ayse', mode: '600' },
  { name: 'plan.md', owner: 'ali', mode: '600' },
];

// Etkin kullanıcı: setuid açıksa program sahibi, kapalıysa çalıştıran.
export const effectiveOf = (p: Params) => (p.setuid === 'var' ? p.sahip : RUNNER);
export type Why = 'root' | 'sahip' | 'diger';
export interface Step {
  readonly file: FileInfo;
  readonly why: Why;
  readonly ok: boolean;
}
// Okuma denetimi; dosyaların grupları bu kullanıcıların hiçbirinin grubu değildir, bu yüzden sahip değilse diğer bitleri.
export function canRead(user: string, f: FileInfo): Step {
  if (UIDS[user] === 0) return { file: f, why: 'root', ok: true };
  const why: Why = f.owner === user ? 'sahip' : 'diger';
  return { file: f, why, ok: bitOn(f.mode, why, 'r') };
}
export const simulate = (p: Params): Step[] => FILES.map((f) => canRead(effectiveOf(p), f));
export const readCount = (p: Params) => simulate(p).filter((s) => s.ok).length;

const P = (setuid: Setuid, sahip: Owner): Params => ({ setuid, sahip });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'root') },
  { id: 'normal', show: 'calisma', p: P('yok', 'root') },
  { id: 'setuid', show: 'calisma', p: P('var', 'root') },
  { id: 'sahip', show: 'calisma', p: P('var', 'ayse') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { o: p.sahip }), part(`hazir-${p.setuid}`, { o: p.sahip })] };
  const e = effectiveOf(p);
  const a = readCount(p);
  const body = [part('sonuc', { e, a, d: FILES.length - a })];
  body.push(part(UIDS[e] === 0 ? 'sonuc-root' : e === RUNNER ? 'sonuc-normal' : 'sonuc-kayip'));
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
  const e = effectiveOf(p);
  const changed = e !== RUNNER;
  const mark = cur === null ? null : cur.ok ? 'ok' : 'trap';
  const a = shown.filter((x) => x.ok).length;
  // Programın modu: setuid açıkken sahibin x biti yerine s yazılır.
  const programMode = p.setuid === 'var' ? 'rwsr-xr-x' : symbolic('755');
  const uid = (u: string) => `${u} ${UIDS[u]}`;
  return {
    owners: ['0', 'root', 'ayse', 'ali'],
    addr: {
      title: { key: 'ayricalik.baslik' },
      op: { key: 'ayricalik.calistiran', vars: { u: RUNNER } },
      fields: [
        { name: { key: 'ayricalik.gercek' }, value: RUNNER, tone: 0 },
        { name: { key: 'ayricalik.etkin' }, value: e, tone: 1 },
      ],
      result: cur === null ? null : { key: cur.ok ? 'ayricalik.okundu' : 'ayricalik.reddedildi', vars: { f: cur.file.name } },
      mark,
    },
    mmu: {
      title: { key: 'ayricalik.tablo' },
      cols: [{ key: 'ayricalik.dosya' }, { key: 'ayricalik.sahip' }, { key: 'ayricalik.izin' }],
      rows: FILES.map((f) => [f.name, f.owner, symbolic(f.mode)]),
      hit: cur ? FILES.indexOf(cur.file) : null,
      mark,
      note: cur ? { key: `ayricalik.not.${cur.why}`, vars: { e } } : null,
    },
    memory: {
      title: { key: 'ayricalik.bellek' },
      rows: [
        {
          label: { key: 'ayricalik.program' },
          cells: [
            { w: 1, text: { key: 'ayricalik.programSahip', vars: { o: p.sahip } }, owner: OWNERS.indexOf(p.sahip) + 1, mark: null },
            { w: 1, text: programMode, owner: OWNERS.indexOf(p.sahip) + 1, mark: p.setuid === 'var' ? 'new' : null },
          ],
        },
        {
          label: { key: 'ayricalik.surec' },
          cells: [
            { w: 1, text: { key: 'ayricalik.gercekId', vars: { u: uid(RUNNER) } }, owner: 3, mark: null },
            { w: 1, text: { key: 'ayricalik.etkinId', vars: { u: uid(e) } }, owner: e === RUNNER ? 3 : OWNERS.indexOf(e as Owner) + 1, mark: changed ? 'new' : null },
          ],
        },
      ],
    },
    trace: {
      slots: FILES.length,
      items: shown.map((x) => ({ text: x.file.name, mark: x.ok ? 'ok' : 'trap' })),
      stats: k === 0 ? [] : [{ key: 'ayricalik.sayac', vars: { a, d: k - a } }],
    },
    time: k,
    event: cur === null ? null : { key: `ayricalik.ev.${cur.why === 'root' ? 'root' : cur.ok ? 'ok' : 'red'}`, vars: { e, f: cur.file.name } },
    summary: done ? { key: 'ayricalik.bitti', vars: { e, a: readCount(p) } } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: 'sonuc', vars: { e: effectiveOf(p), a: readCount(p), n: FILES.length } };
}

export const ayricalikDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'setuid', options: SETUID },
    { key: 'sahip', options: OWNERS },
  ],
  cell: cellOf,
};
