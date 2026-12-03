import type { StatePatch, Timeline } from '@root101/cekirdek';
import { flipAddressBit, hostFormula, maskOf, prefixFromMaskClick, toBits, toDotted } from './cidr.ts';
import { parseBitPart, type InputEdit } from './duzenleme.ts';

// Alt ağlara bölme: ağın cihaz kısmından k bit ödünç alınır, 2^k eşit alt ağ oluşur.
// İstenen alt ağ sayısı 2'nin kuvveti değilse fazladan alt ağlar boş kalır.

export interface SubnetInput {
  readonly net: number;
  readonly prefix: number;
  readonly count: number;
}

export const MIN_COUNT = 2;
export const MAX_COUNT = 8;

export type SubnetError = 'format' | 'ip' | 'prefix' | 'ag' | 'sayi' | 'kucuk';
export type Parsed = { readonly ok: true; readonly value: SubnetInput } | { readonly ok: false; readonly error: SubnetError };

export const formatSubnetInput = (i: SubnetInput): string => `${toDotted(i.net)}/${i.prefix} ${i.count}`;

export const borrowedBits = (count: number): number => Math.ceil(Math.log2(count));

export function parseSubnetInput(text: string): Parsed {
  const m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*\/\s*(\d{1,2})\s+(\d{1,2})\s*$/.exec(text);
  if (!m) return { ok: false, error: 'format' };
  const parts = m.slice(1, 5).map(Number);
  if (parts.some((n) => n > 255)) return { ok: false, error: 'ip' };
  const prefix = Number(m[5]);
  const count = Number(m[6]);
  if (prefix > 30) return { ok: false, error: 'prefix' };
  const net = parts.reduce((acc, n) => acc * 256 + n, 0);
  // Ağ adresinin cihaz bitleri sıfır olmalı; 192.168.10.5/24 bir ağ değil, ağdaki bir cihazdır.
  if (((net & ~maskOf(prefix)) >>> 0) !== 0) return { ok: false, error: 'ag' };
  if (count < MIN_COUNT || count > MAX_COUNT) return { ok: false, error: 'sayi' };
  if (prefix + borrowedBits(count) > 30) return { ok: false, error: 'kucuk' };
  return { ok: true, value: { net, prefix, count } };
}

export interface Subnet {
  readonly index: number;
  readonly net: number;
  readonly prefix: number;
  readonly first: number;
  readonly last: number;
  readonly broadcast: number;
}

export function subnets(i: SubnetInput): Subnet[] {
  const k = borrowedBits(i.count);
  const prefix = i.prefix + k;
  const size = 2 ** (32 - prefix);
  return Array.from({ length: i.count }, (_, index) => {
    const net = i.net + index * size;
    return { index, net, prefix, first: net + 1, last: net + size - 2, broadcast: net + size - 1 };
  });
}

export const SUBNET_STEP_IDS = ['ag', 'odunc', 'alt', 'ozet', 'ozet-tam'] as const;

export function subnetTimeline(i: SubnetInput): Timeline {
  const k = borrowedBits(i.count);
  const list = subnets(i);
  const prefix = i.prefix + k;
  const hosts = 2 ** (32 - prefix) - 2;
  const rows: string[][] = [];
  const base = {
    ag: `${toDotted(i.net)}/${i.prefix}`,
    onek: i.prefix,
    sayi: i.count,
    odunc: k,
    yeni: prefix,
    parca: 2 ** k,
    cihaz: hosts,
    bos: 2 ** k - i.count,
    kalan: 32 - prefix,
  };
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'ag',
      patch: {
        'satir-ag': { kind: 'bits', key: 'ag', bits: toBits(i.net), value: base.ag, order: 1 },
        onek: { kind: 'prefix', n: i.prefix },
        degerler: { kind: 'vars', ...base },
      },
    },
    { id: 'odunc', duration: 900, patch: { odunc: { kind: 'borrow', from: i.prefix, to: prefix } } },
  ];
  for (const s of list) {
    // Tablo dar panele sığsın diye ilk ve son cihaz yazılmaz; ikisi ağ ve yayın adresinin bir yanındadır ve adım metninde geçer.
    rows.push([String(s.index + 1), `${toDotted(s.net)}/${s.prefix}`, toDotted(s.broadcast)]);
    steps.push({
      id: `alt-${s.index + 1}`,
      duration: 900,
      patch: {
        'satir-alt': { kind: 'bits', key: 'alt', bits: toBits(s.net), value: `${toDotted(s.net)}/${s.prefix}`, order: 2 },
        onek: { n: prefix },
        tablo: { kind: 'table', json: JSON.stringify({ header: ['#', 'ag', 'yayin'], rows }) },
        degerler: {
          sira: s.index + 1,
          altag: `${toDotted(s.net)}/${s.prefix}`,
          ikili: s.index.toString(2).padStart(k, '0'),
          ilk: toDotted(s.first),
          son: toDotted(s.last),
          yayin: toDotted(s.broadcast),
        },
      },
    });
  }
  // Alt ağ sayısı 2'nin kuvvetiyse boş alt ağ kalmaz, metin de ona göre değişir.
  steps.push({ id: base.bos ? 'ozet' : 'ozet-tam', patch: { formul: { kind: 'formula', text: hostFormula(prefix, hosts) } } });
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Ağ satırında ağ kısmının bir biti çevrilir ya da önek o bite göre değişir. Alt ağ satırında ödünç alınan bitlere
// tıklanınca alt ağ sayısı bir azalır ya da artar. Geçersiz girdi üretecek seçenek önerilmez.
export function subnetEdits(input: string, part: string): InputEdit[] {
  const parsed = parseSubnetInput(input);
  const bit = parseBitPart(part);
  if (!parsed.ok || !bit || bit.index > 31) return [];
  const { net, prefix, count } = parsed.value;
  const i = bit.index;
  const k = borrowedBits(count);
  const candidates: InputEdit[] = [];
  if (bit.row === 'ag') {
    if (i < prefix) {
      const next = flipAddressBit(net, i);
      candidates.push({ label: { key: 'cevir', vars: { yeni: (next >>> (31 - i)) & 1 } }, input: formatSubnetInput({ net: next, prefix, count }), focus: 'ag' });
    }
    const p = prefixFromMaskClick(prefix, i);
    candidates.push({ label: { key: 'onek', vars: { yeni: p } }, input: formatSubnetInput({ net, prefix: p, count }), focus: 'ag' });
  } else if (bit.row === 'alt' && i >= prefix && i < prefix + k) {
    for (const c of [count - 1, count + 1]) {
      candidates.push({ label: { key: 'sayi', vars: { yeni: c } }, input: formatSubnetInput({ net, prefix, count: c }), focus: 'odunc' });
    }
  }
  return candidates.filter((e) => parseSubnetInput(e.input).ok);
}
