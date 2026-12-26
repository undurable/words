import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

/** The headers in public/_headers (Cloudflare's format), for `vite preview`. */
function productionHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').split('\n')) {
    const m = /^\s+([A-Za-z-]+):\s*(.+)$/.exec(line);
    if (m) headers[m[1]] = m[2].trim();
  }
  return headers;
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // No skipWaiting: a new version waits until every window is closed and
      // applies on the next launch, without a prompt (spec §13).
      registerType: 'prompt',
      injectRegister: 'script-defer',
      includeAssets: ['icons/favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Undurable Words',
        short_name: 'Words',
        description: 'Scripta volant. Write the first sentence in seconds.',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // The manifest takes one value; the light `sheet` token. index.html sets
        // theme-color per color scheme.
        theme_color: '#F5F8F8',
        background_color: '#F5F8F8',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The whole app shell, fonts included, so it works offline after the
        // first load. woff2 only: every target browser reads it.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // Not for `vite dev`: its hot reload injects inline styles the policy forbids.
  preview: { headers: productionHeaders() },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
