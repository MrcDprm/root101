import type { Value } from '@root101/cekirdek';
import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from './cerceve.ts';
import type { LabText, TextPart } from './deney.ts';
import { placeLabels, runReliable, type ReliableLab, type ReliableParams, type SeqLabRun } from './sira-deney.ts';
import type { SequenceSpec } from './sira.ts';

// Sıra şeması deneylerinin ortak kısmı ve TCP bağlantısı ile UDP deneyleri.
// Bir deney ayarlardan zamanlı bir olay listesi üretir: oklar, durumlar, beklemeler, terminal satırları ve adım
// metinleri. buildSequence bunları her birimi bir adım olan bir zaman çizelgesine çevirir.

export interface SeqControl {
  // Ayarın adı ve seçenekleri; seçenek yazıları dil dosyasındaki options bölümünden gelir, sayılar olduğu gibi yazılır.
  readonly param: string;
  readonly options: readonly (string | number)[];
}

export interface HandshakeLab {
  readonly kind: 'handshake';
  readonly client: string;
  readonly server: string;
  readonly addresses: { readonly clientIp: string; readonly serverIp: string; readonly port: number; readonly macClient: string; readonly macGateway: string; readonly isn: number; readonly irs: number };
  readonly lesson: SeqParams;
}

export interface DatagramLab {
  readonly kind: 'datagram';
  readonly client: string;
  readonly server: string;
  readonly addresses: { readonly clientIp: string; readonly serverIp: string; readonly macClient: string; readonly macServer: string; readonly answer: string };
  readonly names: readonly string[];
  readonly lesson: SeqParams;
}

export type SeqLab = ReliableLab | HandshakeLab | DatagramLab;
export type SeqParams = { readonly lost: readonly string[] } & Readonly<Record<string, string | number | readonly string[]>>;

export function controlsOf(cfg: SeqLab): SeqControl[] {
  if (cfg.kind === 'reliable')
    return [...(cfg.modes.length > 1 ? [{ param: 'mode', options: cfg.modes }] : []), { param: 'window', options: cfg.windows }, { param: 'count', options: cfg.counts }];
  if (cfg.kind === 'handshake')
    return [
      { param: 'server', options: ['listen', 'closed'] },
      { param: 'closer', options: ['client', 'server'] },
    ];
  return [
    { param: 'port', options: ['open', 'closed'] },
    { param: 'queries', options: [1, 2, 3] },
  ];
}

export function runSeqLab(cfg: SeqLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  if (cfg.kind === 'reliable') return runReliable(cfg, p as unknown as ReliableParams, spec, prefix);
  if (cfg.kind === 'handshake') return runHandshake(cfg, p, spec, prefix);
  return runDatagram(cfg, p, spec, prefix);
}

interface GenMsg {
  readonly key: string;
  readonly from: string;
  readonly to: string;
  readonly start: number;
  readonly label: string;
  readonly reply: boolean;
  readonly lost: boolean;
  readonly frame?: FrameSpec;
  readonly name?: TextPart;
  // Gönderende çalışan tcpdump'ın satırı; kaybolan gelen mesaj görünmez.
  readonly dump?: string;
}

class Gen {
  readonly msgs: GenMsg[] = [];
  readonly states: { lane: string; at: number; text: string }[] = [];
  readonly waits: { lane: string; start: number; end: number; label: string }[] = [];
  readonly events = new Map<number, TextPart[]>();
  readonly titles = new Map<number, TextPart>();
  // Birimde terminallere yazılanlar: terminal kimliğinden yeni satırlara.
  readonly terminal = new Map<number, Record<string, string[]>>();
  note(t: number, e: TextPart) {
    (this.events.get(t) ?? this.events.set(t, []).get(t))?.push(e);
  }
  title(t: number, e: TextPart) {
    if (!this.titles.has(t)) this.titles.set(t, e);
  }
  print(t: number, term: string, line: string) {
    const slot = this.terminal.get(t) ?? this.terminal.set(t, {}).get(t);
    if (slot) (slot[term] ??= []).push(line);
  }
}

// Olay listesinden zaman çizelgesi: her birim bir adım, o birimde başlayan oklar o adımda çizilir.
function buildSequence(
  gen: Gen,
  spec: SequenceSpec,
  prefix: string,
  intro: LabText,
  terminals: Readonly<Record<string, { readonly title: string; readonly text: string }>>,
  last: number,
): SeqLabRun {
  const id = (key: string) => `${prefix}-${key}`;
  const initial: Record<string, Record<string, Value>> = {};
  for (const m of gen.msgs) {
    initial[id(m.key)] = {
      kind: 'message',
      from: m.from,
      to: m.to,
      start: m.start,
      end: m.start + 1,
      t: 0,
      label: m.label,
      color: m.reply ? SIGNAL.reply : SIGNAL.request,
      lost: m.lost ? 1 : 0,
      labelAt: 0.5,
      lab: m.key,
      ...(m.frame ? { frame: id(m.key) } : {}),
    };
  }
  gen.waits.forEach((w, i) => {
    initial[id(`bekle-${i}`)] = { kind: 'wait', lane: w.lane, start: w.start, end: w.end, t: 0, label: w.label, labelAt: 0.5, outside: 0 };
  });
  const stateId = (i: number) => id(`durum-${i}`);
  const stateEntity = (s: { lane: string; at: number; text: string }) => ({ kind: 'state', lane: s.lane, at: s.at, text: s.text });
  gen.states.forEach((s, i) => {
    if (s.at === 0) initial[stateId(i)] = stateEntity(s);
  });
  const lines: Record<string, string[]> = {};
  for (const [tid, t] of Object.entries(terminals)) {
    initial[tid] = { kind: 'terminal', title: t.title, text: t.text, highlight: -1 };
    lines[tid] = t.text ? [t.text] : [];
  }
  const end = last + 0.6;
  let out: SequenceSpec = spec;
  // Etiketler yerleştirilirken bütün durumlar görünür sayılır; sonra yalnızca başta görünenler kalır.
  const withStates = { ...initial, ...Object.fromEntries(gen.states.map((s, i) => [stateId(i), stateEntity(s)])) };
  for (const scale of [spec.unitScale ?? 1, 1.4, 1.7, 2]) {
    out = { ...spec, end: Math.max(spec.end, end), unitScale: scale };
    if (placeLabels(withStates, out) === 0) break;
  }
  for (const k of Object.keys(initial)) {
    const placed = withStates[k];
    if (placed) initial[k] = placed;
  }

  const frames: Record<string, FrameSpec> = {};
  const frameNames: Record<string, TextPart> = {};
  for (const m of gen.msgs) {
    if (m.frame) frames[id(m.key)] = m.frame;
    if (m.frame && m.name) frameNames[id(m.key)] = m.name;
  }
  const steps: { id: string; duration: number; patch: Record<string, Record<string, Value> | null> }[] = [{ id: `${prefix}-0`, duration: 400, patch: {} }];
  const texts: LabText[] = [intro];
  const stepOf: Record<string, number> = {};
  let framed = false;
  for (let s = 1; s <= last; s++) {
    const starting = gen.msgs.filter((m) => m.start === s);
    const states = gen.states.map((x, i) => [x, i] as const).filter(([x]) => x.at > 0 && Math.ceil(x.at) === s);
    const waits = gen.waits.map((w, i) => [w, i] as const).filter(([w]) => Math.ceil(w.end) === s);
    const ev = gen.events.get(s) ?? [];
    const term = gen.terminal.get(s);
    if (!starting.length && !states.length && !waits.length && !ev.length && !term) continue;
    const patch: Record<string, Record<string, Value> | null> = {};
    for (const m of starting) {
      patch[id(m.key)] = { t: 1 };
      stepOf[m.key] = steps.length;
    }
    for (const [x, i] of states) patch[stateId(i)] = stateEntity(x);
    for (const [, i] of waits) patch[id(`bekle-${i}`)] = { t: 1 };
    const first = starting.find((m) => m.frame);
    if (first) {
      patch.cerceve = framed ? { ref: id(first.key) } : { kind: 'frame', ref: id(first.key) };
      framed = true;
    }
    for (const [tid, added] of Object.entries(term ?? {})) {
      lines[tid] = [...(lines[tid] ?? []), ...added];
      patch[tid] = { text: (lines[tid] ?? []).join('\n'), highlight: (lines[tid]?.length ?? 1) - 1 };
    }
    steps.push({ id: `${prefix}-${s}`, duration: starting.length > 1 ? 1400 : 1200, patch });
    texts.push({ title: gen.titles.get(s) ?? { key: 'b-devam' }, body: ev });
  }
  return { timeline: { initial, steps }, texts, frames, frameNames, spec: out, stepOf };
}

// ---------------------------------------------------------------------------------------------------------------
// TCP bağlantısı: üçlü el sıkışma ve kapanış. Ayarlar: sunucuda port dinleniyor mu, önce kim kapatır, hangi oklar
// kaybolur. Kaybolan segmenti gönderen taraf zamanlayıcı dolunca yeniden gönderir; zamanlayıcı 3 birimdir.
// TIME-WAIT'teki taraf, son ACK kaybolup karşı taraf FIN'i yeniden gönderirse ACK'i yeniden gönderir.

const RTO = 3;
const MSL2 = 3;
const SYN = 0x002;
const ACK = 0x010;
const FIN = 0x001;
const RST = 0x004;

function runHandshake(cfg: HandshakeLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.client;
  const S = cfg.server;
  const lost = new Set(p.lost);
  const listening = p.server !== 'closed';
  const clientCloses = p.closer !== 'server';
  const X = clientCloses ? C : S;
  const Y = clientCloses ? S : C;
  const gen = new Gen();
  const counts = new Map<string, number>();
  const state: Record<string, string> = { [C]: 'CLOSED', [S]: listening ? 'LISTEN' : 'CLOSED' };
  gen.states.push({ lane: C, at: 0, text: 'CLOSED' }, { lane: S, at: 0, text: state[S] ?? 'CLOSED' });
  const enter = (lane: string, t: number, text: string) => {
    if (state[lane] === text) return;
    state[lane] = text;
    // Aynı cihazda aynı anda iki durum değişirse ikincisi biraz aşağı yazılır, yazılar üst üste binmez.
    const busy = gen.states.some((s) => s.lane === lane && Math.abs(s.at - t) < 0.6);
    gen.states.push({ lane, at: busy ? t + 0.6 : t, text });
  };
  const DUMP = '$ sudo tcpdump -n -S tcp port 80';
  const NC = `$ nc -zv ${a.serverIp} 80`;
  const stamp = (t: number) => `12:00:02.${String(t * 21000 + 104).padStart(6, '0')}`;
  // Sıra numaraları x ve y'ye göre göreli yazılır; Wireshark'ta ve tcpdump'ta gerçek değerler görünür.
  const rel = (lane: string, n: number) => (lane === C ? (n ? `x+${n}` : 'x') : n ? `y+${n}` : 'y');
  const abs = (lane: string, n: number) => (lane === C ? a.isn : a.irs) + n;
  let ipId = 0x1c46;
  const send = (t: number, from: string, kind: string, flags: number, seqN: number, ackN: number | null, label: string) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    const key = `${kind}.${n}`;
    const isLost = lost.has(key);
    const to = from === C ? S : C;
    const out = from === C;
    const frame: FrameSpec = [
      { layer: 'eth', values: { dst: out ? a.macGateway : a.macClient, src: out ? a.macClient : a.macGateway, type: 0x0800 } },
      { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? a.clientIp : a.serverIp, dst: out ? a.serverIp : a.clientIp } },
      {
        layer: flags & SYN ? 'tcp-mss' : 'tcp',
        values: {
          sport: out ? a.port : 80,
          dport: out ? 80 : a.port,
          seq: flags & RST ? 0 : abs(from, seqN),
          ack: ackN === null ? 0 : abs(to, ackN),
          flags,
          win: flags & RST ? 0 : out ? 64240 : 65160,
          urg: 0,
          ...(flags & SYN ? { opt: 0x020405b4 } : {}),
        },
      },
    ];
    const flagText = `${flags & SYN ? 'S' : ''}${flags & FIN ? 'F' : ''}${flags & RST ? 'R' : ''}${flags & ACK ? '.' : ''}`;
    const dir = out ? `${a.clientIp}.${a.port} > ${a.serverIp}.80` : `${a.serverIp}.80 > ${a.clientIp}.${a.port}`;
    const dump = `${stamp(t)} IP ${dir}: Flags [${flagText}], ${flags & RST ? '' : `seq ${abs(from, seqN)}, `}${ackN === null ? '' : `ack ${abs(to, ackN)}, `}length 0`;
    gen.msgs.push({ key, from, to, start: t, label, reply: !out, lost: isLost, frame, name: { key: `cerceve-${kind}` }, dump });
    if (out || !isLost) gen.print(t, 'terminal-dump', dump);
    gen.note(t, { key: `gonder-${kind}${n > 1 ? '-yeniden' : ''}`, vars: { cihaz: `@${from}` } });
    if (isLost) gen.note(t, { key: 'yolda-kayip' });
    return key;
  };
  // Zamanlayıcılar: tarafın bekleyen segmenti ve gönderildiği an.
  const timers = new Map<string, { kind: string; at: number; retry: () => void }>();
  const arm = (lane: string, kind: string, t: number, retry: () => void) => timers.set(lane, { kind, at: t, retry });
  let tries = 0;
  const established: Record<string, boolean> = { [C]: false, [S]: false };
  let closeAt = -1;
  let peerCloseAt = -1;
  let msl: { start: number; end: number } | null = null;
  let done = false;
  let ncResult = '';

  const sendSyn = (t: number) => {
    tries++;
    send(t, C, 'syn', SYN, 0, null, 'SYN seq=x');
    enter(C, t, 'SYN-SENT');
    arm(C, 'syn', t, () => sendSyn(nowRef));
  };
  const sendSynAck = (t: number) => {
    send(t, S, 'synack', SYN | ACK, 0, 1, 'SYN,ACK seq=y ack=x+1');
    enter(S, t, 'SYN-RECEIVED');
    arm(S, 'synack', t, () => sendSynAck(nowRef));
  };
  const sendFinA = (t: number) => {
    send(t, X, 'fin-a', FIN | ACK, 1, 1, `FIN seq=${rel(X, 1)}`);
    enter(X, t, 'FIN-WAIT-1');
    arm(X, 'fin-a', t, () => sendFinA(nowRef));
  };
  const sendFinB = (t: number) => {
    send(t, Y, 'fin-b', FIN | ACK, 1, 2, `FIN seq=${rel(Y, 1)}`);
    enter(Y, t, 'LAST-ACK');
    arm(Y, 'fin-b', t, () => sendFinB(nowRef));
  };
  let nowRef = 0;

  sendSyn(1);
  gen.title(1, { key: 'b-syn' });
  let t = 2;
  for (; t < 60 && !done; t++) {
    nowRef = t;
    const arriving = gen.msgs.filter((m) => m.start === t - 1 && !m.lost);
    for (const m of arriving) {
      const kind = m.key.split('.')[0] ?? '';
      const at = m.to;
      if (kind === 'syn') {
        if (!listening) {
          gen.note(t, { key: 'al-syn-kapali' });
          send(t, S, 'rst', RST | ACK, 0, 1, 'RST,ACK ack=x+1');
          gen.title(t, { key: 'b-rst' });
        } else if (state[S] === 'LISTEN' || state[S] === 'SYN-RECEIVED') {
          gen.note(t, { key: state[S] === 'LISTEN' ? 'al-syn' : 'al-syn-kopya' });
          sendSynAck(t);
          gen.title(t, { key: 'b-synack' });
        }
      } else if (kind === 'rst') {
        timers.delete(C);
        enter(C, t, 'CLOSED');
        gen.note(t, { key: 'al-rst' });
        gen.title(t, { key: 'b-rst' });
        ncResult = `nc: connect to ${a.serverIp} port 80 (tcp) failed: Connection refused`;
        done = true;
      } else if (kind === 'synack') {
        if (state[C] === 'SYN-SENT') {
          timers.delete(C);
          enter(C, t, 'ESTABLISHED');
          established[C] = true;
          gen.note(t, { key: 'al-synack' });
          ncResult = `Connection to ${a.serverIp} 80 port [tcp/http] succeeded!`;
          gen.print(t, 'terminal-nc', ncResult);
        } else gen.note(t, { key: 'al-synack-kopya' });
        send(t, C, 'ack', ACK, 1, 1, 'ACK ack=y+1');
        gen.title(t, { key: 'b-ack' });
      } else if (kind === 'ack') {
        if (state[S] === 'SYN-RECEIVED') {
          timers.delete(S);
          enter(S, t, 'ESTABLISHED');
          established[S] = true;
          gen.note(t, { key: 'al-ack' });
          gen.title(t, { key: 'b-kuruldu' });
        }
      } else if (kind === 'fin-a') {
        gen.note(t, { key: state[Y] === 'ESTABLISHED' ? 'al-fin-a' : 'al-fin-kopya', vars: { cihaz: `@${at}` } });
        enter(Y, t, 'CLOSE-WAIT');
        send(t, Y, 'ackfin-a', ACK, 1, 2, `ACK ack=${rel(X, 2)}`);
        if (peerCloseAt < 0) peerCloseAt = t + 1;
        gen.title(t, { key: 'b-fin' });
      } else if (kind === 'ackfin-a') {
        if (state[X] === 'FIN-WAIT-1') {
          timers.delete(X);
          enter(X, t, 'FIN-WAIT-2');
          gen.note(t, { key: 'al-ackfin-a', vars: { cihaz: `@${X}` } });
          gen.title(t, { key: 'b-finwait2' });
        }
      } else if (kind === 'fin-b') {
        const again = state[X] === 'TIME-WAIT';
        timers.delete(X);
        enter(X, t, 'TIME-WAIT');
        gen.note(t, { key: again ? 'al-fin-b-tekrar' : 'al-fin-b', vars: { cihaz: `@${X}` } });
        send(t, X, 'ackfin-b', ACK, 2, 2, `ACK ack=${rel(Y, 2)}`);
        msl = { start: t, end: t + MSL2 - 0.4 };
        gen.title(t, { key: again ? 'b-timewait' : 'b-son-ack' });
      } else if (kind === 'ackfin-b') {
        if (state[Y] === 'LAST-ACK') {
          timers.delete(Y);
          enter(Y, t, 'CLOSED');
          gen.note(t, { key: 'al-ackfin-b', vars: { cihaz: `@${Y}` } });
          gen.title(t, { key: 'b-y-kapandi' });
        }
      }
    }
    // Uygulama kapatır: bağlantı iki tarafta da kurulduktan bir birim sonra kapatan taraf FIN gönderir.
    if (closeAt < 0 && established[C] && established[S] && !done) closeAt = t + 1;
    if (t === closeAt && state[X] === 'ESTABLISHED') {
      gen.note(t, { key: 'kapat-a', vars: { cihaz: `@${X}` } });
      sendFinA(t);
      gen.title(t, { key: 'b-kapat' });
    }
    if (t === peerCloseAt && state[Y] === 'CLOSE-WAIT') {
      gen.note(t, { key: 'kapat-b', vars: { cihaz: `@${Y}` } });
      sendFinB(t);
      gen.title(t, { key: 'b-kapat-b' });
    }
    // Zaman aşımları.
    for (const [lane, timer] of [...timers]) {
      if (t - timer.at < RTO) continue;
      gen.waits.push({ lane, start: timer.at, end: t - 0.4, label: 'RTO' });
      timers.delete(lane);
      if (timer.kind === 'syn' && tries >= 3) {
        enter(C, t, 'CLOSED');
        gen.note(t, { key: 'syn-vazgec' });
        gen.title(t, { key: 'b-vazgec' });
        ncResult = `nc: connect to ${a.serverIp} port 80 (tcp) timed out: Operation now in progress`;
        done = true;
        continue;
      }
      gen.note(t, { key: 'zaman', vars: { cihaz: `@${lane}` } });
      gen.title(t, { key: 'b-zaman' });
      timer.retry();
    }
    // TIME-WAIT bitince kapatan taraf da kapanır.
    if (msl && t >= Math.ceil(msl.end) && state[X] === 'TIME-WAIT' && state[Y] === 'CLOSED') {
      gen.waits.push({ lane: X, start: msl.start, end: msl.end, label: '2MSL' });
      enter(X, t, 'CLOSED');
      gen.note(t, { key: 'timewait-bitti', vars: { cihaz: `@${X}` } });
      gen.title(t, { key: 'b-kapandi' });
      done = true;
    }
  }
  const last = t;
  if (ncResult && !ncResult.startsWith('Connection to')) gen.print(last - 1, 'terminal-nc', ncResult);
  const lostNames = [...lost].filter((k) => gen.msgs.some((m) => m.key === k));
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: listening ? (clientCloses ? 'baslik-istemci' : 'baslik-sunucu') : 'baslik-kapali' },
      body: [
        { key: listening ? 'giris-dinliyor' : 'giris-kapali' },
        ...(listening ? [{ key: clientCloses ? 'giris-istemci-kapatir' : 'giris-sunucu-kapatir' }] : []),
        lostNames.length ? { key: 'giris-kayip', vars: { liste: lostNames.map((k) => gen.msgs.find((m) => m.key === k)?.label ?? k).join('|') } } : { key: 'giris-kayipsiz' },
      ],
    },
    { 'terminal-nc': { title: 'nc', text: NC }, 'terminal-dump': { title: 'tcpdump', text: DUMP } },
    last,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// UDP ile DNS: dig her alan adını tek bir datagramla sorar. Port kapalıysa sunucu ICMP port unreachable döner.
// Sorgu ya da cevap kaybolursa UDP bunu fark etmez; dig 5 saniye bekler ve yeni bir portla yeniden sorar, en fazla 3 kez.

const DIG_WAIT = 3;

function runDatagram(cfg: DatagramLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.client;
  const S = cfg.server;
  const lost = new Set(p.lost);
  const open = p.port !== 'closed';
  const queries = Math.max(1, Math.min(cfg.names.length, Number(p.queries ?? 1)));
  const gen = new Gen();
  const DUMP = '$ sudo tcpdump -n udp port 53 or icmp';
  let t = 1;
  let port = 53211;
  let ipId = 0x2b11;
  let dnsId = 0x8f3a;
  const stamp = (x: number) => `12:00:0${Math.min(9, Math.floor(x / 2))}.${String(100212 + x * 1583).padStart(6, '0')}`;
  const datagram = (fromClient: boolean, name: string, sport: number, id: number): FrameSpec => [
    { layer: 'eth', values: { dst: fromClient ? a.macServer : a.macClient, src: fromClient ? a.macClient : a.macServer, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl: 64, proto: 17, src: fromClient ? a.clientIp : a.serverIp, dst: fromClient ? a.serverIp : a.clientIp } },
    { layer: 'udp', values: { sport: fromClient ? sport : 53, dport: fromClient ? 53 : sport } },
    { layer: 'dns', values: { msg: fromClient ? 'query' : 'response', id, flags: fromClient ? 0x0100 : 0x8180, qd: 1, an: fromClient ? 0 : 1, ns: 0, ar: 0 } },
    { layer: 'dns-rr', values: { list: fromClient ? `q:${name}:A` : `q:${name}:A;a:${name}:A:300:${a.answer}` } },
  ];
  const unreachable: FrameSpec = [
    { layer: 'eth', values: { dst: a.macClient, src: a.macServer, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0xc0, id: 0x7a10, flagsfrag: 0, ttl: 64, proto: 1, src: a.serverIp, dst: a.clientIp } },
    { layer: 'icmp', values: { type: 3, code: 3, rest: 0 } },
    { layer: DATA, values: { length: 28 } },
  ];
  for (let q = 0; q < queries; q++) {
    const name = cfg.names[q] ?? 'example.com';
    gen.print(t, 'terminal-dig', `$ dig +short +noedns ${name}`);
    let answered = false;
    for (let attempt = 1; attempt <= 3 && !answered; attempt++) {
      const sport = port;
      const id = dnsId;
      port = 40117 + ((port * 7) % 20000);
      dnsId = (dnsId * 13 + 0x1234) & 0xffff;
      const qKey = `q${q}.${attempt}`;
      const qLost = lost.has(qKey);
      gen.msgs.push({ key: qKey, from: C, to: S, start: t, label: `A? ${name}`, reply: false, lost: qLost, frame: datagram(true, name, sport, id), name: { key: 'cerceve-sorgu', vars: { ad: name } } });
      gen.print(t, 'terminal-dump', `${stamp(t)} IP ${a.clientIp}.${sport} > ${a.serverIp}.53: ${id}+ A? ${name}. (29)`);
      gen.note(t, { key: attempt > 1 ? 'sorgu-yeniden' : 'sorgu', vars: { ad: name, port: sport } });
      gen.title(t, { key: attempt > 1 ? 'b-sorgu-yeniden' : 'b-sorgu', vars: { ad: name } });
      if (qLost) {
        gen.note(t, { key: 'yolda-kayip' });
      } else if (!open) {
        const rKey = `r${q}.${attempt}`;
        const rLost = lost.has(rKey);
        gen.msgs.push({ key: rKey, from: S, to: C, start: t + 1, label: 'ICMP port unreachable', reply: true, lost: rLost, frame: unreachable, name: { key: 'cerceve-icmp' } });
        gen.note(t + 1, { key: 'kapali-port' });
        gen.title(t + 1, { key: 'b-icmp' });
        if (!rLost) {
          gen.print(t + 1, 'terminal-dump', `${stamp(t + 1)} IP ${a.serverIp} > ${a.clientIp}: ICMP ${a.serverIp} udp port 53 unreachable, length 64`);
          gen.note(t + 2, { key: 'reddedildi' });
          gen.title(t + 2, { key: 'b-reddedildi' });
          gen.print(t + 2, 'terminal-dig', `;; communications error to ${a.serverIp}#53: connection refused`);
          answered = true;
          t += 3;
          continue;
        }
        gen.note(t + 1, { key: 'yolda-kayip' });
      } else {
        const rKey = `r${q}.${attempt}`;
        const rLost = lost.has(rKey);
        gen.msgs.push({ key: rKey, from: S, to: C, start: t + 1, label: `A ${a.answer}`, reply: true, lost: rLost, frame: datagram(false, name, sport, id), name: { key: 'cerceve-cevap', vars: { ad: name } } });
        gen.note(t + 1, { key: 'cevap', vars: { ad: name } });
        gen.title(t + 1, { key: 'b-cevap' });
        if (!rLost) {
          gen.print(t + 1, 'terminal-dump', `${stamp(t + 1)} IP ${a.serverIp}.53 > ${a.clientIp}.${sport}: ${id} 1/0/0 A ${a.answer} (45)`);
          gen.note(t + 2, { key: 'cevap-geldi', vars: { ad: name } });
          gen.title(t + 2, { key: 'b-cevap-geldi' });
          gen.print(t + 2, 'terminal-dig', a.answer);
          answered = true;
          t += 3;
          continue;
        }
        gen.note(t + 1, { key: 'yolda-kayip' });
      }
      // Cevap gelmedi: dig bekler, sonra yeniden sorar ya da vazgeçer.
      gen.waits.push({ lane: C, start: t, end: t + DIG_WAIT - 0.4, label: '5 s' });
      gen.print(t + DIG_WAIT, 'terminal-dig', `;; communications error to ${a.serverIp}#53: timed out`);
      gen.note(t + DIG_WAIT, { key: attempt < 3 ? 'zaman-asimi' : 'vazgec' });
      gen.title(t + DIG_WAIT, { key: 'b-zaman-asimi' });
      if (attempt === 3) gen.print(t + DIG_WAIT, 'terminal-dig', ';; no servers could be reached');
      t += attempt < 3 ? DIG_WAIT : DIG_WAIT + 1;
    }
  }
  const lostNames = [...lost].filter((k) => gen.msgs.some((m) => m.key === k)).map((k) => gen.msgs.find((m) => m.key === k)?.label ?? k);
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: open ? 'baslik-udp' : 'baslik-udp-kapali' },
      body: [{ key: open ? 'giris-udp' : 'giris-udp-kapali', vars: { sayi: queries } }, lostNames.length ? { key: 'giris-kayip', vars: { liste: lostNames.join('|') } } : { key: 'giris-kayipsiz' }],
    },
    { 'terminal-dig': { title: 'dig', text: '' }, 'terminal-dump': { title: 'tcpdump', text: DUMP } },
    t,
  );
}
