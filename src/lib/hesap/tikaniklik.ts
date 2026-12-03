import type { SceneState, StatePatch, Timeline } from '@root101/cekirdek';
import type { InputEdit } from './duzenleme.ts';

// TCP Reno tıkanıklık kontrolü, tur tur. Bir tur bir RTT'dir; cwnd o turda gönderilen segment sayısıdır, MSS cinsinden.
//   Yavaş başlangıç: cwnd ssthresh'ten küçükken her tur iki katına çıkar, ssthresh'i geçmez.
//   Tıkanıklıktan kaçınma: cwnd ssthresh'e ulaşınca her tur bir artar.
//   3 yinelenen ACK: ssthresh cwnd'nin yarısı olur, cwnd ssthresh artı 3 olur ve doğrusal artış sürer.
//   Zaman aşımı: ssthresh cwnd'nin yarısı olur, cwnd 1'e düşer ve yavaş başlangıç yeniden başlar.
// Bir olayın turu, kaybın o turun sonunda fark edildiği turdur; yeni değerler bir sonraki turda görünür.

export const ROUNDS = 20;
export const MIN_THRESHOLD = 2;
export const MAX_THRESHOLD = 32;
// İki olayın etiketleri grafikte üst üste binmesin diye aralarında en az bu kadar tur olmalı.
export const MIN_EVENT_GAP = 7;

export interface CongestionInput {
  readonly threshold: number;
  // 0, o olayın olmadığı anlamına gelir.
  readonly dupAck: number;
  readonly timeout: number;
}

export type CongestionError = 'format' | 'esik' | 'tur' | 'yakin';
export type Parsed = { readonly ok: true; readonly value: CongestionInput } | { readonly ok: false; readonly error: CongestionError };

export const formatCongestionInput = (i: CongestionInput): string => `esik=${i.threshold};ack=${i.dupAck};zaman=${i.timeout}`;

export function parseCongestionInput(text: string): Parsed {
  const m = /^\s*esik=(\d{1,3});ack=(\d{1,3});zaman=(\d{1,3})\s*$/.exec(text);
  if (!m) return { ok: false, error: 'format' };
  const [threshold, dupAck, timeout] = [m[1], m[2], m[3]].map(Number) as [number, number, number];
  if (threshold < MIN_THRESHOLD || threshold > MAX_THRESHOLD) return { ok: false, error: 'esik' };
  if (dupAck > ROUNDS - 1 || timeout > ROUNDS - 1) return { ok: false, error: 'tur' };
  if (dupAck > 0 && timeout > 0 && Math.abs(dupAck - timeout) < MIN_EVENT_GAP) return { ok: false, error: 'yakin' };
  return { ok: true, value: { threshold, dupAck, timeout } };
}

export type Phase = 'yavas' | 'kacinma';
export type EventKind = 'uc-ack' | 'zaman';

export interface Round {
  readonly round: number;
  readonly cwnd: number;
  readonly ssthresh: number;
  readonly phase: Phase;
  // Bu turun sonunda fark edilen kayıp.
  readonly event: EventKind | null;
}

export function trace(i: CongestionInput): Round[] {
  const out: Round[] = [];
  let cwnd = 1;
  let ssthresh = i.threshold;
  for (let r = 1; r <= ROUNDS; r++) {
    const event = r === i.dupAck ? 'uc-ack' : r === i.timeout ? 'zaman' : null;
    out.push({ round: r, cwnd, ssthresh, phase: cwnd < ssthresh ? 'yavas' : 'kacinma', event });
    if (event) {
      ssthresh = Math.max(Math.floor(cwnd / 2), 2);
      cwnd = event === 'uc-ack' ? ssthresh + 3 : 1;
    } else {
      cwnd = cwnd < ssthresh ? Math.min(cwnd * 2, ssthresh) : cwnd + 1;
    }
  }
  return out;
}

// Adımlar: başlangıç, aynı evredeki turlar birer adım, her kayıp kendi adımı ve sonda özet.
export const CONGESTION_STEP_IDS = ['baslangic', 'yavas', 'kacinma', 'uc-ack', 'zaman', 'ozet'] as const;

interface Segment {
  readonly kind: Phase | EventKind;
  // Grafikte bu adımın sonunda görünen son tur.
  readonly from: number;
  readonly to: number;
}

export function segments(rounds: readonly Round[]): Segment[] {
  const out: Segment[] = [];
  for (const r of rounds.slice(0, -1)) {
    const kind = r.event ?? r.phase;
    const last = out[out.length - 1];
    if (last && last.kind === kind && !r.event) out[out.length - 1] = { ...last, to: r.round + 1 };
    else out.push({ kind, from: r.round, to: r.round + 1 });
  }
  return out;
}

export interface ChartView {
  readonly rounds: readonly Round[];
  // Görünen son tur; kesirliyse çizgi iki tur arasında kalır, geçiş boyunca ilerler.
  readonly shown: number;
}

export function chartOf(frame: SceneState): ChartView | null {
  const e = Object.values(frame).find((x) => x.kind === 'chart');
  if (!e || typeof e.json !== 'string') return null;
  return { rounds: JSON.parse(e.json) as Round[], shown: Number(e.shown ?? 1) };
}

const SS = '$ ss -ti dst 203.0.113.80';
const SYSCTL = ['$ sudo sysctl -w net.ipv4.tcp_congestion_control=reno', 'net.ipv4.tcp_congestion_control = reno'];
const ssLines = (r: Round) => [SS, 'ESTAB 0 0 192.168.1.10:51514 203.0.113.80:80', `\t reno rto:204 rtt:21.3/0.5 mss:1448 cwnd:${r.cwnd} ssthresh:${r.ssthresh}`];

export function congestionTimeline(i: CongestionInput): Timeline {
  const rounds = trace(i);
  const at = (n: number) => rounds[n - 1] as Round;
  const rows: string[][] = [];
  const terminal = (r: Round) => ({ text: [...SYSCTL, ...ssLines(r)].join('\n'), highlight: 4 });
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [];
  steps.push({
    id: 'baslangic',
    patch: {
      grafik: { kind: 'chart', json: JSON.stringify(rounds), shown: 1 },
      degerler: { kind: 'vars', esik: i.threshold, tur: ROUNDS },
      'terminal-ss': { kind: 'terminal', title: 'ss', ...terminal(at(1)) },
    },
  });
  const count: Record<string, number> = {};
  for (const s of segments(rounds)) {
    count[s.kind] = (count[s.kind] ?? 0) + 1;
    const first = at(s.from);
    const last = at(s.to);
    // Olay tek bir turun sonunda olur; evreler tur aralığıdır.
    const isEvent = s.kind === 'uc-ack' || s.kind === 'zaman';
    rows.push([isEvent ? String(s.from) : `${s.from}-${s.to}`, s.kind, `${first.cwnd} → ${last.cwnd}`, String(last.ssthresh)]);
    steps.push({
      id: `${s.kind}-${count[s.kind]}`,
      duration: Math.min(2400, 500 + 260 * (s.to - s.from)),
      patch: {
        grafik: { shown: s.to },
        tablo: { kind: 'table', json: JSON.stringify({ header: ['tur', 'durum', 'cwnd', 'ssthresh'], rows }) },
        'terminal-ss': terminal(last),
        degerler: {
          bas: s.from,
          son: s.to,
          cwndBas: first.cwnd,
          cwndSon: last.cwnd,
          esikSon: last.ssthresh,
          eskiEsik: first.ssthresh,
          yari: Math.floor(first.cwnd / 2),
        },
      },
    });
  }
  const peak = Math.max(...rounds.map((r) => r.cwnd));
  steps.push({ id: 'ozet', patch: { degerler: { tepe: peak, sonCwnd: at(ROUNDS).cwnd, sonEsik: at(ROUNDS).ssthresh } } });
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Grafikteki bir tur noktasına tıklanınca o turda üç yinelenen ACK ya da zaman aşımı olur; o turda zaten bir kayıp
// varsa kaldırılır. Her olaydan bir tane olduğu için olay eski turundan bu tura taşınır. İki kaybı birbirine çok
// yaklaştıran seçenek önerilmez. Oynatıcı, değişikliğin ilk göründüğü turu içeren adımdan başlar. Parça nokta-5 gibidir.
export function congestionEdits(input: string, part: string): InputEdit[] {
  const parsed = parseCongestionInput(input);
  const m = /^nokta-(\d{1,2})$/.exec(part);
  if (!parsed.ok || !m) return [];
  const round = Number(m[1]);
  if (round < 1 || round > ROUNDS - 1) return [];
  const i = parsed.value;
  const edit = (next: CongestionInput, key: string, changed: number): InputEdit | null => {
    const text = formatCongestionInput(next);
    if (!parseCongestionInput(text).ok) return null;
    const segs = segments(trace(next));
    const k = segs.findIndex((s) => s.to >= changed);
    const ids = congestionTimeline(next).steps.map((s) => s.id);
    return { label: { key, vars: { n: round } }, input: text, focus: ids[k < 0 ? 0 : k + 1] ?? 'baslangic' };
  };
  // Değişikliğin ilk göründüğü tur: olayın eski ve yeni turundan önce geleni.
  const from = (old: number) => (old > 0 ? Math.min(old, round) : round);
  const edits =
    round === i.dupAck
      ? [edit({ ...i, dupAck: 0 }, 'kayipYok', round)]
      : round === i.timeout
        ? [edit({ ...i, timeout: 0 }, 'kayipYok', round)]
        : [edit({ ...i, dupAck: round }, 'ucAck', from(i.dupAck)), edit({ ...i, timeout: round }, 'zamanAsimi', from(i.timeout))];
  return edits.filter((e): e is InputEdit => e !== null);
}
