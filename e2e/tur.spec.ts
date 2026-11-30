import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// İlk giriş: depolama boş, tur kendiliğinden açılır.
test.use({ storageState: { cookies: [], origins: [] } });

test('ilk girişte tur açılır, beş bölgeyi gezer, bir kez gösterilir', async ({ page }, info) => {
  await page.goto('/ag/arp/');
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  await expect(card.locator('.tur-sayac')).toHaveText('1 / 5');
  await expect(page.getByRole('button', { name: 'İleri' })).toBeFocused();
  for (let i = 1; i <= 5; i++) {
    await expect(card.locator('.tur-sayac')).toHaveText(`${i} / 5`);
    // Kart ekranın içinde ve aydınlatılan bölgeyle üst üste değil.
    const box = await card.boundingBox();
    const hole = await page.locator('.tur-delik').boundingBox();
    const vp = page.viewportSize();
    expect(box && vp && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height).toBe(true);
    if (info.project.name === 'masaustu' && box && hole) {
      const overlap = box.x < hole.x + hole.width && hole.x < box.x + box.width && box.y < hole.y + hole.height && hole.y < box.y + box.height;
      expect(overlap, `${i}. adım`).toBe(false);
    }
    await page.screenshot({ path: `ekran/${info.project.name}/tur-${i}.png` });
    if (i < 5) await page.getByRole('button', { name: 'İleri' }).click();
  }
  await page.getByRole('button', { name: 'Bitir' }).click();
  await expect(card).toHaveCount(0);
  // Bir kez gösterilir: sayfa yenilenince açılmaz, yardım düğmesiyle yeniden başlar.
  await page.reload();
  await page.waitForTimeout(700);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tanıtım turunu başlat' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('turda erişilebilirlik ihlali yok', async ({ page }) => {
  await page.goto('/ag/arp/');
  await expect(page.getByRole('dialog')).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
