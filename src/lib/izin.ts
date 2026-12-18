import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Dosya izinleri: her dosyanın sahip, grup ve diğerleri için üçer biti vardır; okuma, yazma ve çalıştırma. Çekirdek
// isteyen kullanıcının tek bir sınıfını seçer ve yalnız o sınıfın bitlerine bakar: sahipse sahip, değilse ve dosyanın
// grubundaysa grup, ikisi de değilse diğer. Sınıflar toplanmaz; grup bitleri kapalıyken diğer bitleri açık olsa da grup
// üyesi reddedilir. Mod sekizli yazılır; her basamak r için 4, w için 2, x için 1 toplamıdır.

export const USERS = ['ayse', 'ali', 'can'] as const;
export type User = (typeof USERS)[number];
export const GROUPS: Readonly<Record<User, readonly string[]>> = { ayse: ['ayse', 'ekip'], ali: ['ali', 'ekip'], can: ['can'] };
export const OWNER: User = 'ayse';
export const GROUP = 'ekip';
export const MODES = ['640', '604', '755'] as const;
export type Mode = (typeof MODES)[number];
export type Params = { readonly kullanici: User; readonly mod: Mode };
export const ALL_PARAMS: readonly Params[] = USERS.flatMap((kullanici) => MODES.map((mod) => ({ kullanici, mod })));

export const OPS = ['r', 'w', 'x'] as const;
export type Op = (typeof OPS)[number];
export const CLASSES = ['sahip', 'grup', 'diger'] as const;
export type Class = (typeof CLASSES)[number];
const VALUE: Readonly<Record<Op, number>> = { r: 4, w: 2, x: 1 };

// Bir sınıfın bitleri modun basamağından gelir.
export const bitOn = (mode: string, c: Class, op: Op) => (Number(mode[CLASSES.indexOf(c)]) & VALUE[op]) !== 0;
export const symbolic = (mode: string) => CLASSES.map((c) => OPS.map((op) => (bitOn(mode, c, op) ? op : '-')).join('')).join('');
export function classOf(u: User): Class {
  if (u === OWNER) return 'sahip';
  return GROUPS[u].includes(GROUP) ? 'grup' : 'diger';
}
export interface Step {
  readonly op: Op;
  readonly cls: Class;
  readonly ok: boolean;
}
export const simulate = (p: Params): Step[] => OPS.map((op) => ({ op, cls: classOf(p.kullanici), ok: bitOn(p.mod, classOf(p.kullanici), op) }));
// Kullanıcının izinleri, rw- biçiminde.
export const rightsOf = (p: Params) => simulate(p).map((s) => (s.ok ? s.op : '-')).join('');
// Kullanıcının sınıfında kapalı olup diğer sınıfında açık olan işlemler: sınıflar toplanmadığı için reddedilir.
export const shadowed = (p: Params) => OPS.filter((op) => !bitOn(p.mod, classOf(p.kullanici), op) && bitOn(p.mod, 'diger', op));

const P = (kullanici: User, mod: Mode): Params => ({ kullanici, mod });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ayse', '640') },
  { id: 'sahip', show: 'calisma', p: P('ayse', '640') },
  { id: 'grup', show: 'calisma', p: P('ali', '640') },
  { id: 'diger', show: 'calisma', p: P('can', '640') },
  { id: 'sira', show: 'calisma', p: P('ali', '604') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const u = p.kullanici;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { m: p.mod, s: symbolic(p.mod), u }), part(`hazir-${classOf(u)}`, { u })] };
  const s = simulate(p);
  const a = s.filter((x) => x.ok).length;
  const body = [part('sonuc', { u, r: rightsOf(p), a, d: s.length - a })];
  if (shadowed(p).length > 0) body.push(part('sonuc-sira', { u, o: shadowed(p).join(', ') }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const u = p.kullanici;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const cls = classOf(u);
  const owner = (c: Class) => CLASSES.indexOf(c) + 1;

  // Bitler: denetlenen bitler sonucun renginde, şimdi denetlenen kalın.
  const checked = (c: Class, op: Op) => shown.find((x) => x.cls === c && x.op === op);
  const bits: MemCell[] = CLASSES.flatMap((c) =>
    OPS.map((op): MemCell => {
      const x = checked(c, op);
      return { w: 1, text: bitOn(p.mod, c, op) ? op : '-', owner: owner(c), mark: x ? (x.ok ? 'ok' : 'trap') : null };
    }),
  );
  const digits: MemCell[] = CLASSES.map((c, i) => ({ w: 3, text: p.mod[i]!, owner: owner(c), mark: cur && c === cls ? 'new' : null }));

  const mark = cur === null ? null : cur.ok ? 'ok' : 'trap';
  const a = shown.filter((x) => x.ok).length;
  return {
    owners: ['0', 'sahip', 'grup', 'diger'],
    addr: {
      title: { key: 'izin.baslik' },
      op: cur ? { key: `izin.ister.${cur.op}`, vars: { u } } : { key: 'izin.acacak', vars: { u } },
      // Kullanıcının adı işlem satırında; dar sahnede alanlara gruplar ve denetlenen bit sığar.
      fields: [{ name: { key: 'izin.gruplar' }, value: GROUPS[u].join(', '), tone: 0 }, ...(cur ? [{ name: { key: 'izin.bit' }, value: cur.op, tone: 1 as const }] : [])],
      result: cur === null ? null : { key: cur.ok ? 'izin.verildi' : 'izin.reddedildi' },
      mark,
    },
    mmu: {
      title: { key: 'izin.tablo', vars: { o: OWNER, g: GROUP } },
      cols: [{ key: 'izin.sinif' }, 'r', 'w', 'x'],
      rows: CLASSES.map((c): Txt[] => [{ key: `izin.sinifAd.${c}` }, ...OPS.map((op) => (bitOn(p.mod, c, op) ? op : '-'))]),
      hit: cur ? CLASSES.indexOf(cur.cls) : null,
      mark,
      note: cur ? { key: `izin.not.${cls}`, vars: { u, g: GROUP } } : null,
    },
    memory: {
      title: { key: 'izin.bellek', vars: { m: p.mod, s: symbolic(p.mod) } },
      rows: [
        { label: { key: 'izin.bitler' }, cells: bits },
        { label: { key: 'izin.sekizli' }, cells: digits },
      ],
    },
    trace: {
      slots: OPS.length,
      items: shown.map((x) => ({ text: x.op, mark: x.ok ? 'ok' : 'trap' })),
      stats: k === 0 ? [] : [{ key: 'izin.sayac', vars: { a, d: k - a } }],
    },
    time: k,
    event: cur === null ? null : { key: `izin.${cur.ok ? 'evVerildi' : 'evReddedildi'}.${cur.cls}`, vars: { b: cur.op } },
    summary: done ? { key: 'izin.bitti', vars: { u, r: rightsOf(p) } } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: 'haklar', vars: { r: rightsOf(p) } };
}

export const izinDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'kullanici', options: USERS },
    { key: 'mod', options: MODES },
  ],
  cell: cellOf,
};
