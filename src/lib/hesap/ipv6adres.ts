import type { StatePatch, Timeline } from '@root101/cekirdek';
import { compressIpv6, expandIpv6, longestZeroRun, parseIpv6 } from '../ipv6.ts';
import { parseBitPart, type InputEdit } from './duzenleme.ts';

// IPv6 adresi: 32 onaltılık hane, dörderli sekiz grup. Izgarada her kutu bir hanedir, yani 4 bit.
// 32 hane tek satıra okunur boyda sığmaz; adres ilk 64 ve son 64 bit diye iki satırda gösterilir.
// Adımlar uzun yazımdan RFC 5952'deki kısa yazıma gider, sonra /64 öneki ve adresin türünü gösterir.
// Yerel ağlarda alt ağlar /64'tür: ilk 64 bit ağ öneki, son 64 bit arayüz kimliği.

export type Ipv6Error = 'format';
export type Parsed = { readonly ok: true; readonly value: readonly number[] } | { readonly ok: false; readonly error: Ipv6Error };

export function parseIpv6Input(text: string): Parsed {
  const groups = parseIpv6(text);
  return groups ? { ok: true, value: groups } : { ok: false, error: 'format' };
}

// Daha belirli bloklar önce; belgeleme bloğu genel adreslerin içindedir.
const KINDS = [
  { kind: 'belirsiz', match: (g: readonly number[]) => g.every((x) => x === 0), block: '::/128' },
  { kind: 'geri-donus', match: (g: readonly number[]) => g.slice(0, 7).every((x) => x === 0) && g[7] === 1, block: '::1/128' },
  { kind: 'belge', match: (g: readonly number[]) => g[0] === 0x2001 && g[1] === 0x0db8, block: '2001:db8::/32' },
  { kind: 'cok-noktaya', match: (g: readonly number[]) => (g[0] ?? 0) >> 8 === 0xff, block: 'ff00::/8' },
  { kind: 'yerel-baglanti', match: (g: readonly number[]) => ((g[0] ?? 0) & 0xffc0) === 0xfe80, block: 'fe80::/10' },
  { kind: 'yerel-tekil', match: (g: readonly number[]) => ((g[0] ?? 0) & 0xfe00) === 0xfc00, block: 'fc00::/7' },
  { kind: 'genel', match: (g: readonly number[]) => ((g[0] ?? 0) & 0xe000) === 0x2000, block: '2000::/3' },
] as const;

export type Ipv6Kind = (typeof KINDS)[number]['kind'] | 'diger';

export function ipv6Kind(groups: readonly number[]): { readonly kind: Ipv6Kind; readonly block: string } {
  const k = KINDS.find((x) => x.match(groups));
  return k ? { kind: k.kind, block: k.block } : { kind: 'diger', block: '' };
}

export const IPV6_STEP_IDS = ['adres', 'sifirlar', 'kisaltma', 'kisaltma-yok', 'onek', ...[...KINDS.map((k) => k.kind), 'diger'].map((k) => `tur-${k}`)] as const;

const hexDigits = (groups: readonly number[]) => expandIpv6(groups).replaceAll(':', '');
// Her grubun baştaki sıfırları; atılırlar ama grup tamamen sıfırsa bir 0 kalır.
const leadingZeroMarks = (groups: readonly number[]) =>
  groups
    .map((g) => {
      const kept = g.toString(16).length;
      return 'd'.repeat(4 - kept) + '.'.repeat(kept);
    })
    .join('');

export function ipv6Timeline(groups: readonly number[]): Timeline {
  const digits = hexDigits(groups);
  const run = longestZeroRun(groups);
  const short = compressIpv6(groups);
  const kind = ipv6Kind(groups);
  const runMarks = digits
    .split('')
    .map((_, i) => (run && Math.floor(i / 4) >= run.start && Math.floor(i / 4) < run.start + run.length ? 'c' : '.'))
    .join('');
  const prefixMarks = 'h'.repeat(16) + 'k'.repeat(16);
  // İşaretler iki satıra bölünür: ilk 16 hane üst satırda, son 16 hane alt satırda.
  const halves = (marks: string) => ({ 'satir-ilk': { marks: marks.slice(0, 16) }, 'satir-son': { marks: marks.slice(16) } });
  const rows = groups.map((g, i) => [String(i + 1), g.toString(16).padStart(4, '0'), g.toString(16)]);
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'adres',
      patch: {
        duzen: { kind: 'bitlayout', group: 4 },
        'satir-ilk': { kind: 'bits', key: 'ilk', bits: digits.slice(0, 16), value: expandIpv6(groups).slice(0, 19), marks: '', order: 1 },
        'satir-son': { kind: 'bits', key: 'son', bits: digits.slice(16), value: expandIpv6(groups).slice(20), marks: '', order: 2 },
        formul: { kind: 'formula', text: '8 × 16 bit = 32 × 4 bit = 128 bit' },
        degerler: {
          kind: 'vars',
          uzun: expandIpv6(groups),
          kisa: short,
          sifirsiz: groups.map((g) => g.toString(16)).join(':'),
          grup: run?.length ?? 0,
          ag: expandIpv6(groups).slice(0, 19),
          arayuz: expandIpv6(groups).slice(20),
          blok: kind.block,
        },
      },
    },
    {
      id: 'sifirlar',
      duration: 900,
      patch: {
        ...halves(leadingZeroMarks(groups)),
        tablo: { kind: 'table', json: JSON.stringify({ header: ['#', 'uzun', 'kisa'], rows }) },
      },
    },
    {
      // Kısaltılacak en az iki sıfır grubu yoksa :: kullanılmaz.
      id: run ? 'kisaltma' : 'kisaltma-yok',
      duration: 900,
      patch: {
        ...halves(runMarks),
        // Kısa yazım kutulara bölünmez, satırda yalnızca değeri yazar.
        'satir-kisa': { kind: 'bits', key: 'kisa', bits: '', value: short, order: 3 },
      },
    },
    {
      id: 'onek',
      duration: 900,
      patch: { ...halves(prefixMarks), formul: { text: '64 bit + 64 bit = /64' } },
    },
    { id: `tur-${kind.kind}`, patch: { ...halves('.'.repeat(32)), formul: { text: kind.block ? `${short} ∈ ${kind.block}` : short } } },
  ];
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Izgaradaki her kutu bir onaltılık hanedir; tıklanan hanenin grubu sıfırlanır, grup zaten sıfırsa 1 yapılır.
// Sıfır grupları :: kısaltmasını belirlediği için oynatıcı kısaltma adımından başlar. Parça ilk:5 ya da son:12 gibidir.
export function ipv6Edits(input: string, part: string): InputEdit[] {
  const parsed = parseIpv6Input(input);
  const cell = parseBitPart(part);
  if (!parsed.ok || !cell || (cell.row !== 'ilk' && cell.row !== 'son') || cell.index > 15) return [];
  const group = Math.floor(((cell.row === 'son' ? 16 : 0) + cell.index) / 4);
  const zero = parsed.value[group] === 0;
  const groups = parsed.value.map((g, k) => (k === group ? (zero ? 1 : 0) : g));
  return [{ label: { key: zero ? 'grupBir' : 'grupSifir', vars: { n: group + 1 } }, input: expandIpv6(groups), focus: 'kisaltma' }];
}
