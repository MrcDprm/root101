import type { StatePatch, Timeline } from '@root101/cekirdek';
import { DATA, encodeFrame, type FrameSpec } from '../cerceve.ts';
import { lengthEdits, type InputEdit } from './duzenleme.ts';

// Ethernet çerçevesi: kullanıcının yazdığı metin, ARP konusundaki A'dan B'ye giden bir çerçeveye konur.
// Veri 46 bayttan kısaysa sıfırla doldurulur; sona bütün çerçeveden hesaplanan 4 baytlık FCS eklenir.
export const MAC_DST = '3c:52:82:1a:9e:07';
export const MAC_SRC = 'a4:83:e7:2c:10:5b';
// IEEE'nin yerel denemeler için ayırdığı tür. Gerçek ağda IPv4 için burada 0x0800 yazar.
export const ETHERTYPE = 0x88b5;
export const MIN_DATA = 46;
export const MAX_BYTES = 200;

// IEEE 802.3 CRC-32: yansıtılmış 0xedb88320 polinomu, başlangıç ve son değer 0xffffffff.
export function crc32(bytes: readonly number[]): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

export const utf8 = (text: string): number[] => [...new TextEncoder().encode(text)];

export type EthError = 'bos' | 'uzun';
export type Parsed = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: EthError };

export function parseEthInput(text: string): Parsed {
  if (text.length === 0) return { ok: false, error: 'bos' };
  if (utf8(text).length > MAX_BYTES) return { ok: false, error: 'uzun' };
  return { ok: true, value: text };
}

export function ethFrame(payload: string): FrameSpec {
  return [
    { layer: 'eth', values: { dst: MAC_DST, src: MAC_SRC, type: ETHERTYPE } },
    { layer: DATA, values: { bytes: utf8(payload).join(','), title: 'Data' } },
  ];
}

export interface EthResult {
  readonly data: number;
  readonly padding: number;
  readonly fcs: number;
  // Wireshark'ın gösterdiği boy ve FCS ile birlikte çerçeve boyu; kabloda bunlara 8 baytlık preamble ve SFD eklenir.
  readonly captured: number;
  readonly frame: number;
}

export function ethernet(payload: string): EthResult {
  const { bytes } = encodeFrame(ethFrame(payload));
  const data = bytes.length - 14;
  const padding = Math.max(0, MIN_DATA - data);
  const body = [...bytes, ...Array.from({ length: padding }, () => 0)];
  return { data, padding, fcs: crc32(body), captured: body.length, frame: body.length + 4 };
}

export const ETH_STEP_IDS = ['cerceve', 'hedef', 'kaynak', 'tur', 'veri', 'fcs', 'boyut'] as const;

const hex = (n: number, digits: number) => `0x${n.toString(16).padStart(digits, '0')}`;

export function ethTimeline(payload: string): Timeline {
  const r = ethernet(payload);
  const frame = ethFrame(payload);
  const first = Number.parseInt(MAC_DST.slice(0, 2), 16);
  const rows: string[][] = [];
  const table = (...add: string[][]) => {
    rows.push(...add);
    return { kind: 'table', json: JSON.stringify({ header: ['alan', 'bayt'], rows }) };
  };
  const bar = (dataState: string, fcsState: string) => ({
    kind: 'bar',
    json: JSON.stringify({
      total: r.data + r.padding + 4,
      caption: 'govde',
      parts: [
        { id: 'veri', from: 0, to: r.data, state: dataState, label: `${r.data} B` },
        ...(r.padding > 0 ? [{ id: 'dolgu', from: r.data, to: r.data + r.padding, state: 'planned', label: `${r.padding} B` }] : []),
        { id: 'fcs', from: r.data + r.padding, to: r.data + r.padding + 4, state: fcsState, label: '4 B' },
      ],
    }),
  });
  const header = (changed: string) => ({ kind: 'header', json: JSON.stringify(frame), changed });
  const vars = {
    kind: 'vars',
    hedef: MAC_DST,
    kaynak: MAC_SRC,
    oui: MAC_DST.slice(0, 8),
    ig: first & 1,
    ul: (first >> 1) & 1,
    tur: hex(ETHERTYPE, 4),
    veri: r.data,
    karakter: [...payload].length,
    dolgu: r.padding,
    fcs: hex(r.fcs, 8),
    yakalanan: r.captured,
    cerceve: r.frame,
    kablo: r.frame + 8,
  };
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    { id: 'cerceve', patch: { baslik: header(''), veri: bar('whole', 'done'), tablo: table(['Preamble', '7'], ['SFD', '1']), degerler: vars } },
    {
      id: 'hedef',
      patch: {
        baslik: { changed: 'dst' },
        tablo: table(['Destination', '6']),
        'terminal-ip': { kind: 'terminal', title: 'ip', text: '$ ip neigh show 192.168.1.20\n192.168.1.20 dev eth0 lladdr 3c:52:82:1a:9e:07 REACHABLE', highlight: 1 },
      },
    },
    {
      id: 'kaynak',
      patch: {
        baslik: { changed: 'src' },
        tablo: table(['Source', '6']),
        'terminal-ip': { text: `$ ip link show eth0\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500\n    link/ether ${MAC_SRC} brd ff:ff:ff:ff:ff:ff`, highlight: 2 },
      },
    },
    { id: 'tur', patch: { baslik: { changed: 'type' }, tablo: table(['Type', '2']), 'terminal-ip': { highlight: -1 } } },
    {
      id: 'veri',
      duration: 900,
      patch: { baslik: { changed: '' }, veri: bar('current', 'done'), tablo: table(['Data', String(r.data)], ['Padding', String(r.padding)]) },
    },
    { id: 'fcs', duration: 900, patch: { veri: bar('whole', 'current'), tablo: table(['FCS', '4']) } },
    { id: 'boyut', patch: { veri: bar('whole', 'done'), tablo: table(['toplam', String(r.frame + 8)]) } },
  ];
  return { initial: {}, steps };
}


// --- Sahneden değiştirme, karar kaydı 002 ---

// Başlıktaki adresler ve tür sabittir; değişen, alttaki çubuktur. Verinin parçasına tıklayınca veri bir karakter uzar
// ya da kısalır, dolguya tıklayınca veri noktayla 46 bayta tamamlanır ve dolgu kalkar. FCS'ye tıklayınca verinin bir
// karakterinin bir biti çevrilir; FCS'nin tamamen değiştiği görülür. Parça cubuk-veri, cubuk-dolgu ya da cubuk-fcs'dir.
export function ethEdits(input: string, part: string): InputEdit[] {
  const parsed = parseEthInput(input);
  if (!parsed.ok) return [];
  const text = parsed.value;
  const valid = (next: string) => parseEthInput(next).ok;
  if (part === 'cubuk-veri') return lengthEdits(text, valid, 'veri');
  if (part === 'cubuk-dolgu') {
    const { padding } = ethernet(text);
    return padding > 0 ? [{ label: { key: 'doldur', vars: { n: MIN_DATA } }, input: text + '.'.repeat(padding), focus: 'veri' }] : [];
  }
  if (part !== 'cubuk-fcs') return [];
  // Son biti çevrilince yine yazdırılabilir kalan ilk ASCII karakter, örneğin M yerine L.
  const chars = [...text];
  const printable = (c: number) => c >= 0x21 && c <= 0x7e;
  const k = chars.findIndex((ch) => ch.length === 1 && printable(ch.charCodeAt(0)) && printable(ch.charCodeAt(0) ^ 1));
  if (k < 0) return [];
  const next = String.fromCharCode((chars[k] ?? '').charCodeAt(0) ^ 1);
  return [{ label: { key: 'karakter', vars: { n: k + 1, yeni: next } }, input: chars.map((c, j) => (j === k ? next : c)).join(''), focus: 'fcs' }];
}
