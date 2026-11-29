import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import { coreAliases } from './cekirdek-yolu.mjs';

export default defineConfig({
  site: 'https://root101.miracdeprem.com',
  integrations: [react(), mdx()],
  // Konu metinleri ön bilgide durur, kod bloğu yoktur; Shiki'nin satır içi stilleri CSP ile çakışmasın diye kapalı.
  markdown: { syntaxHighlight: false },
  // Satır içi betik ve stillerin hash'leri her sayfanın CSP'sine yazılır; dışarıdan hiçbir kaynak yüklenmez.
  // Bileşenlerin style özniteliği, örneğin bit ızgarasının kare boyu değişkenleri, yalnızca öznitelik olarak izinlidir.
  security: {
    csp: {
      directives: ["default-src 'self'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"],
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  vite: { resolve: { alias: coreAliases } },
});
