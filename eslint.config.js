// ESLint yapılandırması, karar kaydı 001. Önerilen kural setleri açık; bir kural kapatılırsa nedeni yanına yazılır.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import astro from 'eslint-plugin-astro';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    // Derleme çıktıları, test raporları ve ekran görüntüleri denetlenmez.
    ignores: ['dist/', '.astro/', '.vercel/', 'coverage/', 'playwright-report/', 'test-results/', 'ekran/', 'vendor/', '**/*.d.ts'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs['flat/recommended'],
  {
    files: ['**/*.tsx'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // Alt çizgiyle başlayan adlar bilerek kullanılmayan parametrelerdir, örneğin dizideki yer tutucu.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    },
  },
);
