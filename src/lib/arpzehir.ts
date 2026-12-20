import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, sha256, utf8 } from './sha256.ts';

// ARP zehirleme: aynı yerel ağdaki saldırgan kurbana ağ geçidinin, ağ geçidine de kurbanın MAC adresi olarak kendi
// adresini bildiren sahte ARP cevapları yollar. ARP'de kimlik doğrulama yoktur; iki önbellek de zehirlenir ve trafik
// saldırgandan geçer. Anahtarda dinamik ARP denetimi açıksa her cevap DHCP'den öğrenilen ve elle yazılan adres kayıtlarıyla
// karşılaştırılır ve sahteler düşer. Trafik HTTPS ise saldırgan arada olsa da içeriği okuyamaz.
// MAC adresleri son üç baytıyla gösterilir.

export const GUARDS = ['yok', 'dai'] as const;
export type Guard = (typeof GUARDS)[number];
export const TRAFFIC = ['http', 'https'] as const;
export type Traffic = (typeof TRAFFIC)[number];
export type Params = { readonly koruma: Guard; readonly trafik: Traffic };
export const ALL_PARAMS: readonly Params[] = GUARDS.flatMap((koruma) => TRAFFIC.map((trafik) => ({ koruma, trafik })));

export const GATEWAY = '192.168.1.1';
export const VICTIM = '192.168.1.20';
export const ATTACKER = '192.168.1.66';
export const MAC = { gw: 'a4:5e:01', kurban: 'b8:27:20', saldirgan: 'de:ad:66' } as const;
export const SITE = 'banka.com';
export const PASSWORD = 'Ankara06';
export const CIPHER = hexOf(sha256(utf8(`tls|parola=${PASSWORD}`))).slice(0, 8);

export type Kind = 'ogren' | 'sahte1' | 'sahte2' | 'giris' | 'ilet';
export const KINDS: readonly Kind[] = ['ogren', 'sahte1', 'sahte2', 'giris', 'ilet'];
export interface Step {
  readonly kind: Kind;
  // Bu adımdan sonra kurbanın önbelleğinde ağ geçidinin, ağ geçidinin önbelleğinde kurbanın MAC adresi.
  readonly victimCache: string;
  readonly gatewayCache: string;
  readonly dropped: boolean;
}
export function simulate(p: Params): Step[] {
  let victimCache: string = MAC.gw;
  let gatewayCache: string = MAC.kurban;
  return KINDS.map((kind): Step => {
    let dropped = false;
    if (kind === 'sahte1' || kind === 'sahte2') {
      // DAI cevaptaki adres eşleşmesini o IP'nin kaydıyla karşılaştırır; saldırganın MAC adresi o IP'ye kayıtlı değildir.
      if (p.koruma === 'dai') dropped = true;
      else if (kind === 'sahte1') victimCache = MAC.saldirgan;
      else gatewayCache = MAC.saldirgan;
    }
    return { kind, victimCache, gatewayCache, dropped };
  });
}
export const poisoned = (p: Params) => simulate(p).at(-1)!.victimCache === MAC.saldirgan;
export type Outcome = 'okudu' | 'arada' | 'engel';
export const outcomeOf = (p: Params): Outcome => (!poisoned(p) ? 'engel' : p.trafik === 'http' ? 'okudu' : 'arada');

const P = (koruma: Guard, trafik: Traffic): Params => ({ koruma, trafik });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'http') },
  { id: 'zehir', show: 'calisma', p: P('yok', 'http') },
  { id: 'https', show: 'calisma', p: P('yok', 'https') },
  { id: 'dai', show: 'calisma', p: P('dai', 'http') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ v: VICTIM, g: GATEWAY, a: ATTACKER, s: SITE, w: PASSWORD, m: MAC.saldirgan, n: MAC.gw });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars();
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.koruma}`), part(`hazir-${p.trafik}`)] };
  return { title: part('b-calisma'), body: [part(p.koruma === 'dai' ? 'sonuc-dai' : `sonuc-yok-${p.trafik}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Düşürülen sahte cevap yeşil; zehirlenen önbellek ve saldırganın okuduğu parola kırmızı, şifreli trafiği görmesi sarı.
export function markOf(x: Step, p: Params): Mark {
  if (x.kind === 'sahte1' || x.kind === 'sahte2') return x.dropped ? 'ok' : 'trap';
  if (x.kind === 'giris') return x.victimCache === MAC.saldirgan ? (p.trafik === 'http' ? 'trap' : 'miss') : 'ok';
  return null;
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const did = (kind: Kind) => shown.some((x) => x.kind === kind);
  const through = cur !== null && cur.victimCache === MAC.saldirgan;

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'arpz.baslik' };
    if (cur === null) return { title, op: { key: 'arpz.bekliyor' }, fields: [field({ key: 'arpz.kurban' }, VICTIM, 0)], result: null, mark: null };
    switch (cur.kind) {
      case 'ogren':
        return { title, op: { key: 'arpz.op.ogren', vars: { g: GATEWAY } }, fields: [field('MAC', MAC.gw, 0)], result: { key: 'arpz.sonuc.ogren' }, mark: curMark };
      case 'sahte1':
      case 'sahte2':
        return {
          title,
          op: `${cur.kind === 'sahte1' ? GATEWAY : VICTIM} → ${MAC.saldirgan}`,
          fields: [field({ key: 'arpz.gonderen' }, MAC.saldirgan, 0)],
          result: { key: `arpz.sonuc.${cur.dropped ? 'dustu' : 'zehir'}` },
          mark: curMark,
        };
      case 'giris':
        return { title, op: { key: 'arpz.op.giris', vars: { s: SITE } }, fields: [field({ key: 'arpz.hedefMac' }, cur.victimCache, 0)], result: { key: `arpz.sonuc.${through ? 'saldirgana' : 'gecide'}` }, mark: curMark };
      case 'ilet':
        return { title, op: { key: 'arpz.op.ilet' }, fields: [field({ key: 'arpz.hedefMac' }, MAC.gw, 0)], result: { key: `arpz.sonuc.${through ? 'iletti' : 'ulasti'}` }, mark: curMark };
    }
  };

  const cacheMark = (row: 0 | 1): Mark => {
    if (cur === null) return null;
    if (cur.kind === 'ogren') return row === 0 ? 'new' : null;
    if (cur.kind === 'sahte1' && row === 0) return curMark;
    if (cur.kind === 'sahte2' && row === 1) return curMark;
    if (cur.kind === 'giris' && row === 0) return curMark;
    // İletme adımında zehirli önbellek kırmızı kalır; saldırının nereden geçtiği görünür.
    if (cur.kind === 'ilet' && row === 0 && through) return 'trap';
    return null;
  };
  const hitRow = cur === null ? null : cur.kind === 'sahte2' ? 1 : cur.kind === 'ilet' && !through ? null : 0;
  const victimCache = cur === null ? '-' : cur.victimCache;
  const gatewayCache = cur?.gatewayCache ?? MAC.kurban;

  // Anahtarın adres kayıtları: ağ geçidi için elle yazılmış sabit kayıt, kurban ve saldırgan için DHCP'den öğrenilenler.
  // DAI açıkken bir IP adresi için gelen sahte cevap o adresin kaydıyla karşılaştırılır; tutmazsa kayıt yeşil olur.
  // Saldırganın kaydını hiçbir sahte cevap sınamaz, o yüzden fake verilmez.
  const binding = (ip: string, mac: string, owner: number, fake: Kind | null): MemCell => {
    const x = fake === null ? undefined : shown.find((y) => y.kind === fake);
    const tail = ip.slice(ip.lastIndexOf('.'));
    return { w: 1, text: `${tail} ${mac}`, owner, mark: x !== undefined && x.dropped && (x === cur || done) ? 'ok' : null };
  };
  const empty = (w: number): MemCell => ({ w, text: '', owner: null, mark: null });
  const seenRow: MemCell[] =
    did('giris') && through
      ? [
          { w: 1, text: SITE, owner: 3, mark: null },
          { w: 2, text: p.trafik === 'http' ? { key: 'arpz.parola', vars: { w: PASSWORD } } : { key: 'arpz.sifreli', vars: { c: CIPHER } }, owner: 3, mark: markOf(s.find((x) => x.kind === 'giris')!, p) },
        ]
      : did('giris')
        ? [{ w: 1, text: { key: 'arpz.gormedi' }, owner: null, mark: 'ok' }, empty(2)]
        : [empty(1), empty(2)];
  const bankRow: MemCell[] = did('ilet') ? [{ w: 1, text: SITE, owner: 2, mark: null }, { w: 2, text: { key: 'arpz.ulasti' }, owner: 2, mark: null }] : [empty(1), empty(2)];

  const event = (): Txt | null => {
    if (cur === null) return null;
    const key = cur.kind === 'sahte1' || cur.kind === 'sahte2' ? `arpz.ev.${cur.kind}.${cur.dropped ? 'dustu' : 'zehir'}` : cur.kind === 'ogren' ? 'arpz.ev.ogren' : `arpz.ev.${cur.kind}.${through ? (p.trafik === 'http' && cur.kind === 'giris' ? 'okudu' : 'arada') : 'temiz'}`;
    return { key, vars: vars() };
  };

  return {
    owners: ['0', 'kurban', 'gecit', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'arpz.tablo' },
      cols: [{ key: 'arpz.kimde' }, 'IP', 'MAC'],
      rows: [
        [{ key: 'arpz.kurban' }, GATEWAY, victimCache],
        [{ key: 'arpz.gecit' }, VICTIM, gatewayCache],
      ],
      hit: hitRow,
      mark: hitRow === null ? null : cacheMark(hitRow as 0 | 1) ?? null,
      note: cur === null ? null : { key: `arpz.not.${p.koruma}` },
    },
    memory: {
      title: { key: 'arpz.bellek' },
      rows: [
        { label: { key: 'arpz.kayitlar' }, cells: [binding(GATEWAY, MAC.gw, 2, 'sahte1'), binding(VICTIM, MAC.kurban, 1, 'sahte2'), binding(ATTACKER, MAC.saldirgan, 3, null)] },
        { label: { key: 'arpz.saldirgan' }, cells: seenRow },
        { label: { key: 'arpz.banka' }, cells: bankRow },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: { key: `arpz.chip.${x.kind}` }, mark: markOf(x, p) })),
      stats: k === 0 ? [] : [{ key: 'arpz.sayac', vars: { n: (cur!.victimCache === MAC.saldirgan ? 1 : 0) + (cur!.gatewayCache === MAC.saldirgan ? 1 : 0) } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `arpz.bitti.${outcomeOf(p)}`, vars: { w: PASSWORD } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const arpZehirDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'koruma', options: GUARDS },
    { key: 'trafik', options: TRAFFIC },
  ],
  cell: cellOf,
};
