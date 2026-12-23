import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { jsonLd, MAX_DESCRIPTION, metaDescription, MIN_DESCRIPTION, topicData } from '../src/lib/seo.ts';

const root = fileURLToPath(new URL('../icerik/', import.meta.url));
const lessons = readdirSync(root, { recursive: true, encoding: 'utf-8' })
  .filter((f) => f.endsWith('tr.mdx'))
  .map((f) => parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(root + f, 'utf-8'))?.[1] ?? '') as { baslik: string; tanim: string });

describe('arama motoru bilgileri', () => {
  it('açıklama cümle sonunda biter, sayının içindeki noktada bölünmez', () => {
    expect(metaDescription('Kısa bir tanım.')).toBe('Kısa bir tanım.');
    expect(metaDescription('Birinci cümle. İkinci cümle uzundur.', 20)).toBe('Birinci cümle.');
    expect(metaDescription('Sürüm 3.1 ile 192.168.1.1 adresi. Sonraki.', 36)).toBe('Sürüm 3.1 ile 192.168.1.1 adresi.');
    // Cümle küçük harfle de başlayabilir, ama sıra sayısı cümleyi bitirmez.
    expect(metaDescription('Bir dosya tutar. inode ise bilgisini tutar.', 25)).toBe('Bir dosya tutar.');
    expect(metaDescription('Çerçeve gelen 3. porttan sonra kopyalanır ve gider', 42)).toBe('Çerçeve gelen 3. porttan sonra kopyalanır…');
    // Tek kısa cümle konuyu anlatmaz; ardından gelenle tamamlanır.
    expect(metaDescription(`Kısa. ${'kelime '.repeat(40)}`).length).toBeGreaterThan(MIN_DESCRIPTION);
    expect(metaDescription('Cümle sonu olmayan uzun bir metin, burada kesilir', 36)).toBe('Cümle sonu olmayan uzun bir metin…');
  });

  it('her konunun açıklaması sınıra sığar, boş değildir ve başkasınınkiyle aynı değildir', () => {
    const all = lessons.map((l) => metaDescription(l.tanim));
    expect(all.filter((d) => d.length > MAX_DESCRIPTION || d.length < MIN_DESCRIPTION || /[.,;:?]…$/.test(d))).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    expect(new Set(lessons.map((l) => l.baslik)).size).toBe(lessons.length);
  });

  it('JSON-LD betik etiketini kapatamaz ve geri okunabilir', () => {
    const data = topicData({ lang: 'tr', url: 'https://x.example/a/', name: '</script><b>', description: 'd', minutes: 10, home: 'https://x.example/' });
    const text = jsonLd(data);
    expect(text).not.toContain('<');
    expect(JSON.parse(text)['@graph'][0].name).toBe('</script><b>');
    // Yol gösteren her basamağın adresi vardır.
    const crumbs = (JSON.parse(text)['@graph'][1] as { itemListElement: { position: number; item?: string }[] }).itemListElement;
    expect(crumbs.map((c) => [c.position, c.item])).toEqual([[1, 'https://x.example/'], [2, 'https://x.example/a/']]);
  });
});
