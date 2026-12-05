import type { Step, Timeline } from '@root101/cekirdek';
import { DATA, type FrameSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';

// Kablosuz LAN ve CSMA/CA: bir erişim noktası, AP, ve ona çerçeve gönderen üç istasyon, A, B ve C. AP herkesi duyar;
// B ortadadır ve herkesi duyar; C, A'nın menzili dışındaysa A ile C birbirini duymaz, yani gizli istasyondur.
// Benzetim 802.11 DCF'yi mikrosaniye adımlarıyla yürütür: kanal DIFS boyunca boş kalınca backoff sayacı slot slot
// azalır, kanal dolunca sayaç donar, sıfıra inince istasyon gönderir. RTS, CTS ve DATA çerçevelerindeki Duration
// alanı, çerçeveyi çözen öbür istasyonlarda NAV'ı kurar. Alıcı yanıtı SIFS sonra gelir; gelmezse CW iki katına çıkar.
export type Station = 'a' | 'b' | 'c';
export type NodeId = Station | 'ap';
export type FrameKind = 'rts' | 'cts' | 'data' | 'ack';

export const STATIONS: readonly Station[] = ['a', 'b', 'c'];
export const NODES: readonly NodeId[] = ['a', 'b', 'c', 'ap'];

// 802.11a ve g'nin OFDM süreleri, mikrosaniye.
export const SLOT = 9;
export const SIFS = 16;
export const DIFS = SIFS + 2 * SLOT;
export const CW_MIN = 15;
export const CW_MAX = 1023;
// 802.11'in kısa yeniden deneme sınırı: bu kadar denemede yanıt alınamazsa çerçeve atılır.
export const RETRY_LIMIT = 7;

// OFDM'de bir çerçeve 20 µs önsözle başlar, sonra 4 µs'lik semboller gelir; 16 bitlik SERVICE alanı ve 6 kuyruk biti
// de sembollere girer. Bir sembol 6 Mb/s'de 24, 54 Mb/s'de 216 bit taşır.
export const airtime = (bytes: number, mbps: number) => 20 + 4 * Math.ceil((16 + 8 * bytes + 6) / (4 * mbps));
// Kontrol çerçeveleri ağın temel hızı 6 Mb/s ile, veri 54 Mb/s ile gider.
export const CONTROL_RATE = 6;
export const DATA_RATE = 54;
// Ping'in verisi 1472 bayt: 8 bayt ICMP ve 20 bayt IPv4 başlığıyla 1500 baytlık bir IP paketi olur.
export const PING_BYTES = 1472;
export const FRAME_BYTES: Readonly<Record<FrameKind, number>> = {
  rts: 20,
  cts: 14,
  ack: 14,
  // 24 bayt 802.11 başlığı, 8 bayt LLC ve SNAP, 1500 bayt IP paketi, 4 bayt FCS.
  data: 24 + 8 + 20 + 8 + PING_BYTES + 4,
};
export const TIME: Readonly<Record<FrameKind, number>> = {
  rts: airtime(FRAME_BYTES.rts, CONTROL_RATE),
  cts: airtime(FRAME_BYTES.cts, CONTROL_RATE),
  ack: airtime(FRAME_BYTES.ack, CONTROL_RATE),
  data: airtime(FRAME_BYTES.data, DATA_RATE),
};
// Duration alanı: bu çerçeveden sonra kanalın daha ne kadar dolu kalacağı. Duyan istasyon NAV'ını buna göre kurar.
export const DURATION: Readonly<Record<FrameKind, number>> = {
  ack: 0,
  data: SIFS + TIME.ack,
  cts: SIFS + TIME.data + SIFS + TIME.ack,
  rts: SIFS + TIME.cts + SIFS + TIME.data + SIFS + TIME.ack,
};
// Gönderen yanıtı bu kadar bekler; yanıt bu sürede bitmemişse gelmedi sayılır.
export const timeoutOf = (kind: 'rts' | 'data') => SIFS + (kind === 'rts' ? TIME.cts : TIME.ack);

export const PICKS = [2, 6, 9, 12] as const;
export type Pick = (typeof PICKS)[number];

export interface CaParams {
  readonly rts: boolean;
  // C, A'nın menzili içinde mi; değilse A ile C birbirini duymaz.
  readonly near: boolean;
  // İlk denemede seçilen backoff slot sayısı.
  readonly picks: Readonly<Record<Station, Pick>>;
  // İlk ACK'i yolda bozulan istasyon; aynı anda en çok bir tane.
  readonly lostAck: Station | null;
}

export const CA_LESSON: CaParams = { rts: true, near: false, picks: { a: 2, b: 6, c: 12 }, lostAck: null };

// Yeniden denemelerde seçilen slot sayıları: ikinci denemede CW 31, üçüncüde 63 olur. Benzetim rastgele seçmez ki
// sahne, metin ve testler her açılışta aynı olsun.
export const RETRY_PICKS: Readonly<Record<Station, readonly number[]>> = {
  a: [2, 61, 14, 122, 75, 89],
  b: [23, 29, 79, 107, 25, 79],
  c: [5, 45, 75, 91, 51, 32],
};
export const cwOf = (attempt: number) => Math.min((CW_MIN + 1) * 2 ** (attempt - 1) - 1, CW_MAX);

export const hears = (p: CaParams, x: NodeId, y: NodeId) => {
  if (x === y) return false;
  if (x === 'ap' || y === 'ap') return true;
  const pair = [x, y].sort().join('');
  return pair === 'ac' ? p.near : true;
};

export interface Tx {
  readonly index: number;
  readonly kind: FrameKind;
  readonly from: NodeId;
  readonly to: NodeId;
  // Hangi istasyonun alışverişi; CTS ve ACK de o istasyona aittir.
  readonly station: Station;
  readonly attempt: number;
  readonly start: number;
  readonly end: number;
  readonly duration: number;
  // Alıcı çerçeveyi bozulmadan aldı mı.
  readonly ok: boolean;
  // ACK yolda bozuldu: AP gönderdi ama istasyon alamadı.
  readonly lost: boolean;
  // AP bu veriyi daha önce almıştı; yeniden deneme bayrağı ve aynı sıra numarası taşır.
  readonly duplicate: boolean;
  // Alıcının duyduğu ve çerçeveyle üst üste binen gönderimler.
  readonly clash: readonly number[];
}

export interface SlotMark {
  readonly station: Station;
  readonly start: number;
  readonly end: number;
  // Bu slot bitince sayaçta kalan.
  readonly left: number;
}
export interface Span {
  readonly station: Station;
  readonly start: number;
  readonly end: number;
}
export interface NavMark extends Span {
  // NAV'ı kuran çerçeve.
  readonly by: number;
}
export interface Freeze {
  readonly station: Station;
  readonly t: number;
  readonly left: number;
}
// İstasyonun bir deneme için seçtiği slot sayısı.
export interface Choice {
  readonly station: Station;
  readonly t: number;
  readonly attempt: number;
  readonly cw: number;
  readonly pick: number;
}
export interface Outcome {
  readonly delivered: number | null;
  readonly attempts: number;
}

export interface CaRun {
  readonly params: CaParams;
  readonly txs: readonly Tx[];
  readonly slots: readonly SlotMark[];
  readonly difs: readonly Span[];
  readonly navs: readonly NavMark[];
  readonly freezes: readonly Freeze[];
  readonly choices: readonly Choice[];
  readonly outcomes: Readonly<Record<Station, Outcome>>;
  readonly end: number;
}

type Phase = 'defer' | 'backoff' | 'send' | 'wait' | 'done';

interface Live {
  phase: Phase;
  counter: number;
  attempt: number;
  idleSince: number;
  slotStart: number;
  nav: number;
  // Beklenen yanıtın zaman aşımı ve yanıt geldiyse doğru.
  timeout: number;
  answered: boolean;
  delivered: number | null;
  acked: boolean;
}

interface Draft {
  kind: FrameKind;
  from: NodeId;
  to: NodeId;
  station: Station;
  attempt: number;
  start: number;
  end: number;
  duration: number;
  ok: boolean;
  lost: boolean;
  duplicate: boolean;
  clash: number[];
}

const LIMIT = 20000;

export function simulate(p: CaParams): CaRun {
  const txs: Draft[] = [];
  const slots: SlotMark[] = [];
  const difs: Span[] = [];
  const navs: NavMark[] = [];
  const freezes: Freeze[] = [];
  const choices: Choice[] = [];
  const live = Object.fromEntries(
    STATIONS.map((s): [Station, Live] => [s, { phase: 'defer', counter: p.picks[s], attempt: 1, idleSince: 0, slotStart: 0, nav: 0, timeout: -1, answered: false, delivered: null, acked: false }]),
  ) as Record<Station, Live>;
  for (const s of STATIONS) choices.push({ station: s, t: 0, attempt: 1, cw: CW_MIN, pick: p.picks[s] });
  // AP'nin aldığı veriler; yeniden gelen kopya üst katmana ikinci kez verilmez.
  const received = new Set<Station>();
  const lostUsed = new Set<Station>();
  // Zamanı gelince başlayacak gönderimler: AP'nin yanıtları ve CTS'ten sonra gelen DATA.
  const scheduled: Draft[] = [];

  const onAir = (t: number) => txs.filter((x) => x.start <= t && t < x.end);
  const sending = (n: NodeId, from: number, to: number) => txs.some((x) => x.from === n && x.start < to && from < x.end);
  const make = (kind: FrameKind, from: NodeId, to: NodeId, station: Station, start: number): Draft => ({
    kind,
    from,
    to,
    station,
    attempt: live[station].attempt,
    start,
    end: start + TIME[kind],
    duration: DURATION[kind],
    ok: false,
    lost: false,
    duplicate: false,
    clash: [],
  });
  // n çerçeveyi bozulmadan çözer: göndereni duyar, o sırada kendisi göndermez ve duyduğu başka bir gönderim üst üste binmez.
  const clashes = (n: NodeId, f: Draft) => txs.filter((g) => g !== f && g.from !== n && hears(p, n, g.from) && g.start < f.end && f.start < g.end);
  const decodes = (n: NodeId, f: Draft) => hears(p, n, f.from) && !sending(n, f.start, f.end) && clashes(n, f).length === 0;

  const fail = (s: Station, t: number) => {
    const st = live[s];
    st.attempt += 1;
    if (st.attempt > RETRY_LIMIT) {
      st.phase = 'done';
      return;
    }
    const pick = RETRY_PICKS[s][st.attempt - 2] as number;
    const cw = cwOf(st.attempt);
    if (pick > cw) throw new Error(`Seçilen slot CW'yi aşıyor: ${s} ${pick} > ${cw}`);
    st.counter = pick;
    choices.push({ station: s, t, attempt: st.attempt, cw, pick });
    st.phase = 'defer';
    st.idleSince = t;
  };

  let t = 0;
  for (; t < LIMIT; t++) {
    // Biten çerçeveler: alıcı çözdüyse yanıt SIFS sonra başlar, öbür çözenler NAV kurar.
    for (const f of txs.filter((x) => x.end === t)) {
      f.clash = clashes(f.to, f).map((g) => txs.indexOf(g));
      f.ok = decodes(f.to, f);
      for (const n of STATIONS) {
        if (n === f.to || n === f.from || !decodes(n, f) || f.duration === 0) continue;
        const until = t + f.duration;
        if (until > live[n].nav) {
          live[n].nav = until;
          navs.push({ station: n, start: t, end: until, by: txs.indexOf(f) });
        }
      }
      const s = f.station;
      if (f.kind === 'rts' && f.ok) scheduled.push({ ...make('cts', 'ap', s, s, t + SIFS), duration: f.duration - SIFS - TIME.cts });
      if (f.kind === 'data' && f.ok) {
        const ack = make('ack', 'ap', s, s, t + SIFS);
        if (p.lostAck === s && !lostUsed.has(s)) {
          lostUsed.add(s);
          ack.lost = true;
        }
        scheduled.push(ack);
        if (received.has(s)) f.duplicate = true;
        received.add(s);
      }
      if (f.kind === 'cts' && f.ok && !f.lost) {
        live[s].answered = true;
        scheduled.push(make('data', s, 'ap', s, t + SIFS));
      }
      if (f.kind === 'ack' && f.ok && !f.lost) {
        live[s].answered = true;
        live[s].acked = true;
      }
    }
    for (const f of txs.filter((x) => x.end === t && x.kind === 'ack' && x.lost)) f.ok = false;

    // Zaman aşımları ve tamamlanan alışverişler.
    for (const s of STATIONS) {
      const st = live[s];
      if (st.phase !== 'wait' || t !== st.timeout) continue;
      if (st.acked) {
        st.phase = 'done';
        st.delivered = t;
      } else if (st.answered) st.phase = 'send';
      else fail(s, t);
    }

    // Zamanı gelen gönderimler.
    for (const f of scheduled.filter((x) => x.start === t)) {
      txs.push(f);
      if (f.kind === 'data') {
        const st = live[f.station];
        st.phase = 'wait';
        st.answered = false;
        st.timeout = f.end + timeoutOf('data');
      }
    }

    // DIFS ve backoff: sayaç sıfıra inen istasyon bu anda gönderir.
    for (const s of STATIONS) {
      const st = live[s];
      if (st.phase === 'defer' && t - st.idleSince >= DIFS) {
        difs.push({ station: s, start: st.idleSince, end: t });
        st.phase = 'backoff';
        st.slotStart = t;
      } else if (st.phase === 'backoff' && t - st.slotStart >= SLOT) {
        st.counter -= 1;
        slots.push({ station: s, start: st.slotStart, end: t, left: st.counter });
        st.slotStart = t;
      }
      if (st.phase === 'backoff' && st.counter === 0) {
        const kind = p.rts ? 'rts' : 'data';
        const f = make(kind, s, 'ap', s, t);
        txs.push(f);
        st.phase = 'wait';
        st.answered = false;
        st.acked = false;
        st.timeout = f.end + timeoutOf(kind);
      }
    }

    // Kanal doluysa ya da NAV sürüyorsa bekleyen istasyon sayacını dondurur.
    const air = onAir(t);
    for (const s of STATIONS) {
      const st = live[s];
      if (st.phase !== 'defer' && st.phase !== 'backoff') continue;
      const busy = st.nav > t || air.some((x) => x.from !== s && hears(p, s, x.from));
      if (!busy) continue;
      if (st.phase === 'backoff') freezes.push({ station: s, t, left: st.counter });
      st.phase = 'defer';
      st.idleSince = t + 1;
    }

    if (STATIONS.every((s) => live[s].phase === 'done') && scheduled.every((x) => x.start < t) && txs.every((x) => x.end <= t)) break;
  }
  if (t >= LIMIT) throw new Error('CSMA/CA benzetimi bitmedi');

  const frozen = txs.map((x, index): Tx => ({ ...x, index, clash: [...x.clash] }));
  const outcomes = Object.fromEntries(STATIONS.map((s) => [s, { delivered: live[s].delivered, attempts: Math.min(live[s].attempt, RETRY_LIMIT) }])) as Record<Station, Outcome>;
  return { params: p, txs: frozen, slots, difs, navs, freezes, choices, outcomes, end: t };
}

// Alışverişin bir parçası: istasyonun RTS'i ve AP'nin CTS'i ya da istasyonun DATA'sı ve AP'nin ACK'i. Parça, gönderenin
// yanıtı beklediği sürenin sonunda biter; yanıt geldiyse bu an yanıtın bittiği andır.
export interface Part {
  readonly kind: 'rts' | 'data';
  readonly station: Station;
  readonly attempt: number;
  readonly tx: number;
  readonly reply: number | null;
  readonly start: number;
  // Havadaki son çerçevenin bittiği an: yanıt geldiyse yanıtın, gelmediyse gönderenin çerçevesinin sonu.
  readonly air: number;
  readonly end: number;
  readonly ok: boolean;
  // Backoff sayacı sıfıra inince başlayan parça; CTS'ten sonra gelen DATA böyle değildir.
  readonly fresh: boolean;
}

export function partsOf(run: CaRun): Part[] {
  return run.txs
    .filter((x) => x.from !== 'ap')
    .map((x): Part => {
      const kind = x.kind === 'rts' ? 'rts' : 'data';
      const reply = run.txs.find((r) => r.from === 'ap' && r.station === x.station && r.start === x.end + SIFS) ?? null;
      return {
        kind,
        station: x.station,
        attempt: x.attempt,
        tx: x.index,
        reply: reply?.index ?? null,
        start: x.start,
        air: reply?.end ?? x.end,
        end: x.end + timeoutOf(kind),
        ok: reply !== null && reply.ok && !reply.lost,
        fresh: kind === 'rts' || !run.params.rts,
      };
    });
}

// Adımlar: başlangıç, sayaçların sıfıra indiği an ve havada üst üste binen parçaların oluşturduğu gruplar. Grup,
// havadaki son çerçeve bitince biter; yanıt bekleyen gönderenin zaman aşımı sonraki adıma düşebilir.
export interface Moment {
  readonly kind: 'start' | 'count' | 'group';
  readonly from: number;
  readonly now: number;
  readonly parts: readonly Part[];
}

export function momentsOf(run: CaRun): Moment[] {
  const groups: Part[][] = [];
  for (const part of partsOf(run).sort((x, y) => x.start - y.start || x.tx - y.tx)) {
    const last = groups.at(-1);
    if (last && part.start < Math.max(...last.map((x) => x.air))) last.push(part);
    else groups.push([part]);
  }
  const out: Moment[] = [{ kind: 'start', from: 0, now: 0, parts: [] }];
  for (const g of groups) {
    const prev = (out.at(-1) as Moment).now;
    const first = g[0] as Part;
    if (first.fresh) out.push({ kind: 'count', from: prev, now: first.start, parts: g.filter((x) => x.start === first.start) });
    out.push({ kind: 'group', from: (out.at(-1) as Moment).now, now: Math.max(...g.map((x) => x.air)), parts: g });
  }
  return out;
}

// Saatteki sayaç: son seçimden sonra biten slotların bıraktığı değer.
export function counterAt(run: CaRun, s: Station, now: number): { value: number; cw: number; attempt: number } {
  const choice = run.choices.filter((c) => c.station === s && c.t <= now).at(-1) as Choice;
  const slot = run.slots.filter((x) => x.station === s && x.end <= now && x.end > choice.t).at(-1);
  return { value: slot ? slot.left : choice.pick, cw: choice.cw, attempt: choice.attempt };
}

export type StationState = 'difs' | 'backoff' | 'frozen' | 'busy' | 'nav' | 'send' | 'wait' | 'done';

// İstasyonun saatteki durumu; haritadaki etiket ve kart bundan yazılır.
export function stateAt(run: CaRun, s: Station, now: number): { state: StationState; frame?: FrameKind } {
  const out = run.outcomes[s];
  if (out.delivered !== null && now >= out.delivered) return { state: 'done' };
  const own = run.txs.find((x) => x.from === s && x.start <= now && now < x.end);
  if (own) return { state: 'send', frame: own.kind };
  if (partsOf(run).some((x) => x.station === s && x.start <= now && now < x.end)) return { state: 'wait' };
  if (run.txs.some((x) => x.from === 'ap' && x.station === s && x.kind === 'cts' && x.ok && x.end <= now && now < x.end + SIFS)) return { state: 'wait' };
  if (run.navs.some((x) => x.station === s && x.start <= now && now < x.end)) return { state: 'nav' };
  if (run.txs.some((x) => x.start <= now && now < x.end && hears(run.params, s, x.from))) {
    // Sayaç bu denemede bir kez donduysa donmuş bekler; yoksa kanal daha DIFS boyunca boş kalmadı.
    const choice = run.choices.filter((c) => c.station === s && c.t <= now).at(-1) as Choice;
    return { state: run.freezes.some((f) => f.station === s && f.t <= now && f.t >= choice.t) ? 'frozen' : 'busy' };
  }
  if (run.slots.some((x) => x.station === s && x.start <= now && now < x.end) || run.txs.some((x) => x.from === s && x.start === now)) return { state: 'backoff' };
  return { state: 'difs' };
}

export const onAirAt = (run: CaRun, now: number) => run.txs.filter((x) => x.start <= now && now < x.end);

// Adresler. İstasyonlar ağ geçidine ping gönderir; paket AP üzerinden kablolu ağdaki router'a gider.
export const MAC: Readonly<Record<NodeId | 'router', string>> = {
  a: '3c:22:fb:41:0a:11',
  b: 'a4:83:e7:52:0b:12',
  c: 'f0:18:98:5e:0c:13',
  ap: 'b4:fb:e4:2c:51:30',
  router: '00:1e:7a:33:c2:01',
};
export const IP: Readonly<Record<Station | 'router', string>> = { a: '192.168.1.11', b: '192.168.1.12', c: '192.168.1.13', router: '192.168.1.1' };
// Her istasyonun çerçevesinin sıra numarası ve IP kimliği; yeniden denemede aynı kalır.
const SEQ: Readonly<Record<Station, number>> = { a: 1204, b: 377, c: 2961 };
const IP_ID: Readonly<Record<Station, number>> = { a: 0x5c21, b: 0x1a07, c: 0x73e4 };

export function frameOf(tx: Tx): FrameSpec {
  const s = tx.station;
  if (tx.kind === 'rts') return [{ layer: 'wlan-rts', values: { fc: 0xb400, dur: tx.duration, ra: MAC.ap, ta: MAC[s] } }];
  if (tx.kind === 'cts') return [{ layer: 'wlan-cts', values: { fc: 0xc400, dur: tx.duration, ra: MAC[s] } }];
  if (tx.kind === 'ack') return [{ layer: 'wlan-ack', values: { fc: 0xd400, dur: tx.duration, ra: MAC[s] } }];
  return [
    { layer: 'wlan-data', values: { fc: tx.attempt > 1 ? 0x0809 : 0x0801, dur: tx.duration, ra: MAC.ap, ta: MAC[s], da: MAC.router, seq: SEQ[s] << 4 } },
    { layer: 'llc-snap', values: { dsap: 0xaa, ssap: 0xaa, control: 0x03, oui: 0, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: IP_ID[s], flagsfrag: 0x4000, ttl: 64, proto: 1, src: IP[s], dst: IP.router } },
    { layer: 'icmp', values: { type: 8, code: 0, rest: 0x4e000001 } },
    { layer: DATA, values: { length: PING_BYTES } },
  ];
}

// Adım metinleri. Anahtarlar src/i18n/csmaca-deney.ts'tedir; @ ile başlayan değerler cihaz adıdır.
const dev = (id: NodeId) => `@${id}`;
const list = (ids: readonly string[]) => ids.join('|');
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const FRAME_NAME: Readonly<Record<FrameKind, string>> = { rts: 'RTS', cts: 'CTS', data: 'DATA', ack: 'ACK' };
const active = (run: CaRun, s: Station, t: number) => {
  const d = run.outcomes[s].delivered;
  return d === null || d > t;
};

function startText(p: CaParams): LabText {
  const body: TextPart[] = [part('basla', { bytes: 1500, rate: DATA_RATE, us: TIME.data })];
  body.push(part(p.rts ? 'ayar-rts' : 'ayar-rts-yok'));
  body.push(part(p.near ? 'ayar-yakin' : 'ayar-gizli'));
  body.push(part('ayar-secim', { cw: CW_MIN, a: p.picks.a, b: p.picks.b, c: p.picks.c }));
  if (p.lostAck) body.push(part('ayar-ack', { sta: dev(p.lostAck) }));
  return { title: part('b-basla'), body };
}

function countText(run: CaRun, m: Moment, first: boolean): LabText {
  const starters = m.parts.map((x) => x.station);
  const frame = FRAME_NAME[run.params.rts ? 'rts' : 'data'];
  const body: TextPart[] = [];
  // Önceki adımda yanıt bekleyen istasyonun zaman aşımı bu aralığa düşebilir.
  for (const c of run.choices.filter((x) => x.t > m.from && x.t <= m.now)) body.push(part('yeniden', { sta: dev(c.station), cw: c.cw, k: c.pick }));
  body.push(part(first ? 'difs-ilk' : 'difs-devam', { difs: DIFS, slot: SLOT }));
  body.push(starters.length > 1 ? part('sifir-esit', { stas: list(starters.map(dev)), frame }) : part('sifir', { sta: dev(starters[0] as Station), frame }));
  for (const s of STATIONS) {
    if (starters.includes(s) || !active(run, s, m.now)) continue;
    // Bu an kendi alışverişini bekleyen istasyon sayaç tutmaz.
    if (partsOf(run).some((x) => x.station === s && x.start < m.now && m.now < x.end)) continue;
    body.push(part('kalan', { sta: dev(s), n: counterAt(run, s, m.now).value }));
  }
  const title = starters.length > 1 ? part('b-sayma-esit', { stas: list(starters.map(dev)) }) : part('b-sayma', { sta: dev(starters[0] as Station) });
  return { title, body };
}

function groupText(run: CaRun, m: Moment, last: boolean): LabText {
  const p = run.params;
  const body: TextPart[] = [];
  const groupStart = Math.min(...m.parts.map((x) => x.start));
  for (const pt of m.parts) {
    const tx = run.txs[pt.tx] as Tx;
    const s = pt.station;
    // Grubun ortasında başlayan gönderen, o an havadaki çerçeveyi duymadı.
    let said = false;
    if (pt.fresh && pt.start > groupStart) {
      const unheard = [...new Set(run.txs.filter((x) => x.start <= pt.start && pt.start < x.end && x.from !== s && !hears(p, s, x.from)).map((x) => x.from))];
      if (unheard.length > 0) {
        body.push(part('duymadan', { sta: dev(s), others: list(unheard.map(dev)), frame: FRAME_NAME[tx.kind] }));
        said = true;
      }
    }
    if (pt.kind === 'rts') body.push(part('rts', { sta: dev(s), dur: tx.duration }));
    else if (!pt.fresh) body.push(part('veri-cts', { sta: dev(s), us: TIME.data }));
    // Duymadan cümlesi istasyonun gönderdiğini zaten söyledi.
    else if (!said) body.push(part('veri', { sta: dev(s), us: TIME.data }));
    if (pt.kind === 'data' && pt.attempt > 1) body.push(part('veri-tekrar'));
    // Göndereni duymayan ve o an DIFS bekleyen ya da sayan istasyonlar saymayı sürdürür. NAV'da, donmuş ya da kendi
    // yanıtını bekleyen istasyon zaten saymıyordur. Grubun içinde kendisi de gönderen istasyon için bunu duymadan cümlesi söyler.
    const deaf = STATIONS.filter((x) => {
      if (x === s || hears(p, x, s) || m.parts.some((y) => y.station === x)) return false;
      const state = stateAt(run, x, tx.start).state;
      return state === 'difs' || state === 'backoff';
    });
    if (deaf.length > 0 && pt.fresh) body.push(part('duymaz', { stas: list(deaf.map(dev)), sta: dev(s), frame: FRAME_NAME[tx.kind] }));
    const navBy = (i: number) => run.navs.filter((n) => n.by === i).map((n) => n.station);
    const heard = navBy(tx.index);
    if (heard.length > 0) body.push(part(pt.kind === 'rts' ? 'nav-rts' : 'nav-veri', { stas: list(heard.map(dev)), dur: tx.duration }));
  }

  const clashed = m.parts.filter((x) => (run.txs[x.tx] as Tx).clash.length > 0);
  if (clashed.length > 1) {
    const stas = clashed.map((x) => x.station);
    body.push(part('carpisma', { stas: list(stas.map(dev)) }));
    if (stas.includes('a') && stas.includes('c') && !p.near) body.push(part('gizli-carpisma', { x: dev('a'), y: dev('c') }));
    else body.push(part('ayni-slot'));
    if (clashed.every((x) => x.kind === 'rts')) body.push(part('kisa', { rts: TIME.rts, data: TIME.data }));
  }

  // Yanıt alamayan istasyonlar tek cümlede söylenir; çakışmada ikisi birden yanıtsız kalır.
  const noCts: Station[] = [];
  const noAck: Station[] = [];
  for (const pt of m.parts) {
    const tx = run.txs[pt.tx] as Tx;
    const reply = pt.reply === null ? null : (run.txs[pt.reply] as Tx);
    const s = pt.station;
    if (pt.kind === 'rts') {
      if (reply) {
        body.push(part('cts', { sta: dev(s), dur: reply.duration, sifs: SIFS }));
        const heard = run.navs.filter((n) => n.by === reply.index).map((n) => n.station);
        const hidden = heard.filter((x) => !hears(p, x, s));
        if (hidden.length > 0) body.push(part('nav-cts-gizli', { stas: list(hidden.map(dev)), sta: dev(s) }));
        else if (heard.length > 0) body.push(part('nav-cts', { stas: list(heard.map(dev)) }));
      } else if (tx.clash.length === 0) body.push(part('ap-mesgul', { sta: dev(s), frame: 'RTS' }));
      if (!pt.ok) noCts.push(s);
    } else if (reply) {
      if (tx.duplicate) body.push(part('kopya'));
      body.push(part(reply.lost ? 'ack-kayip' : 'ack', { sta: dev(s), sifs: SIFS }));
    } else {
      if (tx.clash.length === 0) body.push(part('ap-mesgul', { sta: dev(s), frame: 'DATA' }));
      noAck.push(s);
    }
  }
  if (noCts.length === 1) body.push(part('cts-yok', { sta: dev(noCts[0] as Station) }));
  if (noCts.length > 1) body.push(part('cts-yok-cok', { stas: list(noCts.map(dev)) }));
  if (noAck.length === 1) body.push(part('ack-yok', { sta: dev(noAck[0] as Station) }));
  if (noAck.length > 1) body.push(part('ack-yok-cok', { stas: list(noAck.map(dev)) }));

  for (const f of run.freezes.filter((x) => x.t > m.from && x.t <= m.now)) body.push(part('donar', { sta: dev(f.station), n: f.left }));
  for (const c of run.choices.filter((x) => x.t > m.from && x.t <= m.now)) body.push(part('yeniden', { sta: dev(c.station), cw: c.cw, k: c.pick }));
  const done = STATIONS.filter((s) => {
    const d = run.outcomes[s].delivered;
    return d !== null && d > m.from && d <= m.now;
  });
  for (const s of done) if (run.outcomes[s].attempts > 1) body.push(part('deneme', { sta: dev(s), n: run.outcomes[s].attempts }));
  // Çarpışma yoksa RTS'siz çarpışmanın bedelini anlatan cümle gereksizdir.
  if (last) body.push(part(!p.rts && run.txs.some((x) => x.clash.length > 0) ? 'son-rts-yok' : 'son', { t: run.end }));

  let title: TextPart;
  const lost = m.parts.find((x) => x.reply !== null && (run.txs[x.reply] as Tx).lost);
  if (clashed.length > 1) title = part('b-carpisma', { stas: list(clashed.map((x) => dev(x.station))) });
  else if (lost) title = part('b-ack-kayip', { sta: dev(lost.station) });
  else if (m.parts.some((x) => !x.ok)) title = part('b-kayip', { stas: list(m.parts.filter((x) => !x.ok).map((x) => dev(x.station))) });
  else if (m.parts.length === 1 && (m.parts[0] as Part).kind === 'rts') title = part('b-rts', { sta: dev((m.parts[0] as Part).station) });
  else title = part('b-veri', { stas: list(m.parts.map((x) => dev(x.station))) });
  return { title, body };
}

export const STEP_MS = 1500;

export interface CaLab {
  readonly run: CaRun;
  readonly moments: readonly Moment[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

const clockTimeline = (ids: readonly string[], moments: readonly Moment[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: (moments[i] as Moment).now } } })),
});

export function experiment(p: CaParams, prefix = 'deney-'): CaLab {
  const run = simulate(p);
  if (STATIONS.some((s) => run.outcomes[s].delivered === null)) throw new Error('Bir çerçeve yeniden deneme sınırında atıldı');
  const moments = momentsOf(run);
  let counts = 0;
  const texts = moments.map((m, i) => (m.kind === 'start' ? startText(p) : m.kind === 'count' ? countText(run, m, counts++ === 0) : groupText(run, m, i === moments.length - 1)));
  const ids = moments.map((_, i) => (i === 0 ? `${prefix}basla` : `${prefix}adim-${i}`));
  return { run, moments, timeline: clockTimeline(ids, moments), texts };
}

export const LESSON_STEPS = ['kurulum', 'sayma', 'a-rts', 'a-veri', 'sayma-c', 'c-rts', 'c-veri', 'sayma-b', 'b-rts', 'b-veri'] as const;

export function lesson() {
  const run = simulate(CA_LESSON);
  const moments = momentsOf(run);
  if (moments.length !== LESSON_STEPS.length) throw new Error(`Dersin adım sayısı uyuşmuyor: ${moments.length}`);
  return { run, moments, timeline: clockTimeline(LESSON_STEPS, moments) };
}

export const sameParams = (x: CaParams, y: CaParams) =>
  x.rts === y.rts && x.near === y.near && x.lostAck === y.lostAck && STATIONS.every((s) => x.picks[s] === y.picks[s]);

// Sahne: üstte harita, altta zaman çizelgesi. Haritada AP ve üç istasyon, A'nın ve C'nin menzili; C yakındaysa A'nın
// menzilinin içine taşınır. Çizelgede her istasyonun ve AP'nin satırı; saat ilerledikçe son window mikrosaniye görünür.
export type Point = readonly [number, number];
export interface CaView {
  readonly width: number;
  readonly height: number;
  readonly node: Readonly<Record<NodeId, Point>>;
  readonly cNear: Point;
  readonly range: number;
  readonly box: Point;
  readonly mapHeight: number;
  readonly rowsTop: number;
  readonly rowHeight: number;
  readonly left: number;
  readonly right: number;
  // Çizelgede aynı anda görünen süre, mikrosaniye.
  readonly window: number;
  readonly font: number;
}

export const CA_WIDE: CaView = {
  width: 680,
  height: 404,
  node: { ap: [340, 46], a: [110, 128], b: [330, 170], c: [570, 128] },
  cNear: [200, 54],
  range: 255,
  box: [62, 34],
  mapHeight: 206,
  rowsTop: 218,
  rowHeight: 36,
  left: 70,
  right: 664,
  window: 520,
  font: 13,
};

export const CA_NARROW: CaView = {
  width: 400,
  height: 298,
  node: { ap: [200, 34], a: [62, 84], b: [200, 110], c: [338, 84] },
  cNear: [128, 34],
  range: 175,
  box: [52, 30],
  mapHeight: 146,
  rowsTop: 152,
  rowHeight: 30,
  left: 50,
  right: 388,
  window: 300,
  font: 12,
};

export const placeOf = (v: CaView, p: CaParams, n: NodeId): Point => (n === 'c' && p.near ? v.cNear : v.node[n]);
export const ROWS: readonly NodeId[] = ['a', 'b', 'c', 'ap'];
export const rowY = (v: CaView, n: NodeId) => v.rowsTop + ROWS.indexOf(n) * v.rowHeight + v.rowHeight / 2;
// Çizelgenin gösterdiği aralık: saat pencereyi doldurana dek 0'dan başlar, sonra saatle birlikte kayar.
export const windowOf = (v: CaView, now: number): readonly [number, number] => [Math.max(0, now - v.window), Math.max(now, v.window)];
export const timeX = (v: CaView, now: number, t: number) => {
  const [from, to] = windowOf(v, now);
  return v.left + ((t - from) / (to - from)) * (v.right - v.left);
};
