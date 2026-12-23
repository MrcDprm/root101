import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const STEPS = 7;

// Sahne animasyonları requestAnimationFrame ve performance.now ile ilerler. Sahte saat kurulunca
// testler animasyonun bitmesini gerçek zamanda beklemez, clock.runFor ile o kadar ileri sarar.
// CSS geçişleri bu saate bağlı değildir; ekran görüntüleri bu yüzden animasyonlar kapalı alınır.
test.beforeEach(async ({ page }) => {
  await page.clock.install();
});

// Oynatıcı ekrana girince yüklenir; testler yüklenmesini bekler.
async function openPlayer(page: Page) {
  await page.goto('/arp/');
  await page.locator('.oynatici').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
}

// Sekmedeki bir paneli açar; telefonda panel alttan açılır.
async function openTab(page: Page, name: string) {
  const tab = page.getByRole('tab', { name, exact: true });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
}

// Telefonda alttan açılan panel sahneyi ve düğmeleri örter; kullanıcı gibi önce kapatılır.
async function closeSheet(page: Page) {
  const close = page.locator('.sayfa-alti-baslik .kapat');
  if (await close.isVisible()) await close.click();
}

test('her adımın görüntüsü kaydedilir', async ({ page }, info) => {
  await openPlayer(page);
  await page.screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sayfa.png`, fullPage: true });
  const bar = page.locator('.adim-cubugu button');
  for (let i = 0; i < STEPS; i++) {
    await bar.nth(i).click();
    await expect(page.locator('.sayac')).toContainText(`${i + 1} / ${STEPS}`);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/adim-${i + 1}.png` });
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
  // Bekleme 2800 ms, adım geçişi en çok 900 ms. Kısa zaman aşımı, ileri sarma çalışmazsa testi düşürür.
  await page.clock.runFor(3800);
  await expect(page.locator('.sayac')).toContainText(`2 / ${STEPS}`, { timeout: 1_000 });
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

// Kablonun ortasındaki noktaya gerçek fare tıklaması: ince çizgiye isabet edilebildiğini de sınar.
async function clickCable(page: Page, id: string) {
  const point = await page.locator(`[data-id="${id}"] path[data-hit]`).evaluate((el) => {
    const path = el as SVGPathElement;
    const p = path.getPointAtLength(path.getTotalLength() * 0.45);
    const m = path.getScreenCTM();
    if (!m) throw new Error('kablo ekranda değil');
    return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
  });
  await page.mouse.click(point.x, point.y);
}

test('sahnedeki parçaya tıklayınca bilgi kartı açılır, klavyeyle de seçilir', async ({ page }) => {
  await openPlayer(page);
  // 3. adımda bütün cihazlar görünür; telefonda kamera sahnenin tamamını gösterir.
  await page.locator('.adim-cubugu button').nth(2).click();
  const card = page.locator('.panel.bilgi');
  const hint = page.locator('.secim-ipucu');
  await expect(card).toHaveCount(0);
  if (test.info().project.name !== 'telefon') await expect(hint).toBeVisible();
  await page.locator('[data-id="switch"]').click();
  await expect(card.locator('h3')).toHaveText('Switch');
  await expect(card).toContainText('1 kayıt');
  await expect(page.locator('[data-id="switch"]')).toHaveAttribute('aria-pressed', 'true');
  await clickCable(page, 'kablo-sunucu');
  await expect(card).toContainText('8. porta');
  await clickCable(page, 'kablo-sunucu');
  await expect(card).toHaveCount(0);
  if (test.info().project.name !== 'telefon') await expect(hint).toBeVisible();
  await page.locator('[data-id="b"]').focus();
  await page.keyboard.press('Enter');
  await expect(card.locator('h3')).toHaveText('Bilgisayar B');
  await expect(card).toContainText('192.168.1.20');
  await page.locator('[data-id="paket-b"] circle[data-hit]').click();
  await expect(card.locator('h3')).toHaveText('ARP isteği');
  await expect(card).toContainText('Address Resolution Protocol (request)');
  await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${test.info().project.name}/secim.png` });
});

test.describe('CIDR', () => {
  test('örnek adresin adımları, kendin dene ve hatalı girdi', async ({ page }, info) => {
    await page.goto('/cidr/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/cidr-${i + 1}.png` });
    }
    await expect(page.locator('.bit-deger')).toHaveText(['192.168.10.77', '255.255.255.192', '192.168.10.64', '192.168.10.127']);
    await expect(page.locator('.panel.formul')).toContainText('= 62');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('192.168.1.300/24');
    await page.locator('.deneme button').click();
    await expect(page.locator('.deneme .hata')).toContainText('0 ile 255');
    await expect(input).toHaveAttribute('aria-invalid', 'true');

    await input.fill('10.37.200.9/13');
    await page.locator('.deneme button').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await expect(page.locator('.sayac')).toContainText('1 / 7');
    await closeSheet(page);
    await bar.nth(6).click();
    await expect(page.locator('.bit-deger').nth(2)).toHaveText('10.32.0.0');
    await expect(page.locator('.aciklama')).toContainText('10.32.0.0');

    await openTab(page, 'Kendin dene');
    await input.fill('192.168.1.5/32');
    await page.locator('.deneme button').click();
    await closeSheet(page);
    await bar.nth(5).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Ayrılan adres yok');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'cidr');
    await page.locator('.adim-cubugu button').nth(3).click();
    // Bit hücreleri sahneden değiştirilebildiği için düğmedir; hedef boyu istisnası noViolations içinde açıklanır.
    await noViolations(page);
  });

  // Karar kaydı 002: maskenin bir bitine tıklayınca önek o bite göre değişir, adımlar yeni önekle yeniden hesaplanır.
  test('sahnede maskenin bitine tıklayınca önek değişir', async ({ page }) => {
    await openTopic(page, 'cidr');
    await page.locator('.adim-cubugu button').nth(2).click();
    await page.getByRole('button', { name: 'Maske, 26. bit, değeri 1' }).click();
    await expect(page.locator('.bilgi h3')).toHaveText('Maske, 26. bit');
    await noViolations(page);
    await page.getByRole('button', { name: 'Öneki /25 yap' }).click();
    await expect(page.locator('.deney-notu')).toContainText('192.168.10.77/25');
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aralik')).toContainText('126');
  });
});

test.describe('Link state ve Dijkstra', () => {
  test('adımlar, tablo ve maliyet değiştirme', async ({ page }, info) => {
    await page.goto('/link-state/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/dijkstra-${i + 1}.png` });
    }
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(6);
    await expect(page.locator('.aciklama')).toContainText('u → x → y → z');

    // Çözümlü sorudaki değişiklik: x ile w arası 1 olunca w'ye en kısa yol u, x, w ve maliyeti 2.
    await openTab(page, 'Kendin dene');
    await page.locator('.maliyet', { hasText: 'w – x' }).locator('input').fill('1');
    await page.locator('.deneme button[type=submit]').click();
    await closeSheet(page);
    await bar.nth(1).click();
    await expect(page.locator('.tablo-paneli tbody tr').nth(1)).toContainText('2,x');

    await openTab(page, 'Kendin dene');
    await page.locator('.maliyet', { hasText: 'u – v' }).locator('input').fill('0');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('1 ile 99');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await page.goto('/link-state/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
    await page.locator('.adim-cubugu button').nth(3).click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });

  // Karar kaydı 002: sahnede bir bağlantı değişince ya da bir router kaynak olunca adımlar yeni ağla yeniden hesaplanır.
  test('sahnede bağlantı koparılır, maliyete tıklanır, router kaynak yapılır', async ({ page }) => {
    await openTopic(page, 'link-state');
    await page.locator('.adim-cubugu button').nth(1).click();
    // Kablonun ortasında maliyet yazısı durur; kablo düğmesi klavyeyle seçilir, yazıya tıklamak aşağıda denenir.
    await page.getByRole('button', { name: 'u ile x arası bağlantı, maliyet 1' }).press('Enter');
    await expect(page.locator('.bilgi h3')).toHaveText('u ile x arası bağlantı, maliyet 1');
    await noViolations(page);
    await page.getByRole('button', { name: 'Bağlantıyı kopar' }).click();
    await expect(page.locator('.deney-notu')).toContainText('ux=-');
    // u ile x arasında doğrudan bağlantı kalmadı; başlangıçta D(x) sonsuz.
    await page.locator('.adim-cubugu button').first().click();
    await expect(page.locator('.tablo-paneli tbody tr').first().locator('td').nth(4)).toHaveText('∞');

    // Kablonun ortasındaki maliyet yazısına tıklamak da kabloyu seçer.
    await page.locator('.sahne .etiket-hedefi').first().click();
    await expect(page.locator('.bilgi h3')).toHaveText('u ile v arası bağlantı, maliyet 2');
    await page.getByRole('button', { name: 'Maliyeti 3 yap' }).click();
    await expect(page.locator('.deney-notu')).toContainText('uv=3');

    await page.getByRole('button', { name: 'Router w' }).click();
    await page.getByRole('button', { name: 'w kaynak olsun' }).click();
    await expect(page.locator('.deney-notu')).toContainText('kaynak=w');
    await page.getByRole('button', { name: 'İlk girdiye dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await openTab(page, 'Kendin dene');
    await expect(page.locator('.graf-formu select')).toHaveValue('u');
    await expect(page.locator('.maliyet', { hasText: 'u – x' }).locator('input')).toHaveValue('1');
  });
});

test.describe('TCP bağlantısı', () => {
  async function open(page: Page) {
    await page.goto('/tcp-baglanti/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('adımlar, durumlar, Wireshark ve seçim', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(9);
    for (let i = 0; i < 9; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tcp-${i + 1}.png` });
    }
    // El sıkışmanın ikinci adımı: SYN, ACK segmenti 58 bayt, sıra numarası gerçek değeriyle.
    await bar.nth(2).click();
    await expect(page.locator('.wireshark h3')).toContainText('58 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Flags: 0x012 (SYN, ACK)');
    await expect(page.locator('.terminal').nth(1)).toContainText('Flags [S.], seq 1062400000, ack 3912500001');

    // Oka tıklayınca segmentin katmanları, duruma tıklayınca durumun açıklaması açılır.
    await page.locator('.sahne [data-id="ok-synack"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('SYN, ACK segmenti');
    await page.locator('.sahne [data-id="durum-sunucu-syn-received"]').click();
    await expect(page.locator('.panel.bilgi')).toContainText('son ACK');
    await page.locator('.sahne [data-id="istemci"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.panel.bilgi')).toContainText('192.168.1.10:51514');

    await bar.nth(8).click();
    await expect(page.locator('.wireshark')).toContainText('Bu adımda kabloda çerçeve yok');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const width = Number((await page.locator('.sahne svg').getAttribute('viewBox'))?.split(' ')[2]);
    expect(width).toBe(info.project.name === 'telefon' ? 350 : 680);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(3).click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test('çözümlü soru adım adım açılır, sorular kontrol edilir', async ({ page }) => {
  await openPlayer(page);
  await openTab(page, 'Çözümlü soru');
  const worked = page.locator('.cozumlu');
  await page.waitForFunction(() => !document.querySelector('astro-island:has(.cozumlu)')?.hasAttribute('ssr'));
  for (let i = 1; i <= 4; i++) {
    await worked.getByRole('button', { name: 'Sonraki adımı göster' }).click();
    await expect(worked.locator('.cozum li')).toHaveCount(i);
  }
  await worked.getByRole('button', { name: 'Cevabı göster' }).click();
  await expect(worked.locator('.cevap')).toContainText('Üç çerçeve');
  await expect(worked.getByRole('button', { name: 'Sonraki adımı göster' })).toHaveCount(0);
  await worked.getByRole('button', { name: 'Baştan başla' }).click();
  await expect(worked.locator('.cozum li')).toHaveCount(0);

  await openTab(page, 'Kendini sına');
  const first = page.locator('.soru-kart').first();
  await first.getByRole('button', { name: 'Kontrol et' }).click();
  await expect(first.getByRole('alert')).toHaveText('Önce bir seçenek seç.');
  await first.locator('.secenek').nth(1).click();
  await expect(first.getByRole('alert')).toHaveCount(0);
  await first.getByRole('button', { name: 'Kontrol et' }).click();
  await expect(first.locator('.sonuc')).toContainText('Yanlış. Doğru cevap: ff:ff:ff:ff:ff:ff.');
  await first.locator('.secenek').nth(0).click();
  await expect(first.locator('.sonuc')).toHaveCount(0);
  await first.getByRole('button', { name: 'Kontrol et' }).click();
  await expect(first.locator('.sonuc')).toContainText('Doğru.');
});

test.describe('IP başlığı ve parçalama', () => {
  async function open(page: Page) {
    await page.goto('/ip-baslik/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('parçalar, değişen alanlar, alan kartı ve kendin dene', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ip-${i + 1}.png` });
    }
    await bar.nth(3).click();
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(2);
    await expect(page.locator('.tablo-paneli tbody tr').nth(1)).toContainText('185');
    await expect(page.locator('.terminal')).toContainText('offset 1480, flags [+]');

    // Alana tıklayınca açıklaması açılır, klavyeyle de seçilir.
    await page.locator('.sahne [data-id="offset"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Fragment Offset');
    await expect(page.locator('.panel.bilgi')).toContainText('8 baytlık');
    await page.locator('.sahne [data-id="ttl"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('TTL');

    // Çözümlü sorudaki değerler: dört parça, son parçanın offset değeri 183.
    await openTab(page, 'Kendin dene');
    const inputs = page.locator('.sayi-formu input');
    await inputs.nth(0).fill('1820');
    await inputs.nth(1).fill('510');
    await page.locator('.deneme button[type=submit]').click();
    await expect(bar).toHaveCount(7);
    await closeSheet(page);
    await bar.nth(5).click();
    await expect(page.locator('.tablo-paneli tbody tr').nth(3)).toContainText('356');
    await expect(page.locator('.tablo-paneli tbody tr').nth(3)).toContainText('183');

    await openTab(page, 'Kendin dene');
    await inputs.nth(1).fill('60');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('MTU 68 ile 65535');
    await expect(inputs.nth(1)).toHaveAttribute('aria-invalid', 'true');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const width = Number((await page.locator('.baslik-sahne svg').getAttribute('viewBox'))?.split(' ')[2]);
    expect(width).toBe(info.project.name === 'telefon' ? 350 : 680);
  });

  // Karar kaydı 002: çubukta bir parçaya tıklayınca MTU, parça sayısı bir artacak ya da azalacak şekilde değişir.
  test('çubuktan MTU değişir, parça sayısı artar', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(1).click();
    await page.getByRole('button', { name: '2. parça, 1480 B' }).click();
    await expect(page.locator('.bilgi h3')).toHaveText('2. parça, 1480 B');
    await noViolations(page);
    await expect(page.getByRole('button', { name: "MTU'yu 2012 yap, 2 parça olsun" })).toBeVisible();
    await page.getByRole('button', { name: "MTU'yu 1340 yap, 4 parça olsun" }).click();
    await expect(page.locator('.deney-notu')).toContainText('boy=4000;mtu=1340');
    await expect(page.locator('.adim-cubugu button')).toHaveCount(7);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(2).click();
    await page.locator('.sahne [data-id="flags"]').click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('OSI modeli', () => {
  async function open(page: Page) {
    await page.goto('/osi/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('yedi katman, TLS kaydı, katman kartında cihaz', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(14);
    for (let i = 0; i < 14; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/osi-${i + 1}.png` });
    }
    const blocks = page.locator('.sahne [data-id^="blok-"]');
    await bar.nth(1).click();
    await expect(page.locator('.sahne [data-id="blok-tls"]')).toBeVisible();
    await expect(page.locator('.sahne [data-id="blok-http"]')).toHaveCount(0);
    await bar.nth(5).click();
    await expect(blocks).toHaveCount(5);
    await expect(page.locator('.wireshark h3')).toContainText('151 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Transport Layer Security, TLSv1.3 Record Layer');
    await expect(page.locator('.ws-agac')).not.toContainText('GET / HTTP/1.1');
    await page.locator('.sahne [data-id="gonderen-bag"]').click();
    await expect(page.locator('.panel.bilgi')).toContainText('Switch bu katmanda çalışır');
    await page.locator('.sahne [data-id="gonderen-fiziksel"]').click();
    await expect(page.locator('.panel.bilgi')).toContainText('Hub ve tekrarlayıcı bu katmanda çalışır');
    await bar.nth(13).click();
    await expect(page.locator('.sahne [data-id="blok-http"]')).toBeVisible();
    await expect(page.locator('.terminal').first()).toContainText('$ curl -v --http1.1 --cacert ca.pem https://192.168.1.50/');
  });

  test('sunum katmanında TLS kapanınca yalnızca o katman değişir, IPv6 da seçilebilir', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(5).click();
    await page.locator('.sahne [data-id="blok-tls"]').click();
    await expect(card.locator('h3')).toHaveText('TLS kaydı');
    await page.getByRole('button', { name: 'TLS olmadan gönder, düz HTTP' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 6 / 14');
    // TLS bloğu kalktığı için kart sunum katmanına geçer; düğme geri açmayı önerir.
    await expect(card.locator('h3')).toHaveText('Sunum, Gönderen');
    await expect(page.getByRole('button', { name: 'TLS ile şifrele, HTTPS' })).toBeVisible();
    await expect(page.locator('.sahne [data-id="blok-tls"]')).toHaveCount(0);
    await expect(page.locator('.wireshark h3')).toContainText('129 bayt');
    await expect(page.locator('.ws-agac')).toContainText('GET / HTTP/1.1');

    await page.locator('.sahne [data-id="blok-ip"]').click();
    await page.getByRole('button', { name: 'IPv6 kullan' }).click();
    await expect(card.locator('h3')).toHaveText('IPv6 başlığı');
    await noViolations(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/osi-deney-kart.png` });
    await card.locator('.kapat').click();
    await expect(page.locator('.wireshark h3')).toContainText('153 bayt');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/osi-deney.png` });

    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('Adres http ile başladığı için istek şifrelenmez');
    await bar.nth(12).click();
    await expect(page.locator('.aciklama p')).toContainText('İstek şifrelenmeden geldi');

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 13 / 14');
    await expect(page.locator('.aciklama p')).toContainText('şifreli veriyi oturumun anahtarıyla çözer');
  });
});

test.describe('CSMA/CD', () => {
  async function open(page: Page) {
    await page.goto('/csma-cd/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('sekiz adım: iki gönderim çakışır, ikisi de duyar, geri çekilip sırayla gönderir', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    const rows = page.locator('.tablo-paneli tbody tr');
    await expect(rows).toHaveCount(1);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csma-cd-${i + 1}.png` });
    }
    await expect(page.locator('.sahne [data-odak] text')).toHaveText('t = 1076');
    // Şema 1076'da kesilir ama son adım bitince B'nin bitişi ve C'nin alışı da tabloya girer.
    await expect(rows.last()).toContainText('Çerçeveyi eksiksiz alır');
    await expect(rows.last().locator('td').first()).toHaveText('1493,5');
    await expect(page.locator('.tablo-paneli tbody')).toContainText('1431');
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('İki sinyal kablonun 2400. metresinde karşılaşır');
    await expect(page.locator('.sahne polygon.carpisma')).toHaveCount(1);
    await expect(rows.last()).toContainText('k = 1, 512 bit süresi bekler');
    // Kablonun ortasında C'nin bağlantı çizgisi var; kabloya sol ucuna yakın bir yerden tıklanır.
    await page.locator('.sahne [data-id="kablo"]').click({ position: { x: 30, y: 6 } });
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('Ortak kablo');
    await expect(card).toContainText('Sinyal 2500 metreyi 125 bit süresinde geçer.');
    await noViolations(page);
  });

  test('16 baytlık çerçevede A çakışmayı duymaz; 500 metrede duyar; aynı k yine çakıştırır', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(3).click();
    await page.locator('.sahne [data-id="istasyon-a"]').click();
    await expect(card.locator('h3')).toHaveText('A istasyonu');
    await page.getByRole('radio', { name: '16 bayt' }).click();
    await expect(page.getByRole('radio', { name: '16 bayt' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(6);
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 4 / 6');
    await expect(card).toContainText('Çerçeve 16 bayt, göndermesi 128 bit süresi sürer.');
    await noViolations(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csma-cd-deney-kart.png` });
    await card.locator('.kapat').click();
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('A çakışmayı hiç duymaz');
    await expect(page.locator('.aciklama p')).toContainText('en az 2 tau, bu kabloda 250 bit süresi, yani 32 bayt');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csma-cd-deney.png` });

    await page.locator('.sahne [data-id="istasyon-b"]').click();
    await page.getByRole('radio', { name: '500 m', exact: true }).click();
    await page.getByRole('radio', { name: 'A 0, B 0' }).click();
    await expect(bar).toHaveCount(9);
    await card.locator('.kapat').click();
    await bar.nth(5).click();
    await expect(page.locator('.aciklama p')).toContainText('A ile B aynı k\'yi seçtiği için');
    await expect(page.locator('.sahne polygon.carpisma')).toHaveCount(2);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csma-cd-yine.png` });

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(8);
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 6 / 8');
  });
});

test.describe('VLAN ve trunk', () => {
  async function open(page: Page) {
    await page.goto('/vlan/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('dokuz adım: yayın yalnızca VLAN 10 içinde kalır, ping router üzerinden VLAN 20ye geçer', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(9);
    for (let i = 0; i < 9; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(1600);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/vlan-${i + 1}.png` });
    }
    // Trunk'taki yayın: 802.1Q etiketiyle 46 bayt, etiketsiz hali 42 bayt.
    await bar.nth(2).click();
    await expect(page.locator('.sahne [data-id^="paket-"]')).toHaveCount(2);
    await expect(page.locator('.wireshark h3')).toContainText('46 bayt');
    await expect(page.locator('.ws-agac')).toContainText('802.1Q Virtual LAN, PRI: 0, DEI: 0, ID: 10');
    await expect(page.locator('.terminal').first()).toContainText('10   VLAN0010         active    Fa0/1');
    await bar.nth(3).click();
    await expect(page.locator('.wireshark h3')).toContainText('42 bayt');
    await page.locator('.sahne [data-id="trunk"]').click({ position: { x: 20, y: 8 } });
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('SW1 ile SW2 arasındaki trunk');
    await expect(card).toContainText("İzinli VLAN'lar 10, 20. Native VLAN SW1 ucunda 1, SW2 ucunda 1.");
    await noViolations(page);
  });

  test('native VLAN uyuşmazlığında yayın D ye sızar; izinsiz VLAN trunkı geçemez', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="trunk"]').click({ position: { x: 20, y: 8 } });
    await page.getByRole('radiogroup', { name: 'SW1 ucunda native VLAN' }).getByRole('radio', { name: 'VLAN 10' }).click();
    await page.getByRole('radiogroup', { name: 'SW2 ucunda native VLAN' }).getByRole('radio', { name: 'VLAN 20' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(4);
    await noViolations(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/vlan-deney-kart.png` });
    await card.locator('.kapat').click();
    await bar.nth(2).click();
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText("Çerçeve başka VLAN'a sızar");
    await bar.nth(3).click();
    await expect(page.locator('.aciklama p')).toContainText('Yayını alanlar: Router ve D.');
    await page.clock.runFor(1600);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/vlan-sizinti.png` });

    // Trunk yalnızca VLAN 10 taşıyınca B'den D'ye ping SW1'de durur.
    await page.locator('.sahne [data-id="trunk"]').click({ position: { x: 20, y: 8 } });
    await page.getByRole('radio', { name: 'Yalnızca 10' }).click();
    await page.getByRole('radiogroup', { name: 'SW1 ucunda native VLAN' }).getByRole('radio', { name: 'VLAN 1' , exact: true }).click();
    await page.getByRole('radiogroup', { name: 'SW2 ucunda native VLAN' }).getByRole('radio', { name: 'VLAN 1', exact: true }).click();
    await page.locator('.sahne [data-id="b"]').click();
    await expect(card.locator('h3')).toHaveText('B bilgisayarı');
    await page.getByRole('radio', { name: 'Ping D' }).click();
    await card.locator('.kapat').click();
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('Ping isteği D bilgisayarına ulaşamadı.');
    await expect(page.locator('.aciklama p')).toContainText("VLAN 20 trunk'ta izinli değil");

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(9);
  });
});

test.describe('Spanning Tree', () => {
  async function open(page: Page) {
    await page.goto('/spanning-tree/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('dokuz adım: BPDU turları, port rolleri, yayın ağaçtan gider ve bloklu port atar', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(9);
    for (let i = 0; i < 9; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(1600);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/stp-${i + 1}.png` });
    }
    // İlk turda her switch bütün switch portlarından BPDU gönderir: beş kablo, iki yön.
    await bar.nth(1).click();
    await expect(page.locator('.sahne [data-id^="paket-"]')).toHaveCount(10);
    await expect(page.locator('.wireshark h3')).toContainText('52 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Spanning Tree Protocol');
    await bar.nth(5).click();
    await expect(page.locator('.sahne [data-id^="paket-"]')).toHaveCount(2);
    await expect(page.locator('.terminal').first()).toContainText('Gi0/2               Altn BLK 4         128.2    P2p');
    await page.locator('.sahne [data-id="s2-s3"]').click();
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('S2 ile S3 arasındaki çapraz kablo');
    await expect(card).toContainText('S2 ucu designated, S3 ucu bloklu.');
    await noViolations(page);
  });

  test('kablo kopunca ağaç yeniden kurulur, öncelik değişince root değişir, STP kapalıyken yayın fırtınası', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="s1-s3"]').click();
    await page.getByRole('radio', { name: 'Kopuk' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(card).toContainText('Kablo kopuk.');
    await noViolations(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/stp-deney-kart.png` });
    await card.locator('.kapat').click();
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('B onu tek kopya olarak aldı');
    await page.clock.runFor(1600);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/stp-kopuk.png` });

    // S4'ün önceliği 4096 olunca root S4 olur.
    await page.locator('.sahne [data-id="s4"]').click();
    await expect(card.locator('h3')).toHaveText("S4 switch'i");
    await page.getByRole('radio', { name: '4096' }).click();
    await expect(card).toContainText('Bu switch root');
    await card.locator('.kapat').click();

    // STP kapalı: kurulum ve altı fırtına dalgası.
    await page.locator('.sahne [data-id="s1"]').click();
    await page.getByRole('radio', { name: 'Kapalı' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(7);
    await bar.nth(4).click();
    await page.clock.runFor(1600);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/stp-firtina.png` });
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('yayın fırtınası');
    await expect(page.locator('.terminal').first()).toContainText('No spanning tree instance exists.');

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(9);
  });
});

test.describe('Kablosuz LAN ve CSMA/CA', () => {
  async function open(page: Page) {
    await page.goto('/csma-ca/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('on adım: DIFS ve backoff, RTS ile NAV, gizli C CTS ile susar, üç çerçeve de ulaşır', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(10);
    for (let i = 0; i < 10; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(1700);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csmaca-${i + 1}.png` });
    }
    // A'nın el sıkışması: RTS ve CTS çizelgede, Wireshark'ta CTS'in Duration alanı.
    await bar.nth(2).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.sahne [data-id^="cerceve-"]')).toHaveCount(2);
    await openTab(page, 'Wireshark');
    await expect(page.locator('.wireshark h3')).toContainText('10 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Duration: 324 microseconds');
    await closeSheet(page);
    await page.locator('.sahne [data-id="c"]').click();
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('C istasyonu');
    await expect(card).toContainText('Şu an: NAV');
    await noViolations(page);
    await card.locator('.kapat').click();
    // RTS çerçevesine tıklanınca kartta 802.11 katmanı görünür.
    await page.locator('.sahne [data-id="cerceve-0"]').click();
    await expect(card).toContainText('IEEE 802.11 Request-to-send');
    await card.locator('.kapat').click();
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('1464 µs');
  });

  test('RTS/CTS kapalıyken gizli istasyonlar çarpışır, C yakındayken çarpışma olmaz, kayıp ACK yeniden denenir', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="ap"]').click();
    await expect(card.locator('h3')).toHaveText('Erişim noktası');
    await page.getByRole('radio', { name: 'Kapalı' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(13);
    await bar.nth(2).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('A ve C');
    await expect(page.locator('.aciklama p')).toContainText('Gizli istasyon sorunu budur.');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csmaca-carpisma.png` });
    await noViolations(page);
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('toplam süre 3000 µs');

    // C, A'nın menziline taşınınca hiç çarpışma olmaz.
    await page.locator('.sahne [data-id="c"]').click();
    await page.getByRole('radio', { name: "A'nın menzili içinde" }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(7);
    await bar.nth(2).click();
    await page.clock.runFor(1700);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csmaca-yakin.png` });

    // A'nın ilk ACK'i bozulur: A yeniden dener, AP kopyayı tanır.
    await page.locator('.sahne [data-id="a"]').click();
    await page.getByRole('radio', { name: 'Kaybolur' }).click();
    await card.locator('.kapat').click();
    await bar.nth(2).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama p')).toContainText('ACK A istasyonuna bozuk ulaştı');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/csmaca-ack.png` });
    await bar.nth(4).click();
    await expect(page.locator('.aciklama p')).toContainText('kopyayı atar');

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(10);
  });
});

test.describe('BGP', () => {
  async function open(page: Page) {
    await page.goto('/bgp/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('sekiz adım: UPDATE turları, AS64505 router kimliğiyle seçer, ping önek sahibine varır', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(1700);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/bgp-${i + 1}.png` });
    }
    // İkinci turda iki UPDATE gider; Wireshark AS_PATH ve NLRI alanlarını gösterir.
    await bar.nth(2).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.sahne [data-id^="paket-"]')).toHaveCount(2);
    await openTab(page, 'Wireshark');
    await expect(page.locator('.wireshark h3')).toContainText('105 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Path Attribute - AS_PATH: 64501 64500');
    await closeSheet(page);
    await page.locator('.sahne [data-id="as4"]').click();
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('Büyük sağlayıcı AS64503');
    await expect(card).toContainText('AS64501 üzerinden');
    await expect(card).toContainText('İki eş birbirini aynı anda öne alamaz');
    // Zaten seçili ayara basmak deneyi başlatmaz.
    await page.getByRole('radio', { name: 'İlişkiye göre' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(4).click();
    await expect(page.locator('.aciklama p')).toContainText('Küçük olan AS64503 kazanır');
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('*>  203.0.113.0/24     10.0.6.1');
    await closeSheet(page);
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('203.0.113.10 adresli sunucu yanıt verir');
  });

  test('LOCAL_PREF yolu değiştirir, /25 duyuru trafiği kaçırır, kopan bağlantıdan sonra ağ yeniden yakınsar', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="as6"]').click();
    await expect(card.locator('h3')).toHaveText('Kullanıcının ağı AS64505');
    await page.getByRole('radio', { name: 'AS64504' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(8);
    await bar.nth(4).click();
    await expect(page.locator('.aciklama p')).toContainText('Önce LOCAL_PREF karşılaştırılır');
    await bar.last().click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('Ping AS64500 ağına varır');

    // AS64502 öneki /25 ile duyurur; ping ona gider.
    await page.locator('.sahne [data-id="as3"]').click();
    await page.getByRole('radio', { name: '203.0.113.0/25 duyur' }).click();
    await card.locator('.kapat').click();
    // Dar önek dört turda önek sahibine kadar yayılır: başlangıç, üç tur, dört tur, seçim ve iki ping adımı.
    await expect(bar).toHaveCount(11);
    await bar.last().click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('Ping AS64502 ağına kaçırıldı');
    await expect(page.locator('.aciklama p')).toContainText('RPKI');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/bgp-ele-gecirme.png` });
    await noViolations(page);

    // AS64501 ile AS64503 arasındaki bağlantı yakınsamadan sonra kopar.
    await page.locator('.sahne [data-id="as2-as4"]').click();
    await page.getByRole('radio', { name: 'Yakınsamadan sonra kopar' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(12);
    await bar.nth(4).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('AS64501 ile AS64503 arasındaki bağlantı kopar');
    await bar.nth(5).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama p')).toContainText('AS64503, 203.0.113.0/24 önekini geri çeker');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/bgp-kopma.png` });

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(8);
  });
});

test.describe("IPv6'ya geçiş", () => {
  test('yedi adım: DNS iki kaydı verir, SYN 6in4 tünelinden geçer, Hop Limit tünelde azalmaz', async ({ page }, info) => {
    await openTopic(page, 'ipv6-gecis');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(1700);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ipv6-gecis-${i + 1}.png` });
    }
    // Tüneldeki paket: dış IPv4 başlığının protokolü 41, iç Hop Limit 63'te kalır.
    await bar.nth(4).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama p')).toContainText('protokol alanı 41');
    await openTab(page, 'Wireshark');
    await expect(page.locator('.wireshark h3')).toContainText('98 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Protocol: IPv6 (41)');
    await expect(page.locator('.ws-agac')).toContainText('Time to Live: 62');
    await expect(page.locator('.ws-agac')).toContainText('Hop Limit: 63');
    await closeSheet(page);
    await bar.last().click();
    await page.clock.runFor(1700);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('* Connected to example.com (2001:db8:b::80) port 443');
    await closeSheet(page);
    // Tünel ucu seçilince terminal o router'ın tünel ayarını gösterir.
    await page.locator('.sahne [data-id="r1"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('R1');
    await noViolations(page);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('root@r1:~# ip tunnel show sit1');
  });

  test('R2 IPv6 öğrenince tünel kısalır, bozuk IPv6 yolunda Happy Eyeballs IPv4 ile bağlanır', async ({ page }, info) => {
    await openTopic(page, 'ipv6-gecis');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="r2"]').click();
    await page.getByRole('radio', { name: 'IPv4 ve IPv6' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(7);
    await bar.nth(4).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama p')).toContainText('192.0.2.5');

    await page.locator('.sahne [data-id="sunucu"]').click();
    await page.getByRole('radio', { name: 'AAAA var, IPv6 bozuk' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(8);
    await bar.nth(6).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('Happy Eyeballs');
    await bar.last().click();
    await page.clock.runFor(1700);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('*   Trying 203.0.113.80:443...');
    await expect(page.locator('.terminal')).toContainText('* Connected to example.com (203.0.113.80) port 443');
    await closeSheet(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ipv6-gecis-happy-eyeballs.png` });
    await noViolations(page);

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(7);
  });

  test('yalnız IPv6 istemci NAT64 ile bağlanır, büyük paket Packet Too Big getirir', async ({ page }, info) => {
    await openTopic(page, 'ipv6-gecis');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="sunucu"]').click();
    await page.getByRole('radio', { name: 'IPv6 yok, yalnız A' }).click();
    await card.locator('.kapat').click();
    await page.locator('.sahne [data-id="istemci"]').click();
    await page.getByRole('radio', { name: 'Yalnız IPv6, NAT64 ile' }).click();
    await card.locator('.kapat').click();
    await bar.last().click();
    await page.clock.runFor(1700);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('* IPv6: 64:ff9b::cb00:7150');
    await expect(page.locator('.terminal')).toContainText('* Connected to example.com (64:ff9b::cb00:7150) port 443');
    await closeSheet(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ipv6-gecis-nat64.png` });

    // Çift yığınlı istemci ve derslik ağ: 1500 baytlık paket tünele sığmaz.
    await page.getByRole('button', { name: 'Derse dön' }).click();
    await page.locator('.sahne [data-id="istemci"]').click();
    await page.getByRole('radio', { name: '1500 baytlık paket' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(10);
    await bar.nth(7).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.sahne')).toContainText('1520 bayt');
    await bar.nth(8).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama h2, .aciklama h3').first()).toContainText('Packet Too Big');
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('Internet Control Message Protocol v6');
    await closeSheet(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ipv6-gecis-ptb.png` });
    await bar.last().click();
    await page.clock.runFor(1700);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('mtu 1480');
    await closeSheet(page);
    await noViolations(page);
  });
});

test.describe('Port ve çoğullama', () => {
  test('yedi adım: UDP tek sokete, iki TCP bağlantısı ayrı soketlere gider, kapalı portlar RST ve ICMP döner', async ({ page }, info) => {
    await openTopic(page, 'port-cogullama');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(1700);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/port-cogullama-${i + 1}.png` });
    }
    // B de 50412 portundan bağlanır; sunucuda 443 portunda iki ESTAB soketi olur.
    await bar.nth(3).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.sahne')).toContainText('ESTAB B:50412');
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('198.51.100.20:50412');
    await expect(page.locator('.terminal')).toContainText('198.51.100.10:50412');
    await closeSheet(page);
    await bar.nth(5).click();
    await page.clock.runFor(1700);
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('Flags: 0x014 (RST, ACK)');
    await closeSheet(page);
    await bar.last().click();
    await page.clock.runFor(1700);
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('Type: Destination unreachable (3)');
    await closeSheet(page);
    // İstemci seçilince terminal onun nc ve dig çıktısını gösterir.
    await page.locator('.sahne [data-id="a"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İstemci A');
    await noViolations(page);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('nc: connect to 203.0.113.80 port 8080 (tcp) failed: Connection refused');
  });

  test('tek portluk aralıkta ikinci TCP bağlantısı kurulamaz; durdurulan servis portunu kapatır', async ({ page }, info) => {
    await openTopic(page, 'port-cogullama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="a"]').click();
    await page.getByRole('radio', { name: 'Yalnız 50412' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await card.locator('.kapat').click();
    await page.locator('.sahne [data-id="b"]').click();
    await page.getByRole('radio', { name: 'İstemci A, ikinci soket' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(4);
    await bar.nth(2).click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama p')).toContainText('Cannot assign requested address');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/port-cogullama-tek-port.png` });

    await page.locator('.sahne [data-id="nginx"]').click();
    await page.getByRole('radio', { name: 'Durduruldu' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(3);
    await bar.last().click();
    await page.clock.runFor(1700);
    await expect(page.locator('.aciklama p')).toContainText('RST,ACK');
    await expect(page.locator('.sahne')).toContainText('durduruldu');
    await noViolations(page);

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(bar).toHaveCount(7);
  });
});

test.describe('TCP/IP modeli', () => {
  async function open(page: Page) {
    await page.goto('/tcp-ip/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('iki model yan yana, adımlar katmanları sırayla gezer, kartta karşılık', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tcp-ip-${i + 1}.png` });
    }
    await expect(page.locator('.sahne [data-id^="osi-"]')).toHaveCount(7);
    await expect(page.locator('.sahne [data-id^="tcpip-"]')).toHaveCount(4);
    await expect(page.locator('.wireshark h3')).toContainText('151 bayt');
    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('OSI\'de sunum katmanının işi olan şifrelemeyi TLS yapar');
    await page.locator('.sahne [data-id="osi-sunum"]').click();
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('Sunum');
    await expect(card).toContainText('Bu işte: TLS');
    await expect(card).toContainText('TCP/IP\'nin uygulama katmanına girer');
  });

  test('ping seçilince taşıma katmanı boş kalır, adımlar ve Wireshark değişir', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="tcpip-tasima"]').click();
    await expect(card).toContainText('Bu işte: TCP');
    await page.getByRole('radio', { name: 'Ping' }).click();
    await expect(page.getByRole('radio', { name: 'Ping' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 3 / 6');
    await expect(card).toContainText('Bu işte bu katmanda ayrı bir protokol çalışmaz.');
    await expect(page.locator('.sahne [data-id="tcpip-tasima"] rect').first()).toHaveAttribute('stroke-dasharray', '5 4');
    await noViolations(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tcp-ip-deney-kart.png` });
    await card.locator('.kapat').click();
    await expect(page.locator('.aciklama p')).toContainText('Bu işte taşıma katmanı boş kalır');
    await expect(page.locator('.wireshark h3')).toContainText('98 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Internet Control Message Protocol');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tcp-ip-deney.png` });
    await bar.nth(3).click();
    await expect(page.locator('.aciklama p')).toContainText('Protocol alanı 1');

    await page.locator('.sahne [data-id="osi-ag"]').click();
    await page.getByRole('radio', { name: 'DNS sorgusu' }).click();
    await expect(card).toContainText('Bu işte: IPv4');
    await card.locator('.kapat').click();
    await expect(page.locator('.aciklama p')).toContainText('Protocol alanı 17, yani içeride UDP var');
    await expect(page.locator('.wireshark h3')).toContainText('71 bayt');

    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 4 / 6');
    await expect(page.locator('.aciklama p')).toContainText('Protocol alanı 6, yani içeride TCP var');
  });
});

test.describe('Kapsülleme', () => {
  async function open(page: Page) {
    await page.goto('/kapsulleme/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('başlıklar eklenir ve soyulur, Wireshark ve kartlar', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(10);
    for (let i = 0; i < 10; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kapsulleme-${i + 1}.png` });
    }
    const blocks = page.locator('.sahne [data-id^="blok-"]');
    await bar.nth(0).click();
    await expect(blocks).toHaveCount(1);
    await expect(page.locator('.wireshark')).toContainText('Bu adımda kabloda çerçeve yok');
    await bar.nth(3).click();
    await expect(blocks).toHaveCount(5);
    await expect(page.locator('.wireshark h3')).toContainText('129 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Hypertext Transfer Protocol');
    await openTab(page, 'Wireshark');
    await page.locator('.ws-agac button', { hasText: 'GET / HTTP/1.1' }).click();
    await expect(page.locator('.ws-not')).toContainText('0d 0a');
    await expect(page.locator('.ws-dokum .secili').first()).toBeVisible();

    await closeSheet(page);
    await page.locator('.sahne [data-id="blok-tcp"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('TCP başlığı');
    await expect(page.locator('.panel.bilgi')).toContainText('20 bayt');
    await bar.nth(7).click();
    await expect(blocks).toHaveCount(3);
    await page.locator('.sahne [data-id="alici-ag"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Ağ, Alıcı');
    await bar.nth(9).click();
    await expect(page.locator('.terminal').nth(1)).toContainText('"GET / HTTP/1.1" 200');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Telefonda kamera veri biriminin bulunduğu yarıya bakar: sonda alıcı tarafı.
    const viewBox = (await page.locator('.sahne svg').getAttribute('viewBox'))?.split(' ').map(Number) ?? [];
    expect(viewBox[2]).toBe(info.project.name === 'telefon' ? 380 : 760);
    if (info.project.name === 'telefon') expect(viewBox[0]).toBe(380);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(3).click();
    await page.locator('.sahne [data-id="blok-ip"]').click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });

  // Kişi bloklardan protokolü değiştirir; adımlar bulunduğu adımdan yeni protokollerle devam eder.
  test('DNS, UDP ve IPv6 seçilince başlıklar, Wireshark, terminaller ve metin değişir', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(3).click();
    await page.locator('.sahne [data-id="blok-tcp"]').click();
    await page.getByRole('button', { name: 'DNS sorgusu gönder, UDP ile' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 4 / 10');
    await expect(card.locator('h3')).toHaveText('UDP başlığı');
    await expect(card).toContainText('8 bayt');
    await expect(page.locator('.wireshark h3')).toContainText('71 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Domain Name System (query)');

    await page.locator('.sahne [data-id="blok-ip"]').click();
    await page.getByRole('button', { name: 'IPv6 kullan' }).click();
    await expect(card.locator('h3')).toHaveText('IPv6 başlığı');
    await expect(card).toContainText('40 bayt');
    await expect(page.locator('.sahne [data-id="blok-ip6"]')).toBeVisible();
    await noViolations(page);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kapsulleme-deney-kart.png` });
    await expect(page.locator('.wireshark h3')).toContainText('91 bayt');
    await expect(page.locator('.ws-agac')).toContainText('Internet Protocol Version 6, Src: 2001:db8:1::10, Dst: 2001:db8:1::50');
    await card.locator('.kapat').click();
    await expect(page.locator('.aciklama p')).toContainText('Çerçeve 95 bayt oldu, bunun 29 baytı veri. Wireshark FCS');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kapsulleme-deney.png` });

    await bar.nth(7).click();
    await expect(page.locator('.aciklama p')).toContainText('Next Header alanı 17, yani UDP dediği için');
    await bar.nth(9).click();
    await expect(page.locator('.terminal').first()).toContainText('$ dig +qr +noedns +noadflag @2001:db8:1::50 example.com');
    await expect(page.locator('.terminal').nth(1)).toContainText('query[A] example.com from 2001:db8:1::10');
    await expect(page.locator('.aciklama p')).toContainText('dnsmasq yalnızca dig programının yazdığı 29 baytlık mesajı görür');

    // Oynarken derse dönülse de kişi o adımda kalır, ders kendiliğinden ilerlemez.
    await bar.nth(7).click();
    await page.getByRole('button', { name: 'Oynat', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Durdur', exact: true })).toHaveCount(1);
    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Durdur', exact: true })).toHaveCount(0);
    await expect(page.locator('.adim-karti .sayac')).toHaveText('Adım 8 / 10');
    await bar.nth(9).click();
    await expect(page.locator('.aciklama p')).toContainText('nginx yalnızca curl programının yazdığı 75 baytlık mesajı görür');
    await expect(page.locator('.terminal').nth(1)).toContainText('"GET / HTTP/1.1" 200');
  });
});

test.describe('Hat kodlama', () => {
  async function open(page: Page) {
    await page.goto('/hat-kodlama/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('dalgalar çizilir, tablo dolar, satır kartı ve kendin dene', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/hat-${i + 1}.png` });
    }
    await bar.nth(0).click();
    await expect(page.locator('.sinyal-sahne polyline')).toHaveCount(1);
    await bar.nth(4).click();
    await expect(page.locator('.sinyal-sahne polyline')).toHaveCount(4);
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(3);
    await expect(page.locator('.tablo-paneli thead')).toContainText('En uzun düz bölüm');
    await expect(page.locator('.tablo-paneli tbody tr').nth(2)).toContainText('11');
    await expect(page.locator('.aciklama')).toContainText('Manchester 11 geçiş yapıyor, NRZ-L 4');

    await page.locator('.sahne [data-id="satir-manchester"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Manchester');
    await expect(page.locator('.panel.bilgi')).toContainText('IEEE 802.3');

    // Çözümlü sorunun dizisi: Manchester 14, NRZ-L 1 geçiş.
    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('1100 0000');
    await page.locator('.deneme button[type=submit]').click();
    await closeSheet(page);
    await bar.nth(4).click();
    await expect(page.locator('.tablo-paneli tbody tr').nth(0)).toContainText('1');
    await expect(page.locator('.tablo-paneli tbody tr').nth(2)).toContainText('14');
    await openTab(page, 'Kendin dene');
    await input.fill('0120');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('Yalnızca 0 ve 1');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const width = Number((await page.locator('.sinyal-sahne svg').getAttribute('viewBox'))?.split(' ')[2]);
    expect(width).toBe(info.project.name === 'telefon' ? 350 : 680);
  });

  // Karar kaydı 002: sinyal sahnesinde bir bite tıklayınca bit çevrilir, dalgalar yeni diziyle çizilir.
  test('sahnede bir bite tıklayınca bit çevrilir', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Bitler, 1. bit, değeri 0' }).click();
    await expect(page.locator('.bilgi h3')).toHaveText('Bitler, 1. bit');
    await noViolations(page);
    await page.getByRole('button', { name: 'Bu biti 1 yap' }).click();
    await expect(page.locator('.deney-notu')).toContainText('11001110');
    await expect(page.getByRole('button', { name: 'Bitler, 1. bit, değeri 1' })).toHaveCount(1);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(4).click();
    await page.locator('.sahne [data-id="satir-nrzi"]').click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('Tıkanıklık kontrolü', () => {
  async function open(page: Page) {
    await page.goto('/tikaniklik-kontrolu/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('grafik adım adım ilerler, kayıplar, kartlar ve kendin dene', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tikaniklik-${i + 1}.png` });
    }
    const dots = page.locator('.grafik-sahne circle.nokta');
    await bar.nth(0).click();
    await expect(dots).toHaveCount(1);
    await bar.nth(3).click();
    await expect(dots).toHaveCount(9);
    await expect(page.locator('.terminal')).toContainText('cwnd:9 ssthresh:6');
    await expect(page.locator('.tablo-paneli tbody tr').nth(2)).toContainText('3 ACK');
    await expect(page.locator('.tablo-paneli tbody tr').nth(2)).toContainText('12 → 9');

    await page.locator('.sahne [data-id="olay-8"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('3 yinelenen ACK');
    await page.locator('.sahne [data-id="lejant-esik"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Yavaş başlangıç eşiği, ssthresh');

    // Çözümlü sorunun değerleri: 8. turda 12, 10. turda 14.
    await openTab(page, 'Kendin dene');
    const inputs = page.locator('.sayi-formu input');
    await inputs.nth(0).fill('16');
    await inputs.nth(1).fill('7');
    await inputs.nth(2).fill('0');
    await page.locator('.deneme button[type=submit]').click();
    await closeSheet(page);
    await bar.nth(3).click();
    await expect(page.locator('.terminal')).toContainText('cwnd:12 ssthresh:9');
    await openTab(page, 'Kendin dene');
    await inputs.nth(2).fill('10');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('en az 7 tur');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const width = Number((await page.locator('.grafik-sahne svg').getAttribute('viewBox'))?.split(' ')[2]);
    expect(width).toBe(info.project.name === 'telefon' ? 350 : 680);
  });

  // Karar kaydı 002: kaybın olduğu tura tıklayınca kayıp kaldırılır, olmayan tura tıklayınca kayıp eklenir.
  test('sahnede bir tura tıklayınca kayıp kalkar ya da eklenir', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').last().click();
    await page.getByRole('button', { name: /^16\. tur, cwnd \d+$/ }).click();
    await expect(page.locator('.bilgi h3')).toHaveText(/^16\. tur, cwnd \d+$/);
    await page.getByRole('button', { name: '16. turdaki kayıp olmasın' }).click();
    await expect(page.locator('.deney-notu')).toContainText('zaman=0');
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.sahne [data-id^="olay-"]')).toHaveCount(1);
    // 1. tur 8. turdaki kayıptan 7 tur uzakta; zaman aşımı oraya konabilir.
    await page.getByRole('button', { name: /^1\. tur, cwnd \d+$/ }).click();
    await page.getByRole('button', { name: '1. turda zaman aşımı olsun' }).click();
    await expect(page.locator('.deney-notu')).toContainText('esik=8;ack=8;zaman=1');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(5).click();
    await page.locator('.sahne [data-id="olay-16"]').click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('DHCP', () => {
  async function open(page: Page) {
    await page.goto('/dhcp/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('dört mesaj, yenileme, Wireshark seçenekleri ve kartlar', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/dhcp-${i + 1}.png` });
    }
    await bar.nth(1).click();
    await expect(page.locator('.ws-agac')).toContainText('Src: 0.0.0.0, Dst: 255.255.255.255');
    await expect(page.locator('.ws-agac')).toContainText('Option: (53) DHCP Message Type (Discover)');
    await bar.nth(2).click();
    await expect(page.locator('.ws-agac')).toContainText('Dst: 192.168.1.23');
    await expect(page.locator('.ws-agac')).toContainText('Option: (51) IP Address Lease Time (86400s)');
    await openTab(page, 'Wireshark');
    await page.locator('.ws-agac button', { hasText: 'Bootp flags' }).click();
    await expect(page.locator('.ws-not')).toContainText('tek hedefli');
    await expect(page.locator('.terminal').first()).toContainText('DHCPOFFER of 192.168.1.23 from 192.168.1.1');

    await closeSheet(page);
    await page.locator('.sahne [data-id="ok-offer"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('DHCP Offer');
    await bar.nth(4).click();
    await page.locator('.sahne [data-id="durum-bound"]').click();
    await expect(page.locator('.panel.bilgi')).toContainText('T1');
    await page.locator('.sahne [data-id="sunucu"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText("Ev router'ı");
    await bar.nth(5).click();
    await expect(page.locator('.terminal').nth(1)).toContainText('inet 192.168.1.23/24');
    await expect(page.locator('.wireshark')).toContainText('Bu adımda kabloda çerçeve yok');
    await bar.nth(7).click();
    await expect(page.locator('.ws-agac')).toContainText('Client IP address: 192.168.1.23');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(3).click();
    await page.locator('.sahne [data-id="ok-request"]').click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('UDP', () => {
  async function open(page: Page) {
    await page.goto('/udp/');
    await page.locator('.oynatici').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }

  test('sorgu, cevap, kayıp ve uygulamanın yeniden sorması', async ({ page }, info) => {
    await open(page);
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(150);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/udp-${i + 1}.png` });
    }
    await bar.nth(1).click();
    await expect(page.locator('.ws-agac')).toContainText('User Datagram Protocol, Src Port: 53211, Dst Port: 53');
    await expect(page.locator('.ws-agac')).toContainText('Length: 37');
    await expect(page.locator('.ws-agac')).toContainText('example.com: type A, class IN');
    await bar.nth(3).click();
    // Kaybolan sorgunun okunun ucunda çarpı vardır, ok hedefe varmaz.
    await expect(page.locator('.sahne [data-id="ok-kayip"] path')).toHaveCount(1);
    await expect(page.locator('.terminal').nth(1)).toContainText('11358+ A? www.example.com. (33)');
    await bar.nth(4).click();
    await expect(page.locator('.terminal').first()).toContainText('timed out');
    await page.locator('.sahne [data-id="ok-kayip"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kaybolan sorgu');
    await bar.nth(6).click();
    await expect(page.locator('.ws-agac')).toContainText('addr 203.0.113.10');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await open(page);
    await page.locator('.adim-cubugu button').nth(4).click();
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

// Sıra şeması konuları: her adımın görüntüsü, ilgili kontroller ve erişilebilirlik taraması.
async function openTopic(page: Page, slug: string) {
  await page.goto(`/${slug}/`);
  await page.locator('.oynatici').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
}

async function shootSteps(page: Page, prefix: string, count: number, project: string) {
  const bar = page.locator('.adim-cubugu button');
  await expect(bar).toHaveCount(count);
  for (let i = 0; i < count; i++) {
    await bar.nth(i).click();
    await page.clock.runFor(150);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${project}/${prefix}-${i + 1}.png` });
  }
  return bar;
}

// Bit ızgarasında değiştirilebilen hücreler 24 pikselden küçüktür; 24 bitlik bir satır o boyda sahneye sığmaz.
// WCAG 2.5.8'in eşdeğer kontrol istisnası: aynı değişiklik Kendin dene kutusundan yapılabilir. Yalnızca bu hücreler
// hedef boyu kuralından ayrılır, diğer bütün kurallar onlar için de denetlenir.
const smallBitCell = (v: { id: string }, n: { html: string }) => v.id === 'target-size' && n.html.startsWith('<button') && n.html.includes(' degisir');

async function noViolations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const violations = result.violations
    .map((v) => ({ id: v.id, nodes: v.nodes.filter((n) => !smallBitCell(v, n)) }))
    .filter((v) => v.nodes.length > 0);
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('HTTP', () => {
  test('el sıkışma, iki istek aynı bağlantıdan, HTTP satırları', async ({ page }, info) => {
    await openTopic(page, 'http');
    const bar = await shootSteps(page, 'http', 8, info.project.name);
    await bar.nth(3).click();
    await expect(page.locator('.ws-agac')).toContainText('Hypertext Transfer Protocol');
    await expect(page.locator('.ws-agac')).toContainText('GET /index.html HTTP/1.1\\r\\n');
    await expect(page.locator('.ws-agac')).toContainText('Flags: PSH, ACK');
    await bar.nth(4).click();
    await expect(page.locator('.ws-agac')).toContainText('Content-Length: 65\\r\\n');
    await bar.nth(5).click();
    await expect(page.locator('.terminal')).toContainText('Re-using existing connection');
    await page.locator('.sahne [data-id="ok-get-2"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('GET isteği, logo.svg');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'http');
    await page.locator('.adim-cubugu button').nth(4).click();
    await noViolations(page);
  });
});

test.describe('Güvenilir iletim', () => {
  test('kaybolan segment, kaybolan ACK, yeniden gönderim ve kopya', async ({ page }, info) => {
    await openTopic(page, 'guvenilir-iletim');
    const bar = await shootSteps(page, 'rdt', 9, info.project.name);
    await bar.nth(2).click();
    await expect(page.locator('.sahne [data-id="ok-d2"] path')).toHaveCount(1);
    await bar.nth(3).click();
    // Aynı segment tcpdump'ta iki kez görünür.
    await expect(page.locator('.terminal pre span', { hasText: 'seq 101:201' })).toHaveCount(2);
    await bar.nth(6).click();
    await expect(page.locator('.sahne [data-id="ok-a3"] path')).toHaveCount(1);
    await bar.nth(8).click();
    await expect(page.locator('.terminal pre span', { hasText: 'ack 301' })).toHaveCount(1);
    await page.locator('.sahne [data-id="ok-a3r"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Yinelenen ACK 301');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'guvenilir-iletim');
    await page.locator('.adim-cubugu button').nth(7).click();
    await noViolations(page);
  });
});

test.describe('Akış kontrolü', () => {
  test('pencere dolar, sıfır pencere, yoklama ve güncelleme', async ({ page }, info) => {
    await openTopic(page, 'akis-kontrolu');
    const bar = await shootSteps(page, 'akis', 7, info.project.name);
    await bar.nth(2).click();
    await expect(page.locator('.ws-agac')).toContainText('Window: 0');
    await bar.nth(5).click();
    await expect(page.locator('.ws-agac')).toContainText('Window: 200');
    await expect(page.locator('.terminal')).toContainText('ack 201, win 200, length 0');
    await page.locator('.sahne [data-id="tampon-1"]').click();
    await expect(page.locator('.panel.bilgi')).toContainText('Pencere 0');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'akis-kontrolu');
    await page.locator('.adim-cubugu button').nth(3).click();
    await noViolations(page);
  });
});

test.describe('MAC adresi ve Ethernet çerçevesi', () => {
  test('alanlar sırayla, dolgu, FCS ve kendin dene', async ({ page }, info) => {
    await openTopic(page, 'mac-ethernet');
    const bar = await shootSteps(page, 'ethernet', 7, info.project.name);
    await bar.nth(1).click();
    await expect(page.locator('.baslik-sahne')).toContainText('3c:52:82:1a:9e:07');
    await page.locator('.sahne [data-id="type"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Type');
    await bar.nth(4).click();
    await expect(page.locator('.baslik-sahne')).toContainText('39 B');
    await bar.nth(6).click();
    await expect(page.locator('.tablo-paneli tbody tr').last()).toContainText('72');
    await expect(page.locator('.aciklama')).toContainText('64 bayt');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('Ağ katmanı, bağ katmanı ve fiziksel katman');
    await page.locator('.deneme button[type=submit]').click();
    await closeSheet(page);
    await bar.nth(4).click();
    await expect(page.locator('.tablo-paneli tbody')).toContainText('Padding0');
    await expect(page.locator('.aciklama')).toContainText('Veri 46 bayt');
    await openTab(page, 'Kendin dene');
    await input.fill('');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('boş veri');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  // Karar kaydı 002: çubukta dolguya tıklayınca veri 46 bayta tamamlanır, FCS'ye tıklayınca verinin bir karakteri değişir.
  test('çubuktan dolgu kaldırılır, FCS için karakter değişir', async ({ page }) => {
    await openTopic(page, 'mac-ethernet');
    await page.getByRole('button', { name: 'Dolgu, 39 B' }).click();
    await expect(page.locator('.bilgi h3')).toHaveText('Dolgu, 39 B');
    await noViolations(page);
    await page.getByRole('button', { name: 'Veriyi noktayla 46 bayta tamamla' }).click();
    await expect(page.locator('.deney-notu')).toContainText(`Merhaba${'.'.repeat(39)}`);
    await expect(page.locator('.sahne [data-id="cubuk-dolgu"]')).toHaveCount(0);
    await page.locator('.adim-cubugu button').nth(4).click();
    await expect(page.locator('.aciklama')).toContainText('Veri 46 bayt');
    await page.getByRole('button', { name: 'FCS, 4 B' }).click();
    await page.getByRole('button', { name: '1. karakteri L yap' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Lerhaba');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'mac-ethernet');
    await page.locator('.adim-cubugu button').nth(1).click();
    await noViolations(page);
  });
});

test.describe('Soket programlama', () => {
  test('çağrılar şemada, kod satırları vurgulu, segmentler Wireshark ta', async ({ page }, info) => {
    await openTopic(page, 'soket');
    const bar = await shootSteps(page, 'soket', 8, info.project.name);
    await bar.nth(0).click();
    await expect(page.locator('.terminal').first().locator('.vurgu')).toHaveText('srv.listen()');
    await bar.nth(3).click();
    // El sıkışmanın son iki oku aynı adımda art arda çizilir.
    await expect(page.locator('.sahne [data-id="ok-synack"]')).toBeVisible();
    await expect(page.locator('.sahne [data-id="ok-ack"]')).toBeVisible();
    await bar.nth(4).click();
    await expect(page.locator('.ws-agac')).toContainText('Dst Port: 12000');
    await expect(page.locator('.terminal').nth(1).locator('.vurgu')).toHaveText("sock.sendall(b'merhaba\\n')");
    await page.locator('.sahne [data-id="s-accept"]').click();
    await expect(page.locator('.panel.bilgi')).toContainText('yeni bir soket');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'soket');
    await page.locator('.adim-cubugu button').nth(5).click();
    await noViolations(page);
  });
});

test.describe('E-posta', () => {
  test('SMTP konuşması, komut ve cevap art arda, günlük kaydı', async ({ page }, info) => {
    await openTopic(page, 'e-posta');
    const bar = await shootSteps(page, 'eposta', 8, info.project.name);
    await bar.nth(0).click();
    await expect(page.locator('.terminal')).toContainText('10 mx.example.com.');
    await bar.nth(4).click();
    await expect(page.locator('.ws-agac')).toContainText('354 End data with');
    await bar.nth(5).click();
    await expect(page.locator('.ws-agac')).toContainText('Subject: Rapor');
    await expect(page.locator('.ws-agac')).toContainText('Simple Mail Transfer Protocol');
    await bar.nth(6).click();
    await expect(page.locator('.terminal')).toContainText('status=sent');
    await page.locator('.sahne [data-id="ok-rcpt"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('RCPT TO komutu');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'e-posta');
    await page.locator('.adim-cubugu button').nth(5).click();
    await noViolations(page);
  });
});

test.describe('Yönlendirme tablosu', () => {
  test('her satır denenir, farklı bit işaretlenir, en uzun eşleşme seçilir', async ({ page }, info) => {
    await openTopic(page, 'yonlendirme-tablosu');
    const bar = await shootSteps(page, 'yonlendirme', 7, info.project.name);
    await bar.nth(5).click();
    // Ayrılan bit hem hedef satırında hem tablo satırında işaretlenir.
    await expect(page.locator('.bit.fark')).toHaveCount(2);
    await expect(page.locator('.aciklama h2')).toContainText('192.168.1.0/24');
    await bar.nth(6).click();
    await expect(page.locator('.tablo-paneli tbody tr').nth(3)).toContainText('Seçildi');
    await expect(page.locator('.terminal')).toContainText('10.20.30.77 dev eth3 src 10.20.30.1 uid 0');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('10.20.30');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('IPv4');
    await input.fill('8.8.8.8');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await bar.last().click();
    await expect(page.locator('.terminal')).toContainText('via 203.0.113.1 dev eth0');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'yonlendirme-tablosu');
    await page.locator('.adim-cubugu button').nth(5).click();
    await noViolations(page);
  });
});

test.describe('Alt ağlar', () => {
  test('ödünç bitler, alt ağ tablosu ve kendin dene', async ({ page }, info) => {
    await openTopic(page, 'alt-aglar');
    const bar = await shootSteps(page, 'altaglar', 7, info.project.name);
    await bar.nth(1).click();
    await expect(page.locator('.bit.odunc')).toHaveCount(2);
    await expect(page.locator('.aciklama')).toContainText('/26');
    await bar.nth(6).click();
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(4);
    await expect(page.locator('.tablo-paneli tbody tr').nth(1)).toContainText('192.168.10.127');
    await expect(page.locator('.aciklama h2')).toHaveText('Her alt ağda 62 cihaz');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('192.168.10.5/24 4');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('ağ adresi değil');
    await input.fill('172.16.0.0/16 6');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await bar.last().click();
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(6);
    await expect(page.locator('.tablo-paneli tbody tr').last()).toContainText('172.16.160.0/19');
    await expect(page.locator('.aciklama')).toContainText('8190');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'alt-aglar');
    await page.locator('.adim-cubugu button').nth(1).click();
    await noViolations(page);
  });
});

test.describe('Eşlik ve checksum', () => {
  test('eşlik biti, tek ve çift hata, checksum ve alıcının toplamı', async ({ page }, info) => {
    await openTopic(page, 'eslik-checksum');
    const bar = await shootSteps(page, 'checksum', 9, info.project.name);
    await bar.nth(1).click();
    await expect(page.locator('.bit-deger').last()).toHaveText('1');
    await bar.nth(3).click();
    await expect(page.locator('.bit.i-x')).toHaveCount(2);
    await bar.nth(6).click();
    await expect(page.locator('.bit.i-c')).toHaveCount(1);
    await expect(page.locator('.aciklama')).toContainText('en sağına');
    await bar.nth(8).click();
    await expect(page.locator('.bit-deger').last()).toHaveText('0xffff');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('çerçeve');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('8 bayt');
    await input.fill('A');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await expect(page.locator('.adim-cubugu button')).toHaveCount(7);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'eslik-checksum');
    await page.locator('.adim-cubugu button').nth(6).click();
    await noViolations(page);
  });
});

test.describe('CRC', () => {
  test('sıfır ekleme, XOR adımları, kalan ve alıcının kontrolü', async ({ page }, info) => {
    await openTopic(page, 'crc');
    const bar = await shootSteps(page, 'crc', 9, info.project.name);
    await bar.nth(2).click();
    await expect(page.locator('.bit.i-h')).toHaveCount(4);
    await bar.nth(6).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Kalan 011');
    await bar.nth(8).click();
    await expect(page.locator('.bit-deger').last()).toHaveText('000');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('101110 0101');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('ilk biti 1');
    await input.fill('1101011111 10011');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await page.locator('.adim-cubugu button').nth(7).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Kalan 0010');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'crc');
    await page.locator('.adim-cubugu button').nth(3).click();
    await noViolations(page);
  });

  // Karar kaydı 002: sahnede bir bite tıklayıp yolda bozulmasını seçince girdi değişir ve konu o adımdan oynar.
  test('gönderilen bir bit yolda bozulunca alıcı bozulmayı görür', async ({ page }) => {
    await openTopic(page, 'crc');
    await page.locator('.adim-cubugu button').nth(7).click();
    await page.getByRole('button', { name: 'Gönderilen, 4. bit, değeri 1' }).click();
    await expect(page.locator('.bilgi h3')).toHaveText('Gönderilen, 4. bit');
    await noViolations(page);
    await page.getByRole('button', { name: 'Yolda bu bit bozulsun' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Girdi değişti: 101110 1001 4');
    await expect(page.locator('.bit.i-x')).toHaveCount(1);
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toContainText('bozulma görüldü');

    // Aynı bite yeniden tıklamak bozulmayı kaldırır; ilk girdiye dönüş notu da kaldırır.
    await page.getByRole('button', { name: 'Alıcıya gelen, 4. bit, değeri 0' }).click();
    await page.getByRole('button', { name: 'Bu bit bozulmasın' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await expect(page.locator('.aciklama h2')).toHaveText('Alıcının kalanı 000');

    await page.getByRole('button', { name: 'Gönderilen, 1. bit, değeri 1' }).click();
    await page.getByRole('button', { name: 'Yolda bu bit bozulsun' }).click();
    await page.getByRole('button', { name: 'İlk girdiye dön' }).click();
    await expect(page.locator('.deney-notu')).toHaveCount(0);
    await openTab(page, 'Kendin dene');
    await expect(page.locator('.deneme input')).toHaveValue('101110 1001');
  });
});

test.describe('Hamming kodu', () => {
  test('eşlik grupları, bozulan bit ve sendromla düzeltme', async ({ page }, info) => {
    await openTopic(page, 'hamming');
    const bar = await shootSteps(page, 'hamming', 10, info.project.name);
    await bar.nth(0).click();
    await expect(page.locator('.bit.numara')).toHaveCount(7);
    // Yerleşmemiş eşlik bitleri ? gösterir ve tıklanamaz; dört veri biti tıklanabilir.
    await expect(page.locator('button.bit')).toHaveCount(4);
    await bar.nth(4).click();
    await expect(page.locator('.bit-deger').first()).toHaveText('0110011');
    await bar.nth(5).click();
    await expect(page.locator('.bit.i-x')).toHaveCount(1);
    await bar.nth(9).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Sendrom 6');
    await expect(page.locator('.bit-deger').last()).toHaveText('0110011');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('1011 9');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('kod sözcüğünün içinde');
    await input.fill('1011 0');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Sendrom 0');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'hamming');
    await page.locator('.adim-cubugu button').nth(9).click();
    await noViolations(page);
  });
});

test.describe('IPv4 adresi', () => {
  test('sekizliler ikiliğe, maske öneke, adres türü', async ({ page }, info) => {
    await openTopic(page, 'ipv4-adres');
    const bar = await shootSteps(page, 'ipv4', 8, info.project.name);
    await bar.nth(1).click();
    await expect(page.locator('.bit.i-h')).toHaveCount(8);
    await expect(page.locator('.aciklama')).toContainText('128 + 32 + 8 + 4');
    await bar.nth(6).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Önek /20');
    await bar.nth(7).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Özel adres, 172.16.0.0/12');

    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('10.0.0.1 255.0.255.0');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('araya 0 giren');
    await input.fill('8.8.8.8 255.255.255.255');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Genel adres');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'ipv4-adres');
    await page.locator('.adim-cubugu button').nth(2).click();
    await noViolations(page);
  });
});

test.describe('Distance vector', () => {
  test('turlar, yakınsama, maliyet artışı ve sonsuza kadar sayma', async ({ page }, info) => {
    await openTopic(page, 'distance-vector');
    const bar = await shootSteps(page, 'dv', 8, info.project.name);
    await bar.nth(1).click();
    await expect(page.locator('.aciklama h2')).toContainText('1. tur');
    await bar.nth(3).click();
    await expect(page.locator('.sahne')).toContainText('60');
    await bar.nth(7).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Sonsuza kadar sayma, 47 tur');
    await expect(page.locator('.tablo-paneli tbody tr').nth(1)).toContainText('51,z');

    await openTab(page, 'Kendin dene');
    const boxes = page.locator('.sayi-formu input');
    await boxes.nth(3).fill('1');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toHaveCount(0);
    await closeSheet(page);
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toContainText('Yeni yollar');
    await openTab(page, 'Kendin dene');
    await boxes.nth(0).fill('0');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('1 ile 99');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'distance-vector');
    await page.locator('.adim-cubugu button').nth(1).click();
    await noViolations(page);
  });

  test('sahnede x ile y arasındaki bağlantının sonraki maliyeti değişir', async ({ page }) => {
    await openTopic(page, 'distance-vector');
    await page.getByRole('button', { name: 'x ile y arası bağlantı, maliyet 4' }).press('Enter');
    await page.getByRole('button', { name: 'Değişiklikten sonraki maliyeti 59 yap' }).click();
    await expect(page.locator('.deney-notu')).toContainText('yeni=59');
    await page.locator('.adim-cubugu button').nth(3).click();
    await expect(page.locator('.aciklama h2')).toHaveText('x ile y arası artık 59');
  });
});

test.describe('NAT', () => {
  test('üç şerit, kaynak çevirisi, conntrack tablosu ve istenmeyen paket', async ({ page }, info) => {
    await openTopic(page, 'nat');
    const bar = await shootSteps(page, 'nat', 6, info.project.name);
    await bar.nth(2).click();
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('198.51.100.7');
    await expect(page.locator('.ws-agac')).toContainText('40001');
    await closeSheet(page);
    await openTab(page, 'Terminal conntrack');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('[UNREPLIED]');
    await closeSheet(page);
    await bar.nth(4).click();
    await openTab(page, 'Terminal conntrack');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).not.toContainText('[UNREPLIED]');
    await closeSheet(page);
    await bar.nth(5).click();
    await expect(page.locator('.aciklama h2')).toHaveText('İstenmeyen paket atılır');
    await page.locator('.sahne [data-id="router"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText("Ev router'ı");
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'nat');
    await page.locator('.adim-cubugu button').nth(4).click();
    await noViolations(page);
  });
});

test.describe('IPv6 adresi', () => {
  test('uzun yazım, baştaki sıfırlar, :: ve /64', async ({ page }, info) => {
    await openTopic(page, 'ipv6-adres');
    const bar = await shootSteps(page, 'ipv6', 5, info.project.name);
    await bar.nth(2).click();
    await expect(page.locator('.bit.i-c')).toHaveCount(8);
    await expect(page.locator('.aciklama')).toContainText('2001:db8::8:800:200c:417a');
    await bar.nth(3).click();
    await expect(page.locator('.bit.i-h')).toHaveCount(16);
    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('2001:db8::1::2');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('en fazla bir kez');
    await input.fill('fe80::1a2b:3cff:fe4d:5e6f');
    await page.locator('.deneme button[type=submit]').click();
    await closeSheet(page);
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Yerel bağlantı adresi, fe80::/10');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'ipv6-adres');
    await page.locator('.adim-cubugu button').nth(2).click();
    await noViolations(page);
  });

  // Karar kaydı 002: bir haneye tıklayınca o hanenin grubu 0 ya da 1 olur, kısa yazım yeniden hesaplanır.
  test('sahnede bir haneye tıklayınca grubu değişir', async ({ page }) => {
    await openTopic(page, 'ipv6-adres');
    await page.locator('.adim-cubugu button').nth(0).click();
    await page.getByRole('button', { name: 'İlk 64 bit, 9. hane, değeri 0' }).click();
    await expect(page.locator('.bilgi h3')).toHaveText('İlk 64 bit, 9. hane');
    await page.getByRole('button', { name: '3. grubu 1 yap' }).click();
    await expect(page.locator('.deney-notu')).toContainText('2001:0db8:0001:0000');
    // Tek sıfır grubu :: ile kısaltılmaz, kısa yazımda 0 olarak kalır.
    await page.locator('.adim-cubugu button').nth(2).click();
    await expect(page.locator('.bit-sahne')).toContainText('2001:db8:1:0:8:800:200c:417a');
  });
});

test.describe('IPv6 başlığı', () => {
  test('alanlar sırayla, adresler ve karşılaştırma', async ({ page }, info) => {
    await openTopic(page, 'ipv6-baslik');
    const bar = await shootSteps(page, 'ipv6baslik', 9, info.project.name);
    await bar.nth(4).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Payload Length, 15');
    await bar.nth(7).click();
    await expect(page.locator('.baslik-sahne')).toContainText('2001:db8:aaaa:1::10');
    await page.locator('.sahne [data-id="hlim"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hop Limit');
  });

  // Karar kaydı 002: Payload Length alanının kartında anlamın altında veriyi uzatan ve kısaltan düğmeler vardır.
  test('Payload Length alanından veri uzatılır', async ({ page }) => {
    await openTopic(page, 'ipv6-baslik');
    await page.locator('.sahne [data-id="plen"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Payload Length');
    await expect(page.locator('.panel.bilgi')).toContainText('40 baytlık başlığı saymaz');
    await page.getByRole('button', { name: 'Sona bir nokta ekle' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Merhaba.');
    await page.locator('.adim-cubugu button').nth(4).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Payload Length, 16');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'ipv6-baslik');
    await page.locator('.adim-cubugu button').nth(7).click();
    await noViolations(page);
  });
});

test.describe('ICMP ve traceroute', () => {
  test('TTL 1 router da biter, TTL 2 hedefe varır, ICMP eski paketi taşır', async ({ page }, info) => {
    await openTopic(page, 'icmp-traceroute');
    const bar = await shootSteps(page, 'traceroute', 6, info.project.name);
    await bar.nth(2).click();
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('Time-to-live exceeded');
    await closeSheet(page);
    await openTab(page, 'Terminal traceroute');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('1  198.51.100.1');
    await closeSheet(page);
    await bar.nth(4).click();
    await openTab(page, 'Terminal traceroute');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('2  203.0.113.80');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'icmp-traceroute');
    await page.locator('.adim-cubugu button').nth(4).click();
    await noViolations(page);
  });
});

test.describe('Çerçeveleme', () => {
  test('beş 1 den sonra 0, bayraklar ve alıcı', async ({ page }, info) => {
    await openTopic(page, 'cerceveleme');
    const bar = await shootSteps(page, 'cerceveleme', 6, info.project.name);
    await bar.nth(3).click();
    await expect(page.locator('.bit.i-k')).toHaveCount(3);
    await bar.nth(4).click();
    await expect(page.locator('.bit.i-c')).toHaveCount(16);
    await bar.nth(5).click();
    await expect(page.locator('.bit.i-x')).toHaveCount(3);
    await openTab(page, 'Kendin dene');
    const input = page.locator('.deneme input');
    await input.fill('0102');
    await page.locator('.deneme button[type=submit]').click();
    await expect(page.locator('.deneme .hata')).toContainText('0 ve 1');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'cerceveleme');
    await page.locator('.adim-cubugu button').nth(4).click();
    await noViolations(page);
  });
});

test.describe('Akış ve hata kontrolü', () => {
  test('pencere, kayıp, sıra dışı çerçeveler ve geri dönüş', async ({ page }, info) => {
    await openTopic(page, 'akis-hata-kontrolu');
    const bar = await shootSteps(page, 'gobackn', 10, info.project.name);
    await bar.nth(4).click();
    await expect(page.locator('.aciklama h2')).toHaveText('F2 sıra dışı, atılır');
    await bar.nth(9).click();
    await expect(page.locator('.aciklama')).toContainText('ACK 4');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'akis-hata-kontrolu');
    await page.locator('.adim-cubugu button').nth(7).click();
    await noViolations(page);
  });
});

test.describe('Switch MAC tablosu', () => {
  test('boş tablo, öğrenme, taşırma ve tek porta iletim', async ({ page }, info) => {
    await openTopic(page, 'mac-tablosu');
    const bar = await shootSteps(page, 'mactablosu', 8, info.project.name);
    await bar.nth(1).click();
    await openTab(page, 'Terminal Switch');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('a483.e72c.105b    DYNAMIC     Gi0/3');
    await closeSheet(page);
    await bar.nth(4).click();
    await openTab(page, 'Switch MAC tablosu');
    await expect(page.locator('.sekme-icerigi:not([hidden])')).toContainText('3c:52:82:1a:9e:07');
    await closeSheet(page);
    await bar.nth(6).click();
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('Echo (ping) request');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'mac-tablosu');
    await page.locator('.adim-cubugu button').nth(2).click();
    await noViolations(page);
  });
});

test.describe('Hub ve switch', () => {
  test('hub herkese tekrarlar, çakışma olur, switch her çerçeveyi kendi portuna iletir', async ({ page }, info) => {
    await openTopic(page, 'hub-switch');
    const bar = await shootSteps(page, 'hubswitch', 10, info.project.name);
    const box = page.locator('[data-device="switch"]');
    await bar.nth(0).click();
    await expect(box).toHaveAttribute('data-model', 'hub');
    await page.locator('[data-id="switch"]').click();
    const card = page.locator('.panel.bilgi');
    await expect(card.locator('h3')).toHaveText('Hub');
    await expect(card).not.toContainText('kayıt');
    await page.locator('[data-id="switch"]').click();
    await bar.nth(5).click();
    await expect(page.locator('svg text', { hasText: 'çakışma' })).toHaveCount(1);
    await bar.nth(7).click();
    await expect(box).toHaveAttribute('data-model', 'switch');
    await openTab(page, 'Switch MAC tablosu');
    await expect(page.locator('.sekme-icerigi:not([hidden])')).toContainText('Bilgisayar A');
    await closeSheet(page);
    await page.locator('[data-id="switch"]').click();
    await expect(card.locator('h3')).toHaveText('Switch');
    await expect(card).toContainText('4 kayıt');
  });

  test('erişilebilirlik taramasında ihlal yok', async ({ page }) => {
    await openTopic(page, 'hub-switch');
    await page.locator('.adim-cubugu button').nth(5).click();
    await noViolations(page);
  });
});

test.describe('Deney masası', () => {
  // Sahnedeki parça klavyeyle seçilir; telefonda kutunun tam ortasına kablo fişleri denk gelebiliyor.
  async function pick(page: Page, id: string) {
    await page.locator(`[data-id="${id}"]`).focus();
    await page.keyboard.press('Enter');
  }

  // Deneyin son adımına gidilir; adım çubuğunun son düğmesi.
  async function lastStep(page: Page) {
    const bar = page.locator('.adim-cubugu button');
    await bar.last().click();
    return bar;
  }

  test('cihaza tıklayıp ping atınca ders o adımdan deneyle devam eder, derse dönülebilir', async ({ page }, info) => {
    await openTopic(page, 'mac-tablosu');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    await pick(page, 'router');
    await page.locator('.deney').getByRole('button', { name: 'Sunucu', exact: true }).click();
    await expect(page.locator('.deney-notu')).toBeVisible();
    expect(await bar.count()).toBeGreaterThan(8);
    // Yeni zaman çizelgesi oynatıcıya bir effect içinde geçer; bir kare beklenir ki ileri sarma onu kapsasın.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    await page.clock.runFor(400);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/deney-1.png` });
    await lastStep(page);
    await openTab(page, 'Terminal Router');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('64 bytes from 192.168.1.50');
    await closeSheet(page);
    await openTab(page, 'ARP önbellekleri');
    await expect(page.locator('.sekme-icerigi:not([hidden])')).toContainText('192.168.1.50');
    await closeSheet(page);
    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(bar).toHaveCount(8);
    await expect(page.locator('.deney-notu')).toHaveCount(0);
  });

  test('hub ile aynı anda iki ping çakışır, kablo çıkarılınca cevap gelmez', async ({ page }, info) => {
    await openTopic(page, 'hub-switch');
    await pick(page, 'a');
    await page.getByRole('checkbox').check();
    await page.locator('.deney').getByRole('button', { name: 'Bilgisayar B', exact: true }).click();
    await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('button', { name: 'Router', exact: true }).click();
    await expect(page.locator('.deney-liste')).toContainText('Bilgisayar A → Bilgisayar B, Sunucu → Router');
    await page.getByRole('button', { name: 'Hepsini aynı anda gönder' }).click();
    const bar = page.locator('.adim-cubugu button');
    const total = await bar.count();
    // Giriş, gönderim ve çakışma adımları.
    await bar.nth(3).click();
    await expect(page.locator('.aciklama h2')).toHaveText('Çakışma');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/deney-cakisma.png` });
    await lastStep(page);
    await expect(page.locator('.aciklama h2')).toHaveText('Ping başarılı');
    expect(total).toBeGreaterThan(10);

    await clickCable(page, 'kablo-b');
    await page.getByRole('button', { name: 'Kabloyu çıkar' }).click();
    await lastStep(page);
    await expect(page.locator('.aciklama h2')).toHaveText('Kablo çıkarıldı');
    await pick(page, 'a');
    await page.locator('.deney').getByRole('button', { name: 'Bilgisayar B', exact: true }).click();
    await lastStep(page);
    await expect(page.locator('.aciklama h2')).toHaveText('Cevap yok');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/deney-kablo.png` });
  });

  test('kasa hub ile switch arasında değiştirilir', async ({ page }, info) => {
    await openTopic(page, 'arp');
    await pick(page, 'switch');
    await page.getByRole('radio', { name: 'Hub' }).click();
    await lastStep(page);
    await expect(page.locator('[data-device="switch"]')).toHaveAttribute('data-model', 'hub');
    // Telefonda adım değişince kart kapanır; aynı parçaya bir kez dokunmak kartı yeniden açar.
    if (info.project.name === 'telefon') await pick(page, 'switch');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/deney-kasa.png` });
    await expect(page.getByRole('radio', { name: 'Hub' })).toHaveAttribute('aria-checked', 'true');
  });

  test('deney panelinde erişilebilirlik ihlali yok', async ({ page }) => {
    await openTopic(page, 'arp');
    await pick(page, 'a');
    await noViolations(page);
  });
});

test.describe('Sıra şeması deneyi', () => {
  async function pick(page: Page, id: string) {
    await page.locator(`[data-id="${id}"]`).first().focus();
    await page.keyboard.press('Enter');
  }

  test('yöntemi değiştirince konuşma yeniden oynar, bir ok kaybettirilebilir', async ({ page }, info) => {
    await openTopic(page, 'akis-hata-kontrolu');
    const bar = page.locator('.adim-cubugu button');
    const lessonSteps = await bar.count();
    // Derste F0 çizildikten sonra ona tıklanıp kaybettirilir; deney o oktan oynar.
    await bar.nth(1).click();
    await pick(page, 'ok-f0');
    await page.locator('.deney').getByRole('button', { name: 'Bu ok yolda kaybolsun' }).click();
    await expect(page.locator('.deney-notu')).toBeVisible();
    await expect(page.locator('.aciklama h2')).toHaveText('Yolda kayıp');
    await pick(page, 'gonderen');
    await page.locator('.deney').getByRole('radio', { name: 'Selective Repeat' }).click();
    await bar.last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Hepsi onaylandı');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sira-deney-sr.png` });
    await page.getByRole('button', { name: 'Derse dön' }).click();
    await expect(bar).toHaveCount(lessonSteps);
  });

  test('TCP penceresi büyüyünce üç yinelenen onay hızlı yeniden gönderime yol açar', async ({ page }, info) => {
    await openTopic(page, 'guvenilir-iletim');
    await pick(page, 'gonderen');
    await page.locator('.deney').getByRole('radio', { name: '4', exact: true }).first().click();
    if (!(await page.locator('.deney').isVisible())) await pick(page, 'gonderen');
    await page.locator('.deney').getByRole('radiogroup', { name: 'Kaç çerçeve gönderilsin' }).getByRole('radio', { name: '6' }).click();
    if (!(await page.locator('.deney').isVisible())) await pick(page, 'gonderen');
    // Dersteki ikinci kayıp bir ACK'ti; o da kaybolunca yalnızca iki yinelenen onay gelir. Yalnızca seq=101 kaybettirilir.
    await page.locator('.deney').getByRole('button', { name: 'Kayıpları kaldır' }).click();
    const bar = page.locator('.adim-cubugu button');
    await bar.last().click();
    await pick(page, (await page.locator('[data-id$="-d1.1"]').first().getAttribute('data-id')) ?? '');
    await page.locator('.deney').getByRole('button', { name: 'Bu ok yolda kaybolsun' }).click();
    const labels = await bar.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    expect(labels.some((l) => l.includes('Hızlı yeniden gönderim'))).toBe(true);
    const i = labels.findIndex((l) => l.includes('Hızlı yeniden gönderim'));
    await bar.nth(i).click();
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sira-deney-tcp.png` });
    await openTab(page, 'Wireshark');
    await expect(page.locator('.ws-agac')).toContainText('Transmission Control Protocol');
  });

  test('deney panelinde erişilebilirlik ihlali yok', async ({ page }) => {
    await openTopic(page, 'akis-hata-kontrolu');
    await pick(page, 'gonderen');
    await noViolations(page);
  });
});

test.describe('TCP ve UDP deneyi', () => {
  async function pick(page: Page, id: string) {
    await page.locator(`[data-id="${id}"]`).first().focus();
    await page.keyboard.press('Enter');
  }

  test('kapalı porta bağlanınca RST gelir, son ACK kaybolunca TIME-WAIT işe yarar', async ({ page }, info) => {
    await openTopic(page, 'tcp-baglanti');
    await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('radiogroup', { name: 'Sunucuda port 80' }).getByRole('radio', { name: 'Kapalı' }).click();
    const bar = page.locator('.adim-cubugu button');
    await bar.last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Bağlantı reddedilir');
    await openTab(page, 'Terminal nc');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('Connection refused');
    await closeSheet(page);
    await pick(page, 'sunucu');
    await expect(page.locator('.deney')).toBeVisible();
    await page.locator('.deney').getByRole('radiogroup', { name: 'Sunucuda port 80' }).getByRole('radio', { name: 'Dinliyor' }).click();
    await bar.last().click();
    // Son ACK'e tıklanıp kaybettirilir; karşı taraf FIN'i yeniden gönderir.
    await pick(page, (await page.locator('[data-id$="-ackfin-b.1"]').first().getAttribute('data-id')) ?? '');
    await page.locator('.deney').getByRole('button', { name: 'Bu ok yolda kaybolsun' }).click();
    const labels = await bar.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    const i = labels.findIndex((l) => l.includes('TIME-WAIT işe yarar'));
    expect(i).toBeGreaterThan(0);
    await bar.nth(i).click();
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tcp-deney.png` });
  });

  test('UDP kapalı porta ICMP port unreachable döner', async ({ page }, info) => {
    await openTopic(page, 'udp');
    await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('radiogroup', { name: 'Router üzerinde port 53' }).getByRole('radio', { name: 'Kapalı' }).click();
    const bar = page.locator('.adim-cubugu button');
    await bar.last().click();
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/udp-deney.png` });
    await openTab(page, 'Terminal dig');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('connection refused');
  });
});

test('akış kontrolü: uygulama hemen okuyunca pencere sıfırlanmaz, tampon küçülünce sıfırlanır', async ({ page }, info) => {
  await page.goto('/akis-kontrolu/');
  await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  await page.locator('[data-id="alici"]').first().focus();
  await page.keyboard.press('Enter');
  await page.locator('.deney').getByRole('radiogroup', { name: 'Uygulama veriyi' }).getByRole('radio', { name: 'Hemen okur' }).click();
  const bar = page.locator('.adim-cubugu button');
  const labels = await bar.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  expect(labels.some((l) => l.includes('Pencere sıfır'))).toBe(false);
  await bar.last().click();
  await expect(page.locator('.aciklama h2')).toHaveText('Hepsi ulaştı');
  await page.clock.runFor(200);
  await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/akis-deney.png` });
});

test.describe('DHCP ve NAT deneyi', () => {
  async function open(page: Page, slug: string) {
    await page.goto(`/${slug}/`);
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }
  async function pick(page: Page, id: string) {
    await page.locator(`[data-id="${id}"]`).first().focus();
    await page.keyboard.press('Enter');
  }

  test('yenilemede NAK gelince istemci yeni adres alır', async ({ page }, info) => {
    await open(page, 'dhcp');
    await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('radiogroup', { name: 'Yenilemede sunucu' }).getByRole('radio', { name: 'NAK verir' }).click();
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Adres alındı');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/dhcp-deney.png` });
    await openTab(page, 'Terminal dhclient');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('bound to 192.168.1.57');
  });

  test('port yönlendirmesi açılınca dışarıdan gelen bağlantı içeri girer', async ({ page }, info) => {
    await open(page, 'nat');
    await pick(page, 'router');
    await page.locator('.deney').getByRole('radiogroup', { name: 'Port 22 yönlendirmesi' }).getByRole('radio', { name: 'Var' }).click();
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Port yönlendirme');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/nat-deney.png` });
  });
});

test.describe('traceroute ve HTTP deneyi', () => {
  async function open(page: Page, slug: string) {
    await page.goto(`/${slug}/`);
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }
  async function pick(page: Page, id: string) {
    await page.locator(`[data-id="${id}"]`).first().focus();
    await page.keyboard.press('Enter');
  }

  test('router sessiz kalınca traceroute ilk atlamaya yıldız yazar', async ({ page }, info) => {
    await open(page, 'icmp-traceroute');
    await pick(page, 'router');
    await page.locator('.deney').getByRole('radio', { name: 'Sessiz kalır' }).click();
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Hedefe varıldı');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/trace-deney.png` });
    await openTab(page, 'Terminal traceroute');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('1  *');
  });

  test('bağlantı her cevaptan sonra kapanınca ikinci dosya için yeni bağlantı açılır', async ({ page }, info) => {
    await open(page, 'http');
    await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('radio', { name: 'Her cevaptan sonra kapanır' }).click();
    const labels = await page.locator('.adim-cubugu button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    expect(labels.some((l) => l.includes('Yeni bağlantı'))).toBe(true);
    await page.locator('.adim-cubugu button').last().click();
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/http-deney.png` });
  });
});

test.describe('e-posta ve soket deneyi', () => {
  async function open(page: Page, slug: string) {
    await page.goto(`/${slug}/`);
    await page.waitForFunction(() => !document.querySelector('astro-island:has(.oynatici)')?.hasAttribute('ssr'));
  }
  async function pick(page: Page, id: string) {
    await page.locator(`[data-id="${id}"]`).first().focus();
    await page.keyboard.press('Enter');
  }

  test('alıcı yoksa 550 gelir ve ileti geri döner', async ({ page }, info) => {
    await open(page, 'e-posta');
    await pick(page, 'alici');
    await page.locator('.deney').getByRole('radiogroup', { name: 'Alıcı adresi sunucuda' }).getByRole('radio', { name: 'Yok' }).click();
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Geri dönüş iletisi');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/eposta-deney.png` });
  });

  test('UDP soketinde sunucu çalışmıyorsa istemci zaman aşımına düşer', async ({ page }, info) => {
    await open(page, 'soket');
    await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('radio', { name: 'UDP' }).click();
    if (!(await page.locator('.deney').isVisible())) await pick(page, 'sunucu');
    await page.locator('.deney').getByRole('radio', { name: 'Çalışmıyor' }).click();
    await page.locator('.adim-cubugu button').last().click();
    await expect(page.locator('.aciklama h2')).toHaveText('Zaman aşımı');
    await page.clock.runFor(200);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/soket-deney.png` });
    await openTab(page, 'Terminal client.py');
    await expect(page.locator('.sekme-icerigi:not([hidden]) .terminal')).toContainText('TimeoutError');
  });
});

test.describe('Haberleşme modeli', () => {
  test('sekiz adım: mesaj bitlere ve gerilime döner, zayıf gürültüde OK gelir, parazit son biti bozar', async ({ page }, info) => {
    await openTopic(page, 'haberlesme-modeli');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(2300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/haberlesme-modeli-${i + 1}.png` });
    }
    await bar.nth(6).click();
    await page.clock.runFor(2300);
    await expect(page.locator('.sahne')).toContainText('K 0x4B');
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText("$ printf 'OK' | xxd -b");
    await expect(page.locator('.terminal')).toContainText('00000000: 01001111 01001011');
    await closeSheet(page);
    await bar.last().click();
    await page.clock.runFor(2300);
    await expect(page.locator('.sahne')).toContainText('J 0x4A');
    // Alıcı seçilince terminal alıcıdaki baytları gösterir.
    await page.locator('.sahne [data-id="alici"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Alıcı');
    await expect(page.locator('.panel.bilgi')).toContainText('Ters okunan bitler: 16.');
    await noViolations(page);
    await openTab(page, 'Terminal');
    await expect(page.locator('.terminal')).toContainText('00000000: 01001111 01001010');
  });

  test('mesaj kaynaktan değişir, Türkçe harf açık bir hatayla reddedilir; güçlü gürültü mesajı bozar', async ({ page }, info) => {
    await openTopic(page, 'haberlesme-modeli');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="kaynak"]').click();
    const input = page.getByRole('textbox', { name: 'Mesaj' });
    await input.fill('Işık');
    await input.press('Enter');
    await expect(page.getByRole('alert')).toContainText('ş ASCII tablosunda yok');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await noViolations(page);
    await input.fill('Hi');
    await input.press('Enter');
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(card).toContainText('Mesaj Hi, 2 karakter.');
    await card.locator('.kapat').click();
    await page.locator('.sahne [data-id="gurultu"]').click();
    await page.getByRole('radio', { name: 'Güçlü' }).click();
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(7);
    await bar.last().click();
    await page.clock.runFor(2300);
    await expect(page.locator('.aciklama p')).toContainText('Hedef Hi yerine');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/haberlesme-modeli-guclu.png` });
  });
});

test.describe('Analog ve sayısal', () => {
  test('sekiz adım: ses örneklenir, nicemlenir, kodlanır; iki yolun sonunda hatalar karşılaştırılır', async ({ page }, info) => {
    await openTopic(page, 'analog-sayisal');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(2300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/analog-sayisal-${i + 1}.png` });
    }
    await expect(page.locator('.sahne')).toContainText('011');
    await expect(page.locator('.aciklama p')).toContainText('sayısal yolun ortalama hatası 65 mV');
    await openTab(page, 'Ölçümler');
    const table = page.locator('.tablo-paneli table');
    await expect(table.locator('tbody tr')).toHaveCount(8);
    await expect(table.locator('tbody tr').first()).toContainText('144');
    await expect(table.locator('tbody tr').first()).toContainText('100');
    await closeSheet(page);
    await page.locator('.sahne [data-id="adc"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('ADC');
    await expect(page.locator('.panel.bilgi')).toContainText('örnek başına 3 bit, 8 seviye; 24 kbit/s');
    await noViolations(page);
  });

  test('ADC ve hattaki ayarlar deneyi değiştirir: yavaş örnekleme uyarılır, güçlü gürültü bitleri bozar', async ({ page }, info) => {
    await openTopic(page, 'analog-sayisal');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="adc"]').click();
    await page.getByRole('radio', { name: '4 kHz' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(2300);
    await expect(page.locator('.aciklama p')).toContainText('3 kHz tonu için bu yavaş');
    await page.locator('.sahne [data-id="adc"]').click();
    await page.getByRole('radio', { name: '16 kHz' }).click();
    await card.locator('.kapat').click();
    await page.locator('.sahne [data-id="hat-sayisal"]').click();
    await page.getByRole('radio', { name: 'Güçlü' }).click();
    await expect(card).toContainText('en fazla 520 mV gürültü');
    await noViolations(page);
    await card.locator('.kapat').click();
    await expect(bar).toHaveCount(8);
    await bar.last().click();
    await page.clock.runFor(2300);
    await expect(page.locator('.aciklama p')).toContainText('Gürültü toplam 4 biti bozdu');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/analog-sayisal-guclu.png` });
    await openTab(page, 'Ölçümler');
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(16);
    await expect(page.locator('.tablo-paneli tbody tr').nth(1)).toContainText('62,5');
  });
});

test.describe('Bant genişliği, veri hızı ve gecikme', () => {
  test('sekiz adım: altı olay zaman sırasıyla, uydu büyük mesajda önde; süreler tablosu dolar', async ({ page }, info) => {
    await openTopic(page, 'bant-genisligi');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(2500);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/bant-genisligi-${i + 1}.png` });
    }
    await expect(page.locator('.sahne')).toContainText('810 ms');
    await expect(page.locator('.aciklama p')).toContainText('uyduda 20 Mbit/s, fiberde 9,9 Mbit/s');
    await openTab(page, 'Süreler');
    const rows = page.locator('.tablo-paneli tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('400');
    await expect(rows.first()).toContainText('Tamam');
    await expect(rows.last()).toContainText('810');
    await closeSheet(page);
    // Uydu yolu bir üçgen çizer, ortası boştur; parça klavyeyle seçilir.
    await page.locator('.sahne [data-id="hat-uydu"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Uydu bağlantısı');
    await expect(page.locator('.panel.bilgi')).toContainText('Yola aynı anda 12 Mbit sığar.');
    await noViolations(page);
  });

  test('küçük mesajda fiber önde; hızlar eşitlenince fiber her boyda önde kalır', async ({ page }, info) => {
    await openTopic(page, 'bant-genisligi');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="a"]').click();
    await page.getByRole('radio', { name: '10 KB' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(card).toContainText('Mesaj 10 KB, yani 80 kbit.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.last().click();
    await page.clock.runFor(2500);
    await expect(page.locator('.aciklama p')).toContainText('Fiber daha yavaş olduğu halde önde');
    await expect(page.locator('.aciklama p')).toContainText('241,6 ms');
    await expect(page.locator('.sahne')).toContainText('241,6 ms');
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/bant-genisligi-kucuk.png` });
    await page.locator('.sahne [data-id="hat-fiber"]').click();
    await page.getByRole('radio', { name: '100 Mbit/s' }).click();
    await card.locator('.kapat').click();
    await page.locator('.sahne [data-id="uydu"]').click();
    await page.getByRole('radio', { name: '100 Mbit/s' }).click();
    await card.locator('.kapat').click();
    await bar.last().click();
    await page.clock.runFor(2500);
    await expect(page.locator('.aciklama p')).toContainText('İki bağlantının hızı aynı');
  });
});

test.describe('Ağ türleri', () => {
  test('dokuz adım: dört ölçek, Frankfurt yolu ve özet; yol tablosu dolar, ölçeğin parçaları seçilir', async ({ page }, info) => {
    await openTopic(page, 'ag-turleri');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(9);
    // İlk adımda kamera PAN'da; telefon seçilebilir, hedef ayarı onun kartında da çıkar.
    await page.locator('.sahne [data-id="telefon"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Telefon');
    await expect(page.getByRole('radio', { name: 'Frankfurt sunucusu' })).toHaveAttribute('aria-checked', 'true');
    await page.locator('.panel.bilgi .kapat').click();
    for (let i = 0; i < 9; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(2800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ag-turleri-${i + 1}.png` });
    }
    await expect(page.locator('.aciklama p')).toContainText('LAN, MAN, WAN ve LAN');
    await expect(page.locator('.aciklama p')).toContainText('12,62 ms');
    await openTab(page, 'Yol');
    const rows = page.locator('.tablo-paneli tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('40 ns');
    await expect(rows.nth(1)).toContainText('120 µs');
    await expect(rows.nth(2)).toContainText('12,5 ms');
    await closeSheet(page);
    // Özet WAN ölçeğinde; omurga seçilir, ev ölçeğinin parçaları artık seçilemez.
    await expect(page.locator('.sahne [data-id="yonlendirici"]')).toHaveCount(0);
    await page.locator('.sahne [data-id="omurga"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Omurga');
    await page.locator('.sahne [data-id="tur-man"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('MAN, şehir ağı');
    await noViolations(page);
  });

  test('hedef yazıcı olunca yol tek ağda kalır; okul seçilince şehirden çıkmaz', async ({ page }) => {
    await openTopic(page, 'ag-turleri');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="hedef"]').click();
    await page.getByRole('radio', { name: 'Yazıcı' }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(card).toContainText('Yoldaki ağ sayısı: 1.');
    await expect(page.locator('.sahne')).toContainText('Yazıcı');
    await noViolations(page);
    // Dört ölçek, bir yol adımı ve özet.
    await expect(bar).toHaveCount(6);
    await card.locator('.kapat').click();
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('Mesaj tek bir ağda kaldı: LAN. Yol 18 m, 70 ns.');
    await openTab(page, 'Yol');
    await expect(page.locator('.tablo-paneli tbody tr')).toHaveCount(1);
    await expect(page.locator('.tablo-paneli tbody tr')).toContainText('Wi-Fi, Ethernet');
    await closeSheet(page);
    await page.locator('.sahne [data-id="hedef"]').click();
    await page.getByRole('radio', { name: 'Okul sunucusu' }).click();
    await expect(bar).toHaveCount(8);
    await card.locator('.kapat').click();
    await bar.last().click();
    await expect(page.locator('.aciklama p')).toContainText('Paket şehirden çıkmadı');
  });
});

test.describe('Topolojiler', () => {
  test('on bir adım: beş biçim ve kesikler; karşılaştırma tablosu dolu, anahtar seçilir', async ({ page }, info) => {
    await openTopic(page, 'topolojiler');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(11);
    for (let i = 0; i < 11; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3200);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/topolojiler-${i + 1}.png` });
      // Veri yolu kesilince sinyal yansır ve mesaj ulaşmaz.
      if (i === 2) await expect(page.locator('.sahne')).toContainText('yansıma');
      if (i === 6) await expect(page.locator('.sahne')).toContainText('ulaşmadı');
      if (i === 7) await expect(page.locator('.sahne')).toContainText('3 atlama');
    }
    await expect(page.locator('.aciklama p')).toContainText('6 bilgisayarda en çok kabloyu tam örgü ister');
    await openTab(page, 'Karşılaştırma');
    const rows = page.locator('.tablo-paneli tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(4)).toContainText('15');
    await expect(rows.nth(2)).toContainText('Arkası kopar');
    await closeSheet(page);
    await page.locator('.sahne [data-id="anahtar"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Anahtar');
    await noViolations(page);
  });

  test('deney: halkada B kapanınca mesaj ulaşmaz; çift halkada öbür yönden gider; sekiz bilgisayarda örgü 28 kablo', async ({ page }) => {
    await openTopic(page, 'topolojiler');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    // İlk adımda henüz kablo yok; ayarlar gönderen bilgisayarın kartında da çıkar.
    await page.locator('.sahne [data-id="kaynak"]').click();
    await page.getByRole('radio', { name: 'Halka', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await page.getByRole('radio', { name: 'B kapalı' }).click();
    await expect(bar).toHaveCount(4);
    await expect(card).toContainText('A, 5 bilgisayardan 0 tanesine ulaşıyor.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('B kapandı');
    await expect(page.locator('.aciklama p')).toContainText("Mesaj D'ye ulaşamaz.");
    await page.locator('.sahne [data-id="kablolar"]').press('Enter');
    await page.getByRole('radio', { name: 'Çift halka' }).click();
    await page.getByRole('radio', { name: '8', exact: true }).click();
    await expect(card).toContainText('Kablo: 16.');
    await card.locator('.kapat').click();
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('Mesaj yine ulaşır: yol A, H, G, F, E ve D, 5 atlama.');
    await expect(page.locator('.sahne')).toContainText('28');
  });
});

test.describe('İstemci sunucu ve eşler arası', () => {
  test('altı adım: tek istemci, istemci sunucu, eşler arası ve grafik; süreler tablosu dolu, süre çubuğu seçilir', async ({ page }, info) => {
    await openTopic(page, 'istemci-sunucu');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3400);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/istemci-sunucu-${i + 1}.png` });
      if (i === 2) await expect(page.locator('.sahne')).toContainText('1000 s, bitti');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('333 s, bitti');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('F bölü u = 500 s');
    }
    await expect(page.locator('.aciklama p')).toContainText('ses ve görüntü eşler arasında akar');
    await openTab(page, 'Süreler');
    const rows = page.locator('.tablo-paneli tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(2)).toContainText('1000 s');
    await expect(rows.nth(2)).toContainText('333 s');
    await closeSheet(page);
    await page.locator('.sahne [data-id="sure-cs"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İstemci sunucu süresi');
    await noViolations(page);
  });

  test('deney: yirmi alıcıda istemci sunucu 2000 s; eşler hızlı yükleyince eşler arası 222 s ve 9 kat hızlı', async ({ page }) => {
    await openTopic(page, 'istemci-sunucu');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="sunucu"]').click();
    await page.getByRole('radio', { name: '20', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await expect(card).toContainText('İstemci sunucu 2000 s, eşler arası 400 s.');
    await page.getByRole('radio', { name: '24 Mbit/s' }).click();
    await expect(card).toContainText('eşler arası 222 s.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('eşler arası 9 kat hızlı');
    await expect(page.locator('.aciklama p')).toContainText('250 s');
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('2000 s');
  });
});

test.describe('Paket ve devre anahtarlama', () => {
  test('altı adım: kurulum, devre, paketler ve dağılım; tablolar dolu, süre çubuğu seçilir', async ({ page }, info) => {
    await openTopic(page, 'paket-devre-anahtarlama');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/paket-devre-anahtarlama-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('0,5 s, bitti');
      if (i === 2) await expect(page.locator('.sahne')).toContainText('10,5 s, bitti');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('1,5 s, bitti');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('10 üstü %0,042');
    }
    await expect(page.locator('.aciklama p')).toContainText('İnternet paket anahtarlamalıdır');
    // İki tablo sekmesi var; satırlar sekmenin başlığına göre seçilir.
    const rowsOf = (heading: string) => page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: heading }) }).locator('tbody tr');
    await openTab(page, 'Süreler');
    const rows = rowsOf('Süreler');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(3)).toContainText('1,25 s');
    await expect(rows.nth(0)).toContainText('10,5 s');
    await openTab(page, 'Kullanıcılar');
    const users = rowsOf('Kullanıcılar');
    await expect(users.nth(2)).toContainText('%0,042');
    await expect(users.nth(0)).toContainText('sıfır');
    await closeSheet(page);
    await page.locator('.sahne [data-id="sure-paket"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Paket anahtarlama süresi');
    await noViolations(page);
  });

  test('deney: tek pakette 3 s; 50 kullanıcı yüzde 30 etkinken hattın yetmeme olasılığı yüzde 92', async ({ page }) => {
    await openTopic(page, 'paket-devre-anahtarlama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="kaynak"]').click();
    await page.getByRole('radio', { name: '1', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await expect(card).toContainText('Devre 10,5 s, paket 3 s.');
    await page.getByRole('radio', { name: '50', exact: true }).click();
    await page.getByRole('radio', { name: '%30', exact: true }).click();
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('tek paket olarak gider');
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('%92');
    await expect(page.locator('.aciklama p')).toContainText('5 katını');
  });
});

test.describe('Gecikme türleri', () => {
  test('yedi adım: dört gecikme sırayla, toplam ve yoğunluk eğrisi; tablo dolu, gecikme adı seçilir', async ({ page }, info) => {
    await openTopic(page, 'gecikme-turleri');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/gecikme-turleri-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('t = 0,02 ms');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('t = 4,82 ms');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('9,82 ms, vardı');
      if (i === 6) await expect(page.locator('.sahne')).toContainText('%75, 3,6 ms');
    }
    await expect(page.locator('.aciklama p')).toContainText('tampon dolunca paketler düşer');
    // Yoğunluk adımında ağ gizlidir; görünmeyen parçalar seçilemez.
    await expect(page.locator('.sahne [data-id="hat"]')).toBeHidden();
    await openTab(page, 'Gecikmeler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Gecikmeler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(1)).toContainText('3,6 ms');
    await expect(rows.nth(3)).toContainText('Uzaklık');
    await closeSheet(page);
    await page.locator('.sahne [data-id="gecikme-yayilma"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Yayılma gecikmesi');
    await noViolations(page);
  });

  test('deney: 1 Gbit/s ve 10000 km hatta toplam 50,1 ms; 1 km de paket hattan uzun, en büyük pay kuyruk', async ({ page }) => {
    await openTopic(page, 'gecikme-turleri');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="y1"]').click();
    await page.getByRole('radio', { name: '1 Gbit/s', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(6);
    await page.getByRole('radio', { name: '10000 km', exact: true }).click();
    await expect(card).toContainText('Toplam 50,1 ms');
    await page.getByRole('radio', { name: '%90', exact: true }).click();
    await expect(card).toContainText('kuyruk 0,108 ms');
    await noViolations(page);
    await page.getByRole('radio', { name: '1 km', exact: true }).click();
    await card.locator('.kapat').click();
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('Paket hattan uzundur');
    await bar.nth(4).click();
    await expect(page.locator('.aciklama p')).toContainText('En büyük pay kuyruk gecikmesinin');
  });
});

test.describe('İnternet mimarisi', () => {
  test('yedi adım: erişim ağları, doğrudan bağlantı, hiyerarşi, çoklu bağlantı, IXP ve içerik ağı; tablo dolu, IXP seçilir', async ({ page }, info) => {
    await openTopic(page, 'internet-mimarisi');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/internet-mimarisi-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('Doğrudan bağlansalar 6 hat');
      if (i === 2) await expect(page.locator('.sahne')).toContainText('4 bağlantı');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('5 bağlantı');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('3 bağlantı');
      if (i === 5) await expect(page.locator('.sahne')).toContainText('2 bağlantı');
    }
    await expect(page.locator('.aciklama p')).toContainText('İnternetin merkezi yoktur');
    await openTab(page, 'Yollar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yollar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText('Telefon');
    await expect(rows.nth(2)).toHaveAttribute('aria-current', 'true');
    await closeSheet(page);
    await page.locator('.sahne [data-id="ixp"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('IXP, internet değişim noktası');
    await noViolations(page);
  });

  test('deney: hiyerarşide Bölgesel A ile 1. kademe B koparsa yol 5 bağlantıya uzar; öteki bağlantı koparsa yol değişmez', async ({ page }) => {
    await openTopic(page, 'internet-mimarisi');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="erisim"]').press('Enter');
    await page.getByRole('radio', { name: 'Yalnız hiyerarşi', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Yol 4 bağlantı; 4 ücretli, 0 eşleşme.');
    await page.getByRole('radio', { name: 'Bölgesel A ile 1. kademe B', exact: true }).click();
    await expect(card).toContainText('Yol 5 bağlantı; 4 ücretli, 1 eşleşme.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('öteki sağlayıcıdan bulunur');
    await page.locator('.sahne [data-id="erisim"]').press('Enter');
    await page.getByRole('radio', { name: 'Bölgesel A ile 1. kademe A', exact: true }).click();
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('bu yol o bağlantıyı kullanmıyor');
  });
});

test.describe('İletim ortamları', () => {
  test('yedi adım: dört ortam, zayıflama grafiği ve parazit; tablo dolu, ortam seçilir', async ({ page }, info) => {
    await openTopic(page, 'iletim-ortamlari');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/iletim-ortamlari-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('Kayıp 20 dB');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('Kayıp 80,1 dB');
      if (i === 5) await expect(page.locator('.sahne')).toContainText('kablolu alıcının sınırı');
      if (i === 6) await expect(page.locator('.sahne')).toContainText('bozuluyor');
    }
    await expect(page.locator('.aciklama p')).toContainText('aynı banttaki her yayın');
    await bar.nth(5).click();
    // Zayıflama adımında şeritler gizlidir; görünmeyen parçalar seçilemez.
    await expect(page.locator('.sahne [data-id="utp"]')).toBeHidden();
    await openTab(page, 'Ortamlar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Ortamlar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('20 dB');
    await expect(rows.nth(3)).toContainText('80,1 dB');
    await closeSheet(page);
    await bar.nth(3).click();
    await page.locator('.sahne [data-id="fiber"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Fiber optik kablo');
    await noViolations(page);
  });

  test('deney: 1 km de bükümlü çift 9 tekrarlayıcı ister; fırın açılınca yalnız kablosuz bozulur', async ({ page }) => {
    await openTopic(page, 'iletim-ortamlari');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="utp"]').press('Enter');
    await page.getByRole('radio', { name: '1 km', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(6);
    await expect(card).toContainText('1 km yolda kayıp: bükümlü çift 200 dB, koaks 65 dB, fiber 0,4 dB, kablosuz 100 dB.');
    await page.getByRole('radio', { name: 'Fırın', exact: true }).click();
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('9 tekrarlayıcı gerekir');
    await bar.nth(3).click();
    await expect(page.locator('.aciklama p')).toContainText('Mikrodalga fırın 2,45 GHz');
    await bar.nth(5).click();
    await expect(page.locator('.aciklama p')).toContainText('Bozulan yalnız kablosuz bağlantı');
  });
});

test.describe('Seri ve paralel iletim', () => {
  test('altı adım: paralel, seri, kayma, hızlı seri yol ve karşılaştırma; teller tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'seri-paralel');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/seri-paralel-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('Mesaj 200 ns');
      if (i === 2) await expect(page.locator('.sahne')).toContainText('Mesaj 1,6 µs');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('0x0B');
      if (i === 4) {
        await expect(page.locator('.sahne')).toContainText('Mesaj 2 ns');
        await expect(page.locator('.sahne')).toContainText('8 Gbit/s');
      }
      if (i === 5) {
        await expect(page.locator('.sahne')).toContainText('444 MHz');
        await expect(page.locator('.sahne')).toContainText('Seri, 8 Gbit/s');
      }
    }
    await expect(page.locator('.aciklama p')).toContainText('USB ve SATA');
    // Karşılaştırma adımında yazmaçlar gizlidir; görünmeyen parçalar seçilemez.
    await expect(page.locator('.sahne [data-id="gonderen"]')).toBeHidden();
    await bar.nth(3).click();
    await openTab(page, 'Teller');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Teller' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(8);
    await expect(rows.nth(0)).toContainText('Kendi tiki');
    await expect(rows.nth(1)).toContainText('0,675 ns geride');
    await expect(rows.nth(1)).toContainText('Önceki tik');
    await closeSheet(page);
    await page.locator('.sahne [data-id="alici"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Alıcı');
    await noViolations(page);
    // Hızlı seri adımın hızı deneyin saat seçeneklerinde yoktur; kart bunu söyler.
    await page.locator('.panel.bilgi .kapat').click();
    await bar.nth(4).click();
    await page.locator('.sahne [data-id="kablo"]').press('Enter');
    await expect(page.locator('.panel.bilgi')).toContainText('Bu adımın 8 Gbit/s hızı deneyin saat seçeneklerinde yok');
  });

  test('deney: 30 m kabloda 100 MHz paralel yolu bozar; uzun kabloda seri yol öndedir', async ({ page }) => {
    await openTopic(page, 'seri-paralel');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="gonderen"]').press('Enter');
    await page.getByRole('radio', { name: '30 m', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await expect(card).toContainText('10 MHz saatte paralel yol 200 ns, seri yol 1,6 µs sürer. 30 m kabloda paralel yolun sınırı 74,1 MHz.');
    await page.getByRole('radio', { name: '100 MHz', exact: true }).click();
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('komşu tikten okunur');
    await expect(page.locator('.aciklama p')).toContainText('G ve 0x0B');
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('Uzun kabloda seri yol öndedir');
  });
});

test.describe('Senkron ve asenkron iletim', () => {
  test('yedi adım: asenkron çerçeve, kayma, senkron blok, saat kurtarma ve verim; baytlar tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'senkron-asenkron');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/senkron-asenkron-${i + 1}.png` });
      if (i === 1 || i === 2 || i === 5) await expect(page.locator('.sahne')).toContainText('Okunan NET');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('11 bit yanlış');
      if (i === 6) await expect(page.locator('.sahne')).toContainText('%99,9');
    }
    await expect(page.locator('.aciklama p')).toContainText('uzun bloklar için senkron');
    // Verim adımında hat gizlidir; görünmeyen parçalar seçilemez.
    await expect(page.locator('.sahne [data-id="hat"]')).toBeHidden();
    await bar.nth(4).click();
    await openTab(page, 'Baytlar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Baytlar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('01111110');
    await expect(rows.nth(2)).toContainText('01000101');
    await expect(rows.nth(2)).toContainText('00100011');
    await closeSheet(page);
    await page.locator('.sahne [data-id="kayma"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kayma göstergesi');
    await noViolations(page);
  });

  test('deney: üç sıfır baytta saat kurtarma da şaşar; %6 yavaş saat asenkron çerçeveyi bozar', async ({ page }) => {
    await openTopic(page, 'senkron-asenkron');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(5).click();
    await page.locator('.sahne [data-id="hat"]').press('Enter');
    await page.getByRole('radio', { name: '3 sıfır bayt', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await expect(card).toContainText('Alıcının saati %3 yavaşken asenkron yol 0, tek hizalamalı senkron yol 1, saat kurtarmalı yol 1 biti yanlış okur. Asenkron yol en çok %5,26 yavaşlığı kaldırır.');
    await page.getByRole('radio', { name: '%6 yavaş', exact: true }).click();
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('3 bit yanlış okunur');
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('hat kodlama bu yüzden');
  });
});

test.describe('Modülasyon', () => {
  test('yedi adım: taşıyıcı, ASK, FSK, BPSK, QPSK, 16-QAM ve gürültü; semboller tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'modulasyon');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/modulasyon-${i + 1}.png` });
      if (i === 0) await expect(page.locator('.sahne')).toContainText('Taşıyıcı dalga');
      if (i === 1) await expect(page.locator('.sahne')).toContainText('ASK, genlik kaydırma');
      if (i === 5) await expect(page.locator('.sahne')).toContainText('Hız 4 Mbit/s');
      if (i === 6) await expect(page.locator('.sahne')).toContainText('64 sembolden 16 hatalı');
    }
    await expect(page.locator('.aciklama p')).toContainText('Sembol başına bit arttıkça');
    await bar.nth(4).click();
    await openTab(page, 'Semboller');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Semboller' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('-0,707');
    await expect(rows.nth(0)).toContainText('225°');
    await closeSheet(page);
    await page.locator('.sahne [data-id="bilgi"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Bilgi kutusu');
    await noViolations(page);
  });

  test('deney: çok gürültüde 16-QAM 33 sembolde yanılır, BPSK yalnız birinde', async ({ page }) => {
    await openTopic(page, 'modulasyon');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(6).click();
    await page.locator('.sahne [data-id="yildiz"]').press('Enter');
    await page.getByRole('radio', { name: 'Çok', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('16-QAM sembol başına 4 bit taşır, hız 4 Mbit/s. Gürültü çok iken alıcı 64 sembolden 33 tanesini yanlış çözer.');
    await page.getByRole('radio', { name: 'BPSK', exact: true }).click();
    await expect(card).toContainText('BPSK sembol başına 1 bit taşır, hız 1 Mbit/s. Gürültü çok iken alıcı 64 sembolden 1 tanesini yanlış çözer.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('64 sembolün 1 tanesi komşu sembole düşer; 64 bitin 1 biti hatalı.');
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('hız 1 Mbit/s');
    // Deney dalga adımındayken gürültü seçilirse gürültü adımına geçilir.
    await page.locator('.sahne [data-id="yildiz"]').press('Enter');
    await page.getByRole('radio', { name: 'Az', exact: true }).click();
    await expect(bar.nth(1)).toHaveAttribute('aria-current', 'step');
    // FSK'da tablo faz değil frekans gösterir.
    await page.getByRole('radio', { name: 'FSK', exact: true }).click();
    await card.locator('.kapat').click();
    await openTab(page, 'Semboller');
    const table = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Semboller' }) });
    await expect(table.locator('thead')).toContainText('Frekans');
    await expect(table.locator('tbody tr').nth(1)).toContainText('f1');
    await expect(table.locator('tbody tr').nth(1)).not.toContainText('°');
  });
});

test.describe('İletim modları', () => {
  test('altı adım: tek yönlü, yarım çift yönlü, çakışma, tam çift yönlü ve karşılaştırma; çerçeveler tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'iletim-modlari');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/iletim-modlari-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('4 çerçeve gönderilemez');
      if (i === 2) await expect(page.locator('.sahne')).toContainText('Bitiş 9,5 ms, 3 yön değişimi');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('çerçeve bozuldu');
      if (i === 4) await expect(page.locator('.sahne')).toContainText('Bitiş 4 ms');
      if (i === 5) await expect(page.locator('.sahne')).toContainText('Tam çift yönlü hat 2,38 kat hızlı');
    }
    await expect(page.locator('.aciklama p')).toContainText('2,38 kat hızlı biter');
    await bar.nth(2).click();
    await openTab(page, 'Çerçeveler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Çerçeveler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(8);
    await expect(rows.nth(2)).toContainText('B1');
    await expect(rows.nth(2)).toContainText('2,5 ms');
    await expect(rows.nth(2)).toContainText('3,5 ms');
    await closeSheet(page);
    await page.locator('.sahne [data-id="hat"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hat');
    await noViolations(page);
  });

  test('deney: veri ve onay yükünde 2 ms geçiş yarım çift yönlü hattı 12 ms ye uzatır; tek yönlü hatta onaylar gitmez', async ({ page }) => {
    await openTopic(page, 'iletim-modlari');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="a"]').press('Enter');
    await page.getByRole('radio', { name: '6 veri, 2 onay', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText("Yarım çift yönlü hatta 8 çerçevenin 8 tanesi 9 ms'de ulaşır.");
    await page.getByRole('radio', { name: '2 ms', exact: true }).click();
    await expect(card).toContainText("Yarım çift yönlü hatta 8 çerçevenin 8 tanesi 12 ms'de ulaşır.");
    await page.getByRole('radio', { name: 'Tek yönlü', exact: true }).click();
    await expect(card).toContainText("Tek yönlü hatta 8 çerçevenin 6 tanesi 6 ms'de ulaşır.");
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText("B'nin 2 çerçevesi için yol yok");
    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('Yarım çift yönlü hat 12 ms, tam çift yönlü hat 6 ms sürer.');
  });
});

test.describe('Kanal kapasitesi', () => {
  test('altı adım: Nyquist sınırı, daha çok seviye, gürültü, Shannon sınırı ve aşılamayan sınır; sınırlar tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'kanal-kapasitesi');
    const bar = page.locator('.adim-cubugu button');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kanal-kapasitesi-${i + 1}.png` });
      if (i === 1) await expect(page.locator('.sahne')).toContainText('Nyquist, 2 seviye, 6 kbit/s');
      if (i === 2) await expect(page.locator('.sahne')).toContainText('Nyquist, 16 seviye, 24 kbit/s');
      if (i === 3) await expect(page.locator('.sahne')).toContainText('SNR 30 dB');
      if (i === 4) {
        await expect(page.locator('.sahne')).toContainText('Shannon sınırı 29,9 kbit/s');
        await expect(page.locator('.sahne')).toContainText('Hız en çok 24 kbit/s');
      }
      if (i === 5) await expect(page.locator('.sahne')).toContainText('Hız en çok 29,9 kbit/s');
    }
    await expect(page.locator('.aciklama p')).toContainText('hız en çok 29,9 kbit/s olur');
    await openTab(page, 'Sınırlar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Sınırlar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(2)).toContainText('30 dB');
    await expect(rows.nth(2)).toContainText('29,9 kbit/s');
    await expect(rows.nth(2)).toContainText('31');
    await closeSheet(page);
    await page.locator('.sahne [data-id="grafik"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kapasite grafiği');
    await noViolations(page);
  });

  test('deney: Wi-Fi kanalında 20 dB gürültüde 64 seviye Shannon sınırına takılır, hız en çok 133 Mbit/s olur', async ({ page }) => {
    await openTopic(page, 'kanal-kapasitesi');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(4).click();
    await page.locator('.sahne [data-id="seviyeler"]').press('Enter');
    await page.getByRole('radio', { name: 'Wi-Fi, 20 MHz', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('20 MHz kanalda 16 seviyeyle hız en çok 160 Mbit/s olur.');
    await page.getByRole('radio', { name: '20 dB', exact: true }).click();
    await page.getByRole('radio', { name: '64', exact: true }).click();
    await expect(card).toContainText('20 MHz kanalda 64 seviyeyle hız en çok 133 Mbit/s olur.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('en çok 10 seviye ayırt edilir; 64 seviyenin gürültü bantları birbirine karışır');
    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('Nyquist hızı 240 Mbit/s bu sınırı aşar. Seviyeler karışır, hız en çok 133 Mbit/s olur.');
  });
});

test.describe('Gizlilik, bütünlük, erişilebilirlik', () => {
  test('yedi adım: üç saldırı önlemsiz, sonra şifreleme, bütünlük kodu ve yedek sunucu; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'gizlilik-butunluk-erisilebilirlik');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4200);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/gizlilik-butunluk-erisilebilirlik-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Doktor doğru kaydı aldı.');
      if (i === 1) await expect(scene).toContainText('Okudu: Doz 5 mg');
      if (i === 2) await expect(scene).toContainText('Doktor 8 mg yazan kaydı aldı, fark etmedi.');
      if (i === 3) await expect(scene).toContainText('Yanıt veremiyor');
      if (i === 4) await expect(scene).toContainText('Okudu: 7f3a 91c0');
      if (i === 5) await expect(scene).toContainText('Kod tutmadı, doktor kaydı reddetti.');
      if (i === 6) await expect(scene).toContainText('Yedek devrede');
    }
    await expect(page.locator('.aciklama p')).toContainText('Erişilebilirlik korundu');
    await openTab(page, 'Saldırılar ve önlemler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Saldırılar ve önlemler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText('Değiştirme');
    await expect(rows.nth(1)).toContainText('Bütünlük kodu');
    await closeSheet(page);
    await page.locator('.sahne [data-id="saldirgan"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Saldırgan');
    await noViolations(page);
  });

  test('deney: şifreli ama kodsuz kayıt değişince doz fark edilmeden değişir; bütünlük kodu açılınca değişiklik yakalanır', async ({ page }) => {
    await openTopic(page, 'gizlilik-butunluk-erisilebilirlik');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="saldirgan"]').press('Enter');
    await page.getByRole('radio', { name: 'Değiştirme', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await page.getByRole('checkbox', { name: 'Şifreleme', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Şifreleme', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(card).toContainText('Gizlilik korundu, bütünlük bozuldu, erişilebilirlik sağlam.');
    await noViolations(page);
    await page.getByRole('checkbox', { name: 'Bütünlük kodu', exact: true }).click();
    await expect(card).toContainText('Gizlilik korundu, bütünlük korundu, erişilebilirlik sağlam.');
    await page.getByRole('checkbox', { name: 'Bütünlük kodu', exact: true }).click();
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('Şifre çözülünce doz 8 mg çıkar');
    await bar.nth(1).click();
    await expect(page.locator('.aciklama p')).toContainText('Bütünlük bozuldu: kayıt yolda değişti ve bu fark edilmedi.');
    await expect(page.locator('.aciklama p')).toContainText('Gizlilik korundu: şifreleme kaydı okunmaz yaptı.');
  });
});

test.describe('Tehdit, zafiyet ve risk', () => {
  test('yedi adım: tehdit, zafiyet, risk, matris, önlemler ve karar; bant tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'tehdit-zafiyet-risk');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(3900);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/tehdit-zafiyet-risk-${i + 1}.png` });
      if (i === 2) await expect(scene).toContainText('Zafiyet: Yamasız sunucu');
      if (i === 3) await expect(scene).toContainText('Risk = olasılık × etki');
      if (i === 5) {
        await expect(scene).toContainText('20 → 6');
        await expect(scene).toContainText('Önlem: İki adımlı doğrulama');
      }
      if (i === 6) await expect(scene).toContainText('Eşik 6: 3 kabul, 0 azalt');
    }
    await openTab(page, 'Risk bantları');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Risk bantları' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(2)).toContainText('Yüksek');
    await expect(rows.nth(2)).toContainText('10-16');
    await closeSheet(page);
    await page.locator('.sahne [data-id="matris"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Risk matrisi');
    await noViolations(page);
  });

  test('deney: oltalamada önlem kapanınca risk eşiği aşar; olasılık ve eşik değişince karar değişir', async ({ page }) => {
    await openTopic(page, 'tehdit-zafiyet-risk');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(6).click();
    await page.locator('.sahne [data-id="oltalama"]').press('Enter');
    await page.getByRole('checkbox', { name: 'İki adımlı doğrulama', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await expect(card).toContainText('Oltalama: risk 16, kalan risk 16, azaltılmalı.');
    await expect(scene).toContainText('Eşik 6: 2 kabul, 1 azalt');
    await page.getByRole('radiogroup', { name: 'Olasılık' }).getByRole('radio', { name: '2', exact: true }).click();
    await expect(card).toContainText('Oltalama: risk 8, kalan risk 8, azaltılmalı.');
    await page.getByRole('radiogroup', { name: 'Kabul eşiği' }).getByRole('radio', { name: '9', exact: true }).click();
    await expect(card).toContainText('Oltalama: risk 8, kalan risk 8, kabul edilir.');
    await expect(scene).toContainText('Eşik 9: 3 kabul, 0 azalt');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('2. Oltalama: olasılık 2, etki 4; risk 8, orta.');
    await bar.nth(2).click();
    await expect(page.locator('.aciklama p')).toContainText('Üç senaryo da eşiği aşmadı');
  });
});

test.describe('Kimlik doğrulama ve yetkilendirme', () => {
  test('yedi adım: parola, çalınan parola, ikinci adım, yetki ve girişsiz istek; rol tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'kimlik-dogrulama');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kimlik-dogrulama-${i + 1}.png` });
      if (i === 2) {
        await expect(scene).toContainText('Parola: çalıntı');
        await expect(scene).toContainText('Oturum açıldı');
      }
      if (i === 4) {
        await expect(scene).toContainText('Geçmedi');
        await expect(scene).toContainText('Reddedildi');
        await expect(scene).toContainText('Çerez yok');
      }
      if (i === 5) await expect(scene).toContainText('403 Yasak');
      if (i === 6) await expect(scene).toContainText('401 Giriş gerekli');
    }
    await openTab(page, 'Roller ve izinler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Roller ve izinler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText('Editör');
    await expect(rows.nth(1).locator('td')).toHaveText(['Var', 'Var', 'Yok']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="cerez"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Oturum çerezi');
    await noViolations(page);
  });

  test('deney: ikinci adım kapanınca saldırgan girer; yönetici rolüyle kullanıcı siler', async ({ page }) => {
    await openTopic(page, 'kimlik-dogrulama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(4).click();
    await page.locator('.sahne [data-id="giris"]').press('Enter');
    await page.getByRole('checkbox', { name: 'Telefondaki kod', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Giriş: oturum açıldı. Raporu oku: 200 İzin verildi.');
    await expect(scene).toContainText('Oturum açıldı');
    await page.getByRole('radiogroup', { name: 'Hesabın rolü' }).getByRole('radio', { name: 'Yönetici', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'İstenen işlem' }).getByRole('radio', { name: 'Kullanıcı sil', exact: true }).click();
    await expect(card).toContainText('Giriş: oturum açıldı. Kullanıcı sil: 200 İzin verildi.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(4300);
    await expect(scene).toContainText('200 İzin verildi');
    await expect(page.locator('.aciklama p')).toContainText('işlemi aslında saldırgan yapmıştır');
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('İkinci adım kapalı; sunucu yalnız parolaya bakar.');
  });
});

test.describe('Erişim kontrol modelleri', () => {
  test('yedi adım: DAC, paylaşım, MAC, RBAC, ABAC ve ortam; karşılaştırma tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'erisim-kontrol-modelleri');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/erisim-kontrol-modelleri-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('Can: yok');
      if (i === 2) await expect(scene).toContainText('Can: oku');
      if (i === 3) {
        await expect(scene).toContainText('Zorunlu erişim');
        await expect(scene).toContainText('Ali, Can');
      }
      if (i === 4) await expect(scene).toContainText('Satışçı: yok');
      if (i === 6) await expect(scene).toContainText('Yer: ev');
    }
    await openTab(page, 'Modellerin karşılaştırması');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Modellerin karşılaştırması' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(1)).toContainText('SELinux');
    await closeSheet(page);
    await page.locator('.sahne [data-id="kural"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kural');
    await noViolations(page);
  });

  test('deney: MAC etiketini değiştirince okuyan değişir; RBAC terfisi Ece’ye yazma verir', async ({ page }) => {
    await openTopic(page, 'erisim-kontrol-modelleri');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(3).click();
    await page.locator('.sahne [data-id="dosya"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Dosyanın etiketi' }).getByRole('radio', { name: 'Çok gizli', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Bu modelde 0 kişi okur, 0 kişi yazar.');
    await expect(scene).toContainText('Etiket: Çok gizli');
    await page.getByRole('radiogroup', { name: 'Model' }).getByRole('radio', { name: 'RBAC', exact: true }).click();
    await expect(card).toContainText('Bu modelde 2 kişi okur, 1 kişi yazar.');
    await page.getByRole('checkbox', { name: 'Muhasebeci olur', exact: true }).click();
    await expect(card).toContainText('Bu modelde 2 kişi okur, 2 kişi yazar.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await page.clock.runFor(4300);
    await expect(page.locator('.aciklama p')).toContainText('Ece okur, yazar; muhasebeci rolü okuma ve yazma hakkı taşır.');
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('Ece stajyerlikten muhasebeci rolüne geçti.');
  });
});
test.describe('Parola saklama', () => {
  test('altı adım: düz metin, hash, tuz, yavaş hash ve güçlü parola; değerler hesaplanır, parça seçilir', async ({ page }, info) => {
    // Yavaş hash adımı tarayıcıda gerçekten 600000 tur PBKDF2 hesaplar; sahte saat bunu kısaltmaz.
    test.setTimeout(60_000);
    await openTopic(page, 'parola-saklama');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/parola-saklama-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('galatasaray1905');
      if (i === 2) {
        // 123456'nın SHA-256'sı tarayıcıda Web Crypto ile hesaplanır.
        await expect(scene).toContainText('8d969eef6eca');
        await expect(scene).toContainText('Tabloda');
      }
      if (i === 4) {
        await expect(scene).toContainText('600000$', { timeout: 15_000 });
        await expect(scene).toContainText('Saatler');
      }
      if (i === 5) await expect(scene).toContainText('Binlerce yıl');
    }
    await openTab(page, 'Saklama yolları');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Saklama yolları' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(3)).toContainText('Saniyede 10 bin');
    await closeSheet(page);
    await page.locator('.sahne [data-id="veritabani"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Sunucunun veritabanı');
    await noViolations(page);
  });

  test('deney: tuzlu hash dört kelimeyi günlerde, yavaş hash binlerce yılda kırar', async ({ page }) => {
    await openTopic(page, 'parola-saklama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(4).click();
    await page.locator('.sahne [data-id="parola"]').press('Enter');
    await page.getByRole('radiogroup', { name: "Deniz'in parolası" }).getByRole('radio', { name: 'mavi-kedi-tren-elma', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Dört parolanın 3 tanesi bir yıl içinde düşer.');
    await page.getByRole('radiogroup', { name: 'Saklama yolu' }).getByRole('radio', { name: 'Tuzlu hash', exact: true }).click();
    await expect(card).toContainText('Dört parolanın 4 tanesi bir yıl içinde düşer.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await expect(page.locator('.aciklama p')).toContainText("Deniz'in parolası günler içinde kırılır.");
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText("Deniz'in parolası mavi-kedi-tren-elma.");
  });
});
test.describe('Güvenlik standartları', () => {
  test('yedi adım: planla, uygula, olay, kontrol et, önlem al ve belge; standartlar tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'guvenlik-standartlari');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/guvenlik-standartlari-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Kayıt yok');
      if (i === 1) await expect(scene).toContainText('Seçilmedi');
      if (i === 3) await expect(scene).toContainText('Kayıp dizüstü');
      if (i === 4) await expect(scene).toContainText('Eksik');
      if (i === 5) await expect(scene).toContainText('Eklendi');
      if (i === 6) await expect(scene).toContainText('ISO 27001, 3 yıl');
    }
    await openTab(page, 'Başlıca standartlar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Başlıca standartlar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(2)).toContainText('Yönet');
    await closeSheet(page);
    await page.locator('.sahne [data-id="kontroller"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Ek A kontrolleri');
    await noViolations(page);
  });

  test('deney: fidye yazılımına farkındalık eklenince olay azalır, asıl kontrol yedeklemedir', async ({ page }) => {
    await openTopic(page, 'guvenlik-standartlari');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await page.locator('.sahne [data-id="kayit"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Olay', exact: true }).getByRole('radio', { name: 'Fidye yazılımı', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(3);
    await expect(card).toContainText('Bu kontrol bu olayın zararını etkilemez.');
    await page.getByRole('radiogroup', { name: 'Eklenen kontrol' }).getByRole('radio', { name: '6.3 Farkındalık', exact: true }).click();
    await expect(card).toContainText('Bu kontrol bu olayın zararını azaltır.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await expect(page.locator('.aciklama p')).toContainText('6.3 Farkındalık zararı yalnızca sınırlar.');
    await expect(page.locator('.aciklama p')).toContainText('Bu olayın zararını asıl önleyen kontrol 8.13 Yedekleme');
    await page.clock.runFor(4300);
    await expect(page.locator('.sahne')).toContainText('Azaltır');
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('Fidye yazılımı ortak klasördeki dosyaları şifreler.');
  });
});

test.describe('İşletim sistemi ne yapar', () => {
  test('yedi adım: soyutlama, sürücü, paylaşım, koruma ve işletim sistemi olmadan; iş tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'isletim-sistemi-nedir');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/isletim-sistemi-nedir-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Uygulamalar donanıma işletim sistemi üzerinden ulaşır.');
      if (i === 1) await expect(scene).toContainText('notlar.txt kaydet');
      if (i === 3) await expect(scene).toContainText('Sonuç: Paylaşıldı');
      if (i === 4) await expect(scene).toContainText('Sonuç: Engellendi');
      if (i === 5) {
        await expect(scene).toContainText('İşletim sistemi yok');
        await expect(scene).toContainText('Sonuç: Bellek okundu');
      }
      if (i === 6) await expect(scene).toContainText('Sonuç: İşlemci tek uygulamada');
    }
    await openTab(page, 'İşletim sisteminin işleri');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'İşletim sisteminin işleri' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(2)).toContainText('Uygulamaları birbirinden korur');
    await closeSheet(page);
    await page.locator('.sahne [data-id="isletim"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İşletim sistemi');
    await noViolations(page);
  });

  test('deney: işletim sistemi kapanınca kayıt doğrudan yapılır; ses isteği sürücüden geçer', async ({ page }) => {
    await openTopic(page, 'isletim-sistemi-nedir');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="isletim"]').press('Enter');
    await page.getByRole('checkbox', { name: 'Var', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('notlar.txt kaydet: Doğrudan yapıldı.');
    await page.clock.runFor(4300);
    await expect(scene).toContainText('Sonuç: Doğrudan yapıldı');
    await page.getByRole('checkbox', { name: 'Var', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'İstek' }).getByRole('radio', { name: 'şarkıyı çal', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'İsteyen uygulama' }).getByRole('radio', { name: 'Müzik çalar', exact: true }).click();
    await expect(card).toContainText('şarkıyı çal: Yapıldı.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(4300);
    await expect(page.locator('.aciklama p')).toContainText('Ses kartının sürücüsü');
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText('donanımın üstünde işletim sistemi var');
  });
});

test.describe('Çekirdek ve kullanıcı kipi', () => {
  test('altı adım: sıradan komut, ayrıcalıklı komut, çekirdek belleği, sistem çağrısı ve çekirdekte; komut tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'cekirdek-kullanici-kipi');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/cekirdek-kullanici-kipi-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Kip: kullanıcı, halka 3');
      if (i === 2) {
        await expect(scene).toContainText('Tuzak: genel koruma hatası');
        await expect(scene).toContainText('Süreç: sonlandırıldı, SIGSEGV');
      }
      if (i === 3) await expect(scene).toContainText('Tuzak: sayfa hatası');
      if (i === 4) {
        await expect(scene).toContainText("sysret ile halka 3'e döndü");
        await expect(scene).toContainText('Süreç: çalışıyor');
      }
      if (i === 5) {
        await expect(scene).toContainText('Kip: çekirdek, halka 0');
        await expect(scene).toContainText('Çalıştı');
      }
    }
    await openTab(page, 'Komutlar ve kipler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Komutlar ve kipler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(3).locator('td')).toHaveText(['Genel koruma hatası', 'Çalışır']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="halkalar"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Ayrıcalık halkaları');
    await noViolations(page);
  });

  test('deney: aynı komutu çekirdek çalıştırınca çalışır; uygulamanın sistem çağrısı geri döner', async ({ page }) => {
    await openTopic(page, 'cekirdek-kullanici-kipi');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="islemci"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Çalıştıran' }).getByRole('radio', { name: 'Çekirdek', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Kesmeleri kapat: Çalışır.');
    await page.clock.runFor(4800);
    await expect(scene).toContainText('Çalıştı');
    await page.getByRole('radiogroup', { name: 'Komut' }).getByRole('radio', { name: 'Sistem çağrısı', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Çalıştıran' }).getByRole('radio', { name: 'Uygulama', exact: true }).click();
    await expect(card).toContainText('Sistem çağrısı: Çekirdeğe geçer.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(4800);
    await expect(scene).toContainText("sysret ile halka 3'e döndü");
    await expect(page.locator('.aciklama p')).toContainText("sysret ile halka 3'e döner");
    await bar.nth(0).click();
    await expect(page.locator('.aciklama p')).toContainText("işlemci halka 3'te");
  });
});

test.describe('Kesmeler', () => {
  test('sekiz adım: yoklama, kesmenin beş evresi ve zamanlayıcı; aygıt tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'kesmeler');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(4800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kesmeler-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('Boşa giden soru: 995');
      if (i === 3) {
        await expect(scene).toContainText('RFLAGS 0x246');
        await expect(scene).not.toContainText('klavye_isleyici()');
      }
      if (i === 5) await expect(scene).toContainText('Tuş kodu okundu');
      if (i === 6) {
        await expect(scene).toContainText('Program kaldığı yerden sürer');
        await expect(scene).not.toContainText('RFLAGS');
      }
      if (i === 7) await expect(scene).toContainText('Saat ilerledi');
    }
    await openTab(page, 'Aygıtlar ve kesmeleri');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Aygıtlar ve kesmeleri' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td')).toHaveText(['1', '33', '5', '995']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="tablo"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kesme vektör tablosu');
    await noViolations(page);
  });

  test('deney: diskin kesmesi 46. satıra gider; zamanlayıcıyı yoklamak 750 soruyu boşa harcar', async ({ page }) => {
    await openTopic(page, 'kesmeler');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="aygitlar"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Aygıt' }).getByRole('radio', { name: 'Disk', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('IRQ 14, vektör 46: disk_isleyici.');
    await page.clock.runFor(4800);
    await expect(scene).toContainText('Blok hazır, süreç uyandı');
    await page.getByRole('radiogroup', { name: 'Aygıt' }).getByRole('radio', { name: 'Zamanlayıcı', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Bildirme yolu' }).getByRole('radio', { name: 'Yoklama', exact: true }).click();
    await expect(card).toContainText('Saniyede 750 soru boşa gider.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(4800);
    await expect(scene).toContainText('Boşa giden soru: 750');
    await expect(page.locator('.aciklama p')).toContainText('kesme gerekir');
  });
});

test.describe('Sistem çağrıları', () => {
  test('dokuz adım: write çağrısı altı parçada, sonra izin hatası ve root; çağrı tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'sistem-cagrilari');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(9);
    for (let i = 0; i < 9; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sistem-cagrilari-${i + 1}.png` });
      if (i === 2) await expect(scene).toContainText('rdx 7');
      if (i === 4) await expect(scene).toContainText('sys_write()');
      if (i === 5) await expect(scene).toContainText('Tampon geçerli: evet');
      if (i === 6) await expect(scene).toContainText('Dönen değer: 7');
      if (i === 7) {
        await expect(scene).toContainText('Okuma izni: yok');
        await expect(scene).toContainText('errno: EACCES');
        await expect(scene.locator('[data-fd="3"]')).toHaveCount(0);
      }
      if (i === 8) {
        await expect(scene).toContainText('Dönen değer: 3');
        await expect(scene.locator('[data-fd="3"]')).toContainText('shadow');
      }
    }
    await openTab(page, 'Çağrılar ve sonuçları');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Çağrılar ve sonuçları' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(2).locator('td')).toHaveText(['openat, 257', '-1, EACCES', '3']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="tablo"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Sistem çağrısı tablosu');
    await noViolations(page);
  });

  test('deney: kapalı tanıtıcıya yazmak EBADF döner; getpid denetimsiz numarayı döner', async ({ page }) => {
    await openTopic(page, 'sistem-cagrilari');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="program"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Çağrı' }).getByRole('radio', { name: 'write, kapalı tanıtıcı', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('write, numara 1: -1, EBADF.');
    await page.clock.runFor(5300);
    await expect(scene).toContainText('Tanıtıcı açık: hayır');
    await expect(scene).toContainText('errno: EBADF');
    await page.getByRole('radiogroup', { name: 'Çağrı' }).getByRole('radio', { name: 'getpid', exact: true }).click();
    await expect(card).toContainText('getpid, numara 39: 4242.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(scene).toContainText('Denetim gerekmez');
    await expect(page.locator('.aciklama p')).toContainText('program 4242 değerini alır');
  });
});

test.describe('Çekirdek mimarileri', () => {
  test('beş adım: iki mimaride okuma ve çökme; karşılaştırma tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'cekirdek-mimarileri');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5800);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/cekirdek-mimarileri-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('Kip geçişi: 2');
      if (i === 2) {
        await expect(scene).toContainText('Kip geçişi: 8');
        await expect(scene).toContainText('Mesaj: 4');
      }
      if (i === 3) await expect(scene).toContainText('Çekirdek paniği, sistem durdu');
      if (i === 4) {
        await expect(scene).toContainText('Yeniden başladı');
        await expect(scene).toContainText('Dosya okundu, sistem sürüyor');
      }
    }
    await openTab(page, 'İki mimarinin karşılaştırması');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'İki mimarinin karşılaştırması' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(2).locator('td')).toHaveText(['1 geçiş, sistem durdu', '10 geçiş, sürücü yeniden başladı']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="surucu"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Disk sürücüsü');
    await noViolations(page);
  });

  test('deney: mikroçekirdekte paket göndermek 8 geçiş; monolitikte 2', async ({ page }) => {
    await openTopic(page, 'cekirdek-mimarileri');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="oz"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Olay' }).getByRole('radio', { name: 'Paket gönder', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('2 kip geçişi, 0 mesaj; gönderildi.');
    await page.getByRole('radiogroup', { name: 'Mimari' }).getByRole('radio', { name: 'Mikroçekirdek', exact: true }).click();
    await expect(card).toContainText('8 kip geçişi, 4 mesaj; gönderildi.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5800);
    await expect(scene).toContainText('Paket gönderildi');
    await expect(page.locator('.aciklama p')).toContainText('toplam 8 kip geçişi olur');
  });
});

test.describe('Önyükleme', () => {
  test('dokuz adım: altı aşama, imza hatası ve Güvenli Önyükleme kapalı; sonuç tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'onyukleme');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(9);
    for (let i = 0; i < 9; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/onyukleme-${i + 1}.png` });
      if (i === 2) await expect(scene).toContainText('GRUB: imza geçerli');
      if (i === 5) await expect(scene).toContainText('systemd PID 1 olarak başladı');
      if (i === 7) {
        await expect(scene).toContainText('Güvenli Önyükleme ihlali');
        await expect(scene).not.toContainText('Çekirdek ve initramfs yüklendi');
      }
      if (i === 8) {
        await expect(scene).toContainText('Değiştirilmiş');
        await expect(scene).toContainText('giriş:');
      }
    }
    await openTab(page, 'Önyükleme sonuçları');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Önyükleme sonuçları' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1).locator('td')).toHaveText(['açılış durdu, imza geçersiz', 'sistem açıldı ama ele geçirildi']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="guvenli"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Güvenli Önyükleme');
    await noViolations(page);
  });

  test('deney: önyükleyici yoksa UEFI aşamasında durur; Güvenli Önyükleme kapalıyken imzalı önyükleyici denetlenmeden açılır', async ({ page }) => {
    await openTopic(page, 'onyukleme');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="guvenli"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Önyükleyici' }).getByRole('radio', { name: 'Yok', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: önyüklenebilir aygıt yok.');
    await page.clock.runFor(5300);
    await expect(scene).toContainText('Önyüklenebilir aygıt yok');
    await page.getByRole('radiogroup', { name: 'Önyükleyici' }).getByRole('radio', { name: 'İmzalı', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Güvenli Önyükleme' }).getByRole('radio', { name: 'Kapalı', exact: true }).click();
    await expect(card).toContainText('Sonuç: sistem açıldı.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(scene).toContainText('GRUB: denetlenmedi');
    await expect(page.locator('.aciklama p')).toContainText('giriş ekranı gelir');
  });
});

test.describe('Sızma testi nedir', () => {
  test('beş adım: tarama, kara, gri ve beyaz kutu; sonuç tablosu dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'sizma-testi-nedir');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sizma-testi-nedir-${i + 1}.png` });
      if (i === 1) {
        await expect(scene).toContainText('Yanlış alarm');
        await expect(scene).toContainText('Raporda yanlış alarm: 1');
      }
      if (i === 2) await expect(scene).toContainText('Bulunamayan zafiyet: 2');
      if (i === 3) {
        await expect(scene).toContainText('25 / 32 saat');
        await expect(scene).toContainText('Kanıtlanan: 3');
      }
      if (i === 4) await expect(scene).toContainText('Kanıtlanan: 4');
    }
    await openTab(page, 'Kutu türleri ve sonuçlar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Kutu türleri ve sonuçlar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1).locator('td')).toHaveText(['Kanıtlanan 0, olası 3, 3 saat', 'Kanıtlanan 3, olası 0, 25 saat']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="portal"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Çalışan portalı');
    await noViolations(page);
  });

  test('deney: beyaz kutu dört zafiyeti 24 saatte kanıtlar; kimlik bilgili tarama SQL injection belirtisini bulur', async ({ page }) => {
    await openTopic(page, 'sizma-testi-nedir');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(2).click();
    await page.locator('.sahne [data-id="portal"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Verilen bilgi' }).getByRole('radio', { name: 'Beyaz kutu', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Kanıtlanan 4, olası 0, yanlış alarm 0; süre 24 saat.');
    await page.getByRole('radiogroup', { name: 'Test türü' }).getByRole('radio', { name: 'Zafiyet taraması', exact: true }).click();
    await expect(card).toContainText('Kanıtlanan 0, olası 3, yanlış alarm 1; süre 3 saat.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(scene).toContainText('Raporda yanlış alarm: 1');
    await expect(page.locator('.aciklama p')).toContainText('SQL injection belirtisini bulur');
  });
});

test.describe('Kapsam, izin ve kurallar', () => {
  test('beş adım: izinli, kapsam dışı, yasak ve saat dışı; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'kapsam-izin');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kapsam-izin-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('Devam edilir');
      if (i === 2) {
        await expect(scene).toContainText('Ödeme kuruluşu izin vermeli');
        await expect(scene).toContainText('Bakılmaz');
      }
      if (i === 3) await expect(scene).toContainText('Bu eylem yapılmaz');
      if (i === 4) await expect(scene).toContainText('Test saati beklenir');
    }
    await openTab(page, 'Hedef ve eylem, saat 14.00');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Hedef ve eylem, saat 14.00' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['izinli', 'izinli', 'eylem yasak']);
    await expect(rows.nth(2).locator('td')).toHaveText(['hedef kapsam dışı', 'hedef kapsam dışı', 'hedef kapsam dışı']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="belge"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kapsam belgesi');
    await noViolations(page);
  });

  test('deney: ödeme sayfası gece de kapsam dışıdır; VPN gece parola denemesi saat dışıdır', async ({ page }) => {
    await openTopic(page, 'kapsam-izin');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="karar"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Hedef' }).getByRole('radio', { name: 'Ödeme sayfası', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await page.getByRole('radiogroup', { name: 'Saat' }).getByRole('radio', { name: '23.00, gece', exact: true }).click();
    await expect(card).toContainText('Karar: hedef kapsam dışı.');
    await page.getByRole('radiogroup', { name: 'Hedef' }).getByRole('radio', { name: 'VPN', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Eylem' }).getByRole('radio', { name: 'Parola denemesi', exact: true }).click();
    await expect(card).toContainText('Karar: test saati dışında.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(page.locator('.sahne')).toContainText('Test saati beklenir');
    await expect(page.locator('.aciklama p')).toContainText('Hafta içi 09.00 beklenir');
  });
});

test.describe('Metodolojiler, PTES ve OWASP', () => {
  test('beş adım: tam, liste yok, bilgi toplama ve sömürü sonrası atlanır; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'metodolojiler');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(7300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/metodolojiler-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('5 bulgu, en ağırı Kritik');
      if (i === 2) {
        await expect(scene).toContainText('Kaçtı, listede yoktu');
        await expect(scene).toContainText('3 bulgu, en ağırı Kritik');
      }
      if (i === 3) await expect(scene).toContainText('1 bulgu, en ağırı Düşük');
      if (i === 4) await expect(scene).toContainText('5 bulgu, en ağırı Yüksek');
    }
    await openTab(page, 'Atlanan aşama ve rapor');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Atlanan aşama ve rapor' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0).locator('td')).toHaveText(['5 bulgu, Kritik', '3 bulgu, Kritik']);
    await expect(rows.nth(2).locator('td')).toHaveText(['1 bulgu, Düşük', '0 bulgu, yok']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="wstg"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('OWASP WSTG testleri');
    await noViolations(page);
  });

  test('deney: ön görüşme atlanınca test başlamaz; raporlama atlanınca rapor yazılmaz', async ({ page }) => {
    await openTopic(page, 'metodolojiler');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="rapor"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Atlanan aşama' }).getByRole('radio', { name: 'Ön görüşme', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Raporda 0 bulgu; en ağırı yok.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(7300);
    await expect(scene).toContainText('İzin yok, test başlamadı');
    await expect(page.locator('.aciklama p')).toContainText('Test başlamaz');
    await page.locator('.sahne [data-id="rapor"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Atlanan aşama' }).getByRole('radio', { name: 'Raporlama', exact: true }).click();
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(7300);
    await expect(scene).toContainText('Rapor yazılmadı');
    await expect(scene).toContainText('Rapor yok, Kritik');
  });
});

test.describe('Pasif keşif', () => {
  test('beş adım: iki pasif kaynak iz bırakmaz, port tarama uyarı verir, joker sertifika gizler; tablo dolu', async ({ page }, info) => {
    await openTopic(page, 'pasif-kesif');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/pasif-kesif-${i + 1}.png` });
      if (i === 1) {
        await expect(scene).toContainText('test.ornek.example, unutulmuş bir sunucu');
        await expect(scene).toContainText('Yeni satır yok');
      }
      if (i === 2) await expect(scene).toContainText('E-posta biçimi ad.soyad@ornek.example');
      if (i === 3) {
        await expect(scene).toContainText('1000 satır');
        await expect(scene).toContainText('Saldırı tespit: port tarama');
      }
      if (i === 4) await expect(scene).toContainText('Joker sertifika: yalnız *.ornek.example görünür');
    }
    await openTab(page, 'Kaynaklar ve iz');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Kaynaklar ve iz' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(7);
    await expect(rows.nth(4).locator('td')).toHaveText(['Bilgi 1, 0 satır', 'Bilgi 1, 0 satır']);
    await expect(rows.nth(6).locator('td')).toHaveText(['Bilgi 1, 1000 satır', 'Bilgi 1, 1000 satır']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="hedef"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hedef ve kayıtları');
    await noViolations(page);
  });

  test('deney: siteyi ziyaret kayda 3 satır yazar; önlemli RDAP iletişimi gizler', async ({ page }) => {
    await openTopic(page, 'pasif-kesif');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    const scene = page.locator('.sahne');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="defter"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Kaynak' }).getByRole('radio', { name: 'Siteyi ziyaret', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Bilgi 1; hedefin kaydında 3 satır.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(scene).toContainText('192.0.2.66 GET /robots.txt');
    await expect(page.locator('.aciklama p')).toContainText('3 satır düşer');
    await page.locator('.sahne [data-id="defter"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Kaynak' }).getByRole('radio', { name: 'RDAP', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Şirketin önlemi' }).getByRole('radio', { name: 'İz küçültülmüş', exact: true }).click();
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(scene).toContainText('İletişim bilgisi gizli');
    await expect(scene).toContainText('Yeni satır yok');
  });
});

test.describe('DNS keşfi', () => {
  test('beş adım: açık ve kapalı aktarım, sözlük ve joker; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'dns-kesfi');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/dns-kesfi-${i + 1}.png` });
      if (i === 1) {
        await expect(scene).toContainText('12 kayıt');
        await expect(scene).toContainText('İç adres sızdı');
      }
      if (i === 2) await expect(scene).toContainText('Aktarım reddedildi');
      if (i === 3) {
        await expect(scene).toContainText('NXDOMAIN');
        await expect(scene).toContainText('Bulunan 5 / 7');
      }
      if (i === 4) {
        await expect(scene).toContainText('203.0.113.99 joker');
        await expect(scene).toContainText('Sahte 1');
      }
    }
    await openTab(page, 'Yöntem ve ad sunucusu');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntem ve ad sunucusu' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['0 ad, 0 sahte, 1 sorgu', '7 ad, 0 sahte, 1 sorgu', '0 ad, 0 sahte, 1 sorgu']);
    await expect(rows.nth(2).locator('td')).toHaveText(['4 ad, 0 sahte, 0 sorgu', '4 ad, 0 sahte, 0 sorgu', '4 ad, 0 sahte, 0 sorgu']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="bolge"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Bölge');
    await noViolations(page);
  });

  test('deney: sertifika kayıtları ad sunucusuna sorgu göndermez', async ({ page }) => {
    await openTopic(page, 'dns-kesfi');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="sonuc"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Yöntem' }).getByRole('radio', { name: 'Sertifika kayıtları', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Bulunan 4 ad, sahte 0; ad sunucusuna 0 sorgu.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.sahne')).toContainText('ns1 sorgu yok');
    await expect(page.locator('.aciklama p')).toContainText('Ad sunucusuna hiç sorgu gitmez.');
  });
});

test.describe('Port tarama', () => {
  test('beş adım: SYN, bağlantı, düşüren duvar ve UDP; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'port-tarama');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/port-tarama-${i + 1}.png` });
      if (i === 1) {
        await expect(scene).toContainText('Açık 4, kapalı 1');
        await expect(scene).toContainText('Zaman aşımı yok');
      }
      if (i === 2) await expect(scene).toContainText('Tamamlanan bağlantı 4');
      if (i === 3) {
        await expect(scene).toContainText('Filtreli 2');
        await expect(scene).toContainText('Zaman aşımı 2');
      }
      if (i === 4) await expect(scene).toContainText('Açık|filtreli 1');
    }
    await openTab(page, 'Tarama türü ve duvar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Tarama türü ve duvar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td').first()).toHaveText('Açık 4, kapalı 1, filtreli 0, açık|filtreli 0');
    await closeSheet(page);
    await page.locator('.sahne [data-id="duvar"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Güvenlik duvarı');
    await noViolations(page);
  });

  test('deney: reddeden duvarda UDP taraması filtreli ve açık|filtreli ayırır', async ({ page }) => {
    await openTopic(page, 'port-tarama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="duvar"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Güvenlik duvarı' }).getByRole('radio', { name: 'Reddeder', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Tarama türü' }).getByRole('radio', { name: 'UDP', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Açık 1, kapalı 0, filtreli 1, açık|filtreli 1; zaman aşımı 1, tamamlanan bağlantı 0.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('Filtreli: 123; duvar ICMP yönetimsel yasak cevabı döner.');
  });
});

test.describe('Servis ve sürüm tespiti', () => {
  test('beş adım: port tablosu, karşılama satırı, sondalar ve gizli sürüm; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'servis-surum-tespiti');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/servis-surum-tespiti-${i + 1}.png` });
      if (i === 1) {
        await expect(scene).toContainText('Doğru servis 3 / 4');
        await expect(scene).toContainText('Hedefe bağlanılmadı');
      }
      if (i === 2) await expect(scene).toContainText('Bilinen sürüm 3 / 4');
      if (i === 3) await expect(scene).toContainText('Bağlantı 5');
      if (i === 4) await expect(scene).toContainText('Bilinen sürüm 2 / 4');
    }
    await openTab(page, 'Yöntem ve servis ayarı');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntem ve servis ayarı' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td').first()).toHaveText('Servis 3, sürüm 0, bağlantı 0');
    await closeSheet(page);
    await page.locator('.sahne [data-id="envanter"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Envanter');
    await noViolations(page);
  });

  test('deney: sürüm gizlenince servis bulunur, sürüm bulunmaz', async ({ page }) => {
    await openTopic(page, 'servis-surum-tespiti');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="ekran"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Yöntem' }).getByRole('radio', { name: 'Sondalar', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Servis ayarı' }).getByRole('radio', { name: 'Sürüm gizli', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Doğru servis 4, yanlış 0, bilinen sürüm 2; hedefe 5 bağlantı.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('Ayarla gizlenen sürümler: vsftpd ve nginx');
  });
});

test.describe('İşletim sistemi tespiti', () => {
  test('beş adım: TTL, değişen TTL, aktif ve pasif parmak izi; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'isletim-sistemi-tespiti');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/isletim-sistemi-tespiti-${i + 1}.png` });
      if (i === 1) await expect(scene).toContainText('Doğru tahmin 3 / 3');
      if (i === 2) await expect(scene).toContainText('Yanlış tahmin 1');
      if (i === 3) {
        await expect(scene).toContainText('Gönderilen paket 48');
        await expect(scene).toContainText('Saldırı tespit uyarısı');
      }
      if (i === 4) {
        await expect(scene).toContainText('Paket gönderilmedi');
        await expect(scene).toContainText('Görülmedi');
      }
    }
    await openTab(page, 'Yöntem ve TTL ayarı');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntem ve TTL ayarı' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td').first()).toHaveText('Doğru 3, yanlış 0, paket 3');
    await closeSheet(page);
    await page.locator('.sahne [data-id="hedefler"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hedefler');
    await noViolations(page);
  });

  test('deney: pasif izleme paket göndermez, susan yönlendiriciyi göremez', async ({ page }) => {
    await openTopic(page, 'isletim-sistemi-tespiti');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="hedefler"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Yöntem' }).getByRole('radio', { name: 'Pasif', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Web sunucusunun ilk TTL değeri' }).getByRole('radio', { name: 'Değiştirilmiş 128', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Doğru tahmin 2, yanlış 0, görülmeyen 1; gönderilen paket 0.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('Yönlendirici izleme süresince trafik göndermez');
  });
});

test.describe('Zafiyet tarama', () => {
  test('beş adım: kimliksiz, yanlış alarm, kimlikli ve güvenli kontroller kapalı; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'zafiyet-tarama');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/zafiyet-tarama-${i + 1}.png` });
      if (i === 1) {
        await expect(scene).toContainText('Doğru bulgu 2');
        await expect(scene).toContainText('Kaçan zafiyet 2');
      }
      if (i === 2) await expect(scene).toContainText('Yanlış alarm 1');
      if (i === 3) await expect(scene).toContainText('Kimlikli tarama raporu');
      if (i === 4) {
        await expect(scene).toContainText('Doğru bulgu 3');
        await expect(scene).toContainText('Servis çöktü');
      }
    }
    await openTab(page, 'Tarama türü, sunucu ve güvenli kontroller');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Tarama türü, sunucu ve güvenli kontroller' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td').first()).toHaveText('Doğru 2, yanlış alarm 0, kaçan 2');
    await closeSheet(page);
    await page.locator('.sahne [data-id="rapor"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Tarayıcı raporu');
    await noViolations(page);
  });

  test('deney: kimlikli tarama yamalı sunucuda yanlış alarm vermez', async ({ page }) => {
    await openTopic(page, 'zafiyet-tarama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="sunucu"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Tarama türü' }).getByRole('radio', { name: 'Kimlikli', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Sunucu' }).getByRole('radio', { name: 'Yamalı', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Güvenli kontroller' }).getByRole('radio', { name: 'Kapalı', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Doğru bulgu 1, yanlış alarm 0, kaçan zafiyet 0.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('Doğru bulgu sayısı 1; TLS 1.0.');
    await expect(page.locator('.sahne')).toContainText('Çalışıyor');
  });
});

test.describe('CVE ve CVSS', () => {
  test('beş adım: uzaktan, giriş, yerel ve Log4Shell; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'cve-cvss');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/cve-cvss-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Hesaptan sonra');
      if (i === 1) {
        await expect(scene).toContainText('9,8');
        await expect(scene).toContainText('Kritik');
      }
      if (i === 2) await expect(scene).toContainText('8,8');
      if (i === 3) await expect(scene).toContainText('7,8');
      if (i === 4) {
        await expect(scene).toContainText('CVE-2021-44228');
        await expect(scene).toContainText('10,0');
      }
    }
    await openTab(page, 'Örnek zafiyetler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Örnek zafiyetler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0).locator('td')).toHaveText(['9,8, Kritik', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H']);
    await expect(rows.nth(3).locator('th')).toContainText('CVE-2021-44228');
    await closeSheet(page);
    await page.locator('.sahne [data-id="puan"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Temel puan');
    await noViolations(page);
  });

  test('deney: yüksek yetki puanı düşürür, kapsamın değişmesi yükseltir', async ({ page }) => {
    await openTopic(page, 'cve-cvss');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="somurulebilirlik"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Gereken yetki' }).getByRole('radio', { name: 'Yüksek', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Temel puan 7,2, önem derecesi Yüksek; sömürülebilirlik 1,2, etki 5,9.');
    await card.locator('.kapat').click();
    await page.locator('.sahne [data-id="etki"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Kapsam' }).getByRole('radio', { name: 'Değişir', exact: true }).click();
    await expect(card).toContainText('Temel puan 9,1, önem derecesi Kritik; sömürülebilirlik 2,3, etki 6,0.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('Kapsam değişir');
    await expect(page.locator('.sahne')).toContainText('Kendi vektörün');
  });
});

test.describe('DNS', () => {
  test('beş adım: boş önbellek, önbellekten cevap, süresi dolan cevap ve olmayan ad; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'dns');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/dns-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Önbellek boş');
      if (i === 1) {
        await expect(scene).toContainText('Mesaj 8');
        await expect(scene).toContainText('Süre 90 ms');
        await expect(scene).toContainText('www.example.com A 203.0.113.10');
      }
      if (i === 2) {
        await expect(scene).toContainText('Mesaj 2');
        await expect(scene).toContainText('TTL 240');
        await expect(scene).toContainText('Dışarıya sorgu yok');
      }
      if (i === 3) await expect(scene).toContainText('Dışarıya 1 sorgu');
      if (i === 4) await expect(scene).toContainText('NXDOMAIN');
    }
    await openTab(page, 'Önbellek ve sorulan ad');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Önbellek ve sorulan ad' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td')).toHaveText(['8 mesaj, 90 ms', '8 mesaj, 90 ms']);
    await expect(rows.nth(3).locator('td')).toHaveText(['6 mesaj, 75 ms', '6 mesaj, 75 ms']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="onbellek"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Çözümleyicinin önbelleği');
    await noViolations(page);
  });

  test('deney: 36 saat sonra çözümleme com sunucusundan başlar; olmayan ad NXDOMAIN döner', async ({ page }) => {
    await openTopic(page, 'dns');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cozumleyici"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Önceki çözümleme' }).getByRole('radio', { name: '36 saat önce', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Cevap 203.0.113.10; 6 mesaj, 75 ms.');
    await page.getByRole('radiogroup', { name: 'Sorulan ad' }).getByRole('radio', { name: 'eski.example.com', exact: true }).click();
    await expect(card).toContainText('Cevap NXDOMAIN; 6 mesaj, 75 ms.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('com sunucusuna sorar');
    await expect(page.locator('.sahne')).toContainText('Doldu');
    await expect(page.locator('.sahne')).toContainText('NXDOMAIN');
  });
});

test.describe('Süreç durumları', () => {
  test('altı adım: kabul, disk isteği, süre dolması, çıkış ve iki çekirdek; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'surec');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/surec-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Süreçler kabul bekliyor');
      if (i === 2) {
        await expect(scene).toContainText('G/Ç isteği: A');
        await expect(scene).toContainText('Seçildi: B');
      }
      if (i === 3) {
        await expect(scene).toContainText('G/Ç bitti: A');
        await expect(scene).toContainText('Süre doldu: B');
      }
      if (i === 4) await expect(scene).toContainText('Bitiş: A 80 ms, B 90 ms, C 60 ms; boş çekirdek 0 ms');
      if (i === 5) await expect(scene).toContainText('Bitiş: A 60 ms, B 30 ms, C 40 ms; boş çekirdek 30 ms');
    }
    await openTab(page, 'Disk okuması ve çekirdek sayısı');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Disk okuması ve çekirdek sayısı' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['90 ms, boş 0 ms', '50 ms, boş 10 ms']);
    await expect(rows.nth(2).locator('td')).toHaveText(['100 ms, boş 10 ms', '100 ms, boş 110 ms']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="bekliyor"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Bekliyor');
    await noViolations(page);
  });

  test('deney: 60 ms disk okuması iki çekirdekte 110 ms boşluk bırakır', async ({ page }) => {
    await openTopic(page, 'surec');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="hazir"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'A sürecinin disk okuması' }).getByRole('radio', { name: '60 ms', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Hepsi 100 ms sürer; çekirdekler toplam 10 ms boş kalır.');
    await page.getByRole('radiogroup', { name: 'Çekirdek sayısı' }).getByRole('radio', { name: '2 çekirdek', exact: true }).click();
    await expect(card).toContainText('Hepsi 100 ms sürer; çekirdekler toplam 110 ms boş kalır.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('toplam 110 ms boş kalır');
    await expect(page.locator('.sahne')).toContainText('Bitiş: A 100 ms, B 30 ms, C 40 ms');
  });
});

test.describe('Bağlam değiştirme', () => {
  test('yedi adım: tetik, kaydetme, seçim, yükleme, devam ve iş parçacıkları; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'baglam-degistirme');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/baglam-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Çalışan: P1');
      if (i === 1) {
        await expect(scene).toContainText('Çekirdek kipi');
        await expect(scene).toContainText('IRQ 0 geldi');
      }
      if (i === 2) await expect(scene).toContainText('P1 hazır kuyruğuna döndü.');
      if (i === 4) await expect(scene).toContainText('CR3 değişti; adres alanı artık P2 sürecinin.');
      if (i === 5) await expect(scene).toContainText('Çalışan: P2');
      if (i === 6) {
        await expect(scene).toContainText('T1 disk okumasını bekliyor.');
        await expect(scene).toContainText('CR3 aynı; iki iş parçacığı aynı adres alanında.');
      }
    }
    await openTab(page, 'Geçişten sonra');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Geçişten sonra' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td')).toHaveText(['Hazır, CR3 değişir', 'Bekliyor, CR3 değişir']);
    await expect(rows.nth(1).locator('td')).toHaveText(['Hazır, CR3 aynı kalır', 'Bekliyor, CR3 aynı kalır']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="islemci"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İşlemci');
    await noViolations(page);
  });

  test('deney: aynı sürecin iş parçacığına geçişte CR3 aynı kalır', async ({ page }) => {
    await openTopic(page, 'baglam-degistirme');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="pcb2"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Geçişin nedeni' }).getByRole('radio', { name: 'Diskten okuma', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('P1 geçişten sonra: Bekliyor; CR3 değişir.');
    await page.getByRole('radiogroup', { name: 'Geçilen görev' }).getByRole('radio', { name: 'Aynı süreçte iş parçacığı', exact: true }).click();
    await expect(card).toContainText('T1 geçişten sonra: Bekliyor; CR3 aynı kalır.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(page.locator('.aciklama p')).toContainText('CR3 değişmez');
    await expect(page.locator('.sahne')).toContainText('T1 disk okumasını bekliyor.');
  });
});

test.describe('fork ve exec', () => {
  test('sekiz adım: fork, exec, wait, exit, toplama, zombi ve yazınca kopyalama; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'fork-exec');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(5300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/fork-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Çocuk yok');
      if (i === 1) {
        await expect(scene).toContainText('fork dönüşü: 101');
        await expect(scene).toContainText('Çocuk: bash');
      }
      if (i === 2) await expect(scene).toContainText('Çocuk: ls');
      if (i === 3) await expect(scene).toContainText('Durum: Bekliyor');
      if (i === 4) {
        await expect(scene).toContainText('Durum: Zombi');
        await expect(scene).toContainText('ls 0 koduyla çıktı.');
      }
      if (i === 5) {
        await expect(scene).toContainText('wait dönüşü: 101, kod 0');
        await expect(scene).toContainText('Kaydı silindi');
      }
      if (i === 6) await expect(scene).toContainText('101 zombi olarak tabloda kalıyor.');
      if (i === 7) await expect(scene).toContainText('Çocuk kabuğun kopyası olarak çalıştı, 0 ile çıktı.');
    }
    await openTab(page, 'exec ve wait');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'exec ve wait' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td')).toHaveText(['1 kopya, silinir', '1 kopya, zombi kalır']);
    await expect(rows.nth(1).locator('td')).toHaveText(['2 kopya, silinir', '2 kopya, zombi kalır']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="bellek"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Fiziksel bellek');
    await noViolations(page);
  });

  test('deney: exec ve wait kapatılınca bir sayfa kopyalanır, çocuk zombi kalır', async ({ page }) => {
    await openTopic(page, 'fork-exec');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cocuk"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Çocuk' }).getByRole('radio', { name: 'exec çağırmaz', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Kopyalanan sayfa 2; çocuk sonunda silinir.');
    await page.getByRole('radiogroup', { name: 'Ebeveyn' }).getByRole('radio', { name: 'wait çağırmaz', exact: true }).click();
    await expect(card).toContainText('Kopyalanan sayfa 2; çocuk sonunda zombi kalır.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(5300);
    await expect(page.locator('.aciklama p')).toContainText('zombi olarak kalır');
    await expect(page.locator('.sahne')).toContainText('101 zombi olarak tabloda kalıyor.');
  });
});

test.describe('İş parçacıkları', () => {
  test('beş adım: tek iş parçacığı, dört iş parçacığı ve tek çekirdek; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'is-parcaciklari');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/parcacik-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Süreç, PID 500');
      if (i === 1) await expect(scene).toContainText('Süre 160 ms; hızlanma 1');
      if (i === 2) await expect(scene).toContainText('T4');
      if (i === 3) await expect(scene).toContainText('Süre 40 ms; hızlanma 4');
      if (i === 4) await expect(scene).toContainText('Süre 160 ms; hızlanma 1');
    }
    await openTab(page, 'İş parçacığı ve çekirdek');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'İş parçacığı ve çekirdek' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['160 ms', '160 ms', '160 ms']);
    await expect(rows.nth(1).locator('td')).toHaveText(['160 ms', '80 ms', '80 ms']);
    await expect(rows.nth(2).locator('td')).toHaveText(['160 ms', '80 ms', '40 ms']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="ortak"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Ortak bölüm');
    // İş parçacıklarının alanı fareyle de seçilir.
    await page.locator('.sahne [data-id="parcaciklar"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İş parçacıkları');
    await noViolations(page);
  });

  test('deney: 4 iş parçacığı 2 çekirdekte 80 ms sürer', async ({ page }) => {
    await openTopic(page, 'is-parcaciklari');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cekirdekler"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'İş parçacığı sayısı' }).getByRole('radio', { name: '4', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await page.getByRole('radiogroup', { name: 'Çekirdek sayısı' }).getByRole('radio', { name: '2 çekirdek', exact: true }).click();
    await expect(card).toContainText('Süre 80 ms; hızlanma 2.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('4 iş parçacığı 2 çekirdeği sırayla paylaşır');
    await expect(page.locator('.sahne')).toContainText('Süre 80 ms; hızlanma 2');
  });
});

test.describe('Süreçler arası iletişim', () => {
  test('beş adım: boru, dolan arabellek, semaforlu ve kilitsiz paylaşılan bellek; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'surecler-arasi-iletisim');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/ipc-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Aktarım başlamadı.');
      if (i === 1) await expect(scene).toContainText('Çekirdeğin kopyaladığı: 8 KiB; Yazıcının beklemesi: 0');
      if (i === 2) {
        await expect(scene).toContainText('Çekirdeğin kopyaladığı: 2 MiB; Yazıcının beklemesi: 15');
        await expect(scene).toContainText('Okuyucu 16 kez okudu; veri tam.');
      }
      if (i === 3) await expect(scene).toContainText('Okuyucu sem_wait ile bekledi; veri tam.');
      if (i === 4) await expect(scene).toContainText('Okuyucu 512 KiB yeni, 512 KiB eski veri aldı.');
    }
    await openTab(page, 'Yöntem ve boyut');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntem ve boyut' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['kopya 8 KiB, bekleme 0', 'kopya 128 KiB, bekleme 0', 'kopya 2 MiB, bekleme 15']);
    await expect(rows.nth(1).locator('td')).toHaveText(['kopya 0 KiB, bekleme 0', 'kopya 0 KiB, bekleme 0', 'kopya 0 KiB, bekleme 0']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="cekirdek"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Çekirdek');
    await noViolations(page);
  });

  test('deney: boruyla 64 KiB yazıcıyı bekletmez, kilitsiz bellekte eski veri okunur', async ({ page }) => {
    await openTopic(page, 'surecler-arasi-iletisim');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="veri"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Veri boyutu' }).getByRole('radio', { name: '64 KiB', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Çekirdeğin kopyaladığı 128 KiB; yazıcının beklemesi 0.');
    await page.getByRole('radiogroup', { name: 'Yöntem' }).getByRole('radio', { name: 'Kilitsiz paylaşılan bellek', exact: true }).click();
    await expect(card).toContainText('Çekirdeğin kopyaladığı 0 KiB; yazıcının beklemesi 0.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('32 KiB yeni, 32 KiB eski veri alır');
    await expect(page.locator('.sahne')).toContainText('Okuyucu 32 KiB yeni, 32 KiB eski veri aldı.');
  });
});

test.describe('Sinyaller', () => {
  test('beş adım: varsayılan eylem, işleyici, yok sayma ve SIGKILL; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'sinyaller');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sinyaller-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Sinyal henüz gönderilmedi.');
      if (i === 1) {
        await expect(scene).toContainText('Kabuk çıkış durumunu görür: 130 = 128 + 2');
        await expect(scene).toContainText('Dosya 39 yarım kaldı');
      }
      if (i === 2) await expect(scene).toContainText('İşleyici bitti; süreç kaldığı yerden sürüyor.');
      if (i === 3) await expect(scene).toContainText('Süreç sinyali fark etmeden sürüyor.');
      if (i === 4) {
        await expect(scene).toContainText('sigaction, SIGKILL: EINVAL');
        await expect(scene).toContainText('Kabuk çıkış durumunu görür: 137 = 128 + 9');
      }
    }
    await openTab(page, 'Sinyal ve eylem');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Sinyal ve eylem' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['çıkış 130', 'sürer', 'sürer']);
    await expect(rows.nth(1).locator('td')).toHaveText(['çıkış 143', 'sürer', 'sürer']);
    await expect(rows.nth(2).locator('td')).toHaveText(['çıkış 137', 'çıkış 137', 'çıkış 137']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="cekirdek"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Çekirdeğin sinyal tablosu');
    await noViolations(page);
  });

  test('deney: SIGTERM varsayılan eylemde 143, işleyiciyle süreç sürer', async ({ page }) => {
    await openTopic(page, 'sinyaller');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="gonderen"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Sinyal' }).getByRole('radio', { name: 'SIGTERM, kill', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: çıkış 143.');
    await page.getByRole('radiogroup', { name: 'Sürecin seçtiği eylem' }).getByRole('radio', { name: 'İşleyici', exact: true }).click();
    await expect(card).toContainText('Sonuç: sürer.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('süreci işleyiciye atlatır');
    await expect(page.locator('.sahne')).toContainText('sigaction, SIGTERM: kabul edildi');
  });
});

test.describe('Yarış durumu', () => {
  test('beş adım: sırayla, LOAD sonrası geçiş, iki çekirdek, kritik bölge; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'yaris-durumu');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/yaris-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('İki iş parçacığı da sayac++ çalıştıracak.');
      if (i === 1) await expect(scene).toContainText('Beklenen 43, sonuç 43: doğru.');
      if (i === 2 || i === 3) await expect(scene).toContainText('Beklenen 43, sonuç 42: bir artış kayboldu.');
      if (i === 4) {
        await expect(scene).toContainText('Beklenen 43, sonuç 43: doğru.');
        await expect(scene).toContainText('İçerisi boş');
      }
    }
    await openTab(page, 'Sıralama ve koruma');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Sıralama ve koruma' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['43, doğru', '43, doğru']);
    await expect(rows.nth(1).locator('td')).toHaveText(['42, artış kayboldu', '43, doğru']);
    await expect(rows.nth(2).locator('td')).toHaveText(['42, artış kayboldu', '43, doğru']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="bellek"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Paylaşılan sayaç');
    await page.locator('.panel.bilgi .kapat').click();
    // İş parçacığı fareyle de seçilir.
    await page.locator('.sahne [data-id="ip2"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İkinci iş parçacığı');
    await noViolations(page);
  });

  test('deney: iki çekirdekte korumasız 42, korunuyorken 43 ve ikinci beş adım bekler', async ({ page }) => {
    await openTopic(page, 'yaris-durumu');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="ip1"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Sıralama' }).getByRole('radio', { name: 'İki çekirdek', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: sayac = 42.');
    await page.getByRole('radiogroup', { name: 'Kritik bölge' }).getByRole('radio', { name: 'Korunuyor', exact: true }).click();
    await expect(card).toContainText('Sonuç: sayac = 43.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('5 adım boyunca girişte bekler');
    await expect(page.locator('.sahne')).toContainText('Beklenen 43, sonuç 43: doğru.');
  });
});

test.describe('Kilit ve mutex', () => {
  test('beş adım: bayrak bozulur, dönen kilit, tek çekirdekte dönme, mutex; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'mutex');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/mutex-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('İki iş parçacığı da kritik bölgeye girmek istiyor.');
      if (i === 1) await expect(scene).toContainText('İkisi aynı anda kritik bölgeye girdi.');
      if (i === 2) await expect(scene).toContainText('İkisi de 8 adımda bitti; 4 adım dönerek geçti.');
      if (i === 3) await expect(scene).toContainText('İkisi de 11 adımda bitti; 3 adım dönerek geçti.');
      if (i === 4) {
        await expect(scene).toContainText('İkisi de 10 adımda bitti; 0 adım dönerek geçti.');
        await expect(scene).toContainText('Uyuyan yok');
      }
    }
    await openTab(page, 'Kilit ve çekirdek');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Kilit ve çekirdek' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['13 adım, 3 dönme', 'ikisi içeride']);
    await expect(rows.nth(1).locator('td')).toHaveText(['11 adım, 3 dönme', '8 adım, 4 dönme']);
    await expect(rows.nth(2).locator('td')).toHaveText(['10 adım, 0 dönme', '9 adım, 0 dönme']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="kilit"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kilit');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="cizelge"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Adım çizelgesi');
    await noViolations(page);
  });

  test('deney: iki çekirdekte mutex uyur ve dönen kilitten bir adım geç biter', async ({ page }) => {
    await openTopic(page, 'mutex');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="ip1"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Kilit', exact: true }).getByRole('radio', { name: 'Mutex', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: 9 adım, 0 dönme.');
    await page.getByRole('radiogroup', { name: 'Çekirdek' }).getByRole('radio', { name: 'Tek çekirdek', exact: true }).click();
    await expect(card).toContainText('Sonuç: 10 adım, 0 dönme.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('uyur ve işlemciyi hemen bırakır');
    await expect(page.locator('.sahne')).toContainText('İkisi de 10 adımda bitti');
  });
});

test.describe('Semafor', () => {
  test('beş adım: sayan, ikili, unutulan ve fazladan signal; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'semafor');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(6300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/semafor-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Dört iş parçacığı da bağlantı isteyecek.');
      if (i === 1) await expect(scene).toContainText('Hepsi 7 adımda bitti; S yine 2.');
      if (i === 2) await expect(scene).toContainText('Hepsi 13 adımda bitti; S yine 1.');
      if (i === 3) {
        await expect(scene).toContainText('3 iş parçacığı sonsuza kadar bekliyor; S = 0.');
        await expect(scene).toContainText('Kuyruk: İP2, İP3, İP4');
      }
      if (i === 4) await expect(scene).toContainText('Aynı anda 2 kullanıcı var ama havuzda 1 bağlantı var.');
    }
    await openTab(page, 'Değer ve hata');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Değer ve hata' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('td')).toHaveText(['13 adım, doğru', '3 takıldı', '2 kullanıcı']);
    await expect(rows.nth(1).locator('td')).toHaveText(['7 adım, doğru', 'S 1 kaldı', 'S 3 oldu']);
    await expect(rows.nth(2).locator('td')).toHaveText(['6 adım, doğru', 'S 2 kaldı', 'S 4 oldu']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="semafor"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Semafor');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="havuz"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Bağlantı havuzu');
    await noViolations(page);
  });

  test('deney: üç bağlantıda unutulan signal bir bağlantıyı kaybettirir', async ({ page }) => {
    await openTopic(page, 'semafor');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="semafor"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Başlangıç değeri' }).getByRole('radio', { name: '3', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: 6 adım, doğru.');
    await page.getByRole('radiogroup', { name: 'Birinci iş parçacığı' }).getByRole('radio', { name: 'signal unutur', exact: true }).click();
    await expect(card).toContainText('Sonuç: S 2 kaldı.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(6300);
    await expect(page.locator('.aciklama p')).toContainText('bir bağlantı kalıcı olarak kaybolmuştur');
    await expect(page.locator('.sahne')).toContainText('Hepsi bitti ama S 2 kaldı; bir bağlantı kayboldu.');
  });
});

test.describe('Monitör', () => {
  test('beş adım: wait ve signal, if ile hata, while, broadcast; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'monitor');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(7300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/monitor-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Kuyruk boş; iki tüketici iş bekliyor.');
      if (i === 1) await expect(scene).toContainText('Bitti: işi İP1 aldı.');
      if (i === 2) await expect(scene).toContainText('Hata: İP1 boş kuyruktan iş almaya çalıştı.');
      if (i === 3) {
        await expect(scene).toContainText('Bitti: işi İP3 aldı; boşa uyanış 1.');
        await expect(scene).toContainText('Koşulda uyuyan: İP2, İP1');
      }
      if (i === 4) await expect(scene).toContainText('Bitti: işi İP3 aldı; boşa uyanış 2.');
    }
    await openTab(page, 'Denetim ve haber');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Denetim ve haber' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td')).toHaveText(['İP1 aldı', 'İP2 boş kuyrukta hata']);
    await expect(rows.nth(1).locator('td')).toHaveText(['İP1 boş kuyrukta hata', 'İP1 boş kuyrukta hata']);
    await expect(rows.nth(2).locator('td')).toHaveText(['İP1 aldı', 'İP1 aldı, boşa uyanış 1']);
    await expect(rows.nth(3).locator('td')).toHaveText(['İP3 aldı, boşa uyanış 1', 'İP3 aldı, boşa uyanış 2']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="monitor"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Monitör');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="tuketici"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Tüketici kodu');
    await noViolations(page);
  });

  test('deney: if ile broadcast ikinci tüketiciyi boş kuyruğa düşürür', async ({ page }) => {
    await openTopic(page, 'monitor');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="monitor"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Koşul denetimi' }).getByRole('radio', { name: 'if', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: İP1 aldı.');
    await page.getByRole('radiogroup', { name: 'Üretici haber verir' }).getByRole('radio', { name: 'broadcast', exact: true }).click();
    await expect(card).toContainText('Sonuç: İP2 boş kuyrukta hata.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(7300);
    await expect(page.locator('.aciklama p')).toContainText('broadcast iki tüketiciyi de uyandırır');
    await expect(page.locator('.sahne')).toContainText('Hata: İP2 boş kuyruktan iş almaya çalıştı.');
  });
});

test.describe('Üretici tüketici', () => {
  test('beş adım: eşit hız, hızlı üretici, büyük tampon, ters sıra; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'uretici-tuketici');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/uretici-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Üretici 6 öğe üretecek, tüketici hepsini işleyecek.');
      if (i === 1) await expect(scene).toContainText('6 öğe 21 adımda işlendi.');
      if (i === 2) await expect(scene).toContainText('Bekleme: üretici 8 adım, tüketici 2 adım');
      if (i === 3) await expect(scene).toContainText('Bekleme: üretici 4 adım, tüketici 2 adım');
      if (i === 4) {
        await expect(scene).toContainText('Kilitlenme: ikisi de sonsuza kadar birbirini bekliyor.');
        await expect(scene).toContainText('mutex = 0');
      }
    }
    await openTab(page, 'Tampon ve hız');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Tampon ve hız' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0).locator('td')).toHaveText(['bekleme: üretici 8, tüketici 2', 'bekleme: üretici 4, tüketici 2']);
    await expect(rows.nth(1).locator('td')).toHaveText(['7. adımda kilitlenme', '11. adımda kilitlenme']);
    await expect(rows.nth(4).locator('td')).toHaveText(['bekleme: üretici 0, tüketici 14', 'bekleme: üretici 0, tüketici 14']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="tampon"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Tampon ve semaforlar');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="cizelge"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Adım çizelgesi');
    await noViolations(page);
  });

  test('deney: tek yuvada ters sıra yedinci adımda kilitlenir', async ({ page }) => {
    await openTopic(page, 'uretici-tuketici');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="uretici"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Hızlı taraf' }).getByRole('radio', { name: 'üretici', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: bekleme: üretici 4, tüketici 2.');
    await page.getByRole('radiogroup', { name: 'Tampon' }).getByRole('radio', { name: '1 yuva', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Üreticide wait sırası' }).getByRole('radio', { name: 'önce mutex', exact: true }).click();
    await expect(card).toContainText('Sonuç: 7. adımda kilitlenme.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText('6 öğeden yalnız 1 tanesi işlenmiştir');
    await expect(page.locator('.sahne')).toContainText('Kilitlenme: ikisi de sonsuza kadar birbirini bekliyor.');
  });
});

test.describe('Yemek yiyen filozoflar', () => {
  test('altı adım: saf çözüm kilitlenir, zamanlama, sıra, garson, iki çatal; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'yemek-yiyen-filozoflar');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(7300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/filozof-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Beş filozof acıkacak; her biri bir kez yiyecek.');
      if (i === 1) await expect(scene).toContainText('Kilitlenme: herkes bir çatal tutup ötekini bekliyor.');
      if (i === 2) await expect(scene).toContainText('Beşi de 10 adımda yedi; en uzun bekleme 3 adım.');
      if (i === 3) await expect(scene).toContainText('Beşi de 17 adımda yedi; en uzun bekleme 13 adım.');
      if (i === 4) {
        await expect(scene).toContainText('Beşi de 16 adımda yedi; en uzun bekleme 12 adım.');
        await expect(scene).toContainText('Masada 0 / 4 kişi');
      }
      if (i === 5) await expect(scene).toContainText('Beşi de 9 adımda yedi; en uzun bekleme 6 adım.');
    }
    await openTab(page, 'Yöntem ve zamanlama');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntem ve zamanlama' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td')).toHaveText(['2. adımda kilitlenme', '10 adım, en uzun bekleme 3']);
    await expect(rows.nth(3).locator('td')).toHaveText(['9 adım, en uzun bekleme 6', '9 adım, en uzun bekleme 3']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="masa"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Masa');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="kural"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kural');
    await noViolations(page);
  });

  test('deney: kademeli acıkmada çatal sırası da kilitlenmeden biter', async ({ page }) => {
    await openTopic(page, 'yemek-yiyen-filozoflar');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="masa"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Çatal alma' }).getByRole('radio', { name: 'küçük numara önce', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: 17 adım, en uzun bekleme 13.');
    await page.getByRole('radiogroup', { name: 'Acıkma' }).getByRole('radio', { name: 'kademeli', exact: true }).click();
    await expect(card).toContainText('Sonuç: 11 adım, en uzun bekleme 4.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(7300);
    await expect(page.locator('.aciklama p')).toContainText('F5 sol çatalını değil 1 numaralı çatalı ister');
    await expect(page.locator('.sahne')).toContainText('Beşi de 11 adımda yedi; en uzun bekleme 4 adım.');
  });
});

test.describe('Kilitlenme', () => {
  test('altı adım: döngü, zincir, tut ve bekle, el koyma, kaynak sırası; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'kilitlenme');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(7300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kilit-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Üç süreç aynı anda başlıyor; her biri kaynaklarını isteyecek.');
      if (i === 1) {
        await expect(scene).toContainText('Kilitlenme: P1, P2, P3 bir döngüde birbirini bekliyor.');
        await expect(scene).toContainText('Bekleme: P1 > P2 > P3 > P1');
      }
      if (i === 2) await expect(scene).toContainText('Üçü de 9 adımda bitti.');
      if (i === 3) await expect(scene).toContainText('Üçü de 9 adımda bitti.');
      if (i === 4) await expect(scene).toContainText('Üçü de 15 adımda bitti.');
      if (i === 5) await expect(scene).toContainText('Üçü de 11 adımda bitti.');
    }
    await openTab(page, 'Kırılan koşul');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Kırılan koşul' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td')).toHaveText(['2. adımda kilitlenme', '9 adımda bitti']);
    await expect(rows.nth(2).locator('td')).toHaveText(['15 adımda bitti', '11 adımda bitti']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="graf"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kaynak atama grafiği');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="kosullar"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Coffman koşulları');
    await noViolations(page);
  });

  test('deney: el koyma zincirde iki kez geri çekilir', async ({ page }) => {
    await openTopic(page, 'kilitlenme');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="graf"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Kırılan koşul' }).getByRole('radio', { name: 'el koyma yok', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: 15 adımda bitti.');
    await page.getByRole('radiogroup', { name: 'P3 ister' }).getByRole('radio', { name: 'yalnız R3', exact: true }).click();
    await expect(card).toContainText('Sonuç: 11 adımda bitti.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(7300);
    await expect(page.locator('.aciklama p')).toContainText('Süreçler toplam 2 kez elindekini bırakır');
    await expect(page.locator('.sahne')).toContainText('El koyma yok');
    await expect(page.locator('.sahne')).toContainText('kırıldı');
  });
});

test.describe('Bankacı algoritması', () => {
  test('altı adım: denetim, güvenli istek, güvensiz istek, denetimsiz verme, yetersiz kaynak; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'bankaci-algoritmasi');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(7300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/bankaci-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('Her süreç en çok ne isteyeceğini baştan bildirdi.');
      if (i === 1) {
        await expect(scene).toContainText('Sıra: P2 > P3 > P4 > P1');
        await expect(scene).toContainText('Herkes bitebiliyor: durum güvenli.');
      }
      if (i === 2) await expect(scene).toContainText('Güvenli olduğu için istek verildi.');
      if (i === 3) {
        await expect(scene).toContainText('İstek geri alındı; P1 bekler.');
        await expect(scene).toContainText('Bitemez: P1, P4');
      }
      if (i === 4) await expect(scene).toContainText('Kilitlenme: kalanlar birbirini bekliyor.');
      if (i === 5) await expect(scene).toContainText('Boşta yeterli A yok; P4 bekler.');
    }
    await openTab(page, 'Gelen istek');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Gelen istek' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(2).locator('td')).toHaveText(['geri alındı', 'kilitlenme']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="tablo"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Süreç tablosu');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="sira"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İstek ve sıra');
    await noViolations(page);
  });

  test('deney: P4 2 A isteği hemen veren sistemde de herkes biter', async ({ page }) => {
    await openTopic(page, 'bankaci-algoritmasi');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="vektor"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Gelen istek' }).getByRole('radio', { name: 'P4 2 A', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: güvenli.');
    await page.getByRole('radiogroup', { name: 'Sistem' }).getByRole('radio', { name: 'hemen verir', exact: true }).click();
    await expect(card).toContainText('Sonuç: hepsi bitti.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(7300);
    await expect(page.locator('.aciklama p')).toContainText('Süreçler P3 > P2 > P4 > P1 sırasıyla biter.');
    await expect(page.locator('.sahne')).toContainText('Bütün süreçler bitti.');
  });
});

test.describe('Planlama ölçütleri', () => {
  test('beş adım: FCFS, SJF, round robin ve bedelli geçiş; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'planlama-olcutleri');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/olcut-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('t = 0 ms');
      if (i === 1) await expect(scene).toContainText('Bitti: 13 ms, işlemci %100 dolu, 3 bağlam değişimi.');
      if (i === 2) await expect(scene).toContainText('4,75');
      if (i === 3) await expect(scene).toContainText('1,75');
      if (i === 4) await expect(scene).toContainText('Bitti: 19 ms, işlemci %68 dolu, 6 bağlam değişimi.');
    }
    await openTab(page, 'Yöntemler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntemler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(2).locator('td')).toHaveText(['dönüş 7,75, yanıt 1,75, işlemci %100', 'dönüş 12, yanıt 3,5, işlemci %68']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="kuyruk"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hazır kuyruğu');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="cizelge"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Zaman çizelgesi');
    await noViolations(page);
  });

  test('deney: SJF ve bedelli geçişte işler 16 ms sonra biter', async ({ page }) => {
    await openTopic(page, 'planlama-olcutleri');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cpu"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Yöntem' }).getByRole('radio', { name: 'SJF', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Ortalamalar: dönüş 8, yanıt 4,75, işlemci %100.');
    await page.getByRole('radiogroup', { name: 'Bağlam değiştirme' }).getByRole('radio', { name: '1 ms', exact: true }).click();
    await expect(card).toContainText('Ortalamalar: dönüş 9,5, yanıt 6,25, işlemci %81.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText('4 iş 16 ms sonra biter; verim ms başına 0,25 iş, işlemci %81 dolu.');
    await expect(page.locator('.sahne')).toContainText('Bitti: 16 ms, işlemci %81 dolu, 3 bağlam değişimi.');
  });
});

test.describe('FCFS ve SJF', () => {
  test('beş adım: konvoy etkisi, SJF, geç gelen kısa işler, SRTF; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'fcfs-sjf');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/sjf-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('t = 0 ms');
      if (i === 1) await expect(scene).toContainText('8,25');
      if (i === 2) await expect(scene).toContainText('2,75');
      if (i === 3) await expect(scene).toContainText('5,5');
      if (i === 4) await expect(scene).toContainText('Bitti: 15 ms, işlemci %100 dolu, 5 bağlam değişimi.');
    }
    await openTab(page, 'Yöntemler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Yöntemler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(2).locator('td')).toHaveText(['bekleme 2,75, dönüş 6,5', 'bekleme 2,5, dönüş 6,25']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="tablo"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Ölçüt tablosu');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="cpu"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İşlemci');
    await noViolations(page);
  });

  test('deney: geç gelen kısa işlerde SRTF iki kez keser', async ({ page }) => {
    await openTopic(page, 'fcfs-sjf');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="kuyruk"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Geliş' }).getByRole('radio', { name: 'birer ms arayla', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Ortalamalar: bekleme 6,75, dönüş 10,5.');
    await page.getByRole('radiogroup', { name: 'Yöntem' }).getByRole('radio', { name: 'SRTF', exact: true }).click();
    await expect(card).toContainText('Ortalamalar: bekleme 2,5, dönüş 6,25.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText('Sıra A > B > C > D > B > A olur; ortalama bekleme 2,5 ms, dönüş 6,25 ms. Çalışan iş 2 kez kesildi; ortalama yanıt 0 ms.');
  });
});

test.describe('Round robin', () => {
  test('altı adım: 2 ms dilim, kısa ve uzun dilim, geçişin bedeli, dengeli dilim; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'round-robin');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/rr-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('t = 0 ms');
      if (i === 1) await expect(scene).toContainText('Bitti: 14 ms, işlemci %100 dolu, 7 bağlam değişimi.');
      if (i === 2) await expect(scene).toContainText('Bitti: 14 ms, işlemci %100 dolu, 13 bağlam değişimi.');
      if (i === 3) await expect(scene).toContainText('Bitti: 14 ms, işlemci %100 dolu, 3 bağlam değişimi.');
      if (i === 4) await expect(scene).toContainText('Bitti: 27 ms, işlemci %52 dolu, 13 bağlam değişimi.');
      if (i === 5) await expect(scene).toContainText('Bitti: 18 ms, işlemci %78 dolu, 4 bağlam değişimi.');
    }
    await openTab(page, 'Dilimler');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Dilimler' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(3).locator('td')).toHaveText(['yanıt 5,5, dönüş 9, işlemci %100', 'yanıt 7, dönüş 10,5, işlemci %82']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="cizelge"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Zaman çizelgesi');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="kuyruk"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hazır kuyruğu');
    await noViolations(page);
  });

  test('deney: bedelli geçişte 8 ms dilim FCFS gibi çalışır', async ({ page }) => {
    await openTopic(page, 'round-robin');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cpu"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Bağlam değiştirme' }).getByRole('radio', { name: '1 ms', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Ortalamalar: yanıt 3,5, dönüş 14,5, işlemci %67.');
    await page.getByRole('radiogroup', { name: 'Dilim' }).getByRole('radio', { name: '8 ms', exact: true }).click();
    await expect(card).toContainText('Ortalamalar: yanıt 7, dönüş 10,5, işlemci %82.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText('Hepsi 17 ms sonra biter; 3 bağlam değişimi oldu. Ortalama yanıt 7 ms, dönüş 10,5 ms; işlemci %82 dolu. Dilim en uzun işten de uzun olduğu için hiçbir iş kesilmedi; round robin FCFS gibi çalıştı.');
  });
});

test.describe('Öncelikli planlama', () => {
  test('beş adım: kesmeyen ve kesen öncelik, yaşlanma; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'oncelikli-planlama');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/oncelik-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('t = 0 ms');
      if (i === 1) await expect(scene).toContainText('Bitti: 11 ms, işlemci %100 dolu, 3 bağlam değişimi.');
      if (i === 2) await expect(scene).toContainText('Bitti: 11 ms, işlemci %100 dolu, 4 bağlam değişimi.');
      if (i === 3) await expect(scene).toContainText('3,25');
      if (i === 4) await expect(scene).toContainText('Bitti: 11 ms, işlemci %100 dolu, 3 bağlam değişimi.');
    }
    await openTab(page, 'Kesme ve yaşlanma');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Kesme ve yaşlanma' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(1).locator('td')).toHaveText(['B 9 ms bekler, ortalama 3,75', 'B 6 ms bekler, ortalama 3,25']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="kuyruk"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hazır kuyruğu');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="tablo"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Ölçüt tablosu');
    await noViolations(page);
  });

  test('deney: kesen sürümde yaşlanma düşük öncelikli işi öne geçirir', async ({ page }) => {
    await openTopic(page, 'oncelikli-planlama');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cpu"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Yaşlanma' }).getByRole('radio', { name: 'her 2 ms', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Sonuç: B 6 ms bekler, ortalama 3.');
    await page.getByRole('radiogroup', { name: 'Kesme' }).getByRole('radio', { name: 'keser', exact: true }).click();
    await expect(card).toContainText('Sonuç: B 6 ms bekler, ortalama 3,25.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText('Sıra A > C > A > B > D olur; B 6 ms bekler, ortalama bekleme 3,25 ms. Çalışan iş 1 kez kesildi. B 6 ms anında en yüksek önceliğe ulaştı.');
  });
});

test.describe('Çok düzeyli kuyruk', () => {
  test('beş adım: sabit kuyruk, açlık, geri besleme, yükseltme; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'cok-duzeyli-kuyruk');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/kuyruk-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('t = 0 ms');
      if (i === 1) await expect(scene).toContainText('Bitti: 19 ms, işlemci %79 dolu, 4 bağlam değişimi.');
      if (i > 1) await expect(scene).toContainText('Bitti: 15 ms, işlemci %100 dolu, 4 bağlam değişimi.');
    }
    await openTab(page, 'Kuyruk yapıları');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Kuyruk yapıları' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(2).locator('td')).toHaveText(["U 3 ms bekler, K'lar ortalama 0,33", "U 3 ms bekler, K'lar ortalama 3"]);
    await closeSheet(page);
    await page.locator('.sahne [data-id="kuyruk"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Hazır kuyrukları');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="cpu"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('İşlemci');
    await noViolations(page);
  });

  test('deney: kısa işler art arda gelince yükseltme toplu işi aç bırakmaz', async ({ page }) => {
    await openTopic(page, 'cok-duzeyli-kuyruk');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="tablo"]').press('Enter');
    await page.getByRole('radiogroup', { name: 'Kısa işler' }).getByRole('radio', { name: 'art arda', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText("Sonuç: U 9 ms bekler, K'lar ortalama 0.");
    await page.getByRole('radiogroup', { name: 'Kuyruk yapısı' }).getByRole('radio', { name: 'yükseltmeli', exact: true }).click();
    await expect(card).toContainText("Sonuç: U 3 ms bekler, K'lar ortalama 3.");
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText("Sıra U > K1 > U > K2 > K3 olur; U 3 ms, K'lar ortalama 3 ms bekler. U 3 ms anında alt kuyruğa indi. U 4 ms anında yeniden üst kuyruğa çıktı.");
  });
});

test.describe('Linux CFS', () => {
  test('beş adım: eşit ağırlık, nice 5, nice -5, sıfırdan başlayan iş; tablo dolu, parça seçilir', async ({ page }, info) => {
    await openTopic(page, 'linux-cfs');
    const bar = page.locator('.adim-cubugu button');
    const scene = page.locator('.sahne');
    await expect(bar).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await bar.nth(i).click();
      await page.clock.runFor(8300);
      await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/cfs-${i + 1}.png` });
      if (i === 0) await expect(scene).toContainText('t = 0 ms');
      if (i === 1) await expect(scene).toContainText('24 ms, gelişten beri paylar: A %42, B %42, C %33.');
      if (i === 2) await expect(scene).toContainText('24 ms, gelişten beri paylar: A %54, B %17, C %58.');
      if (i === 3) await expect(scene).toContainText('24 ms, gelişten beri paylar: A %21, B %67, C %25.');
      if (i === 4) await expect(scene).toContainText('24 ms, gelişten beri paylar: A %33, B %33, C %67.');
    }
    await openTab(page, 'Paylar');
    const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: 'Paylar' }) }).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1).locator('td')).toHaveText(['A %54, B %17, C %58', 'A %42, B %13, C %92']);
    await closeSheet(page);
    await page.locator('.sahne [data-id="kuyruk"]').press('Enter');
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Kırmızı-siyah ağaç');
    await page.locator('.panel.bilgi .kapat').click();
    await page.locator('.sahne [data-id="tablo"]').click();
    await expect(page.locator('.panel.bilgi h3')).toHaveText('Pay tablosu');
    await noViolations(page);
  });

  test('deney: sıfırdan başlayan yeni iş, nice 5 olan işi neredeyse hiç çalıştırmaz', async ({ page }) => {
    await openTopic(page, 'linux-cfs');
    const bar = page.locator('.adim-cubugu button');
    const card = page.locator('.panel.bilgi');
    await bar.nth(1).click();
    await page.locator('.sahne [data-id="cpu"]').press('Enter');
    await page.getByRole('radiogroup', { name: "C'nin başlangıcı" }).getByRole('radio', { name: 'sıfır', exact: true }).click();
    await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
    await expect(bar).toHaveCount(2);
    await expect(card).toContainText('Paylar: A %33, B %33, C %67.');
    await page.getByRole('radiogroup', { name: "B'nin nice değeri" }).getByRole('radio', { name: '5', exact: true }).click();
    await expect(card).toContainText('Paylar: A %42, B %13, C %92.');
    await noViolations(page);
    await card.locator('.kapat').click();
    await bar.nth(1).click();
    await page.clock.runFor(8300);
    await expect(page.locator('.aciklama p')).toContainText("24 ms sonunda, geldiklerinden beri aldıkları paylar A %42, B %13 ve C %92 olur. Son vruntime'lar A 10, B 9,17, C 11. C gelince 9 ms boyunca kesintisiz çalıştı.");
  });
});

// Bellek yönetimi ünitesi: her konuda adımlar oynatılır, sahnenin son durumu, sonuç tablosu, parça kartı ve iki kollu deney
// denetlenir.
async function playSteps(page: Page, slug: string, short: string, texts: readonly string[], info: { project: { name: string } }) {
  await openTopic(page, slug);
  const bar = page.locator('.adim-cubugu button');
  const scene = page.locator('.sahne');
  await expect(bar).toHaveCount(texts.length);
  for (let i = 0; i < texts.length; i++) {
    await bar.nth(i).click();
    await page.clock.runFor(8300);
    await page.locator('.oynatici').screenshot({ animations: 'disabled', path: `ekran/${info.project.name}/${short}-${i + 1}.png` });
    await expect(scene).toContainText(texts[i]!);
  }
}
async function checkTable(page: Page, name: string, count: number, row: number, cells: readonly string[]) {
  await openTab(page, name);
  const rows = page.locator('.tablo-paneli').filter({ has: page.locator('h3', { hasText: name }) }).locator('tbody tr');
  await expect(rows).toHaveCount(count);
  await expect(rows.nth(row).locator('td')).toHaveText([...cells]);
  await closeSheet(page);
}
async function checkPart(page: Page, id: string, title: string) {
  await page.locator(`.sahne [data-id="${id}"]`).press('Enter');
  await expect(page.locator('.panel.bilgi h3')).toHaveText(title);
  await page.locator('.panel.bilgi .kapat').click();
}
async function tryLevers(page: Page, slug: string, part: string, levers: readonly (readonly [string, string])[], now: string) {
  await openTopic(page, slug);
  const bar = page.locator('.adim-cubugu button');
  const card = page.locator('.panel.bilgi');
  await bar.nth(1).click();
  await page.locator(`.sahne [data-id="${part}"]`).press('Enter');
  for (const [group, option] of levers) await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true }).click();
  await expect(page.locator('.deney-notu')).toContainText('Kendi deneyin oynuyor.');
  await expect(bar).toHaveCount(2);
  await expect(card).toContainText(now);
  await noViolations(page);
  await card.locator('.kapat').click();
  await bar.nth(1).click();
  await page.clock.runFor(8300);
}

test.describe('Mantıksal ve fiziksel adres', () => {
  test('dört adım: kurulum, P1, P2, sınırsız; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'adres-uzayi', 'adres', ['Başlangıç: henüz erişim yok.', 'Bitti: tuzak, P1 durduruldu.', 'Bitti: tuzak, P2 durduruldu.', 'Bitti: P2 sürecinin belleği bozuldu.'], info);
    await checkTable(page, 'Son erişim', 2, 0, ['850 tuzağa düştü', '850, P2 belleğinde']);
    await checkPart(page, 'mmu', 'MMU yazmaçları');
    await checkPart(page, 'bellek', 'Fiziksel bellek');
    await noViolations(page);
  });

  test('deney: P2 sınır denetimi olmadan P3 belleğine yazar', async ({ page }) => {
    await tryLevers(page, 'adres-uzayi', 'adres', [['Çalışan süreç', 'P2'], ['Sınır denetimi', 'kapalı']], 'Son erişim: 850, P3 belleğinde.');
    await expect(page.locator('.aciklama p')).toContainText('850 denetlenmeden 2850 adresine çevrildi; bu adres P3 sürecinin belleğinde.');
  });
});

test.describe('Bitişik bellek', () => {
  test('beş adım: üç yöntem ve sıkıştırma; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'bitisik-bellek',
      'bitisik',
      ['Başlangıç: henüz erişim yok.', 'Bitti: 1 istek sığmadı, 130 KB boş kaldı.', 'Bitti: 1 istek sığmadı, 50 KB boş kaldı.', 'Bitti: 1 istek sığmadı, 130 KB boş kaldı.', 'Bitti: bütün istekler yerleşti, 10 KB boş.'],
      info,
    );
    await checkTable(page, 'Sonuç', 3, 1, ['G sığmadı', '230 KB taşındı']);
    await checkPart(page, 'mmu', 'Boşluk listesi');
    await noViolations(page);
  });

  test('deney: en kötü yeten sıkıştırmayla bütün istekleri yerleştirir', async ({ page }) => {
    await tryLevers(page, 'bitisik-bellek', 'adres', [['Yerleşim yöntemi', 'en kötü yeten'], ['Sıkıştırma', 'var']], 'Sonuç: 140 KB taşındı.');
    await expect(page.locator('.aciklama p')).toContainText('Sıkıştırma için 140 KB taşındı.');
  });
});

test.describe('Sayfalama', () => {
  test('dört adım: 1024, ikili, 2048; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'sayfalama',
      'sayfalama',
      ['Başlangıç: henüz erişim yok.', 'Bitti: tablonun dışındaki adres tuzağa düştü.', 'adres 110010000000', 'Bitti: son adres boş kalan sayfa parçasına düştü.'],
      info,
    );
    await checkTable(page, '3200 ve iç parça', 2, 1, ['1152; iç parça 1596', '1152; iç parça 1596']);
    await checkPart(page, 'mmu', 'Sayfa tablosu');
    await noViolations(page);
  });

  test('deney: 2048 baytlık sayfada 3200 tuzağa düşmez', async ({ page }) => {
    await tryLevers(page, 'sayfalama', 'mmu', [['Sayfa boyu', '2048 bayt']], '3200 için sonuç: 1152; iç parça 1596.');
    await expect(page.locator('.aciklama p')).toContainText('3200 sayfa 1 içinde ve 1152 adresine çevrilir');
  });
});

test.describe('TLB', () => {
  test('dört adım: yerel iki ve dört kayıt, dağınık dört kayıt; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'tlb', 'tlb', ['Başlangıç: henüz erişim yok.', 'Bitti: isabet %42, ortalama 158,33 ns.', 'Bitti: isabet %75, ortalama 125 ns.', 'Bitti: isabet %8, ortalama 191,67 ns.'], info);
    await checkTable(page, 'İsabet ve süre', 2, 0, ['%42, 158,33 ns', '%75, 125 ns']);
    await checkPart(page, 'mmu', 'TLB');
    await noViolations(page);
  });

  test('deney: dağınık desen iki kayıtta hiç isabet almaz', async ({ page }) => {
    await tryLevers(page, 'tlb', 'adres', [['Erişim deseni', 'dağınık']], 'Sonuç: %0, 200 ns.');
    await expect(page.locator('.aciklama p')).toContainText('12 erişimin 0 tanesi isabet, oran %0; ortalama erişim 200 ns.');
  });
});

test.describe('Segmentasyon', () => {
  test('dört adım: P1, P2 ve izin denetimi olmadan; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'segmentasyon', 'segment', ['Başlangıç: henüz erişim yok.', 'Bitti: tuzak, P1 durduruldu.', 'Bitti: tuzak, P2 durduruldu.', 'Bitti: ortak kod bozuldu, sonra P1 tuzağa düştü.'], info);
    await checkTable(page, 'Sonuç', 2, 1, ['izin tuzağı', 'kod bozuk']);
    await checkPart(page, 'mmu', 'Kesim tablosu');
    await noViolations(page);
  });

  test('deney: P2 izin denetimi olmadan ortak kodu bozar', async ({ page }) => {
    await tryLevers(page, 'segmentasyon', 'mmu', [['Çalışan süreç', 'P2'], ['İzin denetimi', 'kapalı']], 'Sonuç: kod bozuk.');
    await expect(page.locator('.aciklama p')).toContainText('bu kod iki sürecin ortak kodu');
  });
});

test.describe('Sanal bellek', () => {
  test('dört adım: yerel, geniş, SSD; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'sanal-bellek', 'sanal', ['Başlangıç: henüz erişim yok.', 'Bitti: 2 sayfa hatası, ortalama 1333,5 µs.', 'Bitti: 6 sayfa hatası, ortalama 4000,1 µs.', 'Bitti: 6 sayfa hatası, ortalama 50,1 µs.'], info);
    await checkTable(page, 'Hata ve ortalama', 2, 0, ['2 hata, 1333,5 µs', '2 hata, 16,83 µs']);
    await checkPart(page, 'mmu', 'Erişim süresi');
    await noViolations(page);
  });

  test('deney: yerel dizi SSD ile', async ({ page }) => {
    await tryLevers(page, 'sanal-bellek', 'kayit', [['Disk', 'SSD, 0,1 ms']], 'Sonuç: 2 hata, 16,83 µs.');
    await expect(page.locator('.aciklama p')).toContainText('12 erişimde 2 sayfa hatası oldu; ortalama erişim 16,83 µs.');
  });
});

test.describe('Sayfa değiştirme', () => {
  test('beş adım: FIFO üç ve dört çerçeve, LRU, OPT; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'sayfa-degistirme',
      'degistirme',
      ['Başlangıç: henüz erişim yok.', 'Bitti: 12 başvuruda 9 sayfa hatası.', 'Bitti: 12 başvuruda 10 sayfa hatası.', 'Bitti: 12 başvuruda 8 sayfa hatası.', 'Bitti: 12 başvuruda 6 sayfa hatası.'],
      info,
    );
    await checkTable(page, 'Sayfa hatası', 3, 0, ['9 hata', '10 hata']);
    await checkPart(page, 'mmu', 'Karar tablosu');
    await noViolations(page);
  });

  test('deney: LRU üç çerçeveyle', async ({ page }) => {
    await tryLevers(page, 'sayfa-degistirme', 'bellek', [['Algoritma', 'LRU']], 'Sayfa hatası: 10 hata.');
    await expect(page.locator('.aciklama p')).toContainText('Aynı algoritma 3 çerçeveyle 10, 4 çerçeveyle 8 hata verir');
  });
});

test.describe('Bellek koruması', () => {
  test('dört adım: saldırı, NX, ASLR; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'bellek-korumasi', 'koruma', ['Başlangıç: henüz erişim yok.', 'Bitti: saldırgan süreci ele geçirdi.', 'Bitti: NX tuzak kurdu, süreç durdu.', 'Bitti: süreç çöktü, saldırı kodu çalışmadı.'], info);
    await checkTable(page, 'Saldırının sonucu', 2, 1, ['çökme', 'saldırı başarılı']);
    await checkPart(page, 'mmu', 'Sayfa izinleri');
    await noViolations(page);
  });

  test('deney: NX ve ASLR birlikte açık', async ({ page }) => {
    await tryLevers(page, 'bellek-korumasi', 'kayit', [['NX', 'açık'], ['ASLR', 'açık']], 'Sonuç: çökme.');
    await expect(page.locator('.aciklama p')).toContainText('saldırganın bildiği 0x7F00 hiçbir bölgede değil');
  });
});

test.describe('Dosya ve dizin', () => {
  test('beş adım: mutlak, göreli, üst dizin, kökten; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'dosya-dizin',
      'dizin',
      ['Başlangıç: henüz işlem yok.', 'Bitti: yol çözüldü, inode 14; 3 dizin okundu.', 'Bitti: yol çözüldü, inode 12; 1 dizin okundu.', 'Bitti: yol çözüldü, inode 14; 3 dizin okundu.', 'Bitti: ali bulunamadı, dosya yok hatası.'],
      info,
    );
    await checkTable(page, 'Yolun sonucu', 3, 1, ['inode 12', 'bulunamadı', 'bulunamadı']);
    await checkPart(page, 'mmu', 'Dizin kayıtları');
    await noViolations(page);
  });

  test('deney: göreli yol başka çalışma dizininde', async ({ page }) => {
    await tryLevers(page, 'dosya-dizin', 'kayit', [['Yol', 'not.txt'], ['Çalışma dizini', '/home/ali']], 'Sonuç: bulunamadı.');
    await expect(page.locator('.aciklama p')).toContainText('Aynı yol başka bir çalışma dizininde başka sonuç verir');
  });
});

test.describe('inode', () => {
  test('dört adım: sert, sembolik, kırık bağlantı; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'inode', 'inode', ['Başlangıç: henüz işlem yok.', 'Bitti: kopya okundu, içerik merhaba.', 'Bitti: kopya okundu, içerik merhaba.', 'Bitti: kopya kırık bir bağlantı.'], info);
    await checkTable(page, 'kopya okunur mu', 2, 1, ['okundu', 'kırık bağlantı', 'kırık bağlantı']);
    await checkPart(page, 'mmu', 'Dizin');
    await noViolations(page);
  });

  test('deney: sembolik bağlantı, hedef taşınır', async ({ page }) => {
    await tryLevers(page, 'inode', 'kayit', [['Bağlantı türü', 'sembolik'], ['Sonra', 'not.txt taşınır']], 'kopya: kırık bağlantı.');
    await expect(page.locator('.aciklama p')).toContainText('yolu artık hiçbir dosyayı göstermiyor');
  });
});

test.describe('Dosya izinleri', () => {
  test('beş adım: sahip, grup, diğer, sınıf sırası; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'dosya-izinleri',
      'izin',
      ['Başlangıç: henüz işlem yok.', 'Bitti: ayse için izinler rw-.', 'Bitti: ali için izinler r--.', 'Bitti: can için izinler ---.', 'Bitti: ali için izinler ---.'],
      info,
    );
    await checkTable(page, 'Kullanıcının izinleri', 3, 2, ['---', 'r--', 'r-x']);
    await checkPart(page, 'mmu', 'İzin tablosu');
    await noViolations(page);
  });

  test('deney: can ve 755', async ({ page }) => {
    await tryLevers(page, 'dosya-izinleri', 'kayit', [['Kullanıcı', 'can'], ['Mod', '755']], 'İzinler: r-x.');
    await expect(page.locator('.aciklama p')).toContainText('can için izinler r-x');
  });
});

test.describe('Kullanıcılar ve ayrıcalıklar', () => {
  test('dört adım: normal, setuid root, setuid ayse; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'kullanicilar-ayricaliklar',
      'ayricalik',
      ['Başlangıç: henüz işlem yok.', 'Bitti: yedekle ali olarak 1 dosya okudu.', 'Bitti: yedekle root olarak 3 dosya okudu.', 'Bitti: yedekle ayse olarak 1 dosya okudu.'],
      info,
    );
    await checkTable(page, 'Etkin kullanıcı ve okunan', 2, 1, ['root olarak 3/3', 'ayse olarak 1/3']);
    await checkPart(page, 'mmu', 'Dosyalar');
    await noViolations(page);
  });

  test('deney: setuid açık, sahip ayse', async ({ page }) => {
    await tryLevers(page, 'kullanicilar-ayricaliklar', 'kayit', [['setuid biti', 'açık'], ['Programın sahibi', 'ayse']], 'Sonuç: ayse olarak 1/3.');
    await expect(page.locator('.aciklama p')).toContainText('kendi dosyası plan.md reddedildi');
  });
});

test.describe('Disk planlama', () => {
  test('altı adım: FCFS, SSTF, SCAN, C-SCAN, LOOK; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'disk-planlama',
      'disk',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: FCFS kafayı toplam 640 silindir oynattı.',
        'Bitti: SSTF kafayı toplam 236 silindir oynattı.',
        'Bitti: SCAN kafayı toplam 236 silindir oynattı.',
        'Bitti: C-SCAN kafayı toplam 382 silindir oynattı.',
        'Bitti: LOOK kafayı toplam 208 silindir oynattı.',
      ],
      info,
    );
    await checkTable(page, 'Toplam kafa hareketi', 5, 3, ['386 silindir', '382 silindir']);
    await checkPart(page, 'mmu', 'İstek kuyruğu');
    await noViolations(page);
  });

  test('deney: SCAN 199 yönünde', async ({ page }) => {
    await tryLevers(page, 'disk-planlama', 'kayit', [['Algoritma', 'SCAN'], ['Başlangıç yönü', '199 yönü']], 'Toplam: 331 silindir.');
    await expect(page.locator('.aciklama p')).toContainText('FCFS aynı kuyrukta 640 silindir oynatır');
  });
});

test.describe('Günlüklü dosya sistemi', () => {
  test('beş adım: günlüksüz, erken ve geç çökme, sıralı günlük; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'gunluklu-dosya-sistemi',
      'gunluk',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: dosya çöp veri gösteriyor ve kimse fark etmedi.',
        'Bitti: ekleme kayboldu ama disk tutarlı.',
        'Bitti: dosya yeni halinde, disk tutarlı.',
        'Bitti: dosya yeni halinde, disk tutarlı.',
      ],
      info,
    );
    await checkTable(page, 'Kurtarmadan sonra disk', 3, 0, ['yeni hal', 'tam tarama', 'çöp veri']);
    await checkPart(page, 'mmu', 'Blok tablosu');
    await noViolations(page);
  });

  test('deney: günlük yok, erken çökme', async ({ page }) => {
    await tryLevers(page, 'gunluklu-dosya-sistemi', 'kayit', [['Günlük', 'yok'], ['Çökme', 'erken']], 'Sonuç: tam tarama.');
    await expect(page.locator('.aciklama p')).toContainText('fsck onu ancak bütün diski tarayarak bulur');
  });
});

test.describe('Klasik şifreler', () => {
  test('beş adım: Sezar, tekrar, Vigenère, aralık; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'klasik-sifreler',
      'klasik',
      ['Başlangıç: henüz işlem yok.', 'Bitti: şifreli metin VDOGLULRQGD.', 'Bitti: şifreli metin DQDQDV.', 'Bitti: şifreli metin KBDXOV.', 'Bitti: şifreli metin COONWUSCQNO.'],
      info,
    );
    await checkTable(page, 'Şifreli metin', 3, 1, ['COONWUSCQNO', 'KBDXOV']);
    await checkPart(page, 'mmu', 'Anahtar tablosu');
    await noViolations(page);
  });

  test('deney: LIMON ve ANANAS', async ({ page }) => {
    await tryLevers(page, 'klasik-sifreler', 'kayit', [['Anahtar', 'LIMON'], ['Metin', 'ANANAS']], 'Şifreli metin: LVMBND.');
    await expect(page.locator('.aciklama p')).toContainText('ANANAS şifrelenince LVMBND oldu');
  });
});

test.describe('XOR ve tek kullanımlık şerit', () => {
  test('dört adım: tek kullanım, iki kez, kısa anahtar; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'xor-tek-kullanimlik',
      'xor',
      ['Başlangıç: henüz işlem yok.', 'Bitti: her anahtar eşit olasılıklı; mesaj gizli.', 'Bitti: C1 ⊕ C2 = 10 14 01 08, anahtar aradan çıktı.', 'Bitti: anahtar tek bayt; 256 deneme yeter.'],
      info,
    );
    await checkTable(page, 'Saldırganın elde ettiği', 2, 0, ['hiçbir şey', 'P1 ⊕ P2']);
    await checkPart(page, 'bellek', 'Bitler');
    await noViolations(page);
  });

  test('deney: tek bayt, iki kez', async ({ page }) => {
    await tryLevers(page, 'xor-tek-kullanimlik', 'kayit', [['Anahtar', 'tek bayt'], ['Kullanım', 'iki kez']], 'Saldırganın elde ettiği: deneyerek düz metin.');
    await expect(page.locator('.aciklama p')).toContainText('CUMA 69 7F 67 6B oldu');
  });
});

test.describe('Akış şifreleri', () => {
  test('dört adım: en uzun periyot, kısa döngü, başlangıç değeri; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'akis-sifreleri', 'akissifre', ['Başlangıç: henüz işlem yok.', 'Bitti: periyot 15.', 'Bitti: periyot 6.', 'Bitti: periyot 3.'], info);
    await checkTable(page, 'Akışın periyodu', 2, 1, ['6', '3']);
    await checkPart(page, 'adres', 'Üreteç');
    await noViolations(page);
  });

  test('deney: b3 ⊕ b4 ve 0110', async ({ page }) => {
    await tryLevers(page, 'akis-sifreleri', 'kayit', [['Geri besleme', 'b3 ⊕ b4'], ['Başlangıç', '0110']], 'Periyot: 15.');
    await expect(page.locator('.aciklama p')).toContainText('Anahtar akışı 0110101111000100');
  });
});

test.describe('Blok şifreler ve DES', () => {
  test('dört adım: tek tur, dört tur, çözme; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'blok-sifreler', 'feistel', ['Başlangıç: henüz işlem yok.', 'Bitti: şifreli blok 14.', 'Bitti: şifreli blok C1.', 'Bitti: çözülen blok B4.'], info);
    await checkTable(page, 'Çıkan blok', 2, 0, ['14', '61', 'C1']);
    await checkPart(page, 'mmu', 'Tur tablosu');
    await noViolations(page);
  });

  test('deney: çöz, 2 tur', async ({ page }) => {
    await tryLevers(page, 'blok-sifreler', 'kayit', [['Yön', 'çöz'], ['Tur', '2']], 'Çıktı: B4.');
    await expect(page.locator('.aciklama p')).toContainText('Şifreli 61 bloğu 2 turla çözülünce B4 geri geldi');
  });
});

test.describe('AES', () => {
  test('beş adım: bir tur, iki tur, MixColumns ve ShiftRows olmadan; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'aes',
      'aes',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: 1 turdan sonra 4/16 bayt farklı.',
        'Bitti: 2 turdan sonra 16/16 bayt farklı.',
        'Bitti: 2 turdan sonra 1/16 bayt farklı.',
        'Bitti: 2 turdan sonra 4/16 bayt farklı.',
      ],
      info,
    );
    await checkTable(page, 'Farklı bayt', 3, 2, ['16/16', '4/16', '1/16']);
    await checkPart(page, 'bellek', 'Durum');
    await noViolations(page);
  });

  test('deney: 3 tur, ShiftRows yok', async ({ page }) => {
    await tryLevers(page, 'aes', 'kayit', [['Tur', '3'], ['Katmanlar', 'ShiftRows yok']], 'Farklı bayt: 4/16.');
    await expect(page.locator('.aciklama p')).toContainText('3 turdan sonra 4 bayt farklı');
  });
});

test.describe('Çalışma kipleri', () => {
  test('beş adım: ECB, CBC, CTR, GCM; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'calisma-kipleri',
      'kipler',
      ['Başlangıç: henüz işlem yok.', 'Bitti: çözülen metin EVET.', 'Bitti: çözülen metin E?DT.', 'Bitti: çözülen metin EWET.', 'Bitti: mesaj reddedildi, hiçbir blok çözülmedi.'],
      info,
    );
    await checkTable(page, 'Alıcının elde ettiği', 4, 3, ['EVET', 'red']);
    await checkPart(page, 'kayit', 'Gönderme kaydı');
    await noViolations(page);
  });

  test('deney: ECB ve bit çevirme', async ({ page }) => {
    await tryLevers(page, 'calisma-kipleri', 'adres', [['Kip', 'ECB'], ['Saldırı', 'bit çevirme']], 'Alıcı: E?ET.');
    await expect(page.locator('.aciklama p')).toContainText('yalnız ikinci blok bozuldu');
  });
});

test.describe('Modüler aritmetik', () => {
  test('beş adım: üreteç, kısa döngü, bileşik modül, ortak bölen; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'moduler-aritmetik',
      'moduler',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: 10. kuvvette 1, 10 kalanın hepsi görüldü.',
        'Bitti: 5. kuvvette 1, 10 kalanın 5 tanesi görüldü.',
        'Bitti: 4. kuvvette 1, 14 kalanın 4 tanesi görüldü.',
        'Bitti: kuvvet hiç 1 olmadı; 3 sayısının tersi yok.',
      ],
      info,
    );
    await checkTable(page, 'Kuvvetlerin döngüsü', 2, 1, ['4 adımda 1', '1 olmaz']);
    await checkPart(page, 'bellek', 'Kalanlar');
    await noViolations(page);
  });

  test('deney: 15 ve 3', async ({ page }) => {
    await tryLevers(page, 'moduler-aritmetik', 'kayit', [['Modül', '15, bileşik'], ['Taban', '3']], 'Sonuç: 1 olmaz.');
    await expect(page.locator('.aciklama p')).toContainText('Kalanlar sırayla: 3, 9, 12, 6');
  });
});

test.describe('RSA', () => {
  test('dört adım: anahtar, küçük n, büyük n; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'rsa',
      'rsa',
      ['Başlangıç: henüz işlem yok.', 'Bitti: m = 8 geri geldi.', 'Bitti: 3 bölmede n çarpanlarına ayrıldı, m = 8.', 'Bitti: 16 bölmede n çarpanlarına ayrıldı, m = 42.'],
      info,
    );
    await checkTable(page, 'Mesaja kim ulaştı', 2, 1, ['alıcı d ile çözdü', '16 bölmede kırıldı']);
    await checkPart(page, 'mmu', 'Anahtarlar');
    await noViolations(page);
  });

  test('deney: büyük n, alıcı', async ({ page }) => {
    await tryLevers(page, 'rsa', 'kayit', [['Anahtar', 'n = 3233'], ['Bakan', 'alıcı']], 'Sonuç: alıcı d ile çözdü.');
    await expect(page.locator('.aciklama p')).toContainText('c = 2557 olarak gitti');
  });
});

test.describe('Diffie-Hellman', () => {
  test('dört adım: dinleyen, ortadaki adam, imza; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'diffie-hellman',
      'dh',
      ['Başlangıç: henüz işlem yok.', 'Bitti: ortak anahtar 2; saldırgan yalnız A ile B\'yi gördü.', 'Bitti: Ali 9, Bora 10 buldu; ikisi de saldırganda.', 'Bitti: imza tutmadı, anahtar kurulmadı.'],
      info,
    );
    await checkTable(page, 'Ortak anahtarın durumu', 2, 1, ['saldırganda', 'saldırı fark edildi']);
    await checkPart(page, 'mmu', 'Ağdaki mesajlar');
    await noViolations(page);
  });

  test('deney: dinleyen saldırgan, imzalı değerler', async ({ page }) => {
    await tryLevers(page, 'diffie-hellman', 'kayit', [['Saldırgan', 'dinler'], ['Doğrulama', 'imza']], 'Ortak anahtar: gizli kaldı.');
    await expect(page.locator('.aciklama p')).toContainText('ikisi de 2 buldu');
  });
});

test.describe('Eliptik eğri kriptografisi', () => {
  test('dört adım: tek tek ekleme, ikiye katlama, k = 16; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(page, 'eliptik-egri', 'egri', ['Başlangıç: henüz işlem yok.', 'Bitti: 11P = 13, 10; 10 işlem.', 'Bitti: 11P = 13, 10; 5 işlem.', 'Bitti: 16P = 10, 11; 4 işlem.'], info);
    await checkTable(page, 'kP kaç işlemde bulundu', 2, 0, ['10 işlem', '15 işlem']);
    await checkPart(page, 'bellek', 'Katlar');
    await noViolations(page);
  });

  test('deney: tek tek, k = 16', async ({ page }) => {
    await tryLevers(page, 'eliptik-egri', 'kayit', [['Yöntem', 'tek tek ekle'], ['Gizli k', '16']], 'kP için: 15 işlem.');
    await expect(page.locator('.aciklama p')).toContainText('16P bulundu, yani x = 10 ve y = 11');
  });
});

test.describe('Anahtar yönetimi', () => {
  test('dört adım: RSA ile taşıma, yenileme, ileri gizlilik; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'anahtar-yonetimi',
      'yonetim',
      ['Başlangıç: henüz işlem yok.', 'Bitti: kayıtlı 6 oturumdan 6 tanesi okunur.', 'Bitti: kayıtlı 6 oturumdan 3 tanesi okunur.', 'Bitti: kayıtlı 6 oturumdan 0 tanesi okunur.'],
      info,
    );
    await checkTable(page, 'Sızıntıdan sonra okunan oturum', 2, 0, ['6 oturum', '3 oturum']);
    await checkPart(page, 'kayit', 'Kayıtlı oturumlar');
    await noViolations(page);
  });

  test('deney: geçici DH, yenileme', async ({ page }) => {
    await tryLevers(page, 'anahtar-yonetimi', 'kayit', [['Oturum anahtarı', 'geçici DH'], ['Yenileme', '3 oturumda bir']], 'Sızıntıdan sonra: 0 oturum.');
    await expect(page.locator('.aciklama p')).toContainText('Buna ileri gizlilik denir');
  });
});

test.describe('Hash fonksiyonları', () => {
  test('beş adım: sağlama toplamı, çarpışma, SHA-256; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'hash',
      'hash',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: özetin 32 bitinden 3 tanesi değişti.',
        'Bitti: iki mesajın özeti aynı, 0000015a; çarpışma.',
        'Bitti: özetin 32 bitinden 19 tanesi değişti.',
        'Bitti: özetin 32 bitinden 16 tanesi değişti.',
      ],
      info,
    );
    await checkTable(page, 'Özette değişen bit', 2, 0, ['3 bit', 'çarpışma']);
    await checkPart(page, 'bellek', 'Özet baytları');
    await noViolations(page);
  });

  test('deney: SHA-256, rakam yeri', async ({ page }) => {
    await tryLevers(page, 'hash', 'kayit', [['Fonksiyon', 'SHA-256'], ['Değişiklik', 'rakam yeri']], 'Özette değişen: 16 bit.');
    await expect(page.locator('.aciklama p')).toContainText('ilk 32 bitten 16 tanesi değişti');
  });
});

test.describe('MAC ve HMAC', () => {
  test('dört adım: düz özet, HMAC, tekrar; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'hmac',
      'hmac',
      ['Başlangıç: henüz işlem yok.', 'Bitti: sahte 990 TL emri kabul edildi.', 'Bitti: değiştirilen mesaj reddedildi, ödeme yok.', 'Bitti: aynı emir iki kez ödendi, toplam 380 TL.'],
      info,
    );
    await checkTable(page, "Bora'nın kararı", 2, 0, ['sahte kabul', 'iki kez ödendi']);
    await checkPart(page, 'bellek', 'Kim ne biliyor');
    await noViolations(page);
  });

  test('deney: HMAC, tekrar', async ({ page }) => {
    await tryLevers(page, 'hmac', 'kayit', [['Etiket', 'HMAC'], ['Saldırgan', 'tekrar yollar']], "Bora'nın kararı: iki kez ödendi.");
    await expect(page.locator('.aciklama p')).toContainText('sıra numarası ya da zaman damgası');
  });
});

test.describe('Dijital imza', () => {
  test('beş adım: imza, değişen mesaj, sahte anahtar, sertifika; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'dijital-imza',
      'imza',
      [
        'Başlangıç: henüz işlem yok.',
        "Bitti: Ali'nin imzası doğrulandı.",
        'Bitti: imza tutmadı, mesaj reddedildi.',
        "Bitti: sahte imza Ali'ninmiş gibi kabul edildi.",
        'Bitti: imza tutmadı, mesaj reddedildi.',
      ],
      info,
    );
    await checkTable(page, "Bora'nın kararı", 3, 2, ['sahte kabul', 'reddedildi']);
    await checkPart(page, 'mmu', 'Açık anahtarlar');
    await noViolations(page);
  });

  test('deney: mesaj değişir, anahtar sertifikalı', async ({ page }) => {
    await tryLevers(page, 'dijital-imza', 'kayit', [['Saldırı', 'mesajı değiştirir'], ['Açık anahtar', 'sertifikayla']], "Bora'nın kararı: reddedildi.");
    await expect(page.locator('.aciklama p')).toContainText('İmzadan 549, yeni mesajın özetinden 850 çıktı');
  });
});

test.describe('Doğum günü saldırısı', () => {
  test('beş adım: 8 ve 12 bitte çarpışma ve sabit hedef; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'dogum-gunu-saldirisi',
      'dogum',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: 14 denemede çarpışma, beklenen yaklaşık 28.',
        'Bitti: 332 denemede hedef bulundu, beklenen yaklaşık 256.',
        'Bitti: 121 denemede çarpışma, beklenen yaklaşık 113.',
        'Bitti: 4720 denemede hedef bulundu, beklenen yaklaşık 4096.',
      ],
      info,
    );
    await checkTable(page, 'Deneme sayısı', 2, 0, ['14', '332']);
    await checkPart(page, 'kayit', 'Son 16 özet');
    await noViolations(page);
  });

  test('deney: 12 bit, sabit hedef', async ({ page }) => {
    await tryLevers(page, 'dogum-gunu-saldirisi', 'kayit', [['Çıktı', '12 bit'], ['Arama', 'sabit hedef']], 'Deneme sayısı: 4720.');
    await expect(page.locator('.aciklama p')).toContainText('tek bir değere karşılaştırıldı');
  });
});

test.describe('Sertifikalar ve PKI', () => {
  test('beş adım: zincir, süresi dolmuş, sahte kök, eklenen kök; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'pki',
      'pki',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: sertifika geçerli, bağlantı kuruldu.',
        'Bitti: süresi dolmuş, tarayıcı uyarı gösterdi.',
        'Bitti: kök bilinmiyor, tarayıcı uyarı gösterdi.',
        'Bitti: sahte sertifika kabul edildi.',
      ],
      info,
    );
    await checkTable(page, 'Tarayıcının kararı', 4, 3, ['red: kök', 'sahte kabul']);
    await checkPart(page, 'bellek', 'Sertifikalar ve kök deposu');
    await noViolations(page);
  });

  test('deney: saldırganın sertifikası, kökü ekli', async ({ page }) => {
    await tryLevers(page, 'pki', 'kayit', [['Sertifika', 'saldırganın'], ['Kök deposu', 'saldırganın kökü ekli']], 'Tarayıcının kararı: sahte kabul.');
    await expect(page.locator('.aciklama p')).toContainText('trafik denetim yazılımları');
  });
});

test.describe('TLS el sıkışması', () => {
  test('beş adım: TLS 1.2, TLS 1.3, bilet, 0-RTT; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'tls',
      'tls',
      [
        'Başlangıç: henüz işlem yok.',
        "Bitti: veri 100. ms'de, 2 gidiş dönüş sonra gitti.",
        "Bitti: veri 50. ms'de, 1 gidiş dönüş sonra gitti.",
        "Bitti: veri 50. ms'de, 1 gidiş dönüş sonra gitti.",
        'Bitti: veri beklemeden gitti, ama tekrar edilebilir.',
      ],
      info,
    );
    await checkTable(page, 'İlk verinin gönderildiği an', 2, 0, ['100 ms', '50 ms']);
    await checkPart(page, 'bellek', 'Zaman ekseni');
    await noViolations(page);
  });

  test('deney: TLS 1.3, yeniden bağlanma', async ({ page }) => {
    await tryLevers(page, 'tls', 'kayit', [['Sürüm', 'TLS 1.3'], ['Bağlantı', 'yeniden bağlanma']], 'İlk veri: 0 ms.');
    await expect(page.locator('.aciklama p')).toContainText('kaydedip yeniden yollayabilir');
  });
});

test.describe('HTTPS', () => {
  test('dört adım: yönlendirme, SSL sıyırma, HSTS; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'https',
      'https',
      ['Başlangıç: henüz işlem yok.', 'Bitti: saldırgan ilk isteği okudu, parola güvende.', 'Bitti: saldırgan parolayı açık okudu.', 'Bitti: saldırgan yalnız alan adını gördü.'],
      info,
    );
    await checkTable(page, 'Saldırganın eline geçen', 2, 0, ['ilk istek', 'parola']);
    await checkPart(page, 'bellek', 'Hatlar');
    await noViolations(page);
  });

  test('deney: HSTS var, dinleyen saldırgan', async ({ page }) => {
    await tryLevers(page, 'https', 'kayit', [['HSTS kaydı', 'var'], ['Saldırgan', 'dinler']], 'Saldırganın eline geçen: alan adı.');
    await expect(page.locator('.aciklama p')).toContainText('ilk mesajındaki alan adını');
  });
});

test.describe('SSH', () => {
  test('dört adım: uyarı, ilk bağlantı, anahtarla giriş; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'ssh',
      'ssh',
      ['Başlangıç: henüz işlem yok.', 'Bitti: parmak izi tutmadı, bağlantı kurulmadı.', 'Bitti: saldırgan parolayla sunucuya girdi.', 'Bitti: imza başka oturuma ait, saldırgan giremedi.'],
      info,
    );
    await checkTable(page, 'Saldırganın sonucu', 2, 1, ['sunucuya girdi', 'giriş reddedildi']);
    await checkPart(page, 'bellek', 'known_hosts ve kimlikler');
    await noViolations(page);
  });

  test('deney: kayıtlı, anahtarla giriş', async ({ page }) => {
    await tryLevers(page, 'ssh', 'kayit', [['known_hosts', 'kayıtlı'], ['Giriş', 'anahtar']], 'Sonuç: bağlantı durdu.');
    await expect(page.locator('.aciklama p')).toContainText('İmza hiç atılmadı');
  });
});

test.describe('VPN ve IPsec', () => {
  test('dört adım: AH, ESP, tünel; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'vpn-ipsec',
      'ipsec',
      ['Başlangıç: henüz işlem yok.', 'Bitti: paket değişmedi, ama her şey okundu.', 'Bitti: içerik gizli, kimin kiminle konuştuğu açık.', 'Bitti: yalnız iki geçit görünüyor; bu bir VPN.'],
      info,
    );
    await checkTable(page, 'Gözlemcinin okuduğu', 2, 1, ['uç adresleri', 'geçit adresleri']);
    await checkPart(page, 'bellek', 'Hattaki paket');
    await noViolations(page);
  });

  test('deney: AH, tünel', async ({ page }) => {
    await tryLevers(page, 'vpn-ipsec', 'kayit', [['Protokol', 'AH'], ['Kip', 'tünel']], 'Gözlemcinin okuduğu: her şey.');
    await expect(page.locator('.aciklama p')).toContainText('AH ve NAT birlikte çalışmaz');
  });
});

test.describe('PGP ve S/MIME', () => {
  test('beş adım: imza, şifreleme, sahte ileti, ikisi; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'pgp-smime',
      'pgp',
      [
        'Başlangıç: henüz işlem yok.',
        'Bitti: Bora sahte iletiyi reddetti.',
        'Bitti: saldırgan iletiyi okuyamadı.',
        "Bitti: Bora sahte iletiyi Ali'ninki sandı.",
        'Bitti: Bora sahte iletiyi reddetti.',
      ],
      info,
    );
    await checkTable(page, "Bora'ya ulaşan", 3, 1, ['gizli kaldı', 'sahte kabul edildi']);
    await checkPart(page, 'bellek', 'İletinin yolu');
    await noViolations(page);
  });

  test('deney: yalnız imza, okuyan saldırgan', async ({ page }) => {
    await tryLevers(page, 'pgp-smime', 'kayit', [['Koruma', 'yalnız imza'], ['Saldırgan', 'okur']], 'Sonuç: gerçek ama okundu.');
    await expect(page.locator('.aciklama p')).toContainText('içeriği gizlemez');
  });
});

// Ağ güvenliği ünitesi: her konuda adımlar oynatılır, sahnenin son durumu, sonuç tablosu, parça kartı ve iki kollu deney
// denetlenir.
test.describe('Güvenlik duvarı', () => {
  test('dört adım: kurallar, doğru sıra, gölgelenen kural, varsayılan izin; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'guvenlik-duvari',
      'guvenlik-duvari',
      ['Başlangıç: henüz paket yok.', 'Bitti: dört kararın dördü de doğru.', 'Bitti: yönetici dışarıda kaldı.', 'Bitti: uzak masaüstü internete açık kaldı.'],
      info,
    );
    await checkTable(page, 'Duvarın kararları', 2, 1, ['yönetici dışarıda', 'ikisi de yanlış']);
    await checkPart(page, 'bellek', 'Gelen, geçen ve düşen paketler');
    await noViolations(page);
  });

  test('deney: SSH yasağı önce, varsayılan izin', async ({ page }) => {
    await tryLevers(page, 'guvenlik-duvari', 'mmu', [['Kural sırası', 'SSH yasağı önce'], ['Varsayılan eylem', 'izin']], 'Sonuç: ikisi de yanlış.');
    await expect(page.locator('.aciklama p')).toContainText('İki hata birden oldu');
  });
});

test.describe('Durum tutan güvenlik duvarı', () => {
  test('dört adım: bağlantı, SYN, sahte ACK, durum tablosu; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'durum-tutan-guvenlik-duvari',
      'durum',
      ['Başlangıç: henüz paket yok.', 'Bitti: SYN hiçbir kurala uymadı, düştü.', 'Bitti: sahte ACK cevap kuralına uyup içeri girdi.', 'Bitti: tabloda olmayan paket düştü.'],
      info,
    );
    await checkTable(page, 'Saldırganın paketi', 2, 0, ['içeri girdi', 'düştü']);
    await checkPart(page, 'bellek', 'Paketler ve kararlar');
    await noViolations(page);
  });

  test('deney: durum tutan duvar, SYN', async ({ page }) => {
    await tryLevers(page, 'durum-tutan-guvenlik-duvari', 'adres', [['Duvar', 'durum tutan'], ['Saldırganın paketi', 'SYN']], 'Sonuç: düştü.');
    await expect(page.locator('.aciklama p')).toContainText('dışarıdan bağlantı açmaya izin');
  });
});

test.describe('IDS ve IPS', () => {
  test('dört adım: imzalar, IDS, IPS, değiştirilmiş saldırı; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'ids-ips',
      'ids-ips',
      ['Başlangıç: henüz paket yok.', 'Bitti: alarm yazıldı, ama 40 ürün sızdı.', 'Bitti: saldırı sunucuya ulaşmadan durdu.', 'Bitti: saldırı alarmsız geçti, 40 ürün sızdı.'],
      info,
    );
    await checkTable(page, 'Saldırının sonu', 2, 1, ['engellendi', 'alarmsız sızdı']);
    await checkPart(page, 'bellek', 'İstekler, sunucu ve alarmlar');
    await noViolations(page);
  });

  test('deney: IDS, değiştirilmiş saldırı', async ({ page }) => {
    await tryLevers(page, 'ids-ips', 'kayit', [['Sistem', 'IDS'], ['Saldırı', 'değiştirilmiş']], 'Sonuç: alarmsız sızdı.');
    await expect(page.locator('.aciklama p')).toContainText('yalnız bildiği desenleri');
  });
});

test.describe('DMZ ve ağ bölümleme', () => {
  test('dört adım: hazırlık, düz ağ, geniş ve dar kurallı DMZ; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'dmz',
      'dmz',
      [
        'Başlangıç: henüz paket yok.',
        'Bitti: saldırgan içeride 3 hizmete ulaştı.',
        'Bitti: saldırgan içeride 3 hizmete ulaştı.',
        'Bitti: saldırgan yalnız DB :5432 portuna ulaştı.',
      ],
      info,
    );
    await checkTable(page, 'Saldırganın ulaştığı', 2, 1, ['üç hizmetin hepsi', 'yalnız DB :5432']);
    await checkPart(page, 'bellek', 'Makineler ve saldırının sonu');
    await noViolations(page);
  });

  test('deney: düz ağ, dar kural', async ({ page }) => {
    await tryLevers(page, 'dmz', 'bellek', [['Ağ', 'düz ağ'], ['İç duvar', 'yalnız DB :5432']], 'Sonuç: üç hizmetin hepsi.');
    await expect(page.locator('.aciklama p')).toContainText('iç duvarın kuralı bir şey değiştirmedi');
  });
});

test.describe('Kablosuz güvenlik, WPA2 ve WPA3', () => {
  test('dört adım: dinleme, WPA2, güçlü parola, WPA3; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'kablosuz-guvenlik',
      'kablosuz',
      [
        'Başlangıç: henüz paket yok.',
        'Bitti: parola sifre1234 çevrimdışı bulundu.',
        'Bitti: parola sözlükte yok, bulunamadı.',
        'Bitti: parola sifre1234 yalnız AP ile denenerek bulundu.',
      ],
      info,
    );
    await checkTable(page, 'Parolanın sonu', 2, 1, ['yalnız AP ile, yavaş', 'bulunamadı']);
    await checkPart(page, 'bellek', 'Sözlük ve ağ');
    await noViolations(page);
  });

  test('deney: WPA3, güçlü parola', async ({ page }) => {
    await tryLevers(page, 'kablosuz-guvenlik', 'mmu', [['Protokol', 'WPA3'], ['Parola', 'uzun, rastgele']], 'Sonuç: bulunamadı.');
    await expect(page.locator('.aciklama p')).toContainText('çevrimdışı deneme yapılamadı');
  });
});

test.describe('ARP zehirleme', () => {
  test('dört adım: hazırlık, zehirleme, HTTPS, DAI; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'arp-zehirleme',
      'arp-zehirleme',
      [
        'Başlangıç: henüz paket yok.',
        'Bitti: saldırgan arada kaldı ve parolayı okudu.',
        'Bitti: saldırgan arada, ama yalnız şifreli veri gördü.',
        'Bitti: sahte cevaplar düştü, trafik doğrudan gitti.',
      ],
      info,
    );
    await checkTable(page, 'Saldırganın gördüğü', 2, 0, ['parola okundu', 'yalnız şifreli veri']);
    await checkPart(page, 'bellek', 'Kayıtlar ve görülenler');
    await noViolations(page);
  });

  test('deney: DAI açık, HTTPS', async ({ page }) => {
    await tryLevers(page, 'arp-zehirleme', 'adres', [['Anahtar', 'DAI açık'], ['Giriş', 'HTTPS']], 'Sonuç: hiçbir şey.');
    await expect(page.locator('.aciklama p')).toContainText('Cevaplar düştü');
  });
});

test.describe('Hizmet engelleme', () => {
  test('beş adım: hazırlık, sel, sınır, dağıtık sel, SYN çerezi; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'hizmet-engelleme',
      'hizmet-engelleme',
      [
        'Başlangıç: henüz paket yok.',
        'Bitti: kuyruk sahte kayıtlarla doldu, kullanıcı giremedi.',
        'Bitti: sel sürerken kullanıcı bağlandı.',
        'Bitti: kuyruk sahte kayıtlarla doldu, kullanıcı giremedi.',
        'Bitti: sel sürerken kullanıcı bağlandı.',
      ],
      info,
    );
    await checkTable(page, 'Meşru kullanıcı', 3, 1, ['bağlandı', 'giremedi']);
    await checkPart(page, 'bellek', 'Kuyruk ve sel');
    await noViolations(page);
  });

  test('deney: SYN çerezi, tek adresten', async ({ page }) => {
    await tryLevers(page, 'hizmet-engelleme', 'kayit', [['Savunma', 'SYN çerezi'], ['Sel', 'tek adresten']], 'Kullanıcı: bağlandı.');
    await expect(page.locator('.aciklama p')).toContainText('çerezli SYN-ACK yolladı');
  });
});

// Saldırılar ve savunma ünitesi: her konuda adımlar oynatılır, sahnenin son durumu, sonuç tablosu, parça kartı ve iki kollu
// deney denetlenir.
test.describe('Zararlı yazılım türleri', () => {
  test('altı adım: üç tür, yama, izin listesi; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'zararli-yazilim',
      'zararli',
      [
        'Başlangıç: saldırı henüz başlamadı.',
        'Bitti: 6 makineden 4 tanesine bulaştı.',
        'Bitti: 6 makineden 6 tanesine bulaştı.',
        'Bitti: 6 makineden 2 tanesine bulaştı.',
        'Bitti: 6 makineden 1 tanesine bulaştı.',
        'Bitti: hiçbir makineye bulaşmadı.',
      ],
      info,
    );
    await checkTable(page, 'Bulaşan makineler', 3, 1, ['6 / 6 makine', '1 / 6 makine', 'hiçbiri']);
    await checkPart(page, 'bellek', 'Ofisteki makineler');
    await noViolations(page);
  });

  test('deney: virüs, izin listesi', async ({ page }) => {
    await tryLevers(page, 'zararli-yazilim', 'mmu', [['Zararlının türü', 'virüs'], ['Önlem', 'izin listesi']], 'Sonuç: hiçbiri.');
    await expect(page.locator('.aciklama p')).toContainText('özeti değişti');
  });
});

test.describe('Fidye yazılımı', () => {
  test('dört adım: bağlı yedek, ayrı yedek, çift şantaj; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'fidye-yazilimi',
      'fidye',
      [
        'Başlangıç: saldırı henüz başlamadı.',
        'Bitti: dosyalar kayıp, sağlam kopya yok.',
        'Bitti: dosyalar yedekten geri geldi.',
        'Bitti: dosyalar geri geldi, ama kopyaları saldırganda.',
      ],
      info,
    );
    await checkTable(page, 'Dosyaların sonu', 3, 2, ['geri geldi', 'geldi, ama sızdı']);
    await checkPart(page, 'bellek', 'Dosyaların ilk dört baytı');
    await noViolations(page);
  });

  test('deney: yedek yok, önce sızdırma', async ({ page }) => {
    await tryLevers(page, 'fidye-yazilimi', 'kayit', [['Yedek', 'yok'], ['Saldırı', 'önce sızdırma']], 'Sonuç: kayıp ve sızdı.');
    await expect(page.locator('.aciklama p')).toContainText('tek kopyası şifrelendi');
  });
});

test.describe('Sosyal mühendislik ve oltalama', () => {
  test('beş adım: parola, kod, aracı, güvenlik anahtarı; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'sosyal-muhendislik',
      'oltalama',
      [
        'Başlangıç: saldırı henüz başlamadı.',
        'Bitti: saldırgan hesaba girdi.',
        'Bitti: parola çalındı, ama eski kod işe yaramadı.',
        'Bitti: saldırgan hesaba girdi.',
        'Bitti: parola çalındı, ama imza alınamadı.',
      ],
      info,
    );
    await checkTable(page, 'Saldırganın girişi', 3, 1, ['kod eskimiş', 'hesaba girdi']);
    await checkPart(page, 'bellek', 'Kim neyi gördü');
    await noViolations(page);
  });

  test('deney: güvenlik anahtarı, kaydeden form', async ({ page }) => {
    await tryLevers(page, 'sosyal-muhendislik', 'adres', [['Giriş yöntemi', 'parola ve anahtar'], ['Sahte site', 'kaydeden form']], 'Sonuç: imza alamadı.');
    await expect(page.locator('.aciklama p')).toContainText('imza oluşmadı');
  });
});

test.describe('Tampon taşması', () => {
  test('beş adım: kısa girdi, uzun girdi, kanarya, sınır denetimi; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'tampon-tasmasi',
      'tasma',
      [
        'Başlangıç: saldırı henüz başlamadı.',
        'Bitti: girdi tampona sığdı.',
        'Bitti: dönüş adresi ezildi, program çöktü.',
        'Bitti: taşma fark edildi, program durduruldu.',
        'Bitti: yalnız sığan kısım okundu, taşma olmadı.',
      ],
      info,
    );
    await checkTable(page, 'Programın sonu', 3, 0, ['normal', 'dönüş adresi ezildi']);
    await checkPart(page, 'bellek', 'Yığın çerçevesi');
    await noViolations(page);
  });

  test('deney: kanarya, kısa girdi', async ({ page }) => {
    await tryLevers(page, 'tampon-tasmasi', 'bellek', [['Koruma', 'kanarya'], ['Girdi', '8 harf']], 'Sonuç: normal.');
    await expect(page.locator('.aciklama p')).toContainText('Kanaryaya dokunulmadığı');
  });
});

test.describe('Web zafiyetleri, XSS ve SQL injection', () => {
  test('altı adım: SQL injection, parametre, XSS, süzgeç, kaçışlama; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'web-zafiyetleri',
      'web',
      [
        'Başlangıç: saldırı henüz başlamadı.',
        'Bitti: saldırgan parola bilmeden giriş yaptı.',
        'Bitti: girdi veri kaldı, giriş reddedildi.',
        'Bitti: yöneticinin oturum çerezi çalındı.',
        'Bitti: yöneticinin oturum çerezi çalındı.',
        'Bitti: yorum yalnız yazı olarak göründü.',
      ],
      info,
    );
    await checkTable(page, 'Girdinin yaptığı', 2, 1, ['çerez çalındı', 'çerez çalındı', 'yazı olarak kaldı']);
    await checkPart(page, 'bellek', 'Girdiden metne');
    await noViolations(page);
  });

  test('deney: SQL injection, kalıp süzgeci', async ({ page }) => {
    await tryLevers(page, 'web-zafiyetleri', 'mmu', [['Saldırı', 'SQL injection'], ['Savunma', 'kalıp süzgeci']], 'Sonuç: parolasız giriş.');
    await expect(page.locator('.aciklama p')).toContainText('iki kalıp bu girdide yok');
  });
});

test.describe('Olay müdahalesi', () => {
  test('beş adım: silmek, merkezi kayıt, yalıtmak, ikisi birden; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'olay-mudahalesi',
      'olay',
      [
        'Başlangıç: saldırgan içeride, alarm henüz gelmedi.',
        'Bitti: açık bulunamadı, saldırgan aynı yoldan döndü.',
        'Bitti: açık kapandı, saldırgan gizli hesapla döndü.',
        'Bitti: saldırgan çıkarıldı, giden veri bilinmiyor.',
        'Bitti: saldırgan çıkarıldı, üç soru da cevaplandı.',
      ],
      info,
    );
    await checkTable(page, 'Olayın sonu', 2, 0, ['açıktan döndü', 'gizli hesapla döndü']);
    await checkPart(page, 'bellek', 'Sunucular ve kanıtlar');
    await noViolations(page);
  });

  test('deney: yalıtım, yerel kayıt', async ({ page }) => {
    await tryLevers(page, 'olay-mudahalesi', 'kayit', [['İlk hamle', 'yalıt ve kopyala'], ['Kayıtlar', 'yalnız sunucuda']], 'Sonuç: giden veri belirsiz.');
    await expect(page.locator('.aciklama p')).toContainText('ne kadar veri gittiği bilinmiyor');
  });
});

// Sömürü ünitesi: her konuda adımlar oynatılır, sahnenin son durumu, sonuç tablosu, parça kartı ve iki kollu
// deney denetlenir.
test.describe('Sömürü kavramları', () => {
  test('beş adım: dinleyen yük, geri bağlanan yük, iki yönlü duvar, yama; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'somuru-kavramlari',
      'somuru',
      [
        'Başlangıç: test henüz başlamadı.',
        'Bitti: duvar bağlantıyı kesti, açık yerinde duruyor.',
        'Bitti: açık kanıtlandı, hedefle bağlantı kuruldu.',
        'Bitti: duvar bağlantıyı kesti, açık yerinde duruyor.',
        'Bitti: kod tutmadı, yamanın kurulu olduğu doğrulandı.',
      ],
      info,
    );
    await checkTable(page, 'Testin sonucu', 4, 1, ['bağlantı kesildi', 'bağlantı kuruldu']);
    await checkPart(page, 'bellek', 'Hedefte olanlar');
    await noViolations(page);
  });

  test('deney: duvar yok, dinleyen yük', async ({ page }) => {
    await tryLevers(page, 'somuru-kavramlari', 'mmu', [['Hedefin önlemi', 'yok'], ['Yük', 'dinleyen']], 'Sonuç: bağlantı kuruldu.');
    await expect(page.locator('.aciklama p')).toContainText('orada durdu');
  });
});

test.describe('Parola saldırıları', () => {
  test('altı adım: kaba kuvvet, kilit, püskürtme, sızan çiftler, ikinci adım; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'parola-saldirilari',
      'parola-saldirilari',
      [
        'Başlangıç: test henüz başlamadı.',
        'Bitti: saldırgan 1 hesaba girdi.',
        'Bitti: hesap kilitlendi, saldırgan giremedi.',
        'Bitti: saldırgan 2 hesaba girdi.',
        'Bitti: saldırgan 1 hesaba girdi.',
        'Bitti: 1 parola bulundu, hiçbir hesaba girilemedi.',
      ],
      info,
    );
    await checkTable(page, 'Saldırganın eline geçen', 3, 0, ['1 hesap', 'hiçbir şey', '1 parola, giriş yok']);
    await checkPart(page, 'bellek', 'Şirketin hesapları');
    await noViolations(page);
  });

  test('deney: püskürtme, ikinci adım', async ({ page }) => {
    await tryLevers(page, 'parola-saldirilari', 'adres', [['Saldırı', 'püskürtme'], ['Savunma', 'ikinci adım']], 'Sonuç: 2 parola, giriş yok.');
    await expect(page.locator('.aciklama p')).toContainText('kolay parolayı seçen');
  });
});

test.describe('Web uygulama testi', () => {
  test('beş adım: fatura numarası, fiyat, gizli sayfa, sunucuda denetim; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'web-uygulama-testi',
      'web-testi',
      [
        'Başlangıç: test henüz başlamadı.',
        'Bitti: numara değişince başkasının faturası geldi.',
        'Bitti: 900 TL ürün 1 TL ödenerek alındı.',
        'Bitti: gizli yönetim sayfası üyeye açıldı.',
        'Bitti: sunucu yetkisiz isteği reddetti.',
      ],
      info,
    );
    await checkTable(page, 'Sunucunun cevabı', 3, 1, ['1 TL ödeme', '900 TL ödeme']);
    await checkPart(page, 'bellek', 'İstek ve cevap');
    await noViolations(page);
  });

  test('deney: fiyat, sunucuda denetim', async ({ page }) => {
    await tryLevers(page, 'web-uygulama-testi', 'kayit', [['Değiştirilen', 'fiyat'], ['Denetim', 'sunucuda']], 'Sonuç: 900 TL ödeme.');
    await expect(page.locator('.aciklama p')).toContainText('kendi kaydından okudu');
  });
});

test.describe('Ortadaki adam', () => {
  test('altı adım: HTTP, HTTPS, tanınmayan sertifika, yüklü kök, sabit anahtar; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'ortadaki-adam',
      'ortadaki-adam',
      [
        'Başlangıç: test henüz başlamadı.',
        'Bitti: havale okundu ve alıcısı değiştirildi.',
        'Bitti: arada yalnız sitenin adı görüldü.',
        'Bitti: uygulama bağlantıyı kesti, havale yollanmadı.',
        'Bitti: havale okundu ve alıcısı değiştirildi.',
        'Bitti: uygulama bağlantıyı kesti, havale yollanmadı.',
      ],
      info,
    );
    await checkTable(page, 'Havalenin sonu', 3, 1, ['yalnız ad görüldü', 'bağlantı kesildi', 'okundu, değişti']);
    await checkPart(page, 'bellek', 'Havale nasıl geçti');
    await noViolations(page);
  });

  test('deney: sabit anahtar, tanınmayan sertifika', async ({ page }) => {
    await tryLevers(page, 'ortadaki-adam', 'mmu', [['Uygulama', 'HTTPS, sabit anahtar'], ['Arada sunulan', 'tanınmayan sertifika']], 'Sonuç: bağlantı kesildi.');
    await expect(page.locator('.aciklama p')).toContainText('uygulamanın bildiği anahtar değildi');
  });
});

test.describe('Ağ servislerine saldırılar', () => {
  test('altı adım: FTP, SNMP, Redis, parola, ağdan kısıtlı; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'ag-servisleri',
      'ag-servisleri',
      [
        'Başlangıç: test henüz başlamadı.',
        'Bitti: FTP parola sormadan bilgi verdi.',
        'Bitti: SNMP parola sormadan bilgi verdi.',
        'Bitti: Redis parola sormadan bilgi verdi.',
        'Bitti: Redis görünüyor, ama girilemedi.',
        'Bitti: Redis test ağından hiç görünmedi.',
      ],
      info,
    );
    await checkTable(page, 'Testin bulduğu', 3, 2, ['bilgi okundu', 'girilemedi', 'görünmedi']);
    await checkPart(page, 'bellek', 'İstek, cevap ve bulunan');
    await noViolations(page);
  });

  test('deney: FTP, parola konmuş', async ({ page }) => {
    await tryLevers(page, 'ag-servisleri', 'bellek', [['Servis', 'FTP'], ['Ayar', 'parola konmuş']], 'Sonuç: girilemedi.');
    await expect(page.locator('.aciklama p')).toContainText('SFTP kullanılmalı');
  });
});

// Raporlama ünitesi: her konuda adımlar oynatılır, sahnenin son durumu, sonuç tablosu, parça kartı ve iki kollu
// deney denetlenir.
test.describe('Bulgu yazımı', () => {
  test('beş adım: ham kayıt, teknik not, yönetici, tam bulgu; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'bulgu-yazimi',
      'bulgu-yazimi',
      [
        'Başlangıç: rapor henüz okunmadı.',
        'Bitti: eksik parça sayısı 2, iş beklemede.',
        'Bitti: okuyan işine soru sormadan başladı.',
        'Bitti: eksik parça sayısı 2, iş beklemede.',
        'Bitti: okuyan işine soru sormadan başladı.',
      ],
      info,
    );
    await checkTable(page, 'Okuyan işe başlayabildi mi', 3, 1, ['2 parça eksik', '1 parça eksik', 'başladı']);
    await checkPart(page, 'bellek', 'Bulguda yazanlar');
    await noViolations(page);
  });

  test('deney: teknik not, geliştirici', async ({ page }) => {
    await tryLevers(page, 'bulgu-yazimi', 'mmu', [['Yazım', 'teknik not'], ['Okuyan', 'geliştirici']], 'Sonuç: 1 parça eksik.');
    await expect(page.locator('.aciklama p')).toContainText('bir cümlelik öneri');
  });
});

test.describe('Risk derecelendirme', () => {
  test('dört adım: temel puan, canlı ortam, yalıtık sunucu, deneme verisi; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'risk-derecelendirme',
      'risk-derecelendirme',
      [
        'Başlangıç: bulgular henüz puanlanmadı.',
        'Bitti: ilk iş sunucuyu güncellemek, puanı 9,8.',
        'Bitti: ilk iş fatura sayfası, puanı 8,3.',
        'Bitti: ilk iş sunucuyu güncellemek, puanı 6,9.',
      ],
      info,
    );
    await checkTable(page, 'Önce düzeltilecek bulgu', 2, 1, ['fatura, 8,3', 'sunucu, 6,9']);
    await checkPart(page, 'bellek', 'Puan çubukları');
    await noViolations(page);
  });

  test('deney: internete açık, deneme verisi', async ({ page }) => {
    await tryLevers(page, 'risk-derecelendirme', 'kayit', [['Sunucunun yeri', 'internete açık'], ['Faturalar', 'deneme verisi']], 'İlk iş: sunucu, 9,8.');
    await expect(page.locator('.aciklama p')).toContainText('acelesi az');
  });
});

test.describe('Rapor yapısı', () => {
  test('beş adım: bulgular önde, özet önde, geliştirici, içindekiler; tablo dolu, parça seçilir', async ({ page }, info) => {
    await playSteps(
      page,
      'rapor-yapisi',
      'rapor-yapisi',
      [
        'Başlangıç: rapor henüz okunmadı.',
        'Bitti: 5 sayfa okudu, aradığını bulamadı.',
        'Bitti: aradığını 2 sayfada buldu.',
        'Bitti: aradığını 45 sayfada buldu.',
        'Bitti: aradığını 4 sayfada buldu.',
      ],
      info,
    );
    await checkTable(page, 'Aradığını buldu mu', 3, 1, ['10 sayfada bıraktı', '5 sayfada buldu', '4 sayfada buldu']);
    await checkPart(page, 'bellek', 'Bölümler');
    await noViolations(page);
  });

  test('deney: denetçi, bulgular önde', async ({ page }) => {
    await tryLevers(page, 'rapor-yapisi', 'adres', [['Okuyan', 'denetçi'], ['Düzen', 'bulgular önde']], 'Sonuç: 10 sayfada bıraktı.');
    await expect(page.locator('.aciklama p')).toContainText('kapsama gelemedi');
  });
});
