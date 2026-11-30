import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { networkTopics } from '../icerik/ag/katalog.ts';
import { topics } from '../icerik/index.ts';

test('ana sayfa: dersler, bütün konular, hazır olanlar bağlantılı', async ({ page }, info) => {
  await page.goto('/');
  await page.screenshot({ path: `ekran/${info.project.name}/anasayfa.png`, fullPage: true });
  await expect(page.locator('.ders')).toHaveCount(4);
  await expect(page.locator('.unite li')).toHaveCount(networkTopics.length);
  const ready = topics.filter((t) => t.course === 'ag').length;
  await expect(page.locator('.unite li.hazir a')).toHaveCount(ready);
  await expect(page.locator('.ders.etkin')).toContainText(`${ready} / ${networkTopics.length}`);
  // Her bağlantı gerçekten bir konu sayfasına gider.
  // İstekler aynı anda gönderilir; sırayla gönderilince konu sayısı arttıkça test süresi aşılıyordu.
  const hrefs = await page.locator('.unite a').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  const statuses = await Promise.all(hrefs.map(async (href) => [href, (await page.request.get(href)).status()] as const));
  expect(statuses.filter(([, status]) => status !== 200)).toEqual([]);
  await page.locator('.basla').click();
  await expect(page.locator('.oynatici')).toBeVisible();
  await expect(page).toHaveURL(/\/ag\/kapsulleme\/$/);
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
