import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveStates } from '@root101/cekirdek';
import { findOverlaps, outOfBounds, sceneShapes } from '@root101/cizim';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { topics } from '../icerik/index.ts';
import { frameToScene, validateFrame } from '../src/lib/ag.ts';
import { topicTextSchema } from '../src/lib/metin-semasi.ts';

const LANGS = ['tr', 'en'] as const;

function readText(textPath: string, lang: string) {
  const file = fileURLToPath(new URL(`../icerik/${textPath}/${lang}.mdx`, import.meta.url));
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf-8'));
  if (!match) throw new Error(`${file}: ön bilgi bulunamadı`);
  return topicTextSchema.parse(parse(match[1] ?? ''));
}

// Yazım kuralları: tırnak, parantez ve şapkalı harf kullanılmaz.
const STYLE = /[()"“”«»âÂ]/;

describe.each(topics.map((t) => [t.slug, t] as const))('%s', (_slug, topic) => {
  const states = resolveStates(topic.timeline);
  const ids = topic.timeline.steps.map((s) => s.id);

  it.each(LANGS)('%s metninde her adımın başlığı ve metni var, fazlası yok', (lang) => {
    const text = readText(topic.textPath, lang);
    expect(Object.keys(text.adimlar).sort()).toEqual([...ids].sort());
  });

  it.each(LANGS)('%s metni yazım kurallarına uyuyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const all = [text.baslik, text.tanim, ...Object.values(text.adimlar).flatMap((a) => [a.baslik, a.metin])];
    expect(all.filter((s) => STYLE.test(s))).toEqual([]);
  });

  it('her adımın verisi geçerli', () => {
    expect(states.flatMap((s, i) => validateFrame(topic.scene, s).map((e) => `${ids[i]}: ${e}`))).toEqual([]);
  });

  it.each(ids.map((id, i) => [id, i] as const))('%s adımının sonunda hiçbir şey üst üste binmiyor', (_id, i) => {
    const spec = frameToScene(topic.scene, states[i] ?? {});
    const shapes = sceneShapes(spec);
    expect(findOverlaps(shapes)).toEqual([]);
    expect(outOfBounds(spec, shapes)).toEqual([]);
  });
});
