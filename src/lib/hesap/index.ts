import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import { CIDR_STEP_IDS, cidrTimeline, parseCidr } from './cidr.ts';
import { DIJKSTRA_STEP_IDS, dijkstraScene, dijkstraTimeline, parseGraph } from './dijkstra.ts';

// Adımları kullanıcının girdisinden üreten konular. Tarayıcıya fonksiyon gönderilemediği için konu, üreticisini adıyla seçer.
// form: girdi kutusunun türü; text tek satırlık metin, graph bağlantı maliyetleri ve kaynak düğüm.
export const generators = {
  cidr: { stepIds: CIDR_STEP_IDS as readonly string[], form: 'text' },
  dijkstra: { stepIds: DIJKSTRA_STEP_IDS as readonly string[], form: 'graph' },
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
};

// Aynı türden tekrar eden adımlar tek metni paylaşır: tur-3 adımı tur metnini kullanır.
export const textKeyOf = (stepId: string): string => stepId.replace(/-\d+$/, '');
