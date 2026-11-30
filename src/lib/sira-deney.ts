import type { SceneState, Step, Value } from '@root101/cekirdek';
import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from './cerceve.ts';
import { findOverlaps } from '@root101/cekirdek';
import { sequenceLayout, sequenceOutOfBounds, sequenceShapes, sequenceView, type SequenceSpec } from './sira.ts';
import type { LabText, TextPart } from './deney.ts';

// Sıra şeması deneyi: güvenilir iletim. Kullanıcı pencere boyunu, yöntemi, çerçeve sayısını ve hangi okların
// yolda kaybolacağını seçer; bütün konuşma bu ayarlarla baştan simüle edilir ve yeni bir zaman çizelgesi olur.
//
// Her gönderimin kimliği vardır: d2.1 2 numaralı çerçevenin ilk gönderimi, a2.1 o çerçevenin ilk varışıyla
// alıcının gönderdiği onay. Ders oklarına da aynı kimlik yazılır; kullanıcı derste bir oka tıklayıp onu
// kaybettirince deney dersin ayarlarıyla ve o kayıpla başlar.

export type ReliableMode = 'gbn' | 'sr' | 'tcp';

export interface TcpAddresses {
  readonly clientIp: string;
  readonly serverIp: string;
  readonly port: number;
  readonly macClient: string;
  readonly macGateway: string;
  // İlk sıra numaraları; şemada sıra numaraları bunlara göre görelidir.
  readonly isn: number;
  readonly irs: number;
}

export interface ReliableLab {
  readonly kind: 'reliable';
  readonly sender: string;
  readonly receiver: string;
  // Kullanıcının seçebileceği yöntemler; ilki dersin yöntemidir.
  readonly modes: readonly ReliableMode[];
  readonly windows: readonly number[];
  readonly counts: readonly number[];
  // Dersin ayarları.
  readonly lesson: ReliableParams;
  // TCP'de segment boyu ve Wireshark ile tcpdump için adresler.
  readonly size?: number;
  readonly tcp?: TcpAddresses;
}

export type ReliableParams = {
  readonly mode: ReliableMode;
  readonly window: number;
  readonly count: number;
  readonly lost: readonly string[];
};

export interface SeqLabRun {
  readonly timeline: { readonly initial: SceneState; readonly steps: readonly Step[] };
  readonly texts: readonly LabText[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly frameNames: Readonly<Record<string, TextPart>>;
  readonly spec: SequenceSpec;
  // Kimliği verilen okun çizildiği adım; kullanıcı bir oku kaybettirince oynatıcı oradan devam eder.
  readonly stepOf: Readonly<Record<string, number>>;
}

// Bir okun gidip karşıya varması 1 birim sürer; gönderen her birimde en fazla bir çerçeve çıkarır.
interface Msg {
  readonly key: string;
  readonly data: boolean;
  readonly seq: number;
  readonly ack: number;
  readonly start: number;
  readonly lost: boolean;
  readonly retransmit: boolean;
}

const DUMP = '$ sudo tcpdump -n tcp port 80';

export const frameName = (mode: ReliableMode, seq: number, size: number) => (mode === 'tcp' ? `seq=${1 + seq * size}` : `F${seq}`);
export const ackName = (mode: ReliableMode, ack: number, size: number) => (mode === 'tcp' ? `ack=${1 + ack * size}` : mode === 'sr' ? `ACK F${ack}` : `ACK ${ack}`);
// Deneyde segment boyu giriş metninde yazar; okların üstünde kısa etiket kalır, kesişen oklar dar ekranda sığsın.
const dataLabel = (mode: ReliableMode, seq: number, size: number) => frameName(mode, seq, size);

// Zamanlayıcı, bir gidiş dönüşten ve pencere dolarken sıradaki çerçevelerin bekleme süresinden uzun olmalı.
export const rtoOf = (window: number) => window + 2;

export function runReliable(cfg: ReliableLab, p: ReliableParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const S = cfg.sender;
  const R = cfg.receiver;
  const size = cfg.size ?? 100;
  const lost = new Set(p.lost);
  const rto = rtoOf(p.window);
  const msgs: Msg[] = [];
  const sentCount = new Map<number, number>();
  const arrivals = new Map<number, number>();
  // Zamanlayıcılar: hangi çerçeve için, ne zaman başladı. Go-Back-N ve TCP'de tek, Selective Repeat'te her çerçeveye ayrı.
  const timers = new Map<number, number>();
  const expired: { seq: number; start: number; end: number }[] = [];

  let base = 0;
  let next = 0;
  // Alıcı: sıradaki beklenen çerçeve ve sıra dışı gelip tampona alınanlar.
  let expected = 0;
  const buffered = new Set<number>();
  const acked = new Set<number>();
  // Yeniden gönderilecekler sırası; gönderen her birimde önce bunlardan birini çıkarır.
  let resend: number[] = [];
  let dupAcks = 0;
  let lastAck = -1;

  // Her birimde olanlar; adım metinleri bunlardan yazılır.
  type Event = TextPart;
  const events = new Map<number, Event[]>();
  const note = (t: number, e: Event) => (events.get(t) ?? events.set(t, []).get(t))?.push(e);
  const F = (seq: number) => frameName(p.mode, seq, size);
  const A = (ack: number) => ackName(p.mode, ack, size);

  const send = (t: number, seq: number, retransmit: boolean) => {
    const n = (sentCount.get(seq) ?? 0) + 1;
    sentCount.set(seq, n);
    const key = `d${seq}.${n}`;
    const isLost = lost.has(key);
    msgs.push({ key, data: true, seq, ack: 0, start: t, lost: isLost, retransmit });
    // Zaman aşımı ya da hızlı yeniden gönderim metni yeniden gönderimi zaten söyler; yalnızca kaybolacaksa eklenir.
    const said = retransmit && (events.get(t) ?? []).some((e) => e.key.startsWith('zaman') || e.key === 'hizli-yeniden');
    if (said) {
      if (isLost) note(t, { key: 'yeniden-kayip-kisa', vars: { f: F(seq) } });
      return;
    }
    note(t, { key: isLost ? (retransmit ? 'yeniden-kayip' : 'gonder-kayip') : retransmit ? 'yeniden' : 'gonder', vars: { f: F(seq) } });
  };
  const sendAck = (t: number, trigger: number, ack: number) => {
    const n = arrivals.get(trigger) ?? 1;
    const key = `a${trigger}.${n}`;
    const isLost = lost.has(key);
    msgs.push({ key, data: false, seq: trigger, ack, start: t, lost: isLost, retransmit: false });
    if (isLost) note(t, { key: 'ack-kayip', vars: { ack: A(ack) } });
  };

  const done = () => base >= p.count;
  const lastSent = (seq: number) => Math.max(...msgs.filter((m) => m.data && m.seq === seq).map((m) => m.start));
  let t = 1;
  for (; t < 200 && !(done() && msgs.every((m) => m.start + 1 <= t)); t++) {
    // Varışlar: bir birim önce yola çıkıp kaybolmayan oklar.
    for (const m of msgs.filter((x) => x.start === t - 1 && !x.lost)) {
      if (m.data) {
        arrivals.set(m.seq, (arrivals.get(m.seq) ?? 0) + 1);
        if (p.mode === 'gbn') {
          if (m.seq === expected) {
            expected++;
            note(t, { key: 'al-sirali', vars: { f: F(m.seq), ack: A(expected) } });
          } else note(t, { key: m.seq < expected ? 'al-kopya' : 'al-atilir', vars: { f: F(m.seq), beklenen: F(expected), ack: A(expected) } });
          sendAck(t, m.seq, expected);
        } else if (p.mode === 'sr') {
          if (m.seq < expected || buffered.has(m.seq)) note(t, { key: 'al-kopya-sr', vars: { f: F(m.seq), ack: A(m.seq) } });
          else if (m.seq === expected) {
            expected++;
            const flushed: string[] = [];
            while (buffered.has(expected)) {
              buffered.delete(expected);
              flushed.push(F(expected));
              expected++;
            }
            note(t, { key: flushed.length ? 'al-sirali-tampon' : 'al-sirali-sr', vars: { f: F(m.seq), ack: A(m.seq), liste: flushed.join('|') } });
          } else {
            buffered.add(m.seq);
            note(t, { key: 'al-tampon', vars: { f: F(m.seq), ack: A(m.seq), beklenen: F(expected) } });
          }
          sendAck(t, m.seq, m.seq);
        } else {
          if (m.seq < expected) note(t, { key: 'al-kopya-tcp', vars: { f: F(m.seq), ack: A(expected) } });
          else if (m.seq === expected) {
            expected++;
            let filled = false;
            while (buffered.has(expected)) {
              buffered.delete(expected);
              expected++;
              filled = true;
            }
            note(t, { key: filled ? 'al-tcp-doldu' : 'al-sirali', vars: { f: F(m.seq), ack: A(expected) } });
          } else {
            buffered.add(m.seq);
            note(t, { key: 'al-tcp-tampon', vars: { f: F(m.seq), ack: A(expected), beklenen: F(expected) } });
          }
          sendAck(t, m.seq, expected);
        }
      } else if (p.mode === 'sr') {
        if (!acked.has(m.ack)) {
          acked.add(m.ack);
          timers.delete(m.ack);
          const before = base;
          while (acked.has(base)) base++;
          note(t, { key: done() ? 'onay-son' : base > before ? 'onay-kayar' : 'onay-tek', vars: { ack: A(m.ack), f: F(base) } });
        }
      } else {
        // Toplu onay: ack, alıcının sıradaki beklediği çerçevedir; ondan öncekilerin hepsi onaylanmış olur.
        if (m.ack > base) {
          base = m.ack;
          dupAcks = 0;
          lastAck = m.ack;
          resend = resend.filter((s) => s >= base);
          if (next < base) next = base;
          note(t, { key: done() ? 'onay-son' : 'onay-kayar', vars: { ack: A(m.ack), f: F(base) } });
          // Zamanlayıcı yeni en eski onaylanmamış çerçeve için, onun gönderildiği andan sayar.
          timers.clear();
          if (base < next) timers.set(base, lastSent(base));
        } else {
          if (m.ack === lastAck) dupAcks++;
          lastAck = m.ack;
          note(t, { key: 'onay-eski', vars: { ack: A(m.ack) } });
          if (p.mode === 'tcp' && dupAcks === 3 && base < next && !resend.includes(base)) {
            note(t, { key: 'hizli-yeniden', vars: { f: F(base) } });
            resend.unshift(base);
            timers.set(base, t);
          }
        }
      }
    }
    // Zaman aşımı.
    for (const [seq, started] of [...timers]) {
      if (t - started < rto) continue;
      expired.push({ seq, start: started, end: t - 0.4 });
      if (p.mode === 'gbn') {
        note(t, { key: 'zaman-gbn', vars: { f: F(seq) } });
        resend = [];
        for (let s = base; s < next; s++) resend.push(s);
        timers.clear();
        timers.set(base, t);
      } else if (p.mode === 'sr') {
        note(t, { key: 'zaman-sr', vars: { f: F(seq) } });
        if (!resend.includes(seq)) resend.push(seq);
        timers.set(seq, t);
      } else {
        note(t, { key: 'zaman-tcp', vars: { f: F(seq) } });
        if (!resend.includes(base)) resend.unshift(base);
        timers.clear();
        timers.set(base, t);
      }
    }
    // Gönderim: önce yeniden gönderilecekler, sonra pencere izin veriyorsa yeni çerçeve.
    const again = resend.shift();
    if (again !== undefined && again >= base && !(p.mode === 'sr' && acked.has(again))) {
      send(t, again, true);
      if (p.mode === 'sr') timers.set(again, t);
    } else if (next < p.count && next < base + p.window) {
      send(t, next, false);
      if (p.mode === 'sr') timers.set(next, t);
      else if (!timers.size) timers.set(base, t);
      next++;
    } else if (next < p.count && msgs.some((m) => m.start === t - 1 && m.data)) {
      note(t, { key: 'pencere-dolu', vars: { n: p.window } });
    }
  }
  const last = t;

  // Şema: her birim bir adım; o birimde yola çıkan oklar o adımda çizilir.
  const id = (key: string) => `${prefix}-${key}`;
  const initial: Record<string, Record<string, Value>> = {};
  for (const m of msgs) {
    initial[id(m.key)] = {
      kind: 'message',
      from: m.data ? S : R,
      to: m.data ? R : S,
      start: m.start,
      end: m.start + 1,
      t: 0,
      label: m.data ? dataLabel(p.mode, m.seq, size) : A(m.ack),
      color: m.data ? SIGNAL.request : SIGNAL.reply,
      lost: m.lost ? 1 : 0,
      labelAt: 0.5,
      lab: m.key,
      ...(cfg.tcp ? { frame: id(m.key) } : {}),
    };
  }
  const end = last + 0.6;
  expired.forEach((w, i) => {
    initial[id(`rto-${i}`)] = { kind: 'wait', lane: S, start: w.start, end: w.end, t: 0, label: p.mode === 'sr' ? `RTO ${F(w.seq)}` : 'RTO', labelAt: 0.5, outside: 1 };
  });
  // Etiketler sığmazsa, örneğin dar ekranda iki kayıp ok aynı anda kesişirse, zaman ekseni biraz açılır.
  let out: SequenceSpec = spec;
  for (const scale of [spec.unitScale ?? 1, 1.4, 1.7, 2]) {
    out = { ...spec, end: Math.max(spec.end, end), unitScale: Math.max(spec.unitScale ?? 1, scale) };
    if (placeLabels(initial, out) === 0) break;
  }

  const frames: Record<string, FrameSpec> = {};
  const frameNames: Record<string, TextPart> = {};
  const tcp = cfg.tcp;
  const dumpLines: string[] = [];
  if (tcp) {
    initial['terminal-dump'] = { kind: 'terminal', title: 'tcpdump', text: DUMP, highlight: -1 };
    msgs.forEach((m, i) => {
      frames[id(m.key)] = tcpSegment(tcp, m.data, 0x2a00 + i, m.data ? 1 + m.seq * size : 1 + m.ack * size, size);
      frameNames[id(m.key)] = m.data ? { key: 'cerceve-veri', vars: { f: F(m.seq) } } : { key: 'cerceve-onay', vars: { ack: A(m.ack) } };
    });
  }

  const steps: { id: string; duration: number; patch: Record<string, Record<string, Value> | null> }[] = [];
  const texts: LabText[] = [];
  const stepOf: Record<string, number> = {};
  const lostList = [...lost].filter((k) => msgs.some((m) => m.key === k)).map((k) => msgs.find((m) => m.key === k)).map((m) => (m?.data ? F(m.seq) : A(m?.ack ?? 0)));
  steps.push({ id: `${prefix}-0`, duration: 400, patch: {} });
  texts.push({
    title: { key: `baslik-${p.mode}`, vars: { n: p.window } },
    body: [{ key: `giris-${p.mode}`, vars: { sayi: p.count, n: p.window } }, lostList.length ? { key: 'giris-kayip', vars: { liste: lostList.join('|') } } : { key: 'giris-kayipsiz' }],
  });
  for (let s = 1; s <= last; s++) {
    const starting = msgs.filter((m) => m.start === s);
    const ev = events.get(s) ?? [];
    if (!starting.length && !ev.length) continue;
    const patch: Record<string, Record<string, Value> | null> = {};
    for (const m of starting) {
      patch[id(m.key)] = { t: 1 };
      stepOf[m.key] = steps.length;
      if (tcp && (m.data || !m.lost)) dumpLines.push(dumpLine(tcp, m, size, dumpLines.length));
    }
    expired.forEach((w, i) => {
      if (Math.ceil(w.end) === s) patch[id(`rto-${i}`)] = { t: 1 };
    });
    const first = starting[0];
    if (tcp && first) {
      patch.cerceve = steps.some((x) => 'cerceve' in x.patch) ? { ref: id(first.key) } : { kind: 'frame', ref: id(first.key) };
      patch['terminal-dump'] = { text: [DUMP, ...dumpLines].join('\n'), highlight: dumpLines.length };
    }
    const keys = ev.map((e) => e.key);
    const title = keys.some((k) => k.startsWith('zaman')) ? 'b-zaman' : keys.includes('hizli-yeniden') ? 'b-hizli' : starting.some((m) => m.lost) ? 'b-kayip' : keys.some((k) => k.startsWith('yeniden')) ? 'b-yeniden' : keys.includes('onay-son') ? 'b-son' : starting.some((m) => m.data) ? 'b-gonder' : 'b-onay';
    steps.push({ id: `${prefix}-${s}`, duration: starting.length > 1 ? 1400 : 1100, patch });
    texts.push({ title: { key: title, vars: { f: first?.data ? F(first.seq) : '' } }, body: ev });
  }
  return { timeline: { initial, steps }, texts, frames, frameNames, spec: out, stepOf };
}

// Ok ve bekleme etiketlerinin yeri: her etiket için sırayla birkaç konum denenir, şemanın son halinde geniş ve dar
// düzende hiçbir şeye değmeyen ilk konum seçilir. Okların çoğu ortada durur; kesişen ya da dar yerde kalanlar kayar.
const SPOTS = [0.5, 0.3, 0.7, 0.2, 0.8, 0.4, 0.6];
export function placeLabels(initial: Record<string, Record<string, Value>>, spec: SequenceSpec): number {
  const layouts = [sequenceLayout(spec, false), sequenceLayout(spec, true)];
  const drawn = () => Object.fromEntries(Object.entries(initial).map(([k, e]) => [k, e.kind === 'message' || e.kind === 'wait' ? { ...e, t: 1 } : e]));
  const problems = (id: string) =>
    layouts.reduce((n, l) => {
      const shapes = sequenceShapes(spec, l, sequenceView(drawn()), {});
      const mine = findOverlaps(shapes).filter((o) => o.some((x) => x === `etiket-${id}` || x === id)).length;
      return n + mine + sequenceOutOfBounds(l, shapes).filter((x) => x === `etiket-${id}` || x === id).length;
    }, 0);
  const ids = Object.keys(initial).filter((k) => initial[k]?.kind === 'message' || initial[k]?.kind === 'wait');
  for (let pass = 0; pass < 2; pass++) {
    for (const id of ids) {
      const e = initial[id];
      if (!e || problems(id) === 0) continue;
      // Bekleme etiketi çizginin iki yanına da yazılabilir; önce durduğu yanda, sonra öbür yanda denenir.
      const sides = e.kind === 'wait' ? [Number(e.outside ?? 0), 1 - Number(e.outside ?? 0)] : [Number(e.outside ?? 0)];
      let best = { at: Number(e.labelAt ?? 0.5), side: sides[0] ?? 0, n: Infinity };
      search: for (const side of sides) {
        for (const at of SPOTS) {
          initial[id] = { ...e, labelAt: at, ...(e.kind === 'wait' ? { outside: side } : {}) };
          const n = problems(id);
          if (n < best.n) best = { at, side, n };
          if (n === 0) break search;
        }
      }
      initial[id] = { ...e, labelAt: best.at, ...(e.kind === 'wait' ? { outside: best.side } : {}) };
    }
  }
  return ids.reduce((n, id) => n + problems(id), 0);
}

function tcpSegment(a: TcpAddresses, out: boolean, id: number, rel: number, size: number): FrameSpec {
  return [
    { layer: 'eth', values: { dst: out ? a.macGateway : a.macClient, src: out ? a.macClient : a.macGateway, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? a.clientIp : a.serverIp, dst: out ? a.serverIp : a.clientIp } },
    {
      layer: 'tcp',
      values: { sport: out ? a.port : 80, dport: out ? 80 : a.port, seq: out ? a.isn + rel : a.irs + 1, ack: out ? a.irs + 1 : a.isn + rel, flags: out ? 0x018 : 0x010, win: out ? 64240 : 65160, urg: 0 },
    },
    ...(out ? [{ layer: DATA, values: { length: size } }] : []),
  ];
}

function dumpLine(a: TcpAddresses, m: Msg, size: number, n: number) {
  const time = `12:00:03.${String(100 + n * 20500).padStart(6, '0')}`;
  if (m.data) {
    const from = 1 + m.seq * size;
    return `${time} IP ${a.clientIp}.${a.port} > ${a.serverIp}.80: Flags [P.], seq ${from}:${from + size}, ack 1, win 64240, length ${size}`;
  }
  return `${time} IP ${a.serverIp}.80 > ${a.clientIp}.${a.port}: Flags [.], ack ${1 + m.ack * size}, win 65160, length 0`;
}
