import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const STEPS = 7;

// Oynatıcı ekrana girince yüklenir; testler yüklenmesini bekler.
async function openPlayer(page: Page) {
  await page.goto('/ag/arp/');
  await page.locator('.oynatici').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
}

test('her adımın görüntüsü kaydedilir', async ({ page }, info) => {
  await openPlayer(page);
  await page.screenshot({ path: `ekran/${info.project.name}/sayfa.png`, fullPage: true });
  const bar = page.locator('.adim-cubugu button');
  for (let i = 0; i < STEPS; i++) {
    await bar.nth(i).click();
    await expect(page.locator('.sayac')).toContainText(`${i + 1} / ${STEPS}`);
    await page.locator('.oynatici').screenshot({ path: `ekran/${info.project.name}/adim-${i + 1}.png` });
  }
});

test('klavyeyle adım değişir ve oynatma başlar', async ({ page }) => {
  await openPlayer(page);
  const player = page.locator('.oynatici');
  await player.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.sayac')).toContainText(`2 / ${STEPS}`);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.sayac')).toContainText(`1 / ${STEPS}`);
  await page.keyboard.press(' ');
  await expect(page.locator('.oynat')).toHaveText('Durdur');
  await expect(page.locator('.sayac')).toContainText(`2 / ${STEPS}`, { timeout: 8_000 });
});

test('sayfa yatayda taşmıyor', async ({ page }) => {
  await openPlayer(page);
  for (const i of [1, 4, 6]) {
    await page.locator('.adim-cubugu button').nth(i).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
});

test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
  await openPlayer(page);
  await page.locator('.adim-cubugu button').nth(1).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('telefonda kamera adıma yaklaşır, masaüstünde sahnenin tamamı görünür', async ({ page }, info) => {
  await openPlayer(page);
  const width = async () => Number((await page.locator('.sahne svg').getAttribute('viewBox'))?.split(' ')[2]);
  if (info.project.name === 'telefon') {
    await expect.poll(width).toBeLessThan(680);
    const first = await width();
    await page.locator('.adim-cubugu button').nth(2).click();
    await expect.poll(width).toBeGreaterThan(first);
  } else {
    await expect.poll(width).toBe(680);
  }
});
