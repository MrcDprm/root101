import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Bulgu yazımı. Aynı bulgu üç biçimde yazılır: araçtan kopyalanan ham kayıt, teknik not ve tam bulgu. Üç okuyanın her biri kendi
// işi için üç parça arar; yönetici karar verecek, geliştirici düzeltecek, düzeltmeyi denetleyen kişi yeniden sınayacak.
// Eksik parça sayısı, yazılan parçalarla aranan parçaların karşılaştırılmasından çıkar.

export const PARTS = ['yer', 'onem', 'etki', 'adim', 'kanit', 'oneri'] as const;
export type Part = (typeof PARTS)[number];
export const STYLES = ['ham', 'teknik', 'tam'] as const;
export type Style = (typeof STYLES)[number];
export const READERS = ['yonetici', 'gelistirici', 'denetleyen'] as const;
export type Reader = (typeof READERS)[number];
export type Params = { readonly yazim: Style; readonly okuyan: Reader };
export const ALL_PARAMS: readonly Params[] = STYLES.flatMap((yazim) => READERS.map((okuyan) => ({ yazim, okuyan })));

export const WRITTEN: Record<Style, readonly Part[]> = { ham: ['yer', 'kanit'], teknik: ['yer', 'onem', 'adim', 'kanit'], tam: PARTS };
export const NEEDED: Record<Reader, readonly [Part, Part, Part]> = { yonetici: ['onem', 'etki', 'oneri'], gelistirici: ['yer', 'adim', 'oneri'], denetleyen: ['yer', 'adim', 'kanit'] };
export const has = (p: Params, x: Part) => WRITTEN[p.yazim].includes(x);
export const missing = (p: Params) => NEEDED[p.okuyan].filter((x) => !has(p, x));

// Bulguyu aç, üç parçayı sırayla ara, sonunda işe başla ya da geri sor.
export const STEPS = 5;
const P = (yazim: Style, okuyan: Reader): Params => ({ yazim, okuyan });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ham', 'gelistirici') },
  { id: 'ham', show: 'calisma', p: P('ham', 'gelistirici') },
  { id: 'teknik', show: 'calisma', p: P('teknik', 'denetleyen') },
  { id: 'yonetici', show: 'calisma', p: P('teknik', 'yonetici') },
  { id: 'tam', show: 'calisma', p: P('tam', 'yonetici') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export type Outcome = 'tamam' | 'eksik';
export const outcomeOf = (p: Params): Outcome => (missing(p).length === 0 ? 'tamam' : 'eksik');
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.yazim}`), part(`hazir-${p.okuyan}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.okuyan}-${p.yazim}`)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Bulunan parça yeşil, yazılmamış parça sarı; iş durursa kırmızı.
export function markOf(k: number, p: Params): Mark {
  if (k === 1) return null;
  if (k <= 4) return has(p, NEEDED[p.okuyan][k - 2]!) ? 'ok' : 'miss';
  return outcomeOf(p) === 'tamam' ? 'ok' : 'trap';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const k = shownTicks(stage.show, STEPS, q);
  const done = stage.show === 'calisma' && k === STEPS;
  const curMark = k === 0 ? null : (markOf(k, p) ?? 'new');
  const needs = NEEDED[p.okuyan];
  const o = outcomeOf(p);
  const looking = k >= 2 && k <= 4 ? needs[k - 2]! : null;
  const checked = needs.slice(0, Math.max(0, Math.min(3, k - 1)));
  const found = checked.filter((x) => has(p, x)).length;

  const field = (name: string, value: string): MemFrame['addr']['fields'] => [{ name: { key: `bulgu.alan.${name}` }, value, tone: 0 }];
  const addr: MemFrame['addr'] =
    k === 0
      ? { title: { key: 'bulgu.baslik' }, op: { key: 'bulgu.bekliyor' }, fields: field('bulgu', 'B-04'), result: null, mark: null }
      : k === 1
        ? { title: { key: 'bulgu.baslik' }, op: { key: `bulgu.op.${p.okuyan}` }, fields: field('bulgu', 'B-04'), result: { key: 'bulgu.sonuc.ac' }, mark: curMark }
        : looking
          ? { title: { key: 'bulgu.baslik' }, op: { key: `bulgu.ara.${looking}` }, fields: field('parca', `${k - 1} / 3`), result: { key: `bulgu.sonuc.${has(p, looking) ? 'var' : 'yok'}` }, mark: curMark }
          : { title: { key: 'bulgu.baslik' }, op: { key: 'bulgu.op.karar' }, fields: field('bulunan', `${found} / 3`), result: { key: `bulgu.sonuc.${o}` }, mark: curMark };

  const rows: Txt[][] = needs.map((x) => [{ key: `bulgu.parca.${x}` }, checked.includes(x) ? { key: `bulgu.durum.${has(p, x) ? 'var' : 'yok'}` } : '-']);
  const line = (x: Part): MemCell[] =>
    checked.includes(x)
      ? [{ w: 1, text: { key: has(p, x) ? `bulgu.metin.${x}` : 'bulgu.bos' }, owner: has(p, x) ? 1 : null, mark: x === looking || done ? (has(p, x) ? 'ok' : 'miss') : null }]
      : [{ w: 1, text: '', owner: null, mark: null }];

  return {
    owners: ['0', 'bulgu', 'okuyan', 'eksik'],
    addr,
    mmu: {
      title: { key: `bulgu.tablo.${p.okuyan}` },
      cols: [{ key: 'bulgu.parcaAd' }, { key: 'bulgu.durumAd' }],
      rows,
      hit: looking ? k - 2 : null,
      mark: looking ? curMark : null,
      note: k === 0 ? null : { key: `bulgu.not.${p.yazim}` },
    },
    memory: { title: { key: 'bulgu.bellek' }, rows: needs.map((x) => ({ label: { key: `bulgu.kisa.${x}` }, cells: line(x) })) },
    trace: {
      slots: STEPS,
      items: Array.from({ length: k }, (_, i) => ({ text: { key: i === 0 ? 'bulgu.chip.ac' : i === 4 ? 'bulgu.chip.karar' : `bulgu.kisa.${needs[i - 1]!}` }, mark: markOf(i + 1, p) })),
      stats: k === 0 ? [] : [{ key: 'bulgu.sayac', vars: { n: found, k: checked.length } }],
    },
    time: k,
    event: k === 0 ? null : { key: k === 1 ? `bulgu.ev.${p.okuyan}` : looking ? `bulgu.ev.${has(p, looking) ? 'var' : 'yok'}.${looking}` : `bulgu.ev.karar.${p.okuyan}.${o}`, vars: { n: missing(p).length } },
    summary: done ? { key: `bulgu.bitti.${o}`, vars: { n: missing(p).length } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (outcomeOf(p) === 'tamam' ? { key: 'tamam' } : { key: 'eksik', vars: { n: missing(p).length } });

export const bulguDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yazim', options: STYLES },
    { key: 'okuyan', options: READERS },
  ],
  cell: cellOf,
};
