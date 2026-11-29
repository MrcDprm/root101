import { expect, test } from '@playwright/test';
import { topics } from '../icerik/index.ts';

// CSP ihlalleri sayfada bir olayla bildirilir; sayfa açılmadan dinlenmeye başlanır.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const list: string[] = [];
    (window as unknown as { cspIhlalleri: string[] }).cspIhlalleri = list;
    document.addEventListener('securitypolicyviolation', (e) => list.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
});

const cspViolations = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { cspIhlalleri: string[] }).cspIhlalleri);

test('ana sayfada CSP var ve ihlal yok', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[http-equiv="content-security-policy"]')).toHaveCount(1);
  expect(await cspViolations(page)).toEqual([]);
});

// Tek ekran düzeni: konu sayfası görüntüye sığar, sayfa kaymaz; sahne, adım metni ve düğmeler aynı anda görünür.
for (const topic of topics) {
  test(`${topic.slug} sayfası kaymıyor, her şey görüntüde`, async ({ page }, info) => {
    // Sunucu çıktısı ile tarayıcının çizdiği arasında fark olursa React hata verir; hiçbir sayfada hata olmamalı.
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/ag/${topic.slug}/`);
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
    await page.locator('.adim-cubugu button').nth(1).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `ekran/${info.project.name}/duzen-${topic.slug}.png` });

    const overflow = await page.evaluate(() => ({
      y: document.documentElement.scrollHeight - window.innerHeight,
      x: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(overflow.y).toBeLessThanOrEqual(0);
    expect(overflow.x).toBeLessThanOrEqual(0);

    const inView = async (selector: string) => {
      const box = await page.locator(selector).first().boundingBox();
      const vp = page.viewportSize();
      return !!box && !!vp && box.y >= 0 && box.y + box.height <= vp.height + 1 && box.width > 0 && box.height > 0;
    };
    expect(await inView('.ekran-sahne')).toBe(true);
    expect(await inView('.aciklama')).toBe(true);
    expect(await inView('.kontroller')).toBe(true);
    expect(await inView('.sekmeler')).toBe(true);
    // Satır içi betik ve stillerin hepsi CSP'deki hash'lerle eşleşir, hiçbiri engellenmez.
    expect(await cspViolations(page)).toEqual([]);
    expect(errors).toEqual([]);
    // Sahne okunur büyüklükte kalır.
    const scene = await page.locator('.ekran-sahne').boundingBox();
    expect(scene?.height ?? 0).toBeGreaterThan(info.project.name === 'telefon' ? 200 : 380);
    // Telefonda sahne ekranın genişliğini kaplar; masaüstünde konu ağacı ve sağ sütunla birlikte bile geniş kalır.
    const vp = page.viewportSize();
    expect(scene?.width ?? 0).toBeGreaterThan(info.project.name === 'telefon' ? (vp?.width ?? 0) * 0.85 : 560);
  });
}
