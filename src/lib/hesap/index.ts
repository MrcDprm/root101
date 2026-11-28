import type { Timeline } from '@root101/cekirdek';
import { CIDR_STEP_IDS, cidrTimeline, parseCidr } from './cidr.ts';

// Adımları kullanıcının girdisinden üreten konular. Tarayıcıya fonksiyon gönderilemediği için konu, üreticisini adıyla seçer.
export const generators = {
  cidr: { stepIds: CIDR_STEP_IDS as readonly string[] },
} as const;

export type GeneratorId = keyof typeof generators;

export type BuildResult = { readonly ok: true; readonly timeline: Timeline } | { readonly ok: false; readonly error: string };

export function buildTimeline(id: GeneratorId, input: string): BuildResult {
  switch (id) {
    case 'cidr': {
      const parsed = parseCidr(input);
      return parsed.ok ? { ok: true, timeline: cidrTimeline(parsed.value) } : { ok: false, error: parsed.error };
    }
  }
}

// Her üreticinin verebileceği hata kodları; dil dosyalarında her biri için bir mesaj olmalı.
export const generatorErrors: Readonly<Record<GeneratorId, readonly string[]>> = {
  cidr: ['format', 'ip', 'prefix'],
};
