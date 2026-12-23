import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Zafiyet, sömürü kodu ve yük ayrı şeylerdir. Sömürü kodu zafiyeti tetikler, yük tetiklendikten sonra çalışır. Dinleyen
// yük hedefte bir port açar ve testi yapan ona bağlanır; geri bağlanan yük hedeften dışarı bağlanır. Güvenlik duvarı
// yalnız gelen trafiği süzüyorsa ikincisi geçer. Duvar bağlantıyı kesse de zafiyet yerinde durur; onu yalnız yama
// kapatır. Yamalı sunucu da aynı sürümü söyler, çünkü dağıtım yamayı sürümü değiştirmeden eklemiştir.

export const GUARDS = ['yok', 'gelen', 'ikisi', 'yama'] as const;
export type Guard = (typeof GUARDS)[number];
export const PAYLOADS = ['dinleyen', 'geri'] as const;
export type Payload = (typeof PAYLOADS)[number];
export type Params = { readonly onlem: Guard; readonly yuk: Payload };
export const ALL_PARAMS: readonly Params[] = GUARDS.flatMap((onlem) => PAYLOADS.map((yuk) => ({ onlem, yuk })));

export const TARGET = '203.0.113.10';
export const TESTER = '198.51.100.20';
// Üç parçalı: iki parçalı sürüm, Türkçe yazılarda ondalık sayı sanılıp virgülle yazılırdı.
export const VERSION = '2.3.1';
export const SERVICE_PORT = 80;
// Yükün kullandığı port: dinleyen yük hedefte bunu açar, geri bağlanan yük testi yapanın bu portuna gider.
export const PAYLOAD_PORT: Record<Payload, number> = { dinleyen: 4444, geri: 443 };
export const PROOF = 'id: www';
// Raporun dayandığı kanıt: zararsız komutun cevabı, müşterinin uygulama kaydı ya da kurulu paketin tam sürümü.
export const EVIDENCE = { baglandi: PROOF, engellendi: 'depo.log', calismadi: `depo ${VERSION}-4` } as const;

// Duvarın kararı. Web portu herkese açık olmalıdır, sömürü kodu da o porttan gelir.
export type Direction = 'gelen' | 'giden';
export const allows = (p: Params, dir: Direction, port: number) =>
  dir === 'gelen' ? port === SERVICE_PORT || (p.onlem !== 'gelen' && p.onlem !== 'ikisi') : p.onlem !== 'ikisi';
export const directionOf = (yuk: Payload): Direction => (yuk === 'dinleyen' ? 'gelen' : 'giden');

export type Kind = 'surum' | 'gonder' | 'yuk' | 'baglan' | 'rapor';
export type Outcome = 'baglandi' | 'engellendi' | 'calismadi';
export function outcomeOf(p: Params): Outcome {
  if (p.onlem === 'yama') return 'calismadi';
  return allows(p, directionOf(p.yuk), PAYLOAD_PORT[p.yuk]) ? 'baglandi' : 'engellendi';
}
export const simulate = (p: Params): readonly Kind[] => (outcomeOf(p) === 'calismadi' ? ['surum', 'gonder', 'rapor'] : ['surum', 'gonder', 'yuk', 'baglan', 'rapor']);

const P = (onlem: Guard, yuk: Payload): Params => ({ onlem, yuk });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('gelen', 'dinleyen') },
  { id: 'dinleyen', show: 'calisma', p: P('gelen', 'dinleyen') },
  { id: 'geri', show: 'calisma', p: P('gelen', 'geri') },
  { id: 'ikisi', show: 'calisma', p: P('ikisi', 'geri') },
  { id: 'yama', show: 'calisma', p: P('yama', 'geri') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ t: TARGET, s: TESTER, v: VERSION, w: SERVICE_PORT, k: PAYLOAD_PORT[p.yuk], d: PAYLOAD_PORT.dinleyen, g: PAYLOAD_PORT.geri });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.yuk}`, v), part(`hazir-${p.onlem}`, v)] };
  const o = outcomeOf(p);
  return { title: part('b-calisma'), body: [part(o === 'calismadi' ? 'sonuc-calismadi' : `sonuc-${o}-${p.yuk}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Zafiyetin tetiklenmesi ve kurulan bağlantı kırmızı; duvarın düşürdüğü bağlantı ve yamanın durdurduğu kod yeşil. Açık
// yerinde kaldığı sürece rapor sarıdır.
export function markOf(kind: Kind, p: Params): Mark {
  const o = outcomeOf(p);
  switch (kind) {
    case 'surum':
      return 'miss';
    case 'gonder':
      // Kodun tutmaması tek başına açığın olmadığını göstermez; yama raporda doğrulanınca yeşil olur.
      return o === 'calismadi' ? null : 'trap';
    case 'yuk':
      return 'trap';
    case 'baglan':
      return o === 'baglandi' ? 'trap' : 'ok';
    case 'rapor':
      return o === 'baglandi' ? 'trap' : o === 'engellendi' ? 'miss' : 'ok';
  }
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const did = (kind: Kind) => s.slice(0, k).includes(kind);
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const o = outcomeOf(p);
  const dir = directionOf(p.yuk);
  const port = PAYLOAD_PORT[p.yuk];

  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'somuru.baslik' };
    const one = (name: string, value: string, tone: 0 | 1 | 2 = 0) => [{ name: { key: `somuru.alan.${name}` }, value, tone }];
    if (cur === null) return { title, op: { key: 'somuru.bekliyor' }, fields: one('hedef', TARGET), result: null, mark: null };
    const op: Txt = { key: `somuru.op.${cur}${cur === 'baglan' ? `.${p.yuk}` : ''}` };
    switch (cur) {
      case 'surum':
        return { title, op, fields: one('surum', VERSION, 1), result: { key: 'somuru.sonuc.surum' }, mark: curMark };
      case 'gonder':
        return { title, op, fields: one('hedef', `${TARGET}:${SERVICE_PORT}`), result: { key: `somuru.sonuc.gonder.${o === 'calismadi' ? 'olmadi' : 'oldu'}` }, mark: curMark };
      case 'yuk':
        return { title, op, fields: one(p.yuk, `:${port}`, 1), result: { key: `somuru.sonuc.yuk.${p.yuk}` }, mark: curMark };
      case 'baglan':
        return { title, op, fields: one('hedef', p.yuk === 'dinleyen' ? `${TARGET}:${port}` : `${TESTER}:${port}`, 2), result: { key: `somuru.sonuc.baglan.${o === 'baglandi' ? 'gecti' : 'dustu'}` }, mark: curMark };
      case 'rapor':
        return { title, op, fields: one('kanit', EVIDENCE[o], 1), result: { key: `somuru.sonuc.rapor.${o}` }, mark: curMark };
    }
  };

  const verdict = (ok: boolean): Txt => ({ key: ok ? 'somuru.izin' : 'somuru.red' });
  const rows: Txt[][] = [
    [{ key: 'somuru.gelen' }, `:${SERVICE_PORT}`, verdict(allows(p, 'gelen', SERVICE_PORT))],
    [{ key: 'somuru.gelen' }, { key: 'somuru.diger' }, verdict(allows(p, 'gelen', PAYLOAD_PORT.dinleyen))],
    [{ key: 'somuru.giden' }, { key: 'somuru.hepsi' }, verdict(allows(p, 'giden', PAYLOAD_PORT.geri))],
  ];
  const hit = cur === 'gonder' ? 0 : cur === 'baglan' ? (dir === 'gelen' ? 1 : 2) : null;

  const blank: MemCell = { w: 1, text: '', owner: null, mark: null };
  const say = (key: string, owner: number | null, mark: Mark, w = 1): MemCell => ({ w, text: { key: `somuru.${key}`, vars: { p: port, v: VERSION, c: PROOF } }, owner, mark });
  const triggered = did('gonder') && o !== 'calismadi';

  return {
    owners: ['0', 'hedef', 'duvar', 'test'],
    addr: addr(),
    mmu: {
      title: { key: 'somuru.tablo' },
      cols: [{ key: 'somuru.yon' }, { key: 'somuru.kapi' }, { key: 'somuru.karar' }],
      rows,
      hit,
      mark: hit === null ? null : curMark,
      // Yama ancak müşteri doğrulayınca bilinir; o ana kadar yalnız duvarın hali yazar.
      note: cur === null ? null : { key: `somuru.not.${p.onlem === 'yama' && !did('rapor') ? 'yok' : p.onlem}` },
    },
    memory: {
      title: { key: 'somuru.bellek' },
      rows: [
        { label: { key: 'somuru.zafiyet' }, cells: [say(did('gonder') ? (triggered ? 'hal.tetiklendi' : did('rapor') ? 'hal.kapali' : 'hal.olmadi') : did('surum') ? 'hal.surum' : 'hal.bilinmiyor', triggered ? 3 : 1, triggered ? 'trap' : did('rapor') ? 'ok' : null)] },
        { label: { key: 'somuru.yukAd' }, cells: did('yuk') ? [say(`yuk.${p.yuk}`, 3, cur === 'yuk' || done ? 'trap' : null)] : did('gonder') && !triggered ? [say('yuk.calismadi', null, null)] : [blank] },
        {
          label: { key: 'somuru.baglanti' },
          cells: did('baglan') ? (o === 'baglandi' ? [say('bag.kuruldu', 3, 'trap'), did('rapor') ? say('bag.kanit', 3, 'trap') : blank] : [say(`bag.dustu.${dir}`, 2, 'ok', 2)]) : [{ ...blank, w: 2 }],
        },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: { key: `somuru.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: `somuru.sayac.${triggered ? 'acik' : did('rapor') ? 'kapali' : 'bilinmiyor'}` }],
    },
    time: k,
    event: cur === null ? null : { key: `somuru.ev.${cur}${cur === 'surum' ? '' : cur === 'yuk' ? `.${p.yuk}` : cur === 'gonder' ? (triggered ? '.oldu' : '.olmadi') : cur === 'baglan' && o === 'engellendi' ? `.dustu.${dir}` : `.${o}`}`, vars: { p: port, v: VERSION, c: PROOF } },
    summary: done ? { key: `somuru.bitti.${o}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const somuruDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'onlem', options: GUARDS },
    { key: 'yuk', options: PAYLOADS },
  ],
  cell: cellOf,
};
