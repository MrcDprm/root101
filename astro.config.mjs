import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://root101.miracdeprem.com',
  integrations: [react(), mdx()],
});
