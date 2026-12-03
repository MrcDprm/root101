import type { StatePatch, Timeline } from '@root101/cekirdek';
import { bitAt, flipAddressBit, maskOf, toBits, toDotted } from './cidr.ts';
import { parseBitPart, type InputEdit } from './duzenleme.ts';

// En uzun önek eşleşmesi: router hedef adresi tablodaki her satırın ağıyla, satırın öneki kadar bitte karşılaştırır.
// Eşleşen satırlardan öneki en uzun olan seçilir; /0 varsayılan rota her adresle eşleşir.

export interface Route {
  readonly net: number;
  readonly prefix: number;
  // Bir sonraki router; doğrudan bağlı ağlarda yoktur.
  readonly via?: string;
  readonly dev: string;
  // Çıkış arayüzünün router'daki adresi; ip route get bunu src olarak yazar.
  readonly src: string;
}

const dotted = (s: string) => s.split('.').reduce((acc, n) => acc * 256 + Number(n), 0);

export const ROUTES: readonly Route[] = [
  { net: 0, prefix: 0, via: '203.0.113.1', dev: 'eth0', src: '203.0.113.2' },
  { net: dotted('10.0.0.0'), prefix: 8, via: '10.255.0.2', dev: 'eth1', src: '10.255.0.1' },
  { net: dotted('10.20.0.0'), prefix: 16, via: '10.254.0.2', dev: 'eth2', src: '10.254.0.1' },
  { net: dotted('10.20.30.0'), prefix: 24, dev: 'eth3', src: '10.20.30.1' },
  { net: dotted('192.168.1.0'), prefix: 24, dev: 'eth4', src: '192.168.1.1' },
];

export type RouteError = 'format' | 'ip';
export type Parsed = { readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: RouteError };

export function parseDestination(text: string): Parsed {
  const m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*$/.exec(text);
  if (!m) return { ok: false, error: 'format' };
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n > 255)) return { ok: false, error: 'ip' };
  return { ok: true, value: parts.reduce((acc, n) => acc * 256 + n, 0) };
}

// Önek içindeki ilk farklı bit; eşleşirse -1.
export function firstDifference(dest: number, r: Route): number {
  const diff = ((dest ^ r.net) & maskOf(r.prefix)) >>> 0;
  return diff === 0 ? -1 : Math.clz32(diff);
}

export function longestMatch(dest: number): Route {
  return ROUTES.filter((r) => firstDifference(dest, r) === -1).reduce((best, r) => (r.prefix > best.prefix ? r : best));
}

export const ROUTE_STEP_IDS = ['hedef', 'varsayilan', 'esit', 'farkli', 'secim-yonlendir', 'secim-dogrudan'] as const;

const label = (r: Route) => `${toDotted(r.net)}/${r.prefix}`;
const routeLine = (r: Route) =>
  r.prefix === 0 ? `default via ${r.via} dev ${r.dev}` : r.via ? `${label(r)} via ${r.via} dev ${r.dev}` : `${label(r)} dev ${r.dev} proto kernel scope link src ${r.src}`;

export function routeTimeline(dest: number): Timeline {
  const best = longestMatch(dest);
  const status: string[] = ROUTES.map(() => '');
  const table = () => ({
    kind: 'table',
    json: JSON.stringify({ header: ['#', 'ag', 'cikis', 'durum'], rows: ROUTES.map((r, i) => [String(i + 1), label(r), r.dev, status[i] ?? '']) }),
  });
  const listing = ['$ ip route', ...ROUTES.map(routeLine)];
  const get = `$ ip route get ${toDotted(dest)}`;
  const answer = `${toDotted(dest)}${best.via ? ` via ${best.via}` : ''} dev ${best.dev} src ${best.src} uid 0`;
  let matched = 0;

  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'hedef',
      patch: {
        'satir-hedef': { kind: 'bits', key: 'hedef', bits: toBits(dest), value: toDotted(dest), order: 1 },
        tablo: table(),
        terminal: { kind: 'terminal', title: 'router', text: listing.join('\n'), highlight: -1 },
        degerler: { kind: 'vars', hedef: toDotted(dest), satir: ROUTES.length },
      },
    },
  ];
  ROUTES.forEach((r, i) => {
    const diff = firstDifference(dest, r);
    if (diff === -1) matched++;
    status[i] = diff === -1 ? 'esit' : 'farkli';
    steps.push({
      id: r.prefix === 0 ? 'varsayilan' : `${diff === -1 ? 'esit' : 'farkli'}-${i + 1}`,
      duration: 900,
      patch: {
        'satir-rota': { kind: 'bits', key: 'rota', bits: toBits(r.net), value: label(r), order: 2 },
        onek: { kind: 'prefix', n: r.prefix },
        fark: diff === -1 ? null : { kind: 'diff', at: diff },
        tablo: table(),
        terminal: { highlight: i + 1 },
        degerler: { ag: label(r), onek: r.prefix, cikis: r.dev, fark: diff + 1, eslesen: matched },
      },
    });
  });
  status[ROUTES.indexOf(best)] = 'secildi';
  steps.push({
    id: best.via ? 'secim-yonlendir' : 'secim-dogrudan',
    duration: 900,
    patch: {
      'satir-rota': { bits: toBits(best.net), value: label(best) },
      onek: { n: best.prefix },
      fark: null,
      tablo: table(),
      terminal: { text: [...listing, get, answer].join('\n'), highlight: listing.length + 1 },
      degerler: { ag: label(best), onek: best.prefix, cikis: best.dev, gecit: best.via ?? '', eslesen: matched },
    },
  });
  return { initial: {}, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Hedef adresin bir biti çevrilir. Bir satır yalnızca öneki kadar bite bakar; bu yüzden oynatıcı, öneki bu biti
// kapsayan ilk satırın adımından başlar. Öncekilerin sonucu değişmez. /0 varsayılan rota hiçbir bite bakmadığı için
// hiçbir zaman bu satır olmaz. Tablodaki ağlar sabittir, değiştirilmez.
export function routeEdits(input: string, part: string): InputEdit[] {
  const parsed = parseDestination(input);
  const bit = parseBitPart(part);
  if (!parsed.ok || !bit || bit.row !== 'hedef' || bit.index > 31) return [];
  const next = flipAddressBit(parsed.value, bit.index);
  const at = ROUTES.findIndex((r) => r.prefix > bit.index);
  const route = ROUTES[at];
  // Hiçbir satırın öneki bu biti kapsamıyorsa seçim değişmez; oynatıcı sonucu gösteren adımdan başlar.
  const focus = !route
    ? longestMatch(next).via
      ? 'secim-yonlendir'
      : 'secim-dogrudan'
    : `${firstDifference(next, route) === -1 ? 'esit' : 'farkli'}-${at + 1}`;
  return [{ label: { key: 'cevir', vars: { yeni: bitAt(next, bit.index) } }, input: toDotted(next), focus }];
}
