import type { StatePatch, Timeline } from '@root101/cekirdek';
import { DATA, encodeFrame, type FrameSpec } from '../cerceve.ts';
import { lengthEdits, type InputEdit } from './duzenleme.ts';

// IPv6 başlığı: kullanıcının yazdığı metin bir UDP datagramına, o da IPv6 paketine konur.
// Adımlar başlığın sekiz alanını sırayla gezer; son adım IPv4 başlığından çıkarılan alanları sayar.
// Adresler belgeleme bloğundandır, RFC 3849.
export const SRC6 = '2001:db8:aaaa:1::10';
export const DST6 = '2001:db8:bbbb::7';
export const FLOW = 0x3a5f1;
export const HOP_LIMIT = 64;
export const MAX_BYTES = 200;

export type Ipv6HeaderError = 'bos' | 'uzun';
export type Parsed = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: Ipv6HeaderError };

const utf8 = (text: string): number[] => [...new TextEncoder().encode(text)];

export function parseIpv6HeaderInput(text: string): Parsed {
  if (text.length === 0) return { ok: false, error: 'bos' };
  if (utf8(text).length > MAX_BYTES) return { ok: false, error: 'uzun' };
  return { ok: true, value: text };
}

export function ipv6Packet(payload: string): FrameSpec {
  return [
    { layer: 'ipv6', values: { vtcfl: (6 * 2 ** 28 + FLOW) >>> 0, nh: 17, hlim: HOP_LIMIT, src: SRC6, dst: DST6 } },
    { layer: 'udp', values: { sport: 53211, dport: 7 } },
    { layer: DATA, values: { bytes: utf8(payload).join(','), title: 'Data' } },
  ];
}

export const IPV6_HEADER_STEP_IDS = ['paket', 'surum', 'trafik', 'akis', 'uzunluk', 'sonraki', 'atlama', 'adresler', 'karsilastirma'] as const;

export function ipv6HeaderTimeline(payload: string): Timeline {
  const frame = ipv6Packet(payload);
  const { bytes, computed } = encodeFrame(frame);
  const data = utf8(payload).length;
  const plen = computed['0.plen'] ?? 0;
  const rows: string[][] = [];
  const table = (...add: string[][]) => {
    rows.push(...add);
    return { kind: 'table', json: JSON.stringify({ header: ['alan', 'bit'], rows: rows.map((r) => [...r]) }) };
  };
  const header = (changed: string) => ({ kind: 'header', json: JSON.stringify(frame), changed });
  const bar = (headerState: string, payloadState: string) => ({
    kind: 'bar',
    json: JSON.stringify({
      total: bytes.length,
      caption: 'paket',
      parts: [
        { id: 'baslik', from: 0, to: 40, state: headerState, label: '40 B' },
        { id: 'yuk', from: 40, to: bytes.length, state: payloadState, label: `${plen} B` },
      ],
    }),
  });
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'paket',
      patch: {
        baslik: header(''),
        veri: bar('current', 'whole'),
        degerler: {
          kind: 'vars',
          veri: data,
          udp: plen,
          toplam: bytes.length,
          akis: `0x${FLOW.toString(16)}`,
          atlama: HOP_LIMIT,
          kaynak: SRC6,
          hedef: DST6,
        },
      },
    },
    { id: 'surum', patch: { baslik: { changed: 'version' }, tablo: table(['Version', '4']) } },
    { id: 'trafik', patch: { baslik: { changed: 'tc' }, tablo: table(['Traffic Class', '8']) } },
    { id: 'akis', patch: { baslik: { changed: 'fl' }, tablo: table(['Flow Label', '20']) } },
    { id: 'uzunluk', duration: 900, patch: { baslik: { changed: 'plen' }, veri: bar('done', 'current'), tablo: table(['Payload Length', '16']) } },
    { id: 'sonraki', patch: { baslik: { changed: 'nh' }, veri: bar('current', 'whole'), tablo: table(['Next Header', '8']) } },
    { id: 'atlama', patch: { baslik: { changed: 'hlim' }, tablo: table(['Hop Limit', '8']) } },
    { id: 'adresler', duration: 900, patch: { baslik: { changed: 'src,dst' }, tablo: table(['Source Address', '128'], ['Destination Address', '128']) } },
    {
      id: 'karsilastirma',
      patch: {
        baslik: { changed: '' },
        tablo: table(['toplam', '320']),
        formul: { kind: 'formula', text: `4 + 8 + 20 + 16 + 8 + 8 + 128 + 128 = 320 bit = 40 B` },
      },
    },
  ];
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Başlıkta girdiye bağlı tek alan Payload Length'tir. Ona ya da çubuktaki yüke tıklayınca veri bir karakter uzar ya da
// kısalır ve oynatıcı Payload Length adımından başlar. Diğer alanlar bu örnekte sabittir.
export function ipv6HeaderEdits(input: string, part: string): InputEdit[] {
  const parsed = parseIpv6HeaderInput(input);
  if (!parsed.ok || (part !== 'plen' && part !== 'cubuk-yuk')) return [];
  return lengthEdits(parsed.value, (next) => parseIpv6HeaderInput(next).ok, 'uzunluk');
}
