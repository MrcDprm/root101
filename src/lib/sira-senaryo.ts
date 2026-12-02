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

export interface FlowLab {
  readonly kind: 'flow';
  readonly sender: string;
  readonly receiver: string;
  readonly addresses: HandshakeLab['addresses'];
  readonly lesson: SeqParams;
}

export interface DhcpLab {
  readonly kind: 'dhcp';
  readonly client: string;
  readonly server: string;
  // offered ilk verilen adres, second yenileme reddedilince yeniden alınan adres.
  readonly addresses: { readonly macClient: string; readonly macRouter: string; readonly routerIp: string; readonly offered: string; readonly second: string };
  readonly lesson: SeqParams;
}

export interface NatLab {
  readonly kind: 'nat';
  readonly client: string;
  readonly router: string;
  readonly server: string;
  readonly addresses: {
    readonly clientIp: string;
    readonly publicIp: string;
    readonly serverIp: string;
    readonly otherIp: string;
    readonly clientPort: number;
    readonly natPort: number;
    readonly macClient: string;
    readonly macLan: string;
    readonly macWan: string;
    readonly macIsp: string;
    readonly isn: number;
    readonly irs: number;
  };
  readonly lesson: SeqParams;
}

export interface TraceLab {
  readonly kind: 'trace';
  readonly host: string;
  readonly router: string;
  readonly server: string;
  readonly addresses: {
    readonly host: string;
    readonly router: string;
    readonly server: string;
    readonly sport: number;
    readonly macHost: string;
    readonly macLan: string;
    readonly macWan: string;
    readonly macServer: string;
  };
  readonly lesson: SeqParams;
}

export interface HttpLab {
  readonly kind: 'http';
  readonly client: string;
  readonly server: string;
  readonly addresses: HandshakeLab['addresses'];
  readonly lesson: SeqParams;
}

export interface MailLab {
  readonly kind: 'mail';
  readonly sender: string;
  readonly receiver: string;
  readonly addresses: { readonly senderIp: string; readonly mxIp: string; readonly port: number; readonly macSender: string; readonly macGateway: string; readonly isn: number; readonly irs: number };
  readonly lesson: SeqParams;
}

export interface SocketLab {
  readonly kind: 'socket';
  readonly client: string;
  readonly server: string;
  readonly addresses: {
    readonly clientIp: string;
    readonly serverIp: string;
    readonly clientPort: number;
    readonly serverPort: number;
    readonly macClient: string;
    readonly macGateway: string;
    readonly isn: number;
    readonly irs: number;
  };
  readonly lesson: SeqParams;
}

export type SeqLab = ReliableLab | HandshakeLab | DatagramLab | FlowLab | DhcpLab | NatLab | TraceLab | HttpLab | MailLab | SocketLab;
export type SeqParams = { readonly lost: readonly string[] } & Readonly<Record<string, string | number | readonly string[]>>;

export function controlsOf(cfg: SeqLab): SeqControl[] {
  if (cfg.kind === 'reliable')
    return [...(cfg.modes.length > 1 ? [{ param: 'mode', options: cfg.modes }] : []), { param: 'window', options: cfg.windows }, { param: 'count', options: cfg.counts }];
  if (cfg.kind === 'handshake')
    return [
      { param: 'server', options: ['listen', 'closed'] },
      { param: 'closer', options: ['client', 'server'] },
    ];
  if (cfg.kind === 'mail')
    return [
      { param: 'alici', options: ['var', 'yok'] },
      { param: 'tls', options: ['yok', 'var'] },
      { param: 'kara', options: ['yok', 'var'] },
    ];
  if (cfg.kind === 'socket')
    return [
      { param: 'protokol', options: ['tcp', 'udp'] },
      { param: 'sunucu', options: ['calisiyor', 'kapali'] },
    ];
  if (cfg.kind === 'http')
    return [
      { param: 'baglanti', options: ['kalici', 'kisa'] },
      { param: 'onbellek', options: ['yok', 'var'] },
      { param: 'sayfa', options: ['var', 'yok'] },
    ];
  if (cfg.kind === 'trace')
    return [
      { param: 'router', options: ['cevap', 'sessiz'] },
      { param: 'sunucu', options: ['port', 'firewall'] },
    ];
  if (cfg.kind === 'nat')
    return [
      { param: 'gelen', options: ['var', 'yok'] },
      { param: 'yonlendirme', options: ['yok', 'var'] },
    ];
  if (cfg.kind === 'dhcp')
    return [
      { param: 'server', options: ['open', 'closed'] },
      { param: 'renew', options: ['ack', 'nak'] },
    ];
  if (cfg.kind === 'flow')
    return [
      { param: 'buffer', options: [200, 400, 800] },
      { param: 'read', options: ['durdu', 'yavas', 'hizli'] },
      { param: 'segments', options: [3, 4, 5, 6] },
    ];
  return [
    { param: 'port', options: ['open', 'closed'] },
    { param: 'queries', options: [1, 2, 3] },
  ];
}

export function runSeqLab(cfg: SeqLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  if (cfg.kind === 'reliable') return runReliable(cfg, p as unknown as ReliableParams, spec, prefix);
  if (cfg.kind === 'handshake') return runHandshake(cfg, p, spec, prefix);
  if (cfg.kind === 'flow') return runFlow(cfg, p, spec, prefix);
  if (cfg.kind === 'dhcp') return runDhcp(cfg, p, spec, prefix);
  if (cfg.kind === 'nat') return runNat(cfg, p, spec, prefix);
  if (cfg.kind === 'trace') return runTrace(cfg, p, spec, prefix);
  if (cfg.kind === 'http') return runHttp(cfg, p, spec, prefix);
  if (cfg.kind === 'mail') return runMail(cfg, p, spec, prefix);
  if (cfg.kind === 'socket') return runSocket(cfg, p, spec, prefix);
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
  // Sabit ok kaybettirilemez; deneyde bu okun kaybı ayrı bir konu, örneğin akış kontrolünde veri segmentleri.
  readonly fixed?: boolean;
  // Akış kontrolünde onayın taşıdığı ack ve yoklama segmenti olduğu.
  readonly ack?: number;
  readonly probe?: boolean;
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
  // Yedek başlık: o birimde daha önemli bir olayın başlığı yoksa kullanılır, örneğin yalnızca bir onayın geldiği adım.
  readonly weakTitles = new Map<number, TextPart>();
  weak(t: number, e: TextPart) {
    if (!this.weakTitles.has(t)) this.weakTitles.set(t, e);
  }
  // Kod terminallerinde o birimde çalışan satır; metin değişmez, yalnızca vurgu kayar.
  readonly highlights = new Map<number, Record<string, number>>();
  highlight(t: number, term: string, line: number) {
    const slot = this.highlights.get(t) ?? this.highlights.set(t, {}).get(t);
    if (slot) slot[term] = line;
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
      ...(m.fixed ? {} : { lab: m.key }),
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
    lines[tid] = t.text ? t.text.split('\n') : [];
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
    const marks = gen.highlights.get(s);
    if (!starting.length && !states.length && !waits.length && !ev.length && !term && !marks) continue;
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
    for (const [tid, line] of Object.entries(marks ?? {})) patch[tid] = { highlight: line };
    for (const [tid, added] of Object.entries(term ?? {})) {
      lines[tid] = [...(lines[tid] ?? []), ...added];
      patch[tid] = { text: (lines[tid] ?? []).join('\n'), highlight: (lines[tid]?.length ?? 1) - 1 };
    }
    steps.push({ id: `${prefix}-${s}`, duration: starting.length > 1 ? 1400 : 1200, patch });
    texts.push({ title: gen.titles.get(s) ?? gen.weakTitles.get(s) ?? { key: 'b-devam' }, body: ev });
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

// ---------------------------------------------------------------------------------------------------------------
// Akış kontrolü: alıcı tamponundaki boş yeri win alanıyla bildirir, gönderen yolda bundan fazla veri tutmaz.
// Ayarlar: tampon boyu, uygulamanın veriyi okuma biçimi ve segment sayısı. Veri okları sabittir; kaybettirilebilenler
// onaylar, pencere güncellemeleri ve yoklamalardır. Kaybolan onay yüzünden onay gelmezse gönderen veriyi yeniden gönderir.

const PERSIST = 2;
const FLOW_RTO = 4;
const MSS = 100;

function runFlow(cfg: FlowLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.sender;
  const S = cfg.receiver;
  const lost = new Set(p.lost);
  const buffer = Number(p.buffer ?? 200);
  const read = String(p.read ?? 'durdu');
  const total = Math.max(1, Number(p.segments ?? 3));
  const gen = new Gen();
  const DUMP = '$ sudo tcpdump -n tcp port 80';
  const counts = new Map<string, number>();
  let ipId = 0x1c60;
  const stamp = (t: number) => `12:00:05.${String(100 + t * 21300).padStart(6, '0')}`;
  const frame = (out: boolean, seq: number, ack: number, win: number, length: number): FrameSpec => [
    { layer: 'eth', values: { dst: out ? a.macGateway : a.macClient, src: out ? a.macClient : a.macGateway, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? a.clientIp : a.serverIp, dst: out ? a.serverIp : a.clientIp } },
    { layer: 'tcp', values: { sport: out ? a.port : 80, dport: out ? 80 : a.port, seq: (out ? a.isn : a.irs) + seq, ack: (out ? a.irs : a.isn) + ack, flags: length > 0 ? 0x018 : 0x010, win, urg: 0 } },
    ...(length > 0 ? [{ layer: DATA, values: { length } }] : []),
  ];
  const dir = (out: boolean) => (out ? `${a.clientIp}.${a.port} > ${a.serverIp}.80` : `${a.serverIp}.80 > ${a.clientIp}.${a.port}`);

  // Gönderen: next gönderilecek ilk bayt, acked onaylanan son bayt, rwnd bildirilen pencere.
  let next = 1;
  let acked = 1;
  let rwnd = buffer;
  let lastProgress = 0;
  let persistFrom = -1;
  // Alıcı: sırayla gelen veri tampona girer, uygulama okudukça boşalır.
  let expected = 1;
  let buffered = 0;
  let advertised = buffer;
  let readAt = 0;
  let pendingAck = 0;
  const end = 1 + total * MSS;

  const sendData = (t: number, seq: number, again: boolean) => {
    const n = (counts.get(`d${seq}`) ?? 0) + 1;
    counts.set(`d${seq}`, n);
    gen.msgs.push({ key: `d${seq}.${n}`, from: C, to: S, start: t, label: `seq=${seq}`, reply: false, lost: false, fixed: true, frame: frame(true, seq, 1, 64240, MSS), name: { key: 'cerceve-veri', vars: { f: `seq=${seq}` } } });
    gen.print(t, 'terminal-dump', `${stamp(t)} IP ${dir(true)}: Flags [P.], seq ${seq}:${seq + MSS}, ack 1, win 64240, length ${MSS}`);
    gen.note(t, { key: again ? 'akis-rto' : 'akis-gonder', vars: { f: `seq=${seq}`, kalan: Math.max(0, acked + rwnd - seq - MSS) } });
    gen.title(t, { key: again ? 'b-yeniden' : 'b-akis-gonder', vars: { f: `seq=${seq}` } });
    lastProgress = t;
  };
  // Alıcının gönderdiği onay türleri: ack sıradan onay, upd kendiliğinden pencere güncellemesi, pack yoklamaya cevap.
  const sendAck = (t: number, kind: 'ack' | 'upd' | 'pack') => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    const key = `${kind}.${n}`;
    const win = buffer - buffered;
    advertised = win;
    const isLost = lost.has(key);
    gen.msgs.push({ key, from: S, to: C, start: t, label: `win=${win}`, reply: true, lost: isLost, ack: expected, frame: frame(false, 1, expected, win, 0), name: { key: kind === 'ack' ? 'cerceve-akis-ack' : `cerceve-${kind}`, vars: { win } } });
    if (!isLost) gen.print(t + 1, 'terminal-dump', `${stamp(t + 1)} IP ${dir(false)}: Flags [.], ack ${expected}, win ${win}, length 0`);
    gen.note(t, { key: kind === 'upd' ? 'akis-guncelleme' : kind === 'pack' ? 'akis-yoklama-cevap' : win === 0 ? 'akis-sifir' : 'akis-ack', vars: { ack: `ack=${expected}`, win } });
    if (isLost) gen.note(t, { key: 'yolda-kayip' });
    gen.title(t, { key: kind === 'upd' ? 'b-akis-guncelleme' : win === 0 ? 'b-akis-sifir' : 'b-akis-ack' });
    gen.states.push({ lane: S, at: t, text: `${buffered}/${buffer} B` });
  };

  gen.states.push({ lane: S, at: 0, text: `0/${buffer} B` });
  let t = 1;
  for (; t < 80; t++) {
    // Varışlar.
    for (const m of gen.msgs.filter((x) => x.start === t - 1 && !x.lost)) {
      if (m.from === C) {
        const seq = Number(m.label.split('=')[1]);
        if (m.probe) {
          gen.note(t, { key: 'akis-yoklama-al' });
          pendingAck = Math.max(pendingAck, 2);
        } else if (seq === expected && buffered + MSS <= buffer) {
          expected += MSS;
          buffered += MSS;
          gen.note(t, { key: 'akis-al', vars: { f: `seq=${seq}`, dolu: buffered, tampon: buffer } });
          pendingAck = Math.max(pendingAck, 1);
        } else {
          gen.note(t, { key: 'akis-al-kopya', vars: { f: `seq=${seq}` } });
          pendingAck = Math.max(pendingAck, 1);
        }
      } else {
        // Okun üstünde yalnızca pencere yazar, kısa kalsın; onay numarası mesajın kendisinde taşınır.
        const ack = m.ack ?? acked;
        const win = Number(m.label.split('win=')[1]);
        if (ack > acked) lastProgress = t;
        acked = Math.max(acked, ack);
        rwnd = win;
        gen.note(t, { key: 'akis-ack-al', vars: { ack: `ack=${ack}`, win } });
        gen.weak(t, { key: 'b-akis-ack-al' });
        persistFrom = win === 0 && next < end ? t : -1;
      }
    }
    // Uygulama okur.
    const reads = read === 'hizli' || (read === 'yavas' && t % 3 === 0) || (read === 'durdu' && t >= 8);
    if (reads && buffered > 0) {
      const n = read === 'yavas' ? MSS : buffered;
      buffered -= n;
      readAt = t;
      gen.note(t, { key: 'akis-oku', vars: { n, dolu: buffered, tampon: buffer } });
      gen.title(t, { key: 'b-akis-oku' });
    }
    // Alıcının onayı: veri ya da yoklama geldiyse onay, pencere sıfırken yer açıldıysa güncelleme.
    if (pendingAck === 2) sendAck(t, 'pack');
    else if (pendingAck === 1) sendAck(t, 'ack');
    else if (advertised < MSS && buffer - buffered >= MSS && readAt === t) sendAck(t, 'upd');
    pendingAck = 0;
    // Gönderen: pencere izin verirse yeni veri, sıfır pencerede yoklama, onay gelmezse yeniden gönderim.
    if (next < end && next + MSS <= acked + rwnd) {
      sendData(t, next, false);
      next += MSS;
    } else if (persistFrom >= 0 && t - persistFrom >= PERSIST) {
      const n = (counts.get('probe') ?? 0) + 1;
      counts.set('probe', n);
      const key = `probe.${n}`;
      const isLost = lost.has(key);
      gen.waits.push({ lane: C, start: persistFrom, end: t - 0.4, label: 'persist' });
      gen.msgs.push({ key, from: C, to: S, start: t, label: '0 B', reply: false, lost: isLost, probe: true, frame: frame(true, acked - 1, 1, 64240, 0), name: { key: 'cerceve-probe' } });
      gen.print(t, 'terminal-dump', `${stamp(t)} IP ${dir(true)}: Flags [.], ack 1, win 64240, length 0`);
      gen.note(t, { key: 'akis-yoklama' });
      if (isLost) gen.note(t, { key: 'yolda-kayip' });
      gen.title(t, { key: 'b-akis-yoklama' });
      persistFrom = t;
    } else if (acked < next && rwnd > 0 && t - lastProgress >= FLOW_RTO) {
      gen.waits.push({ lane: C, start: lastProgress, end: t - 0.4, label: 'RTO' });
      sendData(t, acked, true);
    }
    if (acked >= end && !gen.msgs.some((m) => m.start >= t)) {
      gen.note(t, { key: 'akis-son' });
      gen.title(t, { key: 'b-akis-son' });
      break;
    }
  }
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: 'baslik-akis', vars: { tampon: buffer } },
      body: [{ key: 'giris-akis', vars: { tampon: buffer, sayi: total } }, { key: `giris-okuma-${read}` }],
    },
    { 'terminal-dump': { title: 'tcpdump', text: DUMP } },
    t,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// DHCP: istemci DISCOVER, OFFER, REQUEST, ACK ile adres alır, kiranın yarısında yeniler. Ayarlar: sunucu çalışıyor mu,
// yenilemede ACK mi NAK mi verir, hangi mesajlar kaybolur. Cevap gelmezse istemci 3 birim bekleyip yeniden dener.

const DHCP_WAIT = 3;
const DHCP_TRIES = 3;

function runDhcp(cfg: DhcpLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.client;
  const S = cfg.server;
  const lost = new Set(p.lost);
  const serverUp = p.server !== 'closed';
  const nak = p.renew === 'nak';
  const gen = new Gen();
  const counts = new Map<string, number>();
  const ANY = '0.0.0.0';
  const ALL = '255.255.255.255';
  // Sunucunun verdiği ayarlar: kira bir gün, yenileme yarısında; maske, ağ geçidi ve DNS.
  const SETTINGS = `54=${a.routerIp};51=86400;58=43200;1=255.255.255.0;3=${a.routerIp};6=${a.routerIp}`;
  let ipId = 0x4a11;
  let xid = 0x3903f326;
  const frame = (fromClient: boolean, broadcast: boolean, msg: string, src: string, dst: string, ciaddr: string, yiaddr: string, options: string): FrameSpec => [
    { layer: 'eth', values: { dst: broadcast ? 'ff:ff:ff:ff:ff:ff' : fromClient ? a.macRouter : a.macClient, src: fromClient ? a.macClient : a.macRouter, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: fromClient ? 0x10 : 0, id: fromClient && broadcast ? 0 : ipId++, flagsfrag: 0, ttl: 64, proto: 17, src, dst } },
    { layer: 'udp', values: { sport: fromClient ? 68 : 67, dport: fromClient ? 67 : 68 } },
    {
      layer: 'dhcp',
      values: { msg, op: fromClient ? 1 : 2, htype: 1, hlen: 6, hops: 0, xid, secs: 0, flags: 0, ciaddr, yiaddr, siaddr: ANY, giaddr: ANY, chaddr: a.macClient, cookie: 0x63825363 },
    },
    { layer: 'dhcp-opt', values: { list: `${options};255` } },
  ];
  const state: { now: string } = { now: 'INIT' };
  const enter = (t: number, text: string) => {
    if (state.now === text) return;
    state.now = text;
    gen.states.push({ lane: C, at: t, text });
  };
  // Bir mesaj gönderir; kaybolursa false döner.
  const send = (t: number, kind: string, fromClient: boolean, label: string, f: FrameSpec, log?: string) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    const key = `${kind}.${n}`;
    const isLost = lost.has(key);
    gen.msgs.push({ key, from: fromClient ? C : S, to: fromClient ? S : C, start: t, label, reply: !fromClient, lost: isLost, frame: f, name: { key: `cerceve-dhcp-${kind}` } });
    if (log && (fromClient || !isLost)) gen.print(fromClient ? t : t + 1, 'terminal-dhclient', log);
    if (isLost) gen.note(t, { key: 'yolda-kayip-mesaj' });
    return !isLost;
  };
  gen.states.push({ lane: C, at: 0, text: 'INIT' });
  let t = 1;
  let bound = '';
  // Adres alma: en fazla üç DISCOVER; teklif gelince en fazla üç REQUEST.
  const obtain = (address: string): boolean => {
    for (let d = 1; d <= DHCP_TRIES; d++) {
      xid = (xid * 7 + 0x1d) >>> 0;
      gen.title(t, { key: d > 1 ? 'b-dhcp-yeniden' : 'b-dhcp-discover' });
      gen.note(t, { key: d > 1 ? 'dhcp-discover-yeniden' : 'dhcp-discover' });
      enter(t, 'SELECTING');
      const sent = send(t, 'discover', true, 'DISCOVER', frame(true, true, 'Discover', ANY, ALL, ANY, ANY, '53=1;55=1,3,6'), `DHCPDISCOVER on eth0 to ${ALL} port 67 interval ${DHCP_WAIT * d}`);
      if (sent && !serverUp) {
        gen.note(t + 1, { key: 'dhcp-sunucu-yok' });
        gen.title(t + 1, { key: 'b-dhcp-sessiz' });
      }
      if (sent && serverUp) {
        gen.note(t + 1, { key: 'dhcp-offer', vars: { ip: address } });
        gen.title(t + 1, { key: 'b-dhcp-offer' });
        const offered = send(t + 1, 'offer', false, `OFFER ${address}`, frame(false, false, 'Offer', a.routerIp, address, ANY, address, `53=2;${SETTINGS}`), `DHCPOFFER of ${address} from ${a.routerIp}`);
        if (offered) {
          t += 2;
          for (let r = 1; r <= DHCP_TRIES; r++) {
            gen.title(t, { key: r > 1 ? 'b-dhcp-yeniden' : 'b-dhcp-request' });
            gen.note(t, { key: r > 1 ? 'dhcp-request-yeniden' : 'dhcp-request', vars: { ip: address } });
            enter(t, 'REQUESTING');
            const asked = send(t, 'request', true, `REQUEST ${address}`, frame(true, true, 'Request', ANY, ALL, ANY, ANY, `53=3;54=${a.routerIp};50=${address};55=1,3,6`), `DHCPREQUEST for ${address} on eth0 to ${ALL} port 67`);
            if (asked) {
              gen.note(t + 1, { key: 'dhcp-ack', vars: { ip: address } });
              gen.title(t + 1, { key: 'b-dhcp-ack' });
              if (send(t + 1, 'ack', false, `ACK ${address}`, frame(false, false, 'ACK', a.routerIp, address, ANY, address, `53=5;${SETTINGS}`), `DHCPACK of ${address} from ${a.routerIp}`)) {
                t += 2;
                enter(t, 'BOUND');
                gen.note(t, { key: 'dhcp-bound', vars: { ip: address } });
                gen.title(t, { key: 'b-dhcp-bound' });
                gen.print(t, 'terminal-dhclient', `bound to ${address} -- renewal in 43200 seconds.`);
                bound = address;
                return true;
              }
            }
            gen.waits.push({ lane: C, start: t, end: t + DHCP_WAIT - 0.4, label: `${DHCP_WAIT} s` });
            t += DHCP_WAIT;
            gen.note(t, { key: 'dhcp-cevap-yok' });
          }
          enter(t, 'INIT');
          continue;
        }
      }
      gen.waits.push({ lane: C, start: t, end: t + DHCP_WAIT - 0.4, label: `${DHCP_WAIT} s` });
      t += DHCP_WAIT;
      gen.note(t, { key: 'dhcp-teklif-yok' });
    }
    enter(t, 'INIT');
    gen.title(t, { key: 'b-dhcp-vazgec' });
    gen.note(t, { key: 'dhcp-vazgec' });
    gen.print(t, 'terminal-dhclient', 'No DHCPOFFERS received.');
    gen.print(t, 'terminal-dhclient', 'No working leases in persistent database - sleeping.');
    return false;
  };

  if (obtain(a.offered)) {
    // Kiranın yarısı, T1, dolunca istemci aynı sunucudan doğrudan yeniler.
    const t1 = t;
    t += DHCP_WAIT;
    gen.waits.push({ lane: C, start: t1, end: t - 0.4, label: 'T1' });
    let renewed = false;
    for (let r = 1; r <= DHCP_TRIES && !renewed; r++) {
      xid = (xid * 7 + 0x1d) >>> 0;
      enter(t, 'RENEWING');
      gen.title(t, { key: r > 1 ? 'b-dhcp-yeniden' : 'b-dhcp-renew' });
      gen.note(t, { key: r > 1 ? 'dhcp-renew-yeniden' : 'dhcp-renew', vars: { ip: bound } });
      const asked = send(t, 'renew', true, `REQUEST ${bound}`, frame(true, false, 'Request', bound, a.routerIp, bound, ANY, '53=3;55=1,3,6'), `DHCPREQUEST for ${bound} on eth0 to ${a.routerIp} port 67`);
      if (asked && nak) {
        gen.note(t + 1, { key: 'dhcp-nak', vars: { ip: bound } });
        gen.title(t + 1, { key: 'b-dhcp-nak' });
        if (send(t + 1, 'renewack', false, 'NAK', frame(false, false, 'NAK', a.routerIp, ALL, ANY, ANY, `53=6;54=${a.routerIp}`), `DHCPNAK from ${a.routerIp}`)) {
          t += 2;
          enter(t, 'INIT');
          gen.note(t, { key: 'dhcp-nak-al' });
          gen.title(t, { key: 'b-dhcp-init' });
          t += 1;
          obtain(a.second);
          renewed = true;
          break;
        }
      } else if (asked) {
        gen.note(t + 1, { key: 'dhcp-renew-ack', vars: { ip: bound } });
        gen.title(t + 1, { key: 'b-dhcp-ack' });
        if (send(t + 1, 'renewack', false, `ACK ${bound}`, frame(false, false, 'ACK', a.routerIp, bound, bound, bound, `53=5;${SETTINGS}`), `DHCPACK of ${bound} from ${a.routerIp}`)) {
          t += 2;
          enter(t, 'BOUND');
          gen.note(t, { key: 'dhcp-yenilendi', vars: { ip: bound } });
          gen.title(t, { key: 'b-dhcp-bound' });
          gen.print(t, 'terminal-dhclient', `bound to ${bound} -- renewal in 43200 seconds.`);
          renewed = true;
          break;
        }
      }
      gen.waits.push({ lane: C, start: t, end: t + DHCP_WAIT - 0.4, label: `${DHCP_WAIT} s` });
      t += DHCP_WAIT;
      gen.note(t, { key: 'dhcp-cevap-yok' });
    }
    if (!renewed) {
      gen.title(t, { key: 'b-dhcp-vazgec' });
      gen.note(t, { key: 'dhcp-yenileme-olmadi' });
    }
  }
  const lostNames = [...lost].filter((k) => gen.msgs.some((m) => m.key === k)).map((k) => gen.msgs.find((m) => m.key === k)?.label ?? k);
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: serverUp ? (nak ? 'baslik-dhcp-nak' : 'baslik-dhcp') : 'baslik-dhcp-kapali' },
      body: [{ key: serverUp ? 'giris-dhcp' : 'giris-dhcp-kapali' }, ...(serverUp && nak ? [{ key: 'giris-dhcp-nak' }] : []), lostNames.length ? { key: 'giris-kayip', vars: { liste: lostNames.join('|') } } : { key: 'giris-kayipsiz' }],
    },
    { 'terminal-dhclient': { title: 'dhclient', text: '$ sudo dhclient -v eth0' } },
    t + 1,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// NAT: ev ağındaki bilgisayar bir web sunucusuna bağlanır, router kaynak adresi ve portu kendi genel adresiyle değiştirir
// ve bunu conntrack tablosuna yazar. Ayarlar: dışarıdan istenmeyen bir bağlantı geliyor mu, router'da port 22
// yönlendirmesi var mı, hangi mesajlar kaybolur. Cevap gelmezse istemci SYN'i 5 birim sonra yeniden gönderir.

// Gidiş dönüş dört atlamadır: istemci, router, sunucu, router, istemci. Zamanlayıcı bundan uzun olmalı.
const NAT_RTO = 5;

function runNat(cfg: NatLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.client;
  const R = cfg.router;
  const S = cfg.server;
  const lost = new Set(p.lost);
  const inbound = p.gelen !== 'yok';
  const forward = p.yonlendirme === 'var';
  const gen = new Gen();
  const counts = new Map<string, number>();
  const RULE = '$ sudo iptables -t nat -A POSTROUTING -o wan0 -j MASQUERADE';
  const FWD = `$ sudo iptables -t nat -A PREROUTING -i wan0 -p tcp --dport 22 -j DNAT --to ${a.clientIp}:22`;
  const LIST = '$ sudo conntrack -L -p tcp';
  const entry = (state: string, timeout: number, replied: boolean) =>
    `tcp 6 ${timeout} ${state} src=${a.clientIp} dst=${a.serverIp} sport=${a.clientPort} dport=80${replied ? '' : ' [UNREPLIED]'} src=${a.serverIp} dst=${a.publicIp} sport=80 dport=${a.natPort} mark=0 use=1`;
  let ipId = 0x5a01;
  const frame = (lan: boolean, out: boolean, ttl: number, flags: number, src: string, sport: number, dst: string, dport: number): FrameSpec => {
    const [dstMac, srcMac] = lan ? (out ? [a.macLan, a.macClient] : [a.macClient, a.macLan]) : out ? [a.macIsp, a.macWan] : [a.macWan, a.macIsp];
    return [
      { layer: 'eth', values: { dst: dstMac, src: srcMac, type: 0x0800 } },
      { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl, proto: 6, src, dst } },
      { layer: 'tcp-mss', values: { sport, dport, seq: flags & 0x010 ? a.irs : a.isn, ack: flags & 0x010 ? a.isn + 1 : 0, flags, win: out ? 64240 : 65160, urg: 0, opt: 0x020405b4 } },
    ];
  };
  const send = (t: number, kind: string, from: string, to: string, label: string, f: FrameSpec, fixed = false, droppedAtRouter = false) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    const key = `${kind}.${n}`;
    const isLost = droppedAtRouter || lost.has(key);
    const reply = (from === S && to === R) || (from === R && to === C);
    gen.msgs.push({ key, from, to, start: t, label, reply, lost: isLost, fixed, frame: f, name: { key: `cerceve-nat-${kind}` } });
    if (isLost && !droppedAtRouter) gen.note(t, { key: 'yolda-kayip-mesaj' });
    return !isLost;
  };
  let t = 1;
  let connected = false;
  let tableShown = false;
  for (let attempt = 1; attempt <= 3 && !connected; attempt++) {
    gen.title(t, { key: attempt > 1 ? 'b-nat-yeniden' : 'b-nat-syn' });
    gen.note(t, { key: attempt > 1 ? 'nat-syn-yeniden' : 'nat-syn', vars: { port: a.clientPort } });
    const start = t;
    if (send(t, 'syn-ic', C, R, `SYN :${a.clientPort}`, frame(true, true, 64, 0x002, a.clientIp, a.clientPort, a.serverIp, 80))) {
      gen.note(t + 1, { key: tableShown ? 'nat-ceviri-var' : 'nat-ceviri', vars: { ic: a.clientPort, dis: a.natPort, genel: a.publicIp } });
      gen.title(t + 1, { key: 'b-nat-ceviri' });
      if (!tableShown) gen.print(t + 1, 'terminal-conntrack', entry('SYN_SENT', 120, false));
      tableShown = true;
      gen.print(t + 1, 'terminal-dump', `12:00:0${Math.min(9, t)}.100212 IP ${a.publicIp}.${a.natPort} > ${a.serverIp}.80: Flags [S], seq ${a.isn}, win 64240, length 0`);
      if (send(t + 1, 'syn-dis', R, S, `SYN :${a.natPort}`, frame(false, true, 63, 0x002, a.publicIp, a.natPort, a.serverIp, 80))) {
        gen.note(t + 2, { key: 'nat-cevap-dis', vars: { dis: a.natPort } });
        gen.title(t + 2, { key: 'b-nat-cevap' });
        if (send(t + 2, 'synack-dis', S, R, `SYN,ACK :${a.natPort}`, frame(false, false, 55, 0x012, a.serverIp, 80, a.publicIp, a.natPort))) {
          gen.print(t + 2, 'terminal-dump', `12:00:0${Math.min(9, t)}.112870 IP ${a.serverIp}.80 > ${a.publicIp}.${a.natPort}: Flags [S.], seq ${a.irs}, ack ${a.isn + 1}, win 65160, length 0`);
          gen.note(t + 3, { key: 'nat-geri-ceviri', vars: { ic: a.clientPort, dis: a.natPort } });
          gen.title(t + 3, { key: 'b-nat-geri' });
          gen.print(t + 3, 'terminal-conntrack', entry('SYN_RECV', 60, true));
          if (send(t + 3, 'synack-ic', R, C, `SYN,ACK :${a.clientPort}`, frame(true, false, 54, 0x012, a.serverIp, 80, a.clientIp, a.clientPort))) {
            gen.note(t + 4, { key: 'nat-baglandi' });
            gen.title(t + 4, { key: 'b-nat-baglandi' });
            connected = true;
            t += 5;
            break;
          }
        }
      }
    }
    gen.waits.push({ lane: C, start, end: start + NAT_RTO - 0.4, label: 'RTO' });
    t = start + NAT_RTO;
    gen.note(t, { key: 'nat-cevap-yok' });
  }
  if (!connected) {
    gen.note(t, { key: 'nat-vazgec' });
    gen.title(t, { key: 'b-nat-vazgec' });
    t += 1;
  }
  // Dışarıdan kimsenin istemediği bir bağlantı: tabloda karşılığı yoksa router onu atar, yönlendirme kuralı varsa içeri verir.
  if (inbound) {
    t += 1;
    gen.print(t, 'terminal-dump', `12:00:09.408551 IP ${a.otherIp}.51000 > ${a.publicIp}.22: Flags [S], seq 77210000, win 64240, length 0`);
    gen.title(t, { key: forward ? 'b-nat-yonlendirme' : 'b-nat-istenmeyen' });
    gen.note(t, { key: forward ? 'nat-yonlendirme' : 'nat-istenmeyen', vars: { ic: a.clientIp } });
    send(t, 'gelen', S, R, 'SYN :22', frame(false, false, 50, 0x002, a.otherIp, 51000, a.publicIp, 22), true, !forward);
    if (forward) {
      send(t + 1, 'gelen-ic', R, C, 'SYN :22', frame(true, false, 49, 0x002, a.otherIp, 51000, a.clientIp, 22), true);
      gen.note(t + 1, { key: 'nat-yonlendirme-ic', vars: { ic: a.clientIp } });
      gen.title(t + 1, { key: 'b-nat-yonlendirme' });
      t += 2;
    } else t += 1;
  }
  const lostNames = [...lost].filter((k) => gen.msgs.some((m) => m.key === k)).map((k) => gen.msgs.find((m) => m.key === k)?.label ?? k);
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: forward ? 'baslik-nat-yonlendirme' : 'baslik-nat' },
      body: [{ key: 'giris-nat' }, ...(inbound ? [{ key: forward ? 'giris-nat-yonlendirme' : 'giris-nat-istenmeyen' }] : []), lostNames.length ? { key: 'giris-kayip', vars: { liste: lostNames.join('|') } } : { key: 'giris-kayipsiz' }],
    },
    {
      'terminal-conntrack': { title: 'conntrack', text: forward ? `${RULE}\n${FWD}\n${LIST}` : `${RULE}\n${LIST}` },
      'terminal-dump': { title: 'tcpdump', text: '$ sudo tcpdump -n -i wan0 tcp' },
    },
    t,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// traceroute: TTL'i 1'den başlayarak artan UDP yoklamaları. TTL'i sıfıra düşen router ICMP Time Exceeded, hedef
// kapalı porta gelen yoklamaya ICMP Port Unreachable döner. Ayarlar: router ve sunucu cevap veriyor mu, hangi
// yoklama ya da cevap kaybolur. Cevap gelmeyen atlama traceroute çıktısında yıldız olarak görünür.

const TRACE_WAIT = 3;
const MAX_HOPS = 4;

function runTrace(cfg: TraceLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.host;
  const R = cfg.router;
  const S = cfg.server;
  const lost = new Set(p.lost);
  const routerAnswers = p.router !== 'sessiz';
  const serverAnswers = p.sunucu !== 'firewall';
  const gen = new Gen();
  let ipId = 0x7a01;
  const ip = (id: number, ttl: number, proto: number, src: string, dst: string) => ({ layer: 'ipv4', values: { verihl: 0x45, tos: 0, id, flagsfrag: 0, ttl, proto, src, dst } });
  const probe = (id: number, ttl: number, dport: number): FrameSpec => [ip(id, ttl, 17, a.host, a.server), { layer: 'udp', values: { sport: a.sport, dport } }, { layer: DATA, values: { length: 32 } }];
  const eth = (dst: string, src: string) => ({ layer: 'eth', values: { dst, src, type: 0x0800 } });
  const icmp = (link: FrameSpec[number], from: string, ttl: number, type: number, code: number, quoted: FrameSpec): FrameSpec => [link, ip(0x1c40 + ipId++, ttl, 1, from, a.host), { layer: 'icmp', values: { type, code, rest: 0 } }, ...quoted];
  const lines: string[] = [];
  const max = serverAnswers ? 30 : MAX_HOPS;
  const CMD = `$ traceroute -n -q 1${serverAnswers ? '' : ` -m ${MAX_HOPS}`} ${a.server}`;
  let t = 1;
  for (let ttl = 1; ttl <= MAX_HOPS; ttl++) {
    const port = 33433 + ttl;
    const id = ipId++;
    const key = `p${ttl}.1`;
    const pLost = lost.has(key);
    gen.title(t, { key: 'b-trace-yoklama', vars: { ttl } });
    gen.note(t, { key: 'trace-yoklama', vars: { ttl, port } });
    gen.msgs.push({ key, from: C, to: R, start: t, label: `UDP TTL=${ttl}`, reply: false, lost: pLost, frame: [eth(a.macLan, a.macHost), ...probe(id, ttl, port)], name: { key: 'cerceve-trace-yoklama', vars: { ttl } } });
    gen.print(t, 'terminal-dump', `IP (ttl ${ttl}, proto UDP, length 60) ${a.host}.${a.sport} > ${a.server}.${port}: UDP, length 32`);
    let answered = '';
    if (pLost) gen.note(t, { key: 'yolda-kayip-mesaj' });
    else if (ttl === 1) {
      // Router TTL'i bir azaltır, sıfır olunca paketi atar.
      gen.states.push({ lane: R, at: t + 1, text: 'TTL 0' });
      if (routerAnswers) {
        const rKey = `r${ttl}.1`;
        const rLost = lost.has(rKey);
        gen.note(t + 1, { key: 'trace-zaman-asimi' });
        gen.title(t + 1, { key: 'b-trace-zaman' });
        gen.msgs.push({ key: rKey, from: R, to: C, start: t + 1, label: 'Time Exceeded', reply: true, lost: rLost, frame: icmp(eth(a.macHost, a.macLan), a.router, 64, 11, 0, probe(id, 1, port)), name: { key: 'cerceve-trace-zaman' } });
        if (rLost) gen.note(t + 1, { key: 'yolda-kayip-mesaj' });
        else {
          gen.print(t + 1, 'terminal-dump', `IP (ttl 64, proto ICMP, length 88) ${a.router} > ${a.host}: ICMP time exceeded in-transit, length 68`);
          answered = a.router;
          gen.note(t + 2, { key: 'trace-atlama', vars: { no: ttl, ip: a.router } });
        }
      } else {
        gen.note(t + 1, { key: 'trace-router-sessiz' });
        gen.title(t + 1, { key: 'b-trace-sessiz' });
      }
    } else {
      // Router TTL'i azaltıp yoklamayı sunucuya iletir.
      gen.note(t + 1, { key: 'trace-ilet', vars: { ttl: ttl - 1 } });
      gen.weak(t + 1, { key: 'b-trace-ilet' });
      gen.msgs.push({ key: `p${ttl}.dis`, from: R, to: S, start: t + 1, label: `UDP TTL=${ttl - 1}`, reply: false, lost: false, fixed: true, frame: [eth(a.macServer, a.macWan), ...probe(id, ttl - 1, port)], name: { key: 'cerceve-trace-yoklama', vars: { ttl: ttl - 1 } } });
      if (serverAnswers) {
        const rKey = `r${ttl}.1`;
        const rLost = lost.has(rKey);
        gen.note(t + 2, { key: 'trace-port', vars: { port } });
        gen.title(t + 2, { key: 'b-trace-port' });
        gen.msgs.push({ key: rKey, from: S, to: R, start: t + 2, label: 'Unreachable', reply: true, lost: rLost, frame: icmp(eth(a.macWan, a.macServer), a.server, 64, 3, 3, probe(id, 1, port)), name: { key: 'cerceve-trace-port' } });
        if (rLost) gen.note(t + 2, { key: 'yolda-kayip-mesaj' });
        else {
          gen.msgs.push({ key: `r${ttl}.ic`, from: R, to: C, start: t + 3, label: 'Unreachable', reply: true, lost: false, fixed: true, frame: icmp(eth(a.macHost, a.macLan), a.server, 63, 3, 3, probe(id, 1, port)), name: { key: 'cerceve-trace-port' } });
          gen.print(t + 3, 'terminal-dump', `IP (ttl 63, proto ICMP, length 88) ${a.server} > ${a.host}: ICMP ${a.server} udp port ${port} unreachable, length 68`);
          gen.note(t + 3, { key: 'trace-geri' });
          gen.weak(t + 3, { key: 'b-trace-ilet' });
          answered = a.server;
          gen.note(t + 4, { key: 'trace-hedef', vars: { no: ttl, ip: a.server } });
        }
      } else {
        gen.note(t + 2, { key: 'trace-sunucu-sessiz' });
        gen.title(t + 2, { key: 'b-trace-sunucu-sessiz' });
      }
    }
    const replySlot = ttl === 1 ? t + 2 : t + 4;
    if (answered) {
      lines.push(` ${ttl}  ${answered}  ${(0.6 + ttl * 0.65).toFixed(3)} ms`);
      gen.print(replySlot, 'terminal-traceroute', lines[lines.length - 1] ?? '');
      gen.title(replySlot, { key: answered === a.server ? 'b-trace-son' : 'b-trace-atlama', vars: { no: ttl } });
      t = replySlot + 1;
      if (answered === a.server) break;
    } else {
      // Cevap gelmedi: traceroute 5 saniye bekler, satıra yıldız yazar ve bir sonraki TTL'e geçer.
      gen.waits.push({ lane: C, start: t, end: t + TRACE_WAIT + (ttl === 1 ? 0 : 1) - 0.4, label: '5 s' });
      const at = t + TRACE_WAIT + (ttl === 1 ? 0 : 1);
      lines.push(` ${ttl}  *`);
      gen.print(at, 'terminal-traceroute', ` ${ttl}  *`);
      gen.note(at, { key: 'trace-yildiz', vars: { no: ttl } });
      gen.title(at, { key: 'b-trace-yildiz', vars: { no: ttl } });
      t = at + 1;
    }
    if (ttl >= max) break;
  }
  if (!serverAnswers) {
    gen.note(t, { key: 'trace-sinir', vars: { n: MAX_HOPS } });
    gen.title(t, { key: 'b-trace-sinir' });
    t += 1;
  }
  const lostNames = [...lost].filter((k) => gen.msgs.some((m) => m.key === k)).map((k) => gen.msgs.find((m) => m.key === k)?.label ?? k);
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: 'baslik-trace' },
      body: [
        { key: 'giris-trace' },
        ...(routerAnswers ? [] : [{ key: 'giris-trace-router' }]),
        ...(serverAnswers ? [] : [{ key: 'giris-trace-sunucu' }]),
        lostNames.length ? { key: 'giris-kayip', vars: { liste: lostNames.join('|') } } : { key: 'giris-kayipsiz' },
      ],
    },
    {
      'terminal-traceroute': { title: 'traceroute', text: `${CMD}\ntraceroute to ${a.server} (${a.server}), ${serverAnswers ? 30 : MAX_HOPS} hops max, 60 byte packets` },
      'terminal-dump': { title: 'tcpdump', text: '$ sudo tcpdump -n -v icmp or udp portrange 33434-33534' },
    },
    t,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// HTTP: curl iki dosya ister, index.html ve logo.svg. Ayarlar: bağlantı kalıcı mı yoksa her cevaptan sonra kapanıyor mu,
// logo.svg önbellekte mi, sayfa sunucuda var mı. Oklar sabittir; TCP kayıpları kendi konularında anlatılır.

function runHttp(cfg: HttpLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.client;
  const S = cfg.server;
  const keepAlive = p.baglanti !== 'kisa';
  const cached = p.onbellek === 'var';
  const pageExists = p.sayfa !== 'yok';
  const gen = new Gen();
  const ETAG = '"5f2a-3c"';
  const HTML = '<!doctype html><title>Root 101</title><img src="logo.svg" alt="">';
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>';
  const NOT_FOUND = '<html><body><h1>404 Not Found</h1></body></html>';
  const request = (path: string, conditional: boolean) =>
    `GET ${path} HTTP/1.1\r\nHost: ${a.serverIp}\r\nUser-Agent: curl/8.5.0\r\nAccept: */*\r\n${conditional ? `If-None-Match: ${ETAG}\r\n` : ''}${keepAlive ? '' : 'Connection: close\r\n'}\r\n`;
  const response = (status: string, type: string, body: string, etag: boolean) =>
    `HTTP/1.1 ${status}\r\nServer: nginx\r\n${type ? `Content-Type: ${type}\r\n` : ''}${etag ? `ETag: ${ETAG}\r\n` : ''}Content-Length: ${body.length}\r\n${keepAlive ? '' : 'Connection: close\r\n'}\r\n${body}`;
  const lines = (http: string, dir: '>' | '<') =>
    http
      .split('\r\n')
      .map((l, i, all) => (i === all.length - 1 && dir === '<' ? l : `${dir} ${l}`.trimEnd()))
      .filter((l, i, all) => !(dir === '>' && i === all.length - 1) && l !== '');
  let ipId = 0x2c01;
  let conn = 0;
  let cSeq = 0;
  let sSeq = 0;
  const segment = (out: boolean, flags: number, text?: string): FrameSpec => [
    { layer: 'eth', values: { dst: out ? a.macGateway : a.macClient, src: out ? a.macClient : a.macGateway, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: 6, src: out ? a.clientIp : a.serverIp, dst: out ? a.serverIp : a.clientIp } },
    {
      layer: flags & 0x002 ? 'tcp-mss' : 'tcp',
      values: {
        sport: out ? a.port + conn : 80,
        dport: out ? 80 : a.port + conn,
        seq: out ? cSeq : sSeq,
        ack: flags & 0x010 ? (out ? sSeq : cSeq) : 0,
        flags,
        win: out ? 64240 : 65160,
        urg: 0,
        ...(flags & 0x002 ? { opt: 0x020405b4 } : {}),
      },
    },
    ...(text ? [{ layer: DATA, values: { text, title: 'Hypertext Transfer Protocol' } }] : []),
  ];
  const send = (t: number, key: string, out: boolean, label: string, f: FrameSpec, name: TextPart) => {
    gen.msgs.push({ key, from: out ? C : S, to: out ? S : C, start: t, label, reply: !out, lost: false, fixed: true, frame: f, name });
  };
  const files = [
    { path: '/index.html', name: 'index.html', type: 'text/html', body: HTML, exists: pageExists, conditional: false },
    { path: '/logo.svg', name: 'logo.svg', type: 'image/svg+xml', body: SVG, exists: true, conditional: cached },
  ];
  let t = 1;
  let open = false;
  gen.print(1, 'terminal-curl', `$ curl -v${keepAlive ? '' : ' -H "Connection: close"'} http://${a.serverIp}/index.html http://${a.serverIp}/logo.svg`);
  files.forEach((file, i) => {
    if (!open) {
      // Yeni bir TCP bağlantısı: el sıkışmanın son ACK'i isteğin içinde gider, şemada iki ok görünür.
      conn = i;
      cSeq = a.isn + i * 100000;
      sSeq = a.irs + i * 100000;
      send(t, `syn.${i + 1}`, true, 'SYN', segment(true, 0x002), { key: 'cerceve-http-syn' });
      gen.note(t, { key: i === 0 ? 'http-baglan' : 'http-yeni-baglanti', vars: { port: a.port + i } });
      gen.title(t, { key: i === 0 ? 'b-http-baglan' : 'b-http-yeni' });
      gen.print(t, 'terminal-curl', `*   Trying ${a.serverIp}:80...`);
      cSeq += 1;
      send(t + 1, `synack.${i + 1}`, false, 'SYN,ACK', segment(false, 0x012), { key: 'cerceve-http-synack' });
      sSeq += 1;
      gen.note(t + 1, { key: 'http-synack' });
      gen.title(t + 1, { key: 'b-http-synack' });
      gen.print(t + 1, 'terminal-curl', `* Connected to ${a.serverIp} (${a.serverIp}) port 80`);
      t += 2;
      open = true;
    } else {
      gen.note(t, { key: 'http-ayni-baglanti' });
      gen.print(t, 'terminal-curl', `* Re-using existing connection with host ${a.serverIp}`);
    }
    const req = request(file.path, file.conditional);
    send(t, `get.${i + 1}`, true, `GET ${file.path}`, segment(true, 0x018, req), { key: 'cerceve-http-get', vars: { ad: file.name } });
    gen.note(t, { key: file.conditional ? 'http-kosullu' : 'http-get', vars: { ad: file.name, etag: ETAG.replaceAll('"', '') } });
    gen.title(t, { key: 'b-http-get', vars: { ad: file.name } });
    for (const l of lines(req, '>')) gen.print(t, 'terminal-curl', l);
    cSeq += req.length;
    const res = !file.exists
      ? response('404 Not Found', 'text/html', NOT_FOUND, false)
      : file.conditional
        ? response('304 Not Modified', '', '', true)
        : response('200 OK', file.type, file.body, true);
    const status = !file.exists ? '404 Not Found' : file.conditional ? '304 Not Modified' : `200 OK ${file.name}`;
    send(t + 1, `cevap.${i + 1}`, false, status, segment(false, 0x018, res), { key: 'cerceve-http-cevap', vars: { ad: file.name } });
    gen.note(t + 1, { key: !file.exists ? 'http-404' : file.conditional ? 'http-304' : 'http-200', vars: { ad: file.name, boyut: file.body.length } });
    gen.title(t + 1, { key: !file.exists ? 'b-http-404' : file.conditional ? 'b-http-304' : 'b-http-200' });
    for (const l of lines(res, '<')) gen.print(t + 1, 'terminal-curl', l);
    sSeq += res.length;
    t += 2;
    if (!keepAlive) {
      // Connection: close: sunucu cevaptan sonra bağlantıyı kapatır, istemci de kapatır.
      send(t, `fin-s.${i + 1}`, false, 'FIN', segment(false, 0x011), { key: 'cerceve-http-fin' });
      gen.note(t, { key: 'http-kapat' });
      gen.title(t, { key: 'b-http-kapat' });
      send(t + 1, `fin-c.${i + 1}`, true, 'FIN', segment(true, 0x011), { key: 'cerceve-http-fin' });
      gen.title(t + 1, { key: 'b-http-kapat' });
      gen.print(t + 1, 'terminal-curl', `* Closing connection`);
      t += 2;
      open = false;
    } else gen.print(t - 1, 'terminal-curl', `* Connection #0 to host ${a.serverIp} left intact`);
  });
  gen.note(t, { key: keepAlive ? 'http-ozet-kalici' : 'http-ozet-kisa', vars: { n: keepAlive ? 1 : files.length } });
  gen.title(t, { key: 'b-http-ozet' });
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: keepAlive ? 'baslik-http-kalici' : 'baslik-http-kisa' },
      body: [{ key: keepAlive ? 'giris-http-kalici' : 'giris-http-kisa' }, ...(cached ? [{ key: 'giris-http-onbellek' }] : []), ...(pageExists ? [] : [{ key: 'giris-http-yok' }])],
    },
    { 'terminal-curl': { title: 'curl', text: '' } },
    t + 1,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// E-posta: gönderen posta sunucusu iletiyi SMTP ile alıcının MX sunucusuna teslim eder. Ayarlar: alıcı var mı, bağlantı
// STARTTLS ile şifreleniyor mu, gönderen kara listede mi. Oklar sabittir; her komutu bir cevap izler.

function runMail(cfg: MailLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const S = cfg.sender;
  const R = cfg.receiver;
  const userExists = p.alici !== 'yok';
  const tls = p.tls === 'var';
  const blocked = p.kara === 'var';
  const gen = new Gen();
  let ipId = 0x3a00;
  let sent = 0;
  let received = 0;
  let encrypted = false;
  let n = 0;
  const MESSAGE = 'From: ayse@example.org\r\nTo: mehmet@example.com\r\nSubject: Rapor\r\n\r\nMerhaba Mehmet, yeni rapor sende.\r\n.\r\n';
  const frame = (fromSender: boolean, text: string): FrameSpec => [
    { layer: 'eth', values: { dst: fromSender ? a.macGateway : a.macSender, src: fromSender ? a.macSender : a.macGateway, type: 0x0800 } },
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl: fromSender ? 64 : 52, proto: 6, src: fromSender ? a.senderIp : a.mxIp, dst: fromSender ? a.mxIp : a.senderIp } },
    { layer: 'tcp', values: { sport: fromSender ? a.port : 25, dport: fromSender ? 25 : a.port, seq: fromSender ? a.isn + 1 + sent : a.irs + 1 + received, ack: fromSender ? a.irs + 1 + received : a.isn + 1 + sent, flags: 0x018, win: fromSender ? 64240 : 65160, urg: 0 } },
    // STARTTLS'ten sonra içerik şifrelidir; Wireshark yalnızca uzunluğu ve TLS kaydını görür.
    { layer: DATA, values: encrypted ? { length: text.length + 29, title: 'Transport Layer Security' } : { text, title: 'Simple Mail Transfer Protocol' } },
  ];
  let t = 1;
  // Bir SMTP satırı: gönderenden ya da alıcıdan, şemadaki etiket, adım metni.
  const line = (fromSender: boolean, text: string, label: string, note: TextPart, title?: TextPart) => {
    n++;
    gen.msgs.push({ key: `m${n}`, from: fromSender ? S : R, to: fromSender ? R : S, start: t, label: encrypted ? `TLS: ${label}` : label, reply: !fromSender, lost: false, fixed: true, frame: frame(fromSender, text), name: { key: encrypted ? 'cerceve-mail-tls' : 'cerceve-mail', vars: { satir: label } } });
    gen.note(t, note);
    if (title) gen.title(t, title);
    else gen.weak(t, { key: 'b-mail-satir', vars: { satir: label } });
    if (fromSender) sent += text.length;
    else received += text.length;
    t += 1;
  };
  gen.print(1, 'terminal-gonderen', '10 mx.example.com.');
  if (blocked) {
    line(false, '554 5.7.1 Service unavailable; Client host [198.51.100.25] blocked using zen.spamhaus.org\r\n', '554 blocked', { key: 'mail-554' }, { key: 'b-mail-554' });
    line(true, 'QUIT\r\n', 'QUIT', { key: 'mail-quit' });
    line(false, '221 2.0.0 Bye\r\n', '221 Bye', { key: 'mail-bye' });
    gen.print(t, 'terminal-gonderen', `$ tail -1 /var/log/mail.log`);
    gen.print(t, 'terminal-gonderen', `postfix/smtp[2211]: 4F2A1: to=<mehmet@example.com>, relay=mx.example.com[${a.mxIp}]:25, status=deferred (host mx.example.com refused to talk to me: 554 5.7.1 blocked)`);
    gen.note(t, { key: 'mail-ertelendi' });
    gen.title(t, { key: 'b-mail-ertelendi' });
  } else {
    line(false, '220 mx.example.com ESMTP Postfix\r\n', '220 ESMTP', { key: 'mail-220' }, { key: 'b-mail-220' });
    line(true, 'EHLO mail.example.org\r\n', 'EHLO', { key: 'mail-ehlo' });
    line(false, '250-mx.example.com\r\n250-PIPELINING\r\n250-SIZE 10240000\r\n250-STARTTLS\r\n250 8BITMIME\r\n', '250 mx.example.com', { key: tls ? 'mail-250-tls' : 'mail-250' });
    if (tls) {
      line(true, 'STARTTLS\r\n', 'STARTTLS', { key: 'mail-starttls' }, { key: 'b-mail-tls' });
      line(false, '220 2.0.0 Ready to start TLS\r\n', '220 Ready', { key: 'mail-tls-hazir' });
      gen.msgs.push({ key: 'tls1', from: S, to: R, start: t, label: 'ClientHello', reply: false, lost: false, fixed: true });
      gen.msgs.push({ key: 'tls2', from: R, to: S, start: t + 1, label: 'ServerHello', reply: true, lost: false, fixed: true });
      gen.note(t, { key: 'mail-tls-el-sikisma' });
      gen.title(t, { key: 'b-mail-tls' });
      gen.note(t + 1, { key: 'mail-tls-anahtar' });
      gen.title(t + 1, { key: 'b-mail-tls' });
      t += 2;
      encrypted = true;
      line(true, 'EHLO mail.example.org\r\n', 'EHLO', { key: 'mail-ehlo-tekrar' });
      line(false, '250-mx.example.com\r\n250-PIPELINING\r\n250-SIZE 10240000\r\n250 8BITMIME\r\n', '250 mx.example.com', { key: 'mail-250' });
    }
    line(true, 'MAIL FROM:<ayse@example.org>\r\n', 'MAIL FROM', { key: 'mail-from' });
    line(false, '250 2.1.0 Ok\r\n', '250 Ok', { key: 'mail-from-ok' });
    line(true, 'RCPT TO:<mehmet@example.com>\r\n', 'RCPT TO', { key: 'mail-rcpt' });
    if (!userExists) {
      line(false, '550 5.1.1 <mehmet@example.com>: Recipient address rejected: User unknown\r\n', '550 User unknown', { key: 'mail-550' }, { key: 'b-mail-550' });
      line(true, 'QUIT\r\n', 'QUIT', { key: 'mail-quit-550' });
      line(false, '221 2.0.0 Bye\r\n', '221 Bye', { key: 'mail-bye' });
      gen.print(t, 'terminal-gonderen', `$ tail -1 /var/log/mail.log`);
      gen.print(t, 'terminal-gonderen', `postfix/smtp[2211]: 4F2A1: to=<mehmet@example.com>, relay=mx.example.com[${a.mxIp}]:25, status=bounced (host mx.example.com said: 550 5.1.1 User unknown)`);
      gen.note(t, { key: 'mail-geri-donus' });
      gen.title(t, { key: 'b-mail-geri-donus' });
    } else {
      line(false, '250 2.1.5 Ok\r\n', '250 Ok', { key: 'mail-rcpt-ok' });
      line(true, 'DATA\r\n', 'DATA', { key: 'mail-data' });
      line(false, '354 End data with <CR><LF>.<CR><LF>\r\n', '354', { key: 'mail-354' });
      line(true, MESSAGE, 'Subject: Rapor', { key: encrypted ? 'mail-ileti-tls' : 'mail-ileti' }, { key: 'b-mail-ileti' });
      line(false, '250 2.0.0 Ok: queued as 7B1C3\r\n', '250 queued', { key: 'mail-kuyruk' });
      line(true, 'QUIT\r\n', 'QUIT', { key: 'mail-quit' });
      line(false, '221 2.0.0 Bye\r\n', '221 Bye', { key: 'mail-bye' });
      gen.print(t, 'terminal-gonderen', `$ tail -1 /var/log/mail.log`);
      gen.print(t, 'terminal-gonderen', `postfix/smtp[2211]: 4F2A1: to=<mehmet@example.com>, relay=mx.example.com[${a.mxIp}]:25, delay=0.31,${encrypted ? ' tls=TLSv1.3,' : ''} status=sent (250 2.0.0 Ok: queued as 7B1C3)`);
      gen.note(t, { key: 'mail-teslim' });
      gen.title(t, { key: 'b-mail-teslim' });
    }
  }
  return buildSequence(
    gen,
    spec,
    prefix,
    {
      title: { key: blocked ? 'baslik-mail-kara' : !userExists ? 'baslik-mail-yok' : tls ? 'baslik-mail-tls' : 'baslik-mail' },
      body: [{ key: 'giris-mail' }, ...(blocked ? [{ key: 'giris-mail-kara' }] : []), ...(userExists ? [] : [{ key: 'giris-mail-yok' }]), ...(tls && !blocked ? [{ key: 'giris-mail-tls' }] : [])],
    },
    { 'terminal-gonderen': { title: 'mail.example.org', text: '$ dig +short MX example.com' } },
    t + 1,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Soket programlama: Python'da küçük bir sunucu ve istemci. İstemci bir satır gönderir, sunucu büyük harfe çevirip
// geri yollar. Ayarlar: TCP mi UDP mi, sunucu programı çalışıyor mu. Kod panelinde o an çalışan satır vurgulanır.

function runSocket(cfg: SocketLab, p: SeqParams, spec: SequenceSpec, prefix: string): SeqLabRun {
  const a = cfg.addresses;
  const C = cfg.client;
  const S = cfg.server;
  const udp = p.protokol === 'udp';
  const running = p.sunucu !== 'kapali';
  const gen = new Gen();
  const MSG = 'merhaba\n';
  const REPLY = MSG.toUpperCase();
  let ipId = 0x1c70;
  let cSeq = a.isn;
  let sSeq = a.irs;
  const frame = (out: boolean, flags: number, text?: string): FrameSpec => {
    const ipv4 = { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: ipId++, flagsfrag: 0x4000, ttl: out ? 64 : 54, proto: udp ? 17 : 6, src: out ? a.clientIp : a.serverIp, dst: out ? a.serverIp : a.clientIp } };
    const eth = { layer: 'eth', values: { dst: out ? a.macGateway : a.macClient, src: out ? a.macClient : a.macGateway, type: 0x0800 } };
    const transport = udp
      ? { layer: 'udp', values: { sport: out ? a.clientPort : a.serverPort, dport: out ? a.serverPort : a.clientPort } }
      : { layer: flags & 0x002 ? 'tcp-mss' : 'tcp', values: { sport: out ? a.clientPort : a.serverPort, dport: out ? a.serverPort : a.clientPort, seq: out ? cSeq : sSeq, ack: flags & 0x010 ? (out ? sSeq : cSeq) : 0, flags, win: out ? 64240 : 65160, urg: 0, ...(flags & 0x002 ? { opt: 0x020405b4 } : {}) } };
    return [eth, ipv4, transport, ...(text ? [{ layer: DATA, values: { text, title: 'Data' } }] : [])];
  };
  const SERVER_TCP = ['import socket', '', 'srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)', "srv.bind(('', 12000))", 'srv.listen()', 'conn, addr = srv.accept()', 'data = conn.recv(1024)', 'conn.sendall(data.upper())', 'rest = conn.recv(1024)', 'conn.close()'];
  const CLIENT_TCP = ['import socket', '', 'sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)', `sock.connect(('${a.serverIp}', 12000))`, "sock.sendall(b'merhaba\\n')", 'reply = sock.recv(1024)', "print(reply.decode(), end='')", 'sock.close()'];
  const SERVER_UDP = ['import socket', '', 'srv = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)', "srv.bind(('', 12000))", 'data, addr = srv.recvfrom(1024)', 'srv.sendto(data.upper(), addr)', 'srv.close()'];
  const CLIENT_UDP = ['import socket', '', 'sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)', 'sock.settimeout(2)', `sock.sendto(b'merhaba\\n', ('${a.serverIp}', 12000))`, 'reply, addr = sock.recvfrom(1024)', "print(reply.decode(), end='')", 'sock.close()'];
  const serverCode = udp ? SERVER_UDP : SERVER_TCP;
  const clientCode = udp ? CLIENT_UDP : CLIENT_TCP;
  const call = (lane: string, at: number, text: string) => gen.states.push({ lane, at, text });
  const code = (t: number, term: 'terminal-sunucu' | 'terminal-istemci', line: number) => gen.highlight(t, term, line);
  const arrow = (t: number, key: string, out: boolean, label: string, flags: number, text?: string) =>
    gen.msgs.push({ key, from: out ? C : S, to: out ? S : C, start: t, label, reply: !out, lost: false, fixed: true, frame: frame(out, flags, text), name: { key: `cerceve-soket-${key}` } });
  // İstemcinin başladığı birim; sunucunun hazırlık adımlarına göre aşağıda belirlenir.
  let t: number;
  if (running) {
    // Sunucu hazırlanır: soket açılır, porta bağlanır, TCP'de dinlemeye geçer.
    call(S, 0, 'socket()');
    code(1, 'terminal-sunucu', 2);
    call(S, 1, 'bind()');
    code(1, 'terminal-sunucu', 3);
    gen.note(1, { key: udp ? 'soket-udp-bind' : 'soket-bind' });
    gen.title(1, { key: 'b-soket-sunucu' });
    if (!udp) {
      call(S, 2, 'listen()');
      code(2, 'terminal-sunucu', 4);
      gen.note(2, { key: 'soket-listen' });
      gen.title(2, { key: 'b-soket-listen' });
      call(S, 3, 'accept()');
      code(3, 'terminal-sunucu', 5);
      gen.note(3, { key: 'soket-accept' });
      gen.title(3, { key: 'b-soket-accept' });
      t = 4;
    } else {
      call(S, 2, 'recvfrom()');
      code(2, 'terminal-sunucu', 4);
      gen.note(2, { key: 'soket-recvfrom' });
      gen.title(2, { key: 'b-soket-recvfrom' });
      t = 3;
    }
  } else {
    gen.note(1, { key: 'soket-sunucu-yok' });
    gen.title(1, { key: 'b-soket-sunucu-yok' });
    t = 2;
  }
  call(C, t, 'socket()');
  code(t, 'terminal-istemci', 2);
  gen.note(t, { key: 'soket-istemci-socket' });
  gen.title(t, { key: 'b-soket-istemci' });
  t += 1;
  if (!udp) {
    call(C, t, 'connect()');
    code(t, 'terminal-istemci', 3);
    gen.note(t, { key: 'soket-connect' });
    gen.title(t, { key: 'b-soket-connect' });
    arrow(t, 'syn', true, 'SYN', 0x002);
    cSeq += 1;
    if (!running) {
      arrow(t + 1, 'rst', false, 'RST,ACK', 0x014);
      gen.note(t + 1, { key: 'soket-rst' });
      gen.title(t + 1, { key: 'b-soket-rst' });
      call(C, t + 2, 'refused');
      gen.print(t + 2, 'terminal-istemci', 'ConnectionRefusedError: [Errno 111] Connection refused');
      gen.note(t + 2, { key: 'soket-refused' });
      gen.title(t + 2, { key: 'b-soket-refused' });
      return finish(t + 3);
    }
    arrow(t + 1, 'synack', false, 'SYN,ACK', 0x012);
    sSeq += 1;
    gen.note(t + 1, { key: 'soket-synack' });
    gen.title(t + 1, { key: 'b-soket-el-sikisma' });
    arrow(t + 2, 'ack', true, 'ACK', 0x010);
    gen.note(t + 2, { key: 'soket-accept-doner' });
    gen.title(t + 2, { key: 'b-soket-el-sikisma' });
    t += 3;
    call(S, t, 'recv()');
    code(t, 'terminal-sunucu', 6);
    call(C, t, 'sendall()');
    code(t, 'terminal-istemci', 4);
    arrow(t, 'veri', true, 'merhaba', 0x018, MSG);
    cSeq += MSG.length;
    gen.note(t, { key: 'soket-sendall' });
    gen.title(t, { key: 'b-soket-gonder' });
    t += 1;
    call(S, t, 'sendall()');
    code(t, 'terminal-sunucu', 7);
    call(C, t, 'recv()');
    code(t, 'terminal-istemci', 5);
    arrow(t, 'cevap', false, 'MERHABA', 0x018, REPLY);
    sSeq += REPLY.length;
    gen.note(t, { key: 'soket-cevap' });
    gen.title(t, { key: 'b-soket-cevap' });
    t += 1;
    gen.print(t, 'terminal-istemci', 'MERHABA');
    code(t, 'terminal-istemci', 6);
    call(C, t, 'close()');
    arrow(t, 'fin1', true, 'FIN', 0x011);
    gen.note(t, { key: 'soket-close-istemci' });
    gen.title(t, { key: 'b-soket-kapat' });
    t += 1;
    call(S, t, 'close()');
    code(t, 'terminal-sunucu', 9);
    arrow(t, 'fin2', false, 'FIN', 0x011);
    gen.note(t, { key: 'soket-close-sunucu' });
    gen.title(t, { key: 'b-soket-kapat' });
    return finish(t + 1);
  }
  // UDP: bağlantı yok; istemci doğrudan sendto ile datagram gönderir.
  call(C, t, 'sendto()');
  code(t, 'terminal-istemci', 4);
  arrow(t, 'veri', true, 'merhaba', 0, MSG);
  gen.note(t, { key: 'soket-sendto' });
  gen.title(t, { key: 'b-soket-gonder' });
  t += 1;
  call(C, t, 'recvfrom()');
  code(t, 'terminal-istemci', 5);
  if (!running) {
    gen.msgs.push({ key: 'icmp', from: S, to: C, start: t, label: 'ICMP unreachable', reply: true, lost: false, fixed: true });
    gen.note(t, { key: 'soket-udp-icmp' });
    gen.title(t, { key: 'b-soket-icmp' });
    gen.waits.push({ lane: C, start: t, end: t + 2.6, label: '2 s' });
    call(C, t + 3, 'timeout');
    gen.print(t + 3, 'terminal-istemci', 'TimeoutError: timed out');
    gen.note(t + 3, { key: 'soket-udp-timeout' });
    gen.title(t + 3, { key: 'b-soket-timeout' });
    return finish(t + 4);
  }
  call(S, t, 'sendto()');
  code(t, 'terminal-sunucu', 5);
  arrow(t, 'cevap', false, 'MERHABA', 0, REPLY);
  gen.note(t, { key: 'soket-udp-cevap' });
  gen.title(t, { key: 'b-soket-cevap' });
  t += 1;
  gen.print(t, 'terminal-istemci', 'MERHABA');
  code(t, 'terminal-istemci', 6);
  call(C, t, 'close()');
  call(S, t, 'close()');
  code(t, 'terminal-sunucu', 6);
  gen.note(t, { key: 'soket-udp-kapat' });
  gen.title(t, { key: 'b-soket-kapat' });
  return finish(t + 1);

  function finish(last: number) {
    return buildSequence(
      gen,
      spec,
      prefix,
      { title: { key: udp ? 'baslik-soket-udp' : 'baslik-soket-tcp' }, body: [{ key: udp ? 'giris-soket-udp' : 'giris-soket-tcp' }, ...(running ? [] : [{ key: 'giris-soket-kapali' }])] },
      { 'terminal-sunucu': { title: 'server.py', text: serverCode.join('\n') }, 'terminal-istemci': { title: 'client.py', text: clientCode.join('\n') } },
      last,
    );
  }
}
