import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import { CIDR_STEP_IDS, cidrTimeline, parseCidr } from './cidr.ts';
import { DIJKSTRA_STEP_IDS, dijkstraScene, dijkstraTimeline, parseGraph } from './dijkstra.ts';
import { FRAG_STEP_IDS, fragTimeline, MIN_MTU, MIN_SIZE, parseFragInput } from './parcalama.ts';
import { LINE_STEP_IDS, lineTimeline, parseBits } from './hatkodlama.ts';
import { ETH_STEP_IDS, ethTimeline, parseEthInput } from './ethernet.ts';
import { parseDestination, ROUTE_STEP_IDS, routeTimeline } from './yonlendirme.ts';
import { parseSubnetInput, SUBNET_STEP_IDS, subnetTimeline } from './altaglar.ts';
import { CRC_STEP_IDS, crcTimeline, parseCrcInput } from './crc.ts';
import { HAMMING_STEP_IDS, hammingTimeline, parseHammingInput } from './hamming.ts';
import { CHECKSUM_STEP_IDS, checksumTimeline, parseChecksumInput } from './checksum.ts';
import { CONGESTION_STEP_IDS, congestionTimeline, MAX_THRESHOLD, MIN_THRESHOLD, parseCongestionInput, ROUNDS } from './tikaniklik.ts';

// Adımları kullanıcının girdisinden üreten konular. Tarayıcıya fonksiyon gönderilemediği için konu, üreticisini adıyla seçer.
// form: girdi kutusunun türü; text tek satırlık metin, graph bağlantı maliyetleri ve kaynak düğüm,
// numbers birkaç sayı kutusu. Sayı kutularının etiketleri dil dosyasındaki girdi.alanlar'dadır.
export interface NumberField {
  readonly key: string;
  readonly min: number;
  readonly max: number;
}

export const generators = {
  cidr: { stepIds: CIDR_STEP_IDS as readonly string[], form: 'text', inputMode: 'decimal' },
  yonlendirme: {
    stepIds: ROUTE_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'decimal',
    table: { title: 'routeTable', first: 'rowColumn' },
  },
  altaglar: {
    stepIds: SUBNET_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'subnetTable', first: 'subnetColumn' },
  },
  checksum: {
    stepIds: CHECKSUM_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'checksumTable', first: 'wordColumn' },
  },
  crc: {
    stepIds: CRC_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'numeric',
    table: { title: 'crcTable', first: 'xorColumn' },
  },
  hamming: {
    stepIds: HAMMING_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'numeric',
    table: { title: 'hammingTable', first: 'parityColumn' },
  },
  ethernet: {
    stepIds: ETH_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'text',
    table: { title: 'frameTable', first: 'fieldColumn' },
  },
  dijkstra: {
    stepIds: DIJKSTRA_STEP_IDS as readonly string[],
    form: 'graph',
    table: { title: 'algorithmTable', first: 'stepColumn' },
  },
  hatkodlama: {
    stepIds: LINE_STEP_IDS as readonly string[],
    form: 'text',
    inputMode: 'numeric',
    table: { title: 'signalTable', first: 'codeColumn' },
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
  },
  parcalama: {
    stepIds: FRAG_STEP_IDS as readonly string[],
    form: 'numbers',
    fields: [
      { key: 'boy', min: MIN_SIZE, max: 65535 },
      { key: 'mtu', min: MIN_MTU, max: 65535 },
    ] as readonly NumberField[],
    table: { title: 'fragmentTable', first: 'fragmentColumn' },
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
  dijkstra: ['format', 'source', 'cost'],
  parcalama: ['format', 'boy', 'mtu', 'cok'],
  hatkodlama: ['format', 'uzunluk'],
  ethernet: ['bos', 'uzun'],
  checksum: ['bos', 'uzun'],
  crc: ['format', 'veri', 'uretec', 'bas'],
  hamming: ['format', 'uzunluk', 'konum'],
  yonlendirme: ['format', 'ip'],
  altaglar: ['format', 'ip', 'prefix', 'ag', 'sayi', 'kucuk'],
  tikaniklik: ['format', 'esik', 'tur', 'yakin'],
};

// Aynı türden tekrar eden adımlar tek metni paylaşır: tur-3 adımı tur metnini kullanır.
export const textKeyOf = (stepId: string): string => stepId.replace(/-\d+$/, '');
