import type { StatePatch, Timeline } from '@root101/cekirdek';
import { flipAddressBit, maskOf, prefixFromMaskClick, toBits, toDotted } from './cidr.ts';
import { parseBitPart, type InputEdit } from './duzenleme.ts';

// IPv4 adresi ve alt ağ maskesi: noktalı yazılan dört sayı, her biri 8 bitlik bir sekizlidir.
// Maske, baştan art arda 1'lerden ve sonra 0'lardan oluşur; 1'lerin sayısı önektir.
// Adresin türü, RFC 6890'daki özel amaçlı bloklara bakılarak bulunur.

export interface Ipv4Input {
  readonly ip: number;
  readonly mask: number;
}

export type Ipv4Error = 'format' | 'ip' | 'maske';
export type Parsed = { readonly ok: true; readonly value: Ipv4Input } | { readonly ok: false; readonly error: Ipv4Error };

const dotted = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const toNumber = (parts: readonly number[]) => parts.reduce((acc, n) => acc * 256 + n, 0);

// Maske, 1'ler bitmeden araya 0 girmemişse geçerlidir: tersine 1 eklenince 2'nin kuvveti çıkar.
export const isContiguous = (mask: number): boolean => {
  const inv = ~mask >>> 0;
  return ((inv + 1) & inv) >>> 0 === 0;
};

export const prefixOfMask = (mask: number): number => toBits(mask).indexOf('0') === -1 ? 32 : toBits(mask).indexOf('0');

export function parseIpv4Input(text: string): Parsed {
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 2) return { ok: false, error: 'format' };
  const [ipText, maskText] = parts as [string, string];
  const ipMatch = dotted.exec(ipText);
  const maskMatch = dotted.exec(maskText);
  if (!ipMatch || !maskMatch) return { ok: false, error: 'format' };
  const ipParts = ipMatch.slice(1).map(Number);
  const maskParts = maskMatch.slice(1).map(Number);
  if (ipParts.some((n) => n > 255)) return { ok: false, error: 'ip' };
  if (maskParts.some((n) => n > 255)) return { ok: false, error: 'maske' };
  const mask = toNumber(maskParts);
  if (!isContiguous(mask)) return { ok: false, error: 'maske' };
  return { ok: true, value: { ip: toNumber(ipParts), mask } };
}

// Özel amaçlı bloklar, daha belirli olanlar önce. Anahtar adım metinlerinde tür adı olarak kullanılır.
export const SPECIAL = [
  { net: '255.255.255.255', prefix: 32, kind: 'yayin', rfc: 'RFC 919' },
  { net: '0.0.0.0', prefix: 8, kind: 'bu-ag', rfc: 'RFC 1122' },
  { net: '10.0.0.0', prefix: 8, kind: 'ozel', rfc: 'RFC 1918' },
  { net: '100.64.0.0', prefix: 10, kind: 'paylasimli', rfc: 'RFC 6598' },
  { net: '127.0.0.0', prefix: 8, kind: 'geri-donus', rfc: 'RFC 1122' },
  { net: '169.254.0.0', prefix: 16, kind: 'yerel-baglanti', rfc: 'RFC 3927' },
  { net: '172.16.0.0', prefix: 12, kind: 'ozel', rfc: 'RFC 1918' },
  { net: '192.0.2.0', prefix: 24, kind: 'belge', rfc: 'RFC 5737' },
  { net: '192.168.0.0', prefix: 16, kind: 'ozel', rfc: 'RFC 1918' },
  { net: '198.51.100.0', prefix: 24, kind: 'belge', rfc: 'RFC 5737' },
  { net: '203.0.113.0', prefix: 24, kind: 'belge', rfc: 'RFC 5737' },
  { net: '224.0.0.0', prefix: 4, kind: 'cok-noktaya', rfc: 'RFC 5771' },
  { net: '240.0.0.0', prefix: 4, kind: 'ayrilmis', rfc: 'RFC 1112' },
] as const;

export type AddressKind = (typeof SPECIAL)[number]['kind'] | 'genel';

export function addressKind(ip: number): { readonly kind: AddressKind; readonly block: string; readonly rfc: string } {
  for (const s of SPECIAL) {
    const net = toNumber(s.net.split('.').map(Number));
    if (((ip & maskOf(s.prefix)) >>> 0) === net) return { kind: s.kind, block: `${s.net}/${s.prefix}`, rfc: s.rfc };
  }
  return { kind: 'genel', block: '', rfc: '' };
}

// Sekizlinin basamak değerleri toplamı: 172 = 128 + 32 + 8 + 4.
export function octetSum(n: number): string {
  const parts = [128, 64, 32, 16, 8, 4, 2, 1].filter((w) => n & w);
  return parts.length === 0 ? '0' : parts.join(' + ');
}

// Tür adımının kimliği türün adıdır; her türün kendi metni vardır.
export const IPV4_STEP_IDS = [
  'adres',
  'oktet',
  'maske',
  'onek',
  ...(['genel', ...new Set(SPECIAL.map((s) => s.kind))] as const).map((k) => `tur-${k}`),
] as const;

const marksFor = (from: number, to: number) => Array.from({ length: 32 }, (_, i) => (i >= from && i < to ? 'h' : '.')).join('');

export function ipv4Timeline(i: Ipv4Input): Timeline {
  const octets = [24, 16, 8, 0].map((s) => (i.ip >>> s) & 255);
  const prefix = prefixOfMask(i.mask);
  const kind = addressKind(i.ip);
  const rows: string[][] = [];
  const table = () => ({ kind: 'table', json: JSON.stringify({ header: ['#', 'onluk', 'ikilik'], rows: rows.map((r) => [...r]) }) });
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'adres',
      patch: {
        'satir-ip': { kind: 'bits', key: 'ip', bits: toBits(i.ip), value: toDotted(i.ip), marks: '', order: 1 },
        degerler: {
          kind: 'vars',
          ip: toDotted(i.ip),
          sira: 1,
          onluk: octets[0] ?? 0,
          ikilik: '',
          toplam: '',
          maske: toDotted(i.mask),
          onek: prefix,
          cihaz: 32 - prefix,
          adet: prefix >= 31 ? 2 ** (32 - prefix) : 2 ** (32 - prefix) - 2,
          blok: kind.block,
          rfc: kind.rfc,
          tur: kind.kind,
        },
      },
    },
  ];
  octets.forEach((o, k) => {
    rows.push([String(k + 1), String(o), o.toString(2).padStart(8, '0')]);
    steps.push({
      id: `oktet-${k + 1}`,
      duration: 900,
      patch: {
        'satir-ip': { marks: marksFor(k * 8, k * 8 + 8) },
        tablo: table(),
        formul: { kind: 'formula', text: `${o} = ${octetSum(o)} = ${o.toString(2).padStart(8, '0')}` },
        degerler: { sira: k + 1, onluk: o, ikilik: o.toString(2).padStart(8, '0'), toplam: octetSum(o) },
      },
    });
  });
  steps.push(
    {
      id: 'maske',
      duration: 900,
      patch: {
        'satir-ip': { marks: '' },
        'satir-maske': { kind: 'bits', key: 'maske', bits: toBits(i.mask), value: toDotted(i.mask), order: 2 },
      },
    },
    {
      id: 'onek',
      duration: 900,
      patch: {
        onek: { kind: 'prefix', n: prefix },
        formul: { text: `${toDotted(i.mask)} = /${prefix}` },
      },
    },
    {
      id: `tur-${kind.kind}`,
      patch: { formul: { text: kind.block ? `${toDotted(i.ip)} ∈ ${kind.block}` : toDotted(i.ip) } },
    },
  );
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

export const formatIpv4Input = (i: Ipv4Input): string => `${toDotted(i.ip)} ${toDotted(i.mask)}`;

// Adres satırında bit çevrilir ve oynatıcı o bitin sekizlisinden başlar. Maske satırında önek değişir, maske hep geçerli kalır.
export function ipv4Edits(input: string, part: string): InputEdit[] {
  const parsed = parseIpv4Input(input);
  const bit = parseBitPart(part);
  if (!parsed.ok || !bit || bit.index > 31) return [];
  const { ip, mask } = parsed.value;
  const i = bit.index;
  if (bit.row === 'ip') {
    const next = flipAddressBit(ip, i);
    return [{ label: { key: 'cevir', vars: { yeni: (next >>> (31 - i)) & 1 } }, input: formatIpv4Input({ ip: next, mask }), focus: `oktet-${Math.floor(i / 8) + 1}` }];
  }
  if (bit.row === 'maske') {
    const prefix = prefixFromMaskClick(prefixOfMask(mask), i);
    return [{ label: { key: 'onek', vars: { yeni: prefix } }, input: formatIpv4Input({ ip, mask: maskOf(prefix) }), focus: 'maske' }];
  }
  return [];
}
