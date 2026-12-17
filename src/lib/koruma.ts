import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Bellek koruması: bir fonksiyon 18 baytlık girdiyi yığındaki 16 baytlık tampona sınır denetimi yapmadan kopyalar.
// Fazla 2 bayt tamponun hemen üstündeki dönüş adresini ezer; saldırgan oraya tamponun adresini, yani kendi kodunun
// başını yazar. NX açıksa yığın sayfası çalıştırılamaz ve işlemci tuzağa düşer. ASLR açıksa bölgeler her çalışmada
// başka adreslerdedir; saldırganın bildiği adres boşluğa düşer ve süreç çöker. Adresler 16 bitlik sade bir modeldir.

export const SPACE = 0x10000;
export const REGION = 0x1800;
export const BUFFER = 16;
export const INPUT = 18;
export const AREAS = ['kod', 'veri', 'yigin'] as const;
export type Area = (typeof AREAS)[number];
export const ONOFF = ['var', 'yok'] as const;
export type OnOff = (typeof ONOFF)[number];
export type Params = { readonly nx: OnOff; readonly aslr: OnOff };
export const ALL_PARAMS: readonly Params[] = ONOFF.flatMap((nx) => ONOFF.map((aslr) => ({ nx, aslr })));
// ASLR kapalıyken her çalışmada aynı, açıkken bu çalışmada rastgele seçilmiş tabanlar.
export const BASES: Readonly<Record<OnOff, Readonly<Record<Area, number>>>> = {
  yok: { kod: 0x1000, veri: 0x3000, yigin: 0x7f00 },
  var: { kod: 0x2c00, veri: 0x4e00, yigin: 0x9a40 },
};
// Saldırgan adresleri ASLR kapalı bir çalışmadan öğrenmiştir: tamponun başı.
export const TARGET = BASES.yok.yigin;
// Fonksiyonun asıl dönüş adresi kodun içinde.
export const returnOf = (p: Params) => BASES[p.aslr].kod + 0x240;
export const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(4, '0')}`;

export const areaAt = (p: Params, addr: number): Area | null => AREAS.find((a) => addr >= BASES[p.aslr][a] && addr < BASES[p.aslr][a] + REGION) ?? null;
// İzinler: NX kapalıyken çalıştırma biti denetlenmez, her sayfa çalıştırılabilir.
export const permOf = (a: Area, nx: OnOff) => (a === 'kod' ? 'R-X' : nx === 'var' ? 'RW-' : 'RWX');

export const STEPS = ['kopya', 'tasma', 'donus', 'calistir'] as const;
export type StepId = (typeof STEPS)[number];
export interface Step {
  readonly id: StepId;
  readonly addr: number;
  // tamam; ezildi: dönüş adresi değişti; cokme: eşlenmemiş adres; nx: çalıştırma tuzağı; basari: saldırı kodu çalıştı.
  readonly kind: 'tamam' | 'ezildi' | 'cokme' | 'nx' | 'basari';
}
export function simulate(p: Params): Step[] {
  const stack = BASES[p.aslr].yigin;
  const out: Step[] = [
    { id: 'kopya', addr: stack, kind: 'tamam' },
    { id: 'tasma', addr: stack + BUFFER, kind: 'ezildi' },
  ];
  // Dönüş: işlemci ezilmiş adrese atlar.
  if (areaAt(p, TARGET) === null) return [...out, { id: 'donus', addr: TARGET, kind: 'cokme' }];
  out.push({ id: 'donus', addr: TARGET, kind: 'tamam' });
  const area = areaAt(p, TARGET)!;
  out.push({ id: 'calistir', addr: TARGET, kind: permOf(area, p.nx).endsWith('X') ? 'basari' : 'nx' });
  return out;
}
export const outcome = (p: Params) => simulate(p).at(-1)!.kind;

const P = (nx: OnOff, aslr: OnOff): Params => ({ nx, aslr });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'yok') },
  { id: 'saldiri', show: 'calisma', p: P('yok', 'yok') },
  { id: 'nx', show: 'calisma', p: P('var', 'yok') },
  { id: 'aslr', show: 'calisma', p: P('yok', 'var') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const b = BASES[p.aslr];
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { n: INPUT, t: BUFFER, s: hex(b.yigin), r: hex(returnOf(p)) }), part(`hazir-nx-${p.nx}`), part(`hazir-aslr-${p.aslr}`)],
    };
  const body = [part('sonuc', { r: hex(returnOf(p)), x: hex(TARGET) })];
  body.push(part(`sonuc-${outcome(p)}`, { x: hex(TARGET), s: hex(b.yigin) }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

const MARK: Readonly<Record<Step['kind'], MemCell['mark']>> = { tamam: 'ok', ezildi: 'fault', cokme: 'trap', nx: 'trap', basari: 'fault' };

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const b = BASES[p.aslr];
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const overwritten = k >= 2;
  const ret = overwritten ? TARGET : returnOf(p);

  // Yığın satırı: tampon, dönüş adresi ve fonksiyonu çağıranın çerçevesi.
  const stackRow: MemCell[] = [
    { w: BUFFER, text: k >= 1 ? { key: 'koruma.girdi' } : { key: 'koruma.tampon' }, owner: 1, mark: cur?.id === 'kopya' ? 'ok' : cur?.id === 'calistir' ? MARK[cur.kind] : null },
    { w: 6, text: hex(ret), owner: overwritten ? 4 : 3, mark: cur?.id === 'tasma' || cur?.id === 'donus' ? MARK[cur.kind === 'tamam' ? 'ezildi' : cur.kind] : null },
    { w: 6, text: { key: 'koruma.cagiran' }, owner: 0, mark: null },
  ];
  // Adres alanı: bölgeler tabanlarında, aralar eşlenmemiş. Dönüşte atlanan adres işaretlenir.
  const jump = cur?.id === 'donus' || cur?.id === 'calistir' ? TARGET : null;
  const sorted = [...AREAS].sort((x, y) => b[x] - b[y]);
  const space: MemCell[] = [];
  let at = 0;
  for (const a of sorted) {
    if (b[a] > at) {
      const gapHit = jump !== null && jump >= at && jump < b[a];
      space.push({ w: b[a] - at, text: gapHit ? hex(jump) : '', owner: null, mark: gapHit ? 'trap' : null });
    }
    const inside = jump !== null && jump >= b[a] && jump < b[a] + REGION;
    space.push({ w: REGION, text: { key: `koruma.alan.${a}` }, owner: a === 'kod' ? 3 : a === 'veri' ? 2 : 1, mark: inside ? MARK[cur!.kind] : null });
    at = b[a] + REGION;
  }
  if (at < SPACE) space.push({ w: SPACE - at, text: '', owner: null, mark: null });

  const curArea = cur ? areaAt(p, cur.addr) : null;
  const areaIndex = curArea ? AREAS.indexOf(curArea) : -1;
  const note: Txt | null =
    cur === null
      ? null
      : cur.kind === 'cokme'
        ? { key: 'koruma.notBos', vars: { x: hex(cur.addr) } }
        : cur.kind === 'nx'
          ? { key: 'koruma.notNx' }
          : cur.kind === 'basari'
            ? { key: 'koruma.notX' }
            : { key: 'koruma.notYaz' };
  return {
    owners: ['cagiran', 'yigin', 'veri', 'kod', 'saldirgan'],
    addr: {
      title: { key: 'koruma.baslik' },
      op: cur ? { key: `koruma.adim.${cur.id}` } : null,
      fields: cur
        ? [
            { name: { key: 'koruma.adres' }, value: hex(cur.addr), tone: 0 },
            { name: { key: 'koruma.islem' }, value: cur.id === 'calistir' || cur.id === 'donus' ? 'X' : 'W', tone: 1 },
          ]
        : [],
      result: cur === null ? null : { key: `koruma.sonuc.${cur.kind}` },
      mark: cur === null ? null : MARK[cur.kind],
    },
    mmu: {
      title: { key: 'koruma.tablo' },
      cols: [{ key: 'koruma.bolge' }, { key: 'koruma.taban' }, { key: 'koruma.izin' }],
      rows: AREAS.map((a) => [{ key: `koruma.alan.${a}` }, hex(b[a]), permOf(a, p.nx)]),
      hit: areaIndex < 0 ? null : areaIndex,
      mark: cur === null ? null : MARK[cur.kind],
      note,
    },
    memory: {
      title: { key: 'koruma.bellek' },
      rows: [
        { label: { key: 'koruma.yigin' }, cells: stackRow },
        { label: { key: 'koruma.alanSatir' }, cells: space },
      ],
    },
    trace: {
      slots: STEPS.length,
      items: shown.map((x) => ({ text: x.id === 'donus' ? `→${hex(x.addr)}` : hex(x.addr), mark: MARK[x.kind] })),
      stats: k === 0 ? [] : [{ key: 'koruma.sayac', vars: { w: k >= 2 ? INPUT : BUFFER, r: hex(ret) } }],
    },
    time: k,
    event: cur === null ? null : { key: `koruma.ev.${cur.id}-${cur.kind}`, vars: { x: hex(cur.addr), n: INPUT - BUFFER } },
    summary: done ? { key: `koruma.bitti.${outcome(p)}` } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: outcome(p), vars: {} };
}

export const korumaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'nx', options: ONOFF },
    { key: 'aslr', options: ONOFF },
  ],
  cell: cellOf,
};
