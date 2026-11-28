import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import { coreAliases } from './cekirdek-yolu.mjs';

export default defineConfig({
  site: 'https://root101.miracdeprem.com',
  integrations: [react(), mdx()],
  vite: { resolve: { alias: coreAliases } },
});
