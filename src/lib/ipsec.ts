import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, hmacSha256, sha256, utf8 } from './sha256.ts';

// IPsec: iki ofis arasındaki bir dosya isteği internetten geçer, yoldaki gözlemci paketi okur. AH paketi şifrelemez, yalnız
// değişmeyen IP alanları dahil bütününü bir ICV ile korur. ESP yükü şifreler ve ICV'yi yalnız kendi başlığı ile yük
// üzerinden hesaplar. Taşıma kipinde iki uç kendi adresleriyle konuşur; tünel kipinde geçitler paketi bütünüyle yeni bir
// IP başlığının içine koyar. ESP ve tünel birlikte, gözlemciye yalnız iki geçidin adresini bırakır; bu bir VPN'dir.

export const PROTOCOLS = ['ah', 'esp'] as const;
export type Protocol = (typeof PROTOCOLS)[number];
export const MODES = ['tasima', 'tunel'] as const;
export type Mode = (typeof MODES)[number];
export type Params = { readonly protokol: Protocol; readonly kip: Mode };
export const ALL_PARAMS: readonly Params[] = PROTOCOLS.flatMap((protokol) => MODES.map((kip) => ({ protokol, kip })));

// Taşıma kipinde iki uç genel adresli; tünel kipinde iç adresler özel, dışarıda geçitlerin adresleri görünür.
export const HOSTS = { tasima: ['85.10.1.5', '91.20.2.9'], tunel: ['10.1.0.5', '10.2.0.9'] } as const;
export const GATEWAYS = ['85.10.1.1', '91.20.2.2'] as const;
export const PORT = ':445';
export const DATA = 'bordro.pdf';
export const SPI = '0x1001';
const SA_KEY = utf8('ofisler arası SA anahtarı');

export type Part = 'disIp' | 'ip' | 'ipsec' | 'tcp' | 'veri' | 'icv';
export interface Segment {
  readonly part: Part;
  readonly w: number;
  readonly plain: string;
  // IP başlıklarında hedef adresi; kaynak plain'dedir.
  readonly dst?: string;
  readonly enc: boolean;
  // ICV'nin kapsadığı parça.
  readonly auth: boolean;
}
// Şifreli parçanın tele çıkan ilk iki baytı.
export const cipherOf = (plain: string) => hexOf(sha256(utf8(`esp|${plain}`))).slice(0, 4);
export const shown = (s: Segment) => (s.enc ? cipherOf(s.plain) : s.plain);
export const shownDst = (s: Segment) => (s.dst === undefined ? '' : s.enc ? cipherOf(s.dst) : s.dst);

export type Kind = 'paket' | 'tunel' | 'sifrele' | 'baslik' | 'gozlem' | 'dogrula';
export interface Step {
  readonly kind: Kind;
  readonly packet: readonly Segment[];
}
const seg = (part: Part, w: number, plain: string, enc = false, auth = false): Segment => ({ part, w, plain, enc, auth });
export const coveredText = (packet: readonly Segment[]) =>
  packet
    .filter((s) => s.auth && s.part !== 'icv')
    .map((s) => (s.dst === undefined ? shown(s) : `${shown(s)}>${shownDst(s)}`))
    .join('|');
export const icvOf = (packet: readonly Segment[]) => hexOf(hmacSha256(SA_KEY, utf8(coveredText(packet)))).slice(0, 4);
// Paketteki ICV alanının değeri.
export const icvIn = (packet: readonly Segment[]) => packet.find((s) => s.part === 'icv')!.plain;
export function simulate(p: Params): Step[] {
  const inner = [{ ...seg('ip', 2, HOSTS[p.kip][0]), dst: HOSTS[p.kip][1] }, seg('tcp', 1, PORT), seg('veri', 2, DATA)];
  const steps: Step[] = [{ kind: 'paket', packet: inner }];
  let packet: Segment[] = inner;
  if (p.kip === 'tunel') {
    packet = [{ ...seg('disIp', 2, GATEWAYS[0]), dst: GATEWAYS[1] }, ...inner];
    steps.push({ kind: 'tunel', packet });
  }
  const payload = (s: Segment) => (p.kip === 'tunel' ? s.part !== 'disIp' : s.part !== 'ip');
  if (p.protokol === 'esp') {
    packet = packet.map((s) => (payload(s) ? { ...s, enc: true } : s));
    steps.push({ kind: 'sifrele', packet });
  }
  // AH her şeyi, ESP yalnız kendi başlığını ve yükü kapsar. Başlık dış IP'den hemen sonra gelir. ICV, AH'de başlığın
  // içindeki bir alandır; ESP'de paketin sonundadır.
  const head = seg('ipsec', 2, SPI, false, true);
  const covered = packet.map((s) => ({ ...s, auth: p.protokol === 'ah' || payload(s) }));
  const withHead = [covered[0]!, head, ...covered.slice(1)];
  const icv = seg('icv', 1, icvOf(withHead), false, false);
  packet = p.protokol === 'ah' ? [covered[0]!, head, icv, ...covered.slice(1)] : [...withHead, icv];
  steps.push({ kind: 'baslik', packet });
  steps.push({ kind: 'gozlem', packet });
  steps.push({ kind: 'dogrula', packet });
  return steps;
}
// Gözlemcinin okuyabildiği şifresiz iç bilgiler: uç adresleri, port ve veri. Adresler kimin kiminle konuştuğunu, port
// ve veri ne yapıldığını söyler.
export const leaks = (p: Params) => simulate(p).at(-1)!.packet.filter((s) => (s.part === 'ip' || s.part === 'tcp' || s.part === 'veri') && !s.enc);
export const finalPacket = (p: Params) => simulate(p).at(-1)!.packet;
export type Outcome = 'hepsi' | 'uclar' | 'gecitler';
export const outcomeOf = (p: Params): Outcome => (p.protokol === 'ah' ? 'hepsi' : p.kip === 'tasima' ? 'uclar' : 'gecitler');
// NAT kaynak adresi değiştirir; ICV o adresi kapsıyorsa alıcıda tutmaz.
export const natBreaks = (p: Params) => finalPacket(p)[0]!.auth;

const P = (protokol: Protocol, kip: Mode): Params => ({ protokol, kip });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ah', 'tasima') },
  { id: 'ah', show: 'calisma', p: P('ah', 'tasima') },
  { id: 'esp', show: 'calisma', p: P('esp', 'tasima') },
  { id: 'tunel', show: 'calisma', p: P('esp', 'tunel') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const f = finalPacket(p);
  const [src, dst] = HOSTS[p.kip];
  return { a: src, b: dst, g: GATEWAYS[0], h: GATEWAYS[1], v: DATA, i: icvIn(f), c: cipherOf(DATA), n: leaks(p).length };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.protokol}`), part(`hazir-${p.kip}`, v)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.protokol}-${p.kip}`, v), part(natBreaks(p) ? 'sonuc-nat-bozar' : 'sonuc-nat-gecer')] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Gözlemin rengi: veri açıksa kırmızı, yalnız uç adresi açıksa sarı, hiçbir iç bilgi yoksa yeşil.
const gozlemMark = (p: Params): Mark => (p.protokol === 'ah' ? 'trap' : p.kip === 'tasima' ? 'miss' : 'ok');
const OWNER: Record<Part, number> = { disIp: 2, ip: 1, ipsec: 3, tcp: 1, veri: 1, icv: 3 };
const LABEL: Record<Part, Txt> = { disIp: { key: 'ipsec.parca.disIp' }, ip: 'IP', ipsec: '', tcp: 'TCP', veri: { key: 'ipsec.parca.veri' }, icv: 'ICV' };

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const packet = cur?.packet ?? [];
  const prev = k > 1 ? s[k - 2]!.packet : [];
  const observing = cur !== null && (cur.kind === 'gozlem' || cur.kind === 'dogrula');
  const isNew = (x: Segment) => !prev.some((y) => y.part === x.part && y.enc === x.enc);
  // Gözlemde: açık port ve veri kırmızı, açık uç adresi sarı, şifreli parça yeşil. Önceki adımlarda yeni eklenen ya da
  // şifrelenen parça mavi.
  const seenMark = (x: Segment): Mark => (x.enc ? 'ok' : x.part === 'tcp' || x.part === 'veri' ? 'trap' : x.part === 'ip' ? 'miss' : null);
  const markOf = (x: Segment): Mark => (observing ? seenMark(x) : cur?.kind !== 'paket' && isNew(x) ? 'new' : null);
  const wire: MemCell[] = packet.map((x) => ({ w: x.w, text: x.part === 'ipsec' ? p.protokol.toUpperCase() : LABEL[x.part], owner: OWNER[x.part], mark: markOf(x) }));
  const seen: MemCell[] = packet.map((x) => ({ w: x.w, text: shown(x), owner: x.enc ? null : OWNER[x.part], mark: observing ? markOf(x) : null }));
  // Hedef satırı yalnız IP başlıklarının altında dolu; öbür yerler hizalama için çizilmez.
  const dests: MemCell[] = packet.map((x) =>
    x.dst === undefined ? { w: x.w, text: '', owner: null, mark: null, hidden: true } : { w: x.w, text: shownDst(x), owner: x.enc ? null : OWNER[x.part], mark: observing ? markOf(x) : null },
  );

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const [src, dst] = HOSTS[p.kip];
  const last = s.at(-1)!.packet;
  const icv = icvIn(last);
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'ipsec.baslik' };
    if (cur === null) return { title, op: { key: `ipsec.ad.${p.protokol}` }, fields: [field({ key: 'ipsec.kaynak' }, src, 0), field({ key: 'ipsec.hedef' }, dst, 2)], result: null, mark: null };
    // Paket ve tünel adımı iki protokolde aynıdır.
    const same = cur.kind === 'paket' || cur.kind === 'tunel';
    const r: Txt = { key: same ? `ipsec.sonuc.${cur.kind}` : `ipsec.sonuc.${cur.kind}.${p.protokol}` };
    const base = { title, result: r };
    switch (cur.kind) {
      case 'paket':
        return { ...base, op: { key: 'ipsec.opPaket' }, fields: [field({ key: 'ipsec.kaynak' }, src, 0), field({ key: 'ipsec.hedef' }, dst, 2)], mark: 'new' };
      case 'tunel':
        return { ...base, op: { key: 'ipsec.opTunel' }, fields: [field({ key: 'ipsec.kaynak' }, GATEWAYS[0], 0), field({ key: 'ipsec.hedef' }, GATEWAYS[1], 2)], mark: 'new' };
      case 'sifrele':
        return { ...base, op: 'AES', fields: [field({ key: 'ipsec.parca.veri' }, DATA, 0), field({ key: 'ipsec.cikti' }, cipherOf(DATA), 2)], mark: 'ok' };
      case 'baslik':
        return { ...base, op: `${p.protokol.toUpperCase()} SPI ${SPI}`, fields: [field('ICV', icv, 0)], mark: 'new' };
      case 'gozlem':
        return { ...base, op: { key: 'ipsec.opGozlem' }, fields: [field({ key: 'ipsec.okunan' }, String(leaks(p).length), 0)], mark: gozlemMark(p) };
      case 'dogrula':
        return { ...base, op: { key: 'ipsec.opDogrula' }, fields: [field({ key: 'ipsec.gelen' }, icv, 0), field({ key: 'ipsec.hesap' }, icvOf(last), 2)], mark: 'ok' };
    }
  };

  // Kapsam tablosu: her bölüm şifreli mi, ICV kapsıyor mu. Son paketten okunur, ilgili bölüm eklenince görünür.
  const has = (part: Part) => packet.some((x) => x.part === part);
  const yes = (b: boolean): Txt => ({ key: b ? 'ipsec.evet' : 'ipsec.hayir' });
  const final = (part: Part) => last.find((x) => x.part === part)!;
  const ready = cur !== null && (cur.kind === 'baslik' || cur.kind === 'gozlem' || cur.kind === 'dogrula');
  const row = (label: Txt, part: Part): Txt[] => [label, ready ? yes(final(part).enc) : '-', ready ? yes(final(part).auth) : '-'];
  const rows: Txt[][] = [];
  if (has('disIp')) rows.push(row({ key: 'ipsec.parca.disIp' }, 'disIp'));
  if (has('ip')) rows.push(row({ key: p.kip === 'tunel' ? 'ipsec.parca.icIp' : 'ipsec.parca.ipBaslik' }, 'ip'));
  if (has('veri')) rows.push(row({ key: 'ipsec.parca.yuk' }, 'veri'));

  const event = (): Txt | null => {
    if (cur === null) return null;
    const suffix = cur.kind === 'paket' || cur.kind === 'tunel' ? '' : `.${cur.kind === 'gozlem' ? outcomeOf(p) : p.protokol}`;
    return { key: `ipsec.ev.${cur.kind}${suffix}`, vars: { ...vars(p), i: icv } };
  };

  return {
    owners: ['0', 'ic', 'dis', 'ipsec'],
    addr: addr(),
    mmu: {
      title: { key: 'ipsec.tablo' },
      cols: [{ key: 'ipsec.bolum' }, { key: 'ipsec.sifreli' }, { key: 'ipsec.butunluk' }],
      rows,
      // Tablo bir özet; satır seçilmez, renk paketin parçalarında.
      hit: null,
      mark: null,
      note: ready ? { key: natBreaks(p) ? 'ipsec.not.bozar' : 'ipsec.not.gecer' } : null,
    },
    memory: {
      title: { key: 'ipsec.bellek' },
      rows: [
        { label: { key: 'ipsec.hat' }, cells: wire },
        { label: { key: 'ipsec.gozlemci' }, cells: seen },
        { label: { key: 'ipsec.hedefSatir' }, cells: dests },
      ],
    },
    trace: {
      slots: 6,
      items: s.slice(0, k).map((x) => ({ text: { key: `ipsec.chip.${x.kind}` }, mark: x === cur ? (x.kind === 'gozlem' ? gozlemMark(p) : 'new') : x.kind === 'gozlem' ? gozlemMark(p) : null })),
      stats: observing ? [{ key: 'ipsec.sayac', vars: { n: leaks(p).length } }] : [],
    },
    time: k,
    event: event(),
    summary: done ? { key: `ipsec.bitti.${outcomeOf(p)}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const ipsecDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'protokol', options: PROTOCOLS },
    { key: 'kip', options: MODES },
  ],
  cell: cellOf,
};
