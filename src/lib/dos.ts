import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// SYN seliyle hizmet engelleme. Sunucu her SYN için yarı açık bir bağlantı kaydı tutar ve SYN-ACK yollar; kayıtlar
// küçük bir kuyruktadır. Saldırgan SYN yollayıp ACK'i hiç yollamaz, kuyruk dolar ve meşru kullanıcının SYN'i düşer.
// Adres başına sınır, saldırgan kendi gerçek adresini kullanırsa işe yarar. Çok adresli selde, botnetten ya da tek
// makinenin her pakete yazdığı sahte kaynak adreslerinden, her adres sınırın altında kalır. SYN çerezinde kuyruk dolunca sunucu kayıt tutmaz; bağlantı bilgisini sıra numarasına gizli
// bir anahtarla yazar ve ACK geldiğinde yeniden hesaplayıp doğrular.

export const DEFENSES = ['yok', 'sinir', 'cerez'] as const;
export type Defense = (typeof DEFENSES)[number];
export const SOURCES = ['tek', 'dagitik'] as const;
export type Source = (typeof SOURCES)[number];
export type Params = { readonly savunma: Defense; readonly kaynak: Source };
export const ALL_PARAMS: readonly Params[] = DEFENSES.flatMap((savunma) => SOURCES.map((kaynak) => ({ savunma, kaynak })));

export const BACKLOG = 8;
export const PER_IP = 3;
export const WAVES = 3;
export const WAVE = 4;
export const FLOOD = WAVES * WAVE;
export const ATTACKER = '198.51.100.66';
// Dağıtık selde her SYN başka bir adresten gelir: 198.51.100.101, .102 ve devamı.
export const botOf = (i: number) => `198.51.100.${101 + i}`;
export const USER = '192.0.2.7';
// Sahnede adresin yalnız son kısmı gösterilir: 198.51.100.66 için .66.
export const tail = (ip: string) => ip.slice(ip.lastIndexOf('.'));

export type Kind = 'sel' | 'syn' | 'ack' | 'tekrar';
// SYN'in akıbeti: kuyruğa yazıldı, adres sınırına takıldı, kuyruk dolu olduğu için düştü ya da çerezle cevaplandı.
export type Fate = 'kuyruk' | 'sinir' | 'dolu' | 'cerez';
export interface Syn {
  readonly src: string;
  readonly fate: Fate;
}
export interface Step {
  readonly kind: Kind;
  readonly syns: readonly Syn[];
  // Bu adımdan sonra kuyruktaki kayıtların kaynakları.
  readonly queue: readonly string[];
  readonly user: 'bekliyor' | 'kuyrukta' | 'cerezli' | 'dustu' | 'baglandi';
}

export function simulate(p: Params): Step[] {
  const queue: string[] = [];
  const accept = (src: string): Fate => {
    if (p.savunma === 'sinir' && queue.filter((x) => x === src).length >= PER_IP) return 'sinir';
    if (queue.length < BACKLOG) {
      queue.push(src);
      return 'kuyruk';
    }
    return p.savunma === 'cerez' ? 'cerez' : 'dolu';
  };
  const steps: Step[] = [];
  for (let w = 0; w < WAVES; w++) {
    const syns = Array.from({ length: WAVE }, (_, j) => {
      const src = p.kaynak === 'tek' ? ATTACKER : botOf(w * WAVE + j);
      return { src, fate: accept(src) };
    });
    steps.push({ kind: 'sel', syns, queue: [...queue], user: 'bekliyor' });
  }
  const fate = accept(USER);
  const user = fate === 'kuyruk' ? 'kuyrukta' : fate === 'cerez' ? 'cerezli' : 'dustu';
  steps.push({ kind: 'syn', syns: [{ src: USER, fate }], queue: [...queue], user });
  if (user === 'dustu') {
    // Kullanıcı bir süre sonra SYN'i yeniden yollar; saldırı sürdüğü için kuyruk yine doludur.
    steps.push({ kind: 'tekrar', syns: [{ src: USER, fate: 'dolu' }], queue: [...queue], user: 'dustu' });
  } else {
    // ACK gelince kayıt kuyruktan çıkar ya da çerez doğrulanır; bağlantı kurulur.
    if (user === 'kuyrukta') queue.splice(queue.indexOf(USER), 1);
    steps.push({ kind: 'ack', syns: [], queue: [...queue], user: 'baglandi' });
  }
  return steps;
}
export const userOf = (p: Params) => simulate(p).at(-1)!.user;
export type Outcome = 'dustu' | 'baglandi';
export const outcomeOf = (p: Params): Outcome => (userOf(p) === 'baglandi' ? 'baglandi' : 'dustu');
const count = (s: readonly Step[], fate: Fate) => s.filter((x) => x.kind === 'sel').flatMap((x) => x.syns).filter((y) => y.fate === fate).length;

const P = (savunma: Defense, kaynak: Source): Params => ({ savunma, kaynak });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'tek') },
  { id: 'sel', show: 'calisma', p: P('yok', 'tek') },
  { id: 'sinir', show: 'calisma', p: P('sinir', 'tek') },
  { id: 'dagitik', show: 'calisma', p: P('sinir', 'dagitik') },
  { id: 'cerez', show: 'calisma', p: P('cerez', 'dagitik') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const s = simulate(p);
  return { b: BACKLOG, l: PER_IP, n: FLOOD, k: count(s, 'kuyruk'), d: count(s, 'dolu'), s: count(s, 'sinir'), c: count(s, 'cerez'), a: ATTACKER, u: USER };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.kaynak}`, v), part(`hazir-${p.savunma}`, v)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.savunma}-${p.kaynak}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Selden kuyruğa yazılan kayıt sarı, sınıra takılan ya da çerezle cevaplanan yeşil; kullanıcının düşmesi kırmızı.
export function markOf(x: Step): Mark {
  if (x.kind === 'sel') return x.syns.some((y) => y.fate === 'kuyruk' || y.fate === 'dolu') ? 'miss' : 'ok';
  if (x.user === 'dustu') return 'trap';
  return 'ok';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const curMark = cur === null ? null : markOf(cur);
  const queue = cur?.queue ?? [];
  const prevLen = k >= 2 ? s[k - 2]!.queue.length : 0;
  const n = (fate: Fate) => shown.flatMap((x) => (x.kind === 'sel' ? x.syns : [])).filter((y) => y.fate === fate).length;
  // Bu adımdaki SYN'lerin çoğunun akıbeti; olay ve sonuç yazısı buna göre seçilir.
  const mainFate = (x: Step): Fate => {
    const by = (f: Fate) => x.syns.filter((y) => y.fate === f).length;
    return (['kuyruk', 'cerez', 'sinir', 'dolu'] as const).reduce((a, b) => (by(b) > by(a) ? b : a));
  };

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'dos.baslik' };
    if (cur === null) return { title, op: { key: 'dos.bekliyor' }, fields: [field({ key: 'dos.kuyruk' }, `0 / ${BACKLOG}`, 0)], result: null, mark: null };
    if (cur.kind === 'sel') {
      const main = mainFate(cur);
      const first = (k - 1) * WAVE;
      return {
        title,
        op: { key: 'dos.op.sel', vars: { n: WAVE } },
        fields: [field({ key: 'dos.kaynak' }, p.kaynak === 'tek' ? tail(ATTACKER) : `${tail(botOf(first))}-${tail(botOf(first + WAVE - 1)).slice(1)}`, 0), field({ key: 'dos.kuyruk' }, `${queue.length} / ${BACKLOG}`, 2)],
        result: { key: `dos.sonuc.${main}`, vars: { n: cur.syns.filter((y) => y.fate === main).length } },
        mark: curMark,
      };
    }
    const fate = cur.syns[0]?.fate;
    return {
      title,
      op: { key: `dos.op.${cur.kind}` },
      fields: [field({ key: 'dos.kaynak' }, tail(USER), 0), field({ key: 'dos.kuyruk' }, `${queue.length} / ${BACKLOG}`, 2)],
      result: { key: cur.kind === 'ack' ? 'dos.sonuc.baglandi' : `dos.sonuc.${fate}`, vars: { n: 1 } },
      mark: curMark,
    };
  };

  const per = (src: string) => queue.filter((x) => x === src).length;
  const attackerRow: Txt[] =
    p.kaynak === 'tek'
      ? [{ key: 'dos.saldirgan' }, tail(ATTACKER), String(per(ATTACKER))]
      : [{ key: 'dos.saldirgan' }, { key: 'dos.adresler', vars: { n: FLOOD } }, String(Math.max(0, ...queue.filter((x) => x !== USER).map(per)))];
  const rows: Txt[][] = [attackerRow, [{ key: 'dos.kullanici' }, tail(USER), String(per(USER))]];

  const slots: MemCell[] = Array.from({ length: BACKLOG }, (_, i) => {
    const src = queue[i];
    if (src === undefined) return { w: 1, text: '', owner: null, mark: null };
    const fresh = cur?.kind === 'sel' && i >= prevLen;
    return { w: 1, text: tail(src), owner: src === USER ? 1 : 3, mark: src === USER ? 'ok' : fresh ? 'miss' : null };
  });
  const statCell = (key: string, value: number, mark: Mark): MemCell => ({ w: 4, text: { key, vars: { n: value } }, owner: null, mark: value > 0 ? mark : null });
  const userMark: Mark = cur === null || cur.user === 'bekliyor' ? null : cur.user === 'dustu' ? 'trap' : 'ok';

  return {
    owners: ['0', 'kullanici', 'sunucu', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'dos.tablo' },
      cols: [{ key: 'dos.kim' }, { key: 'dos.adres' }, { key: 'dos.yariAcik' }],
      rows,
      hit: cur === null ? null : cur.kind === 'sel' ? 0 : 1,
      mark: cur === null ? null : curMark,
      note: cur === null ? null : { key: `dos.not.${p.savunma}`, vars: { l: PER_IP } },
    },
    memory: {
      title: { key: 'dos.bellek' },
      rows: [
        { label: { key: 'dos.kuyruk' }, cells: slots },
        {
          label: { key: 'dos.sel' },
          // Savunma yokken yalnız düşenler; sınır ya da çerez varken onların sayısı da yanında.
          cells:
            p.savunma === 'yok'
              ? [{ ...statCell('dos.dolu', n('dolu'), 'miss'), w: BACKLOG }]
              : [statCell('dos.dolu', n('dolu'), 'miss'), statCell(p.savunma === 'cerez' ? 'dos.cerezSay' : 'dos.sinirSay', n(p.savunma), 'ok')],
        },
        { label: { key: 'dos.kullanici' }, cells: [{ w: BACKLOG, text: { key: `dos.durum.${cur?.user ?? 'bekliyor'}` }, owner: 1, mark: userMark }] },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x, i) => ({ text: x.kind === 'sel' ? { key: 'dos.chip.sel', vars: { n: i + 1 } } : { key: `dos.chip.${x.kind}` }, mark: markOf(x) })),
      stats: k === 0 ? [] : [{ key: 'dos.sayac', vars: { q: queue.length, b: BACKLOG } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.kind === 'sel' ? `dos.ev.sel.${mainFate(cur)}` : cur.kind === 'ack' ? `dos.ev.ack.${s[k - 2]!.user}` : `dos.ev.${cur.kind}.${cur.user}`, vars: { q: queue.length, b: BACKLOG } },
    summary: done ? { key: `dos.bitti.${outcomeOf(p)}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const dosDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'savunma', options: DEFENSES },
    { key: 'kaynak', options: SOURCES },
  ],
  cell: cellOf,
};
