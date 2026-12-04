import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import { CIDR_STEP_IDS, cidrEdits, cidrTimeline, parseCidr } from './cidr.ts';
import { DIJKSTRA_STEP_IDS, dijkstraEdits, dijkstraScene, dijkstraTimeline, parseGraph } from './dijkstra.ts';
import { FRAG_STEP_IDS, fragEdits, fragTimeline, MIN_MTU, MIN_SIZE, parseFragInput } from './parcalama.ts';
import { LINE_STEP_IDS, lineEdits, lineTimeline, parseBits } from './hatkodlama.ts';
import { ETH_STEP_IDS, ethEdits, ethTimeline, parseEthInput } from './ethernet.ts';
import { parseDestination, ROUTE_STEP_IDS, routeEdits, routeTimeline } from './yonlendirme.ts';
import { parseSubnetInput, SUBNET_STEP_IDS, subnetEdits, subnetTimeline } from './altaglar.ts';
import { CRC_STEP_IDS, crcEdits, crcTimeline, parseCrcInput } from './crc.ts';
import { HAMMING_STEP_IDS, hammingEdits, hammingTimeline, parseHammingInput } from './hamming.ts';
import { CHECKSUM_STEP_IDS, checksumEdits, checksumTimeline, parseChecksumInput } from './checksum.ts';
import { IPV4_STEP_IDS, ipv4Edits, ipv4Timeline, parseIpv4Input } from './ipv4.ts';
import { DV_STEP_IDS, dvEdits, dvScene, dvTimeline, MAX_COST as DV_MAX, parseDvInput } from './dv.ts';
import { IPV6_STEP_IDS, ipv6Edits, ipv6Timeline, parseIpv6Input } from './ipv6adres.ts';
import { IPV6_HEADER_STEP_IDS, ipv6HeaderEdits, ipv6HeaderTimeline, parseIpv6HeaderInput } from './ipv6baslik.ts';
import { parseStuffInput, STUFF_STEP_IDS, stuffEdits, stuffTimeline } from './bitdolgu.ts';
import type { InputEdit } from './duzenleme.ts';
import { CONGESTION_STEP_IDS, congestionEdits, congestionTimeline, MAX_THRESHOLD, MIN_THRESHOLD, parseCongestionInput, ROUNDS } from './tikaniklik.ts';

// Adımları kullanıcının girdisinden üreten konular. Tarayıcıya fonksiyon gönderilemediği için konu, üreticisini adıyla seçer.
// form: girdi kutusunun türü; text tek satırlık metin, graph bağlantı maliyetleri ve kaynak düğüm,
// numbers birkaç sayı kutusu. Sayı kutularının etiketleri dil dosyasındaki girdi.alanlar'dadır.
// edits: sahnede tıklanan parçayla yapılabilecek değişiklikler, karar kaydı 002. Olmayan konularda sahne yalnızca gösterir.
export interface NumberField {
  readonly key: string;
  readonly min: number;
  readonly max: number;
}

export const generators = {
  cidr: { stepIds: CIDR_STEP_IDS as readonly string[], form: 'text', inputMode: 'decimal', edits: cidrEdits },
  yonlendirme: {
    stepIds: ROUTE_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'decimal',
    table: { title: 'routeTable', first: 'rowColumn' },
    edits: routeEdits,
  },
  altaglar: {
    stepIds: SUBNET_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'subnetTable', first: 'subnetColumn' },
    edits: subnetEdits,
  },
  ipv4: {
    stepIds: IPV4_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'decimal',
    table: { title: 'octetTable', first: 'octetColumn' },
    edits: ipv4Edits,
  },
  ipv6: {
    stepIds: IPV6_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'groupTable', first: 'groupColumn' },
    edits: ipv6Edits,
    // Izgaranın hücreleri bit değil onaltılık hanedir; kart ve ekran okuyucu adları buna göre yazılır.
    unit: 'digit',
  },
  ipv6baslik: {
    stepIds: IPV6_HEADER_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'ipv6Table', first: 'fieldColumn' },
    edits: ipv6HeaderEdits,
  },
  bitdolgu: { stepIds: STUFF_STEP_IDS as readonly string[], form: 'text', inputMode: 'numeric', edits: stuffEdits },
  dv: {
    stepIds: DV_STEP_IDS as readonly string[],
    form: 'numbers',
    fields: [
      { key: 'xy', min: 1, max: DV_MAX },
      { key: 'yz', min: 1, max: DV_MAX },
      { key: 'xz', min: 1, max: DV_MAX },
      { key: 'yeni', min: 1, max: DV_MAX },
    ] as readonly NumberField[],
    table: { title: 'vectorTable', first: 'routerColumn' },
    edits: dvEdits,
  },
  checksum: {
    stepIds: CHECKSUM_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'checksumTable', first: 'wordColumn' },
    edits: checksumEdits,
  },
  crc: {
    stepIds: CRC_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'numeric',
    table: { title: 'crcTable', first: 'xorColumn' },
    edits: crcEdits,
  },
  hamming: {
    stepIds: HAMMING_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'numeric',
    table: { title: 'hammingTable', first: 'parityColumn' },
    edits: hammingEdits,
  },
  ethernet: {
    stepIds: ETH_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'frameTable', first: 'fieldColumn' },
    edits: ethEdits,
  },
  dijkstra: {
    stepIds: DIJKSTRA_STEP_IDS as readonly string[],
    form: 'graph',
    table: { title: 'algorithmTable', first: 'stepColumn' },
    edits: dijkstraEdits,
  },
  hatkodlama: {
    stepIds: LINE_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'numeric',
    table: { title: 'signalTable', first: 'codeColumn' },
    edits: lineEdits,
  },
  tikaniklik: {
    stepIds: CONGESTION_STEP_IDS as readonly string[],
    form: 'numbers',
    fields: [
      { key: 'esik', min: MIN_THRESHOLD, max: MAX_THRESHOLD },
      { key: 'ack', min: 0, max: ROUNDS - 1 },
      { key: 'zaman', min: 0, max: ROUNDS - 1 },
    ] as readonly NumberField[],
    table: { title: 'phaseTable', first: 'roundColumn' },
    edits: congestionEdits,
  },
  parcalama: {
    stepIds: FRAG_STEP_IDS as readonly string[],
    form: 'numbers',
    fields: [
      { key: 'boy', min: MIN_SIZE, max: 65535 },
      { key: 'mtu', min: MIN_MTU, max: 65535 },
    ] as readonly NumberField[],
    table: { title: 'fragmentTable', first: 'fragmentColumn' },
    edits: fragEdits,
  },
} as const;

export type GeneratorId = keyof typeof generators;

export type BuildResult =
  | { readonly ok: true; readonly timeline: Timeline; readonly scene?: SceneSpec }
  | { readonly ok: false; readonly error: string };

export function buildTimeline(id: GeneratorId, input: string): BuildResult {
  switch (id) {
    case 'cidr': {
      const parsed = parseCidr(input);
      return parsed.ok ? { ok: true, timeline: cidrTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'yonlendirme': {
      const parsed = parseDestination(input);
      return parsed.ok ? { ok: true, timeline: routeTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'altaglar': {
      const parsed = parseSubnetInput(input);
      return parsed.ok ? { ok: true, timeline: subnetTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'ipv4': {
      const parsed = parseIpv4Input(input);
      return parsed.ok ? { ok: true, timeline: ipv4Timeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'ipv6': {
      const parsed = parseIpv6Input(input);
      return parsed.ok ? { ok: true, timeline: ipv6Timeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'ipv6baslik': {
      const parsed = parseIpv6HeaderInput(input);
      return parsed.ok ? { ok: true, timeline: ipv6HeaderTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'bitdolgu': {
      const parsed = parseStuffInput(input);
      return parsed.ok ? { ok: true, timeline: stuffTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'dv': {
      const parsed = parseDvInput(input);
      return parsed.ok ? { ok: true, timeline: dvTimeline(parsed.value), scene: dvScene(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'checksum': {
      const parsed = parseChecksumInput(input);
      return parsed.ok ? { ok: true, timeline: checksumTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'crc': {
      const parsed = parseCrcInput(input);
      return parsed.ok ? { ok: true, timeline: crcTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'hamming': {
      const parsed = parseHammingInput(input);
      return parsed.ok ? { ok: true, timeline: hammingTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'ethernet': {
      const parsed = parseEthInput(input);
      return parsed.ok ? { ok: true, timeline: ethTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'hatkodlama': {
      const parsed = parseBits(input);
      return parsed.ok ? { ok: true, timeline: lineTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'tikaniklik': {
      const parsed = parseCongestionInput(input);
      return parsed.ok ? { ok: true, timeline: congestionTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'parcalama': {
      const parsed = parseFragInput(input);
      return parsed.ok ? { ok: true, timeline: fragTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
    case 'dijkstra': {
      const parsed = parseGraph(input);
      return parsed.ok
        ? { ok: true, timeline: dijkstraTimeline(parsed.value), scene: dijkstraScene(parsed.value) }
        : { ok: false, error: parsed.error };
    }
  }
}

// Her üreticinin verebileceği hata kodları; dil dosyalarında her biri için bir mesaj olmalı.
export const generatorErrors: Readonly<Record<GeneratorId, readonly string[]>> = {
  cidr: ['format', 'ip', 'prefix'],
  dijkstra: ['format', 'source', 'cost', 'kopuk'],
  parcalama: ['format', 'boy', 'mtu', 'cok'],
  hatkodlama: ['format', 'uzunluk'],
  ethernet: ['bos', 'uzun'],
  checksum: ['bos', 'uzun'],
  ipv4: ['format', 'ip', 'maske'],
  dv: ['format', 'maliyet', 'ayni'],
  bitdolgu: ['format', 'uzunluk'],
  ipv6: ['format'],
  ipv6baslik: ['bos', 'uzun'],
  crc: ['format', 'veri', 'uretec', 'bas', 'konum'],
  hamming: ['format', 'uzunluk', 'konum'],
  yonlendirme: ['format', 'ip'],
  altaglar: ['format', 'ip', 'prefix', 'ag', 'sayi', 'kucuk'],
  tikaniklik: ['format', 'esik', 'tur', 'yakin'],
};

// Tıklanan parçayla yapılabilecek değişiklikler; konunun değiştirme fonksiyonu yoksa boş liste.
export function editsFor(id: GeneratorId, input: string, part: string): InputEdit[] {
  const config = generators[id];
  return 'edits' in config ? config.edits(input, part) : [];
}

export const hasEdits = (id: GeneratorId): boolean => 'edits' in generators[id];

// Aynı türden tekrar eden adımlar tek metni paylaşır: tur-3 adımı tur metnini kullanır.
export const textKeyOf = (stepId: string): string => stepId.replace(/-\d+$/, '');
