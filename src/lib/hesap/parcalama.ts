import type { SceneState, StatePatch, Timeline } from '@root101/cekirdek';
import { headerCells } from '../baslik.ts';
import { DATA, type FrameSpec } from '../cerceve.ts';
import type { InputEdit } from './duzenleme.ts';

// IPv4 parçalama: datagram, çıkış hattının MTU'sundan büyükse veri 8 baytın katı olan parçalara bölünür.
// Her parça kendi IP başlığını taşır; alıcı parçaları kimlik numarasıyla toplar, Fragment Offset ile sıraya koyar.

export interface FragInput {
  // IP başlığı dahil datagram boyu ve çıkış hattının MTU'su, bayt.
  readonly size: number;
  readonly mtu: number;
}

export const HEADER = 20;
export const MAX_FRAGMENTS = 8;
// IPv4'te her hattın taşıması gereken en küçük MTU 68 bayttır.
export const MIN_MTU = 68;
// Ping'in ICMP başlığı 8 bayt; daha küçük datagram bu örnekte anlamsız.
export const MIN_SIZE = HEADER + 8;
const ID = 777;
const SRC = '192.168.1.10';
const DST = '203.0.113.80';

export type FragError = 'format' | 'boy' | 'mtu' | 'cok';
export type Parsed = { readonly ok: true; readonly value: FragInput } | { readonly ok: false; readonly error: FragError };

export const formatFragInput = (i: FragInput): string => `boy=${i.size};mtu=${i.mtu}`;

export function parseFragInput(text: string): Parsed {
  const m = /^\s*boy=(\d{1,6});mtu=(\d{1,6})\s*$/.exec(text);
  if (!m) return { ok: false, error: 'format' };
  const size = Number(m[1]);
  const mtu = Number(m[2]);
  if (size < MIN_SIZE || size > 65535) return { ok: false, error: 'boy' };
  if (mtu < MIN_MTU || mtu > 65535) return { ok: false, error: 'mtu' };
  if (fragment({ size, mtu }).parts.length > MAX_FRAGMENTS) return { ok: false, error: 'cok' };
  return { ok: true, value: { size, mtu } };
}

export interface Fragment {
  readonly index: number;
  // Parçanın taşıdığı veri, asıl datagramın verisi içinde bayt olarak.
  readonly start: number;
  readonly length: number;
  readonly more: boolean;
  // Fragment Offset alanı: başlangıç baytının 8'e bölümü.
  readonly offset: number;
  readonly totalLength: number;
}

// Parça başına veri, MTU'dan başlık çıkınca kalanın 8'in katına yuvarlanmış halidir.
export function fragment(i: FragInput): { readonly perFragment: number; readonly parts: readonly Fragment[] } {
  const data = i.size - HEADER;
  if (i.size <= i.mtu) {
    return { perFragment: data, parts: [{ index: 1, start: 0, length: data, more: false, offset: 0, totalLength: i.size }] };
  }
  const per = Math.floor((i.mtu - HEADER) / 8) * 8;
  const parts: Fragment[] = [];
  for (let start = 0; start < data; start += per) {
    const length = Math.min(per, data - start);
    parts.push({ index: parts.length + 1, start, length, more: start + length < data, offset: start / 8, totalLength: HEADER + length });
  }
  return { perFragment: per, parts };
}

export const FRAG_STEP_IDS = ['datagram', 'mtu', 'sigar', 'parca', 'son', 'birlestirme'] as const;

export function datagramFrame(f: Pick<Fragment, 'more' | 'offset' | 'length'>): FrameSpec {
  return [
    {
      layer: 'ipv4',
      values: { verihl: 0x45, tos: 0, id: ID, flagsfrag: (f.more ? 0x2000 : 0) | f.offset, ttl: 64, proto: 1, src: SRC, dst: DST },
    },
    { layer: DATA, values: { length: f.length } },
  ];
}

type BarState = 'whole' | 'planned' | 'current' | 'done' | 'joined';
export interface BarView {
  readonly total: number;
  // Çubuğun açıklaması dil dosyasının satirlar bölümünden gelir; verilmezse taşınan veri yazılır.
  readonly caption?: string;
  // id, parçanın sahnede tıklanınca kullanılan kimliğidir: cubuk-veri, cubuk-parca-2 gibi yazılır.
  readonly parts: readonly { readonly id?: string; readonly from: number; readonly to: number; readonly state: BarState; readonly label: string }[];
}

export function barOf(frame: SceneState): BarView | null {
  const e = Object.values(frame).find((x) => x.kind === 'bar');
  return e && typeof e.json === 'string' ? (JSON.parse(e.json) as BarView) : null;
}

export interface HeaderView {
  readonly frame: FrameSpec;
  // Bu adımda değeri değişen kutular.
  readonly changed: readonly string[];
}

export function headerOf(frame: SceneState): HeaderView | null {
  const e = Object.values(frame).find((x) => x.kind === 'header');
  if (!e || typeof e.json !== 'string') return null;
  const changed = typeof e.changed === 'string' && e.changed ? e.changed.split(',') : [];
  return { frame: JSON.parse(e.json) as FrameSpec, changed };
}

// icmp süzgeci yalnızca Protocol alanına bakar, bu yüzden ICMP başlığı taşımayan parçaları da yakalar.
const DUMP = '$ sudo tcpdump -v -n icmp';
const PING = (i: FragInput) => `$ ping -c 1 -M dont -s ${i.size - MIN_SIZE} ${DST}`;

// tcpdump -v her paketi iki satırda yazar; Fragment Offset'i bayt olarak, yani 8 ile çarpılmış gösterir.
function dumpLines(f: Fragment): string[] {
  const flags = f.more ? '+' : 'none';
  const head = `IP (tos 0x0, ttl 64, id ${ID}, offset ${f.start}, flags [${flags}], proto ICMP (1), length ${f.totalLength})`;
  const body = f.start === 0 ? `ICMP echo request, id 4242, seq 1, length ${f.length}` : 'ip-proto-1';
  return [head, `    ${SRC} > ${DST}: ${body}`];
}

export function fragTimeline(i: FragInput): Timeline {
  const { perFragment, parts } = fragment(i);
  const data = i.size - HEADER;
  const fits = parts.length === 1;
  const original = datagramFrame({ more: false, offset: 0, length: data });

  let last = original;
  const header = (frame: FrameSpec) => {
    const before = headerCells(last, 0);
    const after = headerCells(frame, 0);
    const changed = after.filter((c, k) => c.value !== before[k]?.value).map((c) => c.id);
    last = frame;
    return { kind: 'header', json: JSON.stringify(frame), changed: changed.join(',') };
  };
  const bar = (state: (p: Fragment) => BarState) => ({
    kind: 'bar',
    json: JSON.stringify({ total: data, parts: parts.map((p) => ({ id: `parca-${p.index}`, from: p.start, to: p.start + p.length, state: state(p), label: String(p.index) })) }),
  });
  const rows: string[][] = [];
  const table = () => ({ kind: 'table', json: JSON.stringify({ header: ['#', 'Total Length', 'MF', 'Offset', 'Data'], rows }) });
  const dump: string[] = [PING(i), DUMP];
  const terminal = () => ({ kind: 'terminal', title: 'tcpdump', text: dump.join('\n'), highlight: dump.length - 2 });

  const base = { boy: i.size, mtu: i.mtu, veri: data, parcaVeri: perFragment, n: parts.length, baslik: HEADER };
  const steps: { id: string; patch: StatePatch; duration?: number }[] = [];
  steps.push({
    id: 'datagram',
    patch: {
      baslik: header(original),
      veri: { kind: 'bar', json: JSON.stringify({ total: data, parts: [{ id: 'butun', from: 0, to: data, state: 'whole', label: '' }] }) },
      degerler: { kind: 'vars', ...base },
      'terminal-dump': { kind: 'terminal', title: 'tcpdump', text: dump.join('\n'), highlight: -1 },
    },
  });
  // Datagram hatta sığıyorsa MTU adımı yoktur: doğrudan olduğu gibi gönderilir.
  if (!fits) steps.push({ id: 'mtu', patch: { veri: bar(() => 'planned'), baslik: { changed: '' } } });

  for (const p of parts) {
    rows.push([String(p.index), String(p.totalLength), p.more ? '1' : '0', String(p.offset), `${p.start}-${p.start + p.length - 1}`]);
    dump.push(...dumpLines(p));
    const id = fits ? 'sigar' : p.more ? `parca-${p.index}` : 'son';
    steps.push({
      id,
      duration: 1100,
      patch: {
        baslik: header(datagramFrame(p)),
        veri: bar((q) => (q.index < p.index ? 'done' : q.index === p.index ? 'current' : 'planned')),
        tablo: table(),
        'terminal-dump': terminal(),
        degerler: { ...base, sira: p.index, bas: p.start, bit: p.start + p.length - 1, uzunluk: p.length, ofset: p.offset, toplam: p.totalLength, mf: p.more ? 1 : 0 },
      },
    });
  }
  if (!fits) {
    const lastPart = parts[parts.length - 1] as Fragment;
    steps.push({
      id: 'birlestirme',
      duration: 1100,
      patch: {
        baslik: header(original),
        veri: bar(() => 'joined'),
        degerler: { ...base, sonOfset: lastPart.offset, sonUzunluk: lastPart.length },
      },
    });
  }
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Çubukta verinin ya da bir parçanın üstüne tıklanınca MTU, parça sayısı bir azalacak ya da bir artacak şekilde değişir.
// Her iki yönde de şu anki MTU'ya en yakın değer seçilir. Parça başına veri 8'in katı olduğu için:
//   bir az: t = n - 1 parça için parça başına veri, veri / t'den büyük ya da ona eşit en küçük 8'in katıdır;
//   bir fazla: t = n + 1 parça için veri / n'den küçük en büyük 8'in katıdır.
// Sonuç yine de parça sayısıyla doğrulanır; tutmayan ya da sınırların dışına çıkan seçenek önerilmez.
export function fragEdits(input: string, part: string): InputEdit[] {
  const parsed = parseFragInput(input);
  const m = /^cubuk-(?:butun|parca-(\d))$/.exec(part);
  if (!parsed.ok || !m) return [];
  const i = parsed.value;
  const n = fragment(i).parts.length;
  if (m[1] && Number(m[1]) > n) return [];
  const data = i.size - HEADER;
  const option = (mtu: number, t: number): InputEdit | null => {
    const text = formatFragInput({ ...i, mtu });
    const next = parseFragInput(text);
    if (t < 1 || !next.ok || fragment(next.value).parts.length !== t) return null;
    return t === 1
      ? { label: { key: 'mtuTek', vars: { yeni: mtu } }, input: text, focus: 'sigar' }
      : { label: { key: 'mtuParca', vars: { yeni: mtu, t } }, input: text, focus: 'mtu' };
  };
  const fewer = n - 1 === 1 ? i.size : Math.ceil(data / ((n - 1) * 8)) * 8 + HEADER;
  const more = Math.floor((Math.ceil(data / n) - 1) / 8) * 8 + HEADER;
  return [n > 1 ? option(fewer, n - 1) : null, option(more, n + 1)].filter((e): e is InputEdit => e !== null);
}
