import { defineConfig, devices } from '@playwright/test';

// Uçtan uca testler derlenmiş siteyi açar: önce npm run build gerekir, test:e2e bunu kendisi yapar.
// Elle açılan önizleme sunucusuyla çakışmasın diye ayrı port kullanılır.
const PORT = 4322;
// CI'da çalışırken: unutulan test.only işi düşürür, başarısız testin izi ve HTML raporu saklanır.
const CI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: CI,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  // Tanıtım turu görülmüş sayılır; tur kendi testinde boş depolamayla denenir.
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: CI ? 'retain-on-failure' : 'off',
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'root101-tur', value: '1' }] }] },
  },
  webServer: {
    command: `npx astro preview --port ${PORT}`,
    url: `http://localhost:${PORT}/arp/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'masaustu', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'telefon', use: { ...devices['Pixel 5'], viewport: { width: 375, height: 667 } } },
  ],
});
