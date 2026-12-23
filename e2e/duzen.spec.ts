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
    await page.goto(`/${topic.slug}/`);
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

// Şeridin altındaki adım adı, şeridin ipucu ve ileri düğmesindeki sıradaki adımın adı kısaltılmaz; kişi gizlenen bir
// sözcüğü tahmin etmek zorunda kalmaz. İpucu en çok iki satırdır, ders adımları şeride sığar ve şerit yana kaymaz.
// Bütün adımlar gezilir, çünkü ileri düğmesi ve şeridin altındaki satır her adımda başka bir ad yazar. İngilizce yazılar başka
// uzunlukta olduğu için iki dil de denetlenir.
for (const { topic, base } of topics.flatMap((topic) => [{ topic, base: '' }, { topic, base: '/en' }])) {
  test(`${base}/${topic.slug} sayfasında adım adları ve ipuçları kesilmiyor`, async ({ page }, info) => {
    await page.goto(`${base}/${topic.slug}/`);
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
    const clipped = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.adim-onizleme, .serit-ipucu, .kontroller .ileri span')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || getComputedStyle(el).textOverflow === 'ellipsis')
          .map((el) => el.textContent ?? ''),
      );
    const bar = page.locator('.adim-cubugu button');
    const n = await bar.count();
    const problems: string[] = [];
    for (let i = 0; i < n; i++) {
      // Tıklayınca satır sıradaki adımı, fare üstünde durunca o noktanın adını yazar; ikisi de denetlenir.
      await bar.nth(i).click();
      problems.push(...(await clipped()));
      await bar.nth(i).hover();
      problems.push(...(await clipped()));
    }
    expect([...new Set(problems)]).toEqual([]);
    if (info.project.name === 'masaustu') {
      // Satır içi ipucu her satır için ayrı bir kutu verir; şerit başa dönünce ipucu yeniden görünür.
      await bar.first().click();
      const hintLines = await page.evaluate(() => document.querySelector('.serit-ipucu .secim-ipucu')?.getClientRects().length ?? 0);
      // İpucu her konuda bulunur; sınıf adı değişip ipucu bulunamazsa test sessizce geçmez.
      expect(hintLines).toBeGreaterThanOrEqual(1);
      expect(hintLines).toBeLessThanOrEqual(2);
      const strip = await page.locator('.adim-cubugu').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(strip).toBeLessThanOrEqual(1);
    }
  });
}

// Klavyeyle bir noktaya gelip ok tuşuyla ilerleyince odak eski noktada kalır; alttaki satır yine de eski noktanın adını
// değil, yeni adımdan sonra gelen adımı yazar.
test('adım şeridinin altındaki satır klavyeyle ilerleyince sıradaki adımı yazar', async ({ page }, info) => {
  test.skip(info.project.name !== 'masaustu', 'Satır yalnızca masaüstünde görünür.');
  await page.goto('/bgp/');
  await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  const bar = page.locator('.adim-cubugu button');
  const line = page.locator('.adim-onizleme');
  await bar.nth(2).focus();
  await expect(line).toHaveText('3. Bölgesel sağlayıcılar duyurur');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(bar.nth(3)).toHaveAttribute('aria-current', 'step');
  await expect(line).toHaveText('Sıradaki: 5. AS64505 yolunu seçer');
});
