import type { SceneState, Step, Timeline } from '@root101/cekirdek';
import { parseBitPart, type InputEdit } from './duzenleme.ts';
import { grouped } from './yazi.ts';

// CIDR: adres ve önekten maske, ağ adresi, yayın adresi ve kullanılabilir aralık.
// Adresler 32 bitlik işaretsiz tam sayı olarak tutulur; JavaScript'in bit işlemleri işaretli olduğu için >>> 0 ile düzeltilir.

export interface CidrInput {
  readonly ip: number;
  readonly prefix: number;
}

export type ParseError = 'format' | 'ip' | 'prefix';
export type ParseResult = { readonly ok: true; readonly value: CidrInput } | { readonly ok: false; readonly error: ParseError };

export function parseCidr(text: string): ParseResult {
  const match = /^\s*(\d{1,3}(?:\.\d{1,3}){3})\s*\/\s*(\d{1,2})\s*$/.exec(text);
  if (!match) {
    // Biçim tutmuyorsa hangi kısmın bozuk olduğunu söylemeye çalış.
    if (/^\s*[\d.]+\s*\/\s*\d+\s*$/.test(text)) {
      const [ipPart, prefixPart] = text.split('/').map((s) => s.trim());
      if (ipPart && ipPart.split('.').length !== 4) return { ok: false, error: 'ip' };
      if (prefixPart && Number(prefixPart) > 32) return { ok: false, error: 'prefix' };
    }
    return { ok: false, error: 'format' };
  }
  const parts = (match[1] as string).split('.').map(Number);
  if (parts.some((n) => n > 255)) return { ok: false, error: 'ip' };
  const prefix = Number(match[2]);
  if (prefix > 32) return { ok: false, error: 'prefix' };
  const ip = parts.reduce((acc, n) => acc * 256 + n, 0);
  return { ok: true, value: { ip, prefix } };
}

export const maskOf = (prefix: number): number => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);
export const toDotted = (n: number): string => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
export const toBits = (n: number): string => n.toString(2).padStart(32, '0');

export interface CidrInfo {
  readonly mask: number;
  readonly wildcard: number;
  readonly network: number;
  readonly broadcast: number;
  readonly first: number;
  readonly last: number;
  readonly hosts: number;
}

// /31 noktadan noktaya bağlantılarda iki adresi de kullanır, /32 tek bir cihazdır; ikisinde de ağ ve yayın adresi ayrılmaz.
export function cidrInfo({ ip, prefix }: CidrInput): CidrInfo {
  const mask = maskOf(prefix);
  const wildcard = ~mask >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | wildcard) >>> 0;
  if (prefix >= 31) {
    return { mask, wildcard, network, broadcast, first: network, last: broadcast, hosts: prefix === 32 ? 1 : 2 };
  }
  return { mask, wildcard, network, broadcast, first: network + 1, last: broadcast - 1, hosts: 2 ** (32 - prefix) - 2 };
}

// Hesap kutusundaki formül, girilen önekle.
export function hostFormula(prefix: number, hosts: number): string {
  if (prefix === 32) return '/32 → 1';
  if (prefix === 31) return '/31 → 2';
  return `2^(32 − ${prefix}) − 2 = 2^${32 - prefix} − 2 = ${grouped(hosts)}`;
}

// Adımlar; aralik-ozel yalnızca /31 ve /32'de aralik'ın yerine geçer.
export const CIDR_STEP_IDS = ['adres', 'onek', 'maske', 'ag', 'yayin', 'aralik', 'aralik-ozel', 'ozet'] as const;

const row = (key: string, n: number, order: number) => ({ kind: 'bits', key, bits: toBits(n), value: toDotted(n), order });

// ipcalc çıktısının satırları; her adım kendi satırını ekler.
function ipcalcLines(input: CidrInput, info: CidrInfo) {
  const pad = (label: string) => label.padEnd(11, ' ');
  return {
    command: `$ ipcalc ${toDotted(input.ip)}/${input.prefix}`,
    address: `${pad('Address:')}${toDotted(input.ip)}`,
    netmask: `${pad('Netmask:')}${toDotted(info.mask)} = ${input.prefix}`,
    wildcard: `${pad('Wildcard:')}${toDotted(info.wildcard)}`,
    network: `${pad('Network:')}${toDotted(info.network)}/${input.prefix}`,
    broadcast: `${pad('Broadcast:')}${toDotted(info.broadcast)}`,
    hostMin: `${pad('HostMin:')}${toDotted(info.first)}`,
    hostMax: `${pad('HostMax:')}${toDotted(info.last)}`,
    hosts: `${pad('Hosts/Net:')}${info.hosts}`,
  };
}

export function cidrTimeline(input: CidrInput): Timeline {
  const info = cidrInfo(input);
  const l = ipcalcLines(input, info);
  const vars = {
    kind: 'vars',
    ip: toDotted(input.ip),
    onek: input.prefix,
    host: 32 - input.prefix,
    maske: toDotted(info.mask),
    ag: toDotted(info.network),
    yayin: toDotted(info.broadcast),
    ilk: toDotted(info.first),
    son: toDotted(info.last),
    sayi: grouped(info.hosts),
  };
  const terminal = (lines: string[], highlight: number) => ({ text: lines.join('\n'), highlight });
  const special = input.prefix >= 31;
  const lines5 = [l.command, l.address, l.netmask, l.wildcard, l.network, l.broadcast];
  const steps: Step[] = [
    {
      id: 'adres',
      patch: { degerler: vars, 'satir-ip': row('ip', input.ip, 1), terminal: { kind: 'terminal', title: '', ...terminal([l.command, l.address], 1) } },
    },
    { id: 'onek', patch: { onek: { kind: 'prefix', n: input.prefix } } },
    {
      id: 'maske',
      patch: { 'satir-maske': row('maske', info.mask, 2), terminal: terminal([l.command, l.address, l.netmask, l.wildcard], 2) },
    },
    {
      id: 'ag',
      duration: 1200,
      patch: { 'satir-ag': row('ag', info.network, 3), terminal: terminal([l.command, l.address, l.netmask, l.wildcard, l.network], 4) },
    },
    { id: 'yayin', patch: { 'satir-yayin': row('yayin', info.broadcast, 4), terminal: terminal(lines5, 5) } },
    {
      id: special ? 'aralik-ozel' : 'aralik',
      patch: {
        aralik: { kind: 'range', first: toDotted(info.first), last: toDotted(info.last), count: vars.sayi },
        formul: { kind: 'formula', text: hostFormula(input.prefix, info.hosts) },
        terminal: terminal([...lines5, l.hostMin, l.hostMax, l.hosts], 8),
      },
    },
    { id: 'ozet', patch: { terminal: terminal([...lines5, l.hostMin, l.hostMax, l.hosts], -1) } },
  ];
  return { initial: {} as SceneState, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// 32 bitlik adreste soldan i. biti çevirir; i 0'dan başlar.
export const flipAddressBit = (n: number, i: number): number => (n ^ (2 ** (31 - i))) >>> 0;

// 32 bitlik adreste soldan i. bitin değeri, 0 ya da 1. Düğme metni bitin yeni değerini buradan yazar.
export const bitAt = (n: number, i: number): number => (n >>> (31 - i)) & 1;

// Maskenin bir bitine tıklanınca yeni önek: 1 olan bite tıklanırsa maske o bitten önce biter, 0 olana tıklanırsa o bite kadar uzar.
// Maske böylece hep baştan art arda 1'lerden oluşur.
export const prefixFromMaskClick = (prefix: number, i: number): number => (i < prefix ? i : i + 1);

export const formatCidr = (i: CidrInput): string => `${toDotted(i.ip)}/${i.prefix}`;

// Adres satırının biti çevrilir. Maske satırında önek değişir. Ağ ve yayın satırlarında yalnızca ağ kısmının bitleri
// değişir ve adresin aynı biti çevrilir; cihaz kısmı maskeden gelir, orada tıklanacak bir değer yoktur.
export function cidrEdits(input: string, part: string): InputEdit[] {
  const parsed = parseCidr(input);
  const bit = parseBitPart(part);
  if (!parsed.ok || !bit || bit.index > 31) return [];
  const { ip, prefix } = parsed.value;
  const i = bit.index;
  const flip = (focus: string): InputEdit => {
    const next = flipAddressBit(ip, i);
    return { label: { key: 'cevir', vars: { yeni: bitAt(next, i) } }, input: formatCidr({ ip: next, prefix }), focus };
  };
  if (bit.row === 'ip') return [flip('adres')];
  if (bit.row === 'maske') {
    const next = prefixFromMaskClick(prefix, i);
    return [{ label: { key: 'onek', vars: { yeni: next } }, input: formatCidr({ ip, prefix: next }), focus: 'onek' }];
  }
  if ((bit.row === 'ag' || bit.row === 'yayin') && i < prefix) return [flip(bit.row)];
  return [];
}
