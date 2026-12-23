import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { catalogTopics, catalogUnits } from '../icerik/katalog.ts';
import { turkishLeft } from '../tests/bellek-ortak.ts';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test('dil bağlantısı aynı konunun öteki dildeki sayfasına gider ve geri döner', async ({ page }) => {
  await page.goto('/arp/');
  await page.locator('.dil').click();
  await expect(page).toHaveURL(/\/en\/arp\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Start the guided tour' })).toBeVisible();
  await expect(page.locator('.adim-karti h2')).toContainText('The MAC address is unknown');
  await page.locator('.dil').click();
  await expect(page).toHaveURL(/\/arp\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
});

test('İngilizce ana sayfa: üniteler ve konular İngilizce, ilk konu açılır', async ({ page }, info) => {
  await page.goto('/en/');
  await expect(page.locator('.yol-durum')).toHaveText(`${catalogUnits.length} units, ${catalogTopics.length} topics`);
  await page.screenshot({ path: `ekran/${info.project.name}/en-anasayfa.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.locator('.basla').click();
  await expect(page).toHaveURL(new RegExp(`/en/${catalogTopics[0]!.slug}/$`));
  await expect(page.locator('.oynatici')).toBeVisible();
});

test('İngilizce ders sayfası bütün üniteleri İngilizce adlarla verir', async ({ page }) => {
  await page.goto('/en/dersler/');
  await expect(page.locator('.eslestirme')).toContainText('Penetration Testing');
  const text = await page.locator('main').innerText();
  expect(turkishLeft(text)).toBe(false);
});

// Her oynatıcı türünden bir örnek: masa, sıra şeması, yığın, hesaplanan konu, kollu sahneler.
for (const slug of ['hub-switch', 'akis-hata-kontrolu', 'kapsulleme', 'crc', 'pki', 'round-robin', 'cve-cvss', 'rapor-yapisi'])
  test(`${slug}: İngilizce sayfada bütün adımlar İngilizce, metin taşmıyor`, async ({ page }, info) => {
    await page.goto(`/en/${slug}/`);
    const dots = page.locator('.adim-cubugu button');
    const count = await dots.count();
    const left: string[] = [];
    for (let i = 0; i < count; i++) {
      await dots.nth(i).click();
      const text = await page.locator('.ekran-govde').innerText();
      left.push(...text.split('\n').filter(turkishLeft));
      for (const label of await page.locator('.ekran-govde [aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))) if (turkishLeft(label)) left.push(label);
    }
    expect([...new Set(left)]).toEqual([]);
    await page.screenshot({ path: `ekran/${info.project.name}/en-${slug}.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

test('İngilizce hesap konusunda girdi değişince sayı ve sözcükler İngilizce', async ({ page }) => {
  for (const [slug, input, expected] of [['cidr', '172.16.0.1/16', '65,534'], ['hamming', '1011', 'syndrome = 0']] as const) {
    await page.goto(`/en/${slug}/`);
    await page.getByRole('tab', { name: 'Try it' }).click();
    const box = page.locator('.sekme-icerikleri input:visible').first();
    await box.fill(input);
    await box.press('Enter');
    // Telefonda açık sekme paneli adım şeridini örter; önce kapatılır.
    const close = page.getByRole('button', { name: 'Close the panel' });
    if (await close.isVisible()) await close.click();
    await page.locator('.adim-cubugu button').last().click();
    await page.getByRole('tab', { name: 'Calculation' }).click();
    await expect(page.locator('.formul')).toContainText(expected);
  }
});

test.describe('tanıtım turu', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('İngilizce sayfada İngilizce açılır', async ({ page }) => {
    await page.goto('/en/arp/');
    const card = page.getByRole('dialog');
    await expect(card).toContainText('Topics');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(card).toContainText('Scene');
    expect(turkishLeft(await card.innerText())).toBe(false);
    await page.getByRole('button', { name: 'Skip the tour' }).click();
    await expect(card).toHaveCount(0);
  });
});
