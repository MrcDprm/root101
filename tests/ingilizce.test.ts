import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { topics } from '../icerik/index.ts';
import { catalogTopics, catalogUnits } from '../icerik/katalog.ts';
import { labTexts } from '../src/i18n/deney.ts';
import { pageTexts } from '../src/i18n/sayfa.ts';
import { fill } from '../src/i18n/ui.ts';
import { buildTimeline, type GeneratorId } from '../src/lib/hesap/index.ts';
import { calcText } from '../src/lib/hesap/yazi.ts';
import { frameToScene, translateLabels } from '../src/lib/ag.ts';
import { tourOf, tourTexts } from '../src/lib/tur.ts';
import { otherLang, pathIn } from '../src/lib/yol.ts';
import { turkishLeft } from './bellek-ortak.ts';

type Texts = { readonly [k: string]: unknown };
const leaves = (o: unknown, path = ''): [string, string][] =>
  typeof o === 'string' ? [[path, o]] : o && typeof o === 'object' ? Object.entries(o as Texts).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k)) : [];
const files = readdirSync(fileURLToPath(new URL('../src/i18n/', import.meta.url))).filter((f) => f.endsWith('.ts'));

describe('İngilizce sayfalar', () => {
  it.each(files)('%s: İngilizce yazılarda Türkçe harf yok', async (file) => {
    const mod = (await import(`../src/i18n/${file}`)) as Record<string, unknown>;
    const found = Object.values(mod)
      .filter((v): v is { en: unknown } => typeof v === 'object' && v !== null && 'en' in v)
      .flatMap((v) => leaves(v.en))
      // Dil bağlantısı, gidilen sayfanın dilinde yazılır.
      .filter(([key, text]) => key !== 'otherLong' && turkishLeft(text))
      .map(([key, text]) => `${key}: ${text}`);
    expect(found).toEqual([]);
  });

  it('derslerin İngilizce metinlerinde Türkçe harf yok; yalnız terimin Türkçe karşılığı Türkçedir', () => {
    const root = fileURLToPath(new URL('../icerik/', import.meta.url));
    const found = readdirSync(root, { recursive: true, encoding: 'utf-8' })
      .filter((f) => f.endsWith('en.mdx'))
      .flatMap((f) => readFileSync(root + f, 'utf-8').split(/\r?\n/).filter((l) => !l.startsWith('karsilik:') && turkishLeft(l.replace(/^\s*(- )?[\w-]+:/, ''))).map((l) => `${f}: ${l.trim().slice(0, 90)}`));
    expect(found).toEqual([]);
  });

  it('sayfa kabuğu ve tur iki dilde aynı anahtarlara sahip; katalogda her ad iki dilde', () => {
    expect(leaves(pageTexts.en).map(([k]) => k)).toEqual(leaves(pageTexts.tr).map(([k]) => k));
    expect(leaves(tourTexts.en).map(([k]) => k)).toEqual(leaves(tourTexts.tr).map(([k]) => k));
    expect([...leaves(tourTexts.en)].filter(([, t]) => turkishLeft(t))).toEqual([]);
    for (const l of ['tr', 'en'] as const) expect(tourOf(l).every((s) => s.targets.length > 0)).toBe(true);
    expect([...catalogUnits, ...catalogTopics].map((x) => x.en).filter((n) => !n || turkishLeft(n))).toEqual([]);
  });

  // Hesap konularında yazıların bir kısmını hesap üretir; dersin girdisi dışındaki değerler de denenir.
  const INPUTS: readonly (readonly [GeneratorId, string])[] = [
    ['cidr', '10.1.2.3/8'], ['cidr', '172.16.0.1/16'], ['cidr', '192.168.1.4/31'], ['cidr', '192.168.1.4/32'],
    ['altaglar', '10.0.0.0/8 4'], ['altaglar', '192.168.10.0/24 3'],
    ['hamming', '1011'], ['hamming', '1011 6'], ['crc', '1101 1011'], ['checksum', 'Root'], ['bitdolgu', '0111110'], ['hatkodlama', '0110'],
    ['ipv4', '172.16.5.9 255.255.240.0'], ['ipv6', '2001:db8::1'], ['ipv6baslik', 'Root'],
  ];
  const written = (id: GeneratorId, input: string, lang: 'tr' | 'en') => {
    const built = buildTimeline(id, input);
    if (!built.ok) throw new Error(`${id}: geçersiz girdi ${input}`);
    return built.timeline.steps.flatMap((s) => Object.values(s.patch as Record<string, Record<string, unknown> | null>).flatMap((e) => {
      const x = e ?? {};
      return [...(typeof x.text === 'string' ? [x.text] : []), ...(typeof x.sayi === 'string' ? [fill('{sayi}', { sayi: x.sayi })] : [])];
    })).map((t) => calcText(t, lang));
  };
  it.each(INPUTS)('%s %s: hesabın ürettiği yazılar dile göre açılır, Türkçe sözcük kalmaz', (id, input) => {
    for (const lang of ['tr', 'en'] as const) for (const t of written(id, input, lang)) expect(t).not.toMatch(/[{}]/);
    expect(written(id, input, 'en').filter(turkishLeft)).toEqual([]);
  });

  it('binlik ayırıcı ve sendrom sayfanın dilinde yazılır', () => {
    expect(written('cidr', '172.16.0.1/16', 'en').filter((t) => t.includes('65'))).toEqual(expect.arrayContaining(['65,534']));
    expect(written('cidr', '172.16.0.1/16', 'tr')).toContain('65.534');
    expect(written('hamming', '1011', 'en')).toContain('syndrome = 0');
    expect(written('hamming', '1011', 'tr')).toContain('sendrom = 0');
  });

  it('masa sahnesinde sunucunun etiketi sayfanın dilinde', () => {
    const topic = topics.find((t) => t.slug === 'arp');
    if (topic?.kind !== 'masa') throw new Error('arp masa konusu değil');
    const names = (lang: 'tr' | 'en') => translateLabels(frameToScene(topic.scene, topic.timeline.initial), labTexts[lang].labels).tags.map((g) => g.name);
    expect(names('en')).toContain('Server');
    expect(names('en').filter(turkishLeft)).toEqual([]);
    expect(names('tr')).toContain('Sunucu');
  });

  it('adres dil değişince yalnız başındaki parçayla değişir; hiçbir konu adı /en/ ile çakışmaz', () => {
    expect([pathIn('tr', '/arp/'), pathIn('en', '/arp/'), pathIn('en', '/')]).toEqual(['/arp/', '/en/arp/', '/en/']);
    expect(otherLang(otherLang('tr'))).toBe('tr');
    expect(topics.map((t) => t.slug)).not.toContain('en');
  });
});
