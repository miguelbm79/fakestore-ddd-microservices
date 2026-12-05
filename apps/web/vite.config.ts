import { fileURLToPath, URL } from 'node:url';

import VueI18nPlugin from '@intlify/unplugin-vue-i18n/vite';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

/** Where `npm run dev` forwards API calls (the API gateway). */
const GATEWAY_URL = process.env.VITE_GATEWAY_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    // Translations are compiled at build time: no runtime message compiler, no `eval`,
    // so the app works under a strict Content-Security-Policy.
    VueI18nPlugin({
      include: [fileURLToPath(new URL('./src/i18n/locales/**', import.meta.url))],
      strictMessage: false,
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Never inline assets as data: URIs, so the Content-Security-Policy can leave out `data:`.
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    strictPort: true,
    // Same-origin in development too: the browser calls /api on Vite, Vite calls the gateway.
    proxy: {
      '/api': GATEWAY_URL,
      '/docs': GATEWAY_URL,
      '/openapi.json': GATEWAY_URL,
    },
  },
});
