import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { catalogTopics, catalogUnits } from '../icerik/katalog.ts';
import { topics } from '../icerik/index.ts';

test('ana sayfa: öğrenme yolu, her ünite seçilince konuları açılır, hazır olanlar bağlantılı', async ({ page }, info) => {
  await page.goto('/');
  await page.screenshot({ path: `ekran/${info.project.name}/anasayfa.png`, fullPage: true });
  await expect(page.locator('.unite-kutu')).toHaveCount(catalogUnits.length);
  await expect(page.locator('.unite-panel li')).toHaveCount(catalogTopics.length);
  const ready = topics.length;
  await expect(page.locator('.unite-panel li.hazir a')).toHaveCount(ready);
  await expect(page.locator('.yol-durum')).toContainText(`${catalogUnits.length} ünite, ${ready} konu`);
  // Yalnızca seçilen ünitenin paneli görünür; başka bir ünite seçilince onunki açılır.
  await expect(page.locator('.unite-panel:visible')).toHaveCount(1);
  await page.locator('label[for="u-06"]').click();
  await expect(page.locator('.unite-panel:visible')).toContainText('TCP bağlantısı');
  await page.locator('label[for="u-15"]').click();
  await expect(page.locator('.unite-panel:visible')).toContainText('AES');
  await page.screenshot({ path: `ekran/${info.project.name}/anasayfa-unite.png`, fullPage: true });
  // Her bağlantı gerçekten bir konu sayfasına gider. İstekler aynı anda gönderilir.
  const hrefs = await page.locator('.unite-panel a').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  const statuses = await Promise.all(hrefs.map(async (href) => [href, (await page.request.get(href)).status()] as const));
  expect(statuses.filter(([, status]) => status !== 200)).toEqual([]);
  await page.locator('.basla').click();
  await expect(page.locator('.oynatici')).toBeVisible();
  // Başla düğmesi öğrenme yolunda hazır olan ilk konuya gider.
  const written = new Set(topics.map((t) => t.slug));
  const first = catalogTopics.find((t) => written.has(t.slug));
  await expect(page).toHaveURL(new RegExp(`/${first?.slug}/$`));
});

test('ünite kutuları klavyeyle de seçilir', async ({ page }) => {
  await page.goto('/');
  await page.locator('#u-01').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#u-02')).toBeChecked();
  await expect(page.locator('.unite-panel:visible h3')).toContainText('Katmanlı mimari');
});

test('okulundaki ders sayfası ders adlarını ünitelere eşler, bütün ünitelere yer verir', async ({ page }, info) => {
  await page.goto('/dersler/');
  await page.screenshot({ path: `ekran/${info.project.name}/dersler.png`, fullPage: true });
  await expect(page.locator('.eslestirme tbody tr')).not.toHaveCount(0);
  await expect(page.locator('.eslestirme')).toContainText('Sızma Testleri');
  const numbers = await page.locator('.eslestirme tbody td:nth-child(2) .unite-no').allTextContents();
  const covered = new Set(numbers.map((n) => Number(n)));
  expect(catalogUnits.map((_, i) => i + 1).filter((n) => !covered.has(n))).toEqual([]);
  const hrefs = await page.locator('.eslestirme a').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  const statuses = await Promise.all(hrefs.map(async (href) => [href, (await page.request.get(href)).status()] as const));
  expect(statuses.filter(([, status]) => status !== 200)).toEqual([]);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => v.id)).toEqual([]);
});

test('ana sayfa masaüstünde kaymıyor, yana taşmıyor', async ({ page }, info) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => ({
    y: document.documentElement.scrollHeight - window.innerHeight,
    x: document.documentElement.scrollWidth - window.innerWidth,
  }));
  expect(overflow.x).toBeLessThanOrEqual(0);
  if (info.project.name === 'masaustu') expect(overflow.y).toBeLessThanOrEqual(0);
});

test('ana sayfada erişilebilirlik ihlali yok, ikonlar yükleniyor', async ({ page }) => {
  await page.goto('/');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  for (const path of ['/favicon.svg', '/apple-touch-icon.png']) expect((await page.request.get(path)).status()).toBe(200);
  // Alt bilgideki ad kişisel siteye yeni sekmede gider.
  const author = page.locator('.alt-bilgi a.yazar');
  await expect(author).toHaveAttribute('href', 'https://www.miracdeprem.com');
  await expect(author).toHaveAttribute('target', '_blank');
});
