import { defineConfig, devices } from '@playwright/test';

// Uçtan uca testler derlenmiş siteyi açar: önce npm run build gerekir, test:e2e bunu kendisi yapar.
// Elle açılan önizleme sunucusuyla çakışmasın diye ayrı port kullanılır.
const PORT = 4322;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  reporter: [['list']],
  // Tanıtım turu görülmüş sayılır; tur kendi testinde boş depolamayla denenir.
  use: {
    baseURL: `http://localhost:${PORT}`,
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'root101-tur', value: '1' }] }] },
  },
  webServer: {
    command: `npx astro preview --port ${PORT}`,
    url: `http://localhost:${PORT}/ag/arp/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'masaustu', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'telefon', use: { ...devices['Pixel 5'], viewport: { width: 375, height: 667 } } },
  ],
});
