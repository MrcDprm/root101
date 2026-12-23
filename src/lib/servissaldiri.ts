import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// İç ağda unutulmuş üç servis: isimsiz girişe açık FTP, varsayılan topluluk adı public olan SNMP ve parolasız Redis.
// Hiçbirinde yazılım hatası yoktur, açık olan ayardır. Parola konunca servis görünür ama girilemez; yalnız yönetim
// ağına açılınca taramada bile görünmez. Ağ cihazı ayrı bir adrestedir; FTP ile Redis aynı sunucudadır. Bulunan bilgi çoğunlukla bir sonraki sisteme götürür.

export const SERVICES = ['ftp', 'snmp', 'redis'] as const;
export type Service = (typeof SERVICES)[number];
export const SETTINGS = ['acik', 'parola', 'kisitli'] as const;
export type Setting = (typeof SETTINGS)[number];
export type Params = { readonly servis: Service; readonly ayar: Setting };
export const ALL_PARAMS: readonly Params[] = SERVICES.flatMap((servis) => SETTINGS.map((ayar) => ({ servis, ayar })));

interface Info {
  readonly host: string;
  readonly ad: string;
  readonly port: number;
  // Testin denediği varsayılan giriş ve servisin buna verdiği cevap.
  readonly istek: string;
  readonly cevap: string;
  readonly red: string;
}
export const INFO: Record<Service, Info> = {
  ftp: { host: '10.0.0.30', ad: 'FTP', port: 21, istek: 'login: anonymous', cevap: '230 Login successful', red: '530 Login incorrect' },
  snmp: { host: '10.0.0.2', ad: 'SNMP', port: 161, istek: 'GET sysName, public', cevap: 'sysName = ofis-sw1', red: '-' },
  redis: { host: '10.0.0.30', ad: 'Redis', port: 6379, istek: 'PING', cevap: 'PONG', red: 'NOAUTH Authentication required' },
};
export type Kind = 'tara' | 'dene' | 'oku' | 'rapor';
export type Outcome = 'okundu' | 'girilemedi' | 'gorunmedi';
export const outcomeOf = (p: Params): Outcome => (p.ayar === 'acik' ? 'okundu' : p.ayar === 'parola' ? 'girilemedi' : 'gorunmedi');
// Servise ulaşılamıyorsa denenecek bir giriş, girilemiyorsa okunacak bir şey yoktur.
export const simulate = (p: Params): readonly Kind[] => (p.ayar === 'acik' ? ['tara', 'dene', 'oku', 'rapor'] : p.ayar === 'parola' ? ['tara', 'dene', 'rapor'] : ['tara', 'rapor']);

const P = (servis: Service, ayar: Setting): Params => ({ servis, ayar });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ftp', 'acik') },
  { id: 'ftp', show: 'calisma', p: P('ftp', 'acik') },
  { id: 'snmp', show: 'calisma', p: P('snmp', 'acik') },
  { id: 'redis', show: 'calisma', p: P('redis', 'acik') },
  { id: 'parola', show: 'calisma', p: P('redis', 'parola') },
  { id: 'kisitli', show: 'calisma', p: P('redis', 'kisitli') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ h: INFO[p.servis].host, a: INFO[p.servis].ad, p: INFO[p.servis].port, i: INFO[p.servis].istek });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.servis}`, v), part(`hazir-${p.ayar}`)] };
  return { title: part('b-calisma'), body: [part(p.ayar === 'kisitli' ? 'sonuc-kisitli' : `sonuc-${p.servis}-${p.ayar}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Okunan bilgi kırmızı, görünen ama girilemeyen servis sarı, reddedilen giriş ve görünmeyen port yeşil.
export function markOf(kind: Kind, p: Params): Mark {
  const o = outcomeOf(p);
  if (kind === 'tara') return o === 'gorunmedi' ? 'ok' : 'miss';
  if (kind === 'dene' || kind === 'oku') return o === 'okundu' ? 'trap' : 'ok';
  return o === 'okundu' ? 'trap' : o === 'girilemedi' ? 'miss' : 'ok';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const did = (kind: Kind) => s.slice(0, k).includes(kind);
  const curMark = cur === null ? null : markOf(cur, p);
  const info = INFO[p.servis];
  const o = outcomeOf(p);
  // FTP'ye parola konsa da parola ağda açık gider; raporda ayrı bir bulgudur.
  const report = p.servis === 'ftp' && o === 'girilemedi' ? 'ftpparola' : o;
  // Ayar, giriş denenince ya da port hiç cevap vermeyince anlaşılır.
  const known = did('dene') || (did('tara') && o === 'gorunmedi');

  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'servis.baslik' };
    const one = (name: string, value: string, tone: 0 | 1 | 2 = 0) => [{ name: { key: `servis.alan.${name}` }, value, tone }];
    if (cur === null) return { title, op: { key: 'servis.bekliyor' }, fields: one('hedef', info.host), result: null, mark: null };
    const op: Txt = { key: `servis.op.${cur}` };
    if (cur === 'tara') return { title, op, fields: one('hedef', `${info.host}:${info.port}`), result: { key: `servis.sonuc.tara.${o === 'gorunmedi' ? 'sessiz' : 'acik'}` }, mark: curMark };
    if (cur === 'dene') return { title, op, fields: one('istek', info.istek, 1), result: { key: `servis.sonuc.dene.${o === 'okundu' ? 'kabul' : 'red'}` }, mark: curMark };
    if (cur === 'oku') return { title, op, fields: one('servis', info.ad, 1), result: { key: `servis.sonuc.oku.${p.servis}` }, mark: curMark };
    return { title, op, fields: one('servis', info.ad), result: { key: `servis.sonuc.rapor.${report}` }, mark: curMark };
  };

  const row = SERVICES.indexOf(p.servis);
  const rows: Txt[][] = SERVICES.map((x): Txt[] => [INFO[x].ad, `:${INFO[x].port}`, x === p.servis && did('tara') ? { key: `servis.giris.${o === 'gorunmedi' ? 'gorunmez' : did('dene') ? (o === 'okundu' ? 'serbest' : 'parolali') : 'bilinmez'}` } : '-']);
  const cell = (text: Txt, owner: number | null, mark: Mark = null): MemCell[] => [{ w: 1, text, owner, mark }];
  const blank = cell('', null);
  // Eski SNMP sürümleri kapatılmış cihaz, public sözcüğüyle gelen isteğe hiç cevap vermez.
  const answer: Txt = o === 'okundu' ? info.cevap : info.red === '-' ? { key: 'servis.cevapyok' } : info.red;

  return {
    owners: ['0', 'servis', 'bulunan', 'test'],
    addr: addr(),
    mmu: {
      title: { key: 'servis.tablo' },
      cols: [{ key: 'servis.servis' }, { key: 'servis.port' }, { key: 'servis.girisAd' }],
      rows,
      hit: cur === null ? null : row,
      mark: cur === null ? null : curMark,
      note: known ? { key: `servis.not.${p.ayar}` } : null,
    },
    memory: {
      title: { key: 'servis.bellek' },
      rows: [
        { label: { key: 'servis.istek' }, cells: did('dene') ? cell(info.istek, 3) : done && o === 'gorunmedi' ? cell({ key: 'servis.denenmedi' }, null) : blank },
        { label: { key: 'servis.cevap' }, cells: did('dene') ? cell(answer, 1, o === 'okundu' ? 'trap' : 'ok') : did('tara') && o === 'gorunmedi' ? cell({ key: 'servis.sessiz' }, 1, 'ok') : blank },
        { label: { key: 'servis.bulunan' }, cells: did('oku') ? cell({ key: `servis.bilgi.${p.servis}` }, 2, 'trap') : did('rapor') ? cell({ key: `servis.bilgi.${report}` }, null, o === 'girilemedi' ? 'miss' : 'ok') : blank },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: { key: `servis.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: `servis.sayac.${!known ? 'bekler' : o === 'okundu' ? p.servis : o}` }],
    },
    time: k,
    event: cur === null ? null : { key: `servis.ev.${cur}.${cur === 'oku' ? p.servis : cur === 'rapor' ? report : o}`, vars: vars(p) },
    summary: done ? { key: `servis.bitti.${o}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const servisSaldiriDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'servis', options: SERVICES },
    { key: 'ayar', options: SETTINGS },
  ],
  cell: cellOf,
};
