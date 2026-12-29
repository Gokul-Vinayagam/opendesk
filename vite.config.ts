import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { copyFileSync, mkdirSync } from 'node:fs';

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/opendesk/' : '/',
  worker: { format: 'es' },
  server: { watch: { ignored: ['**/docs/screenshots/**'] } },
  plugins: [
    react(),
    {
      name: 'pages-spa-fallback',
      closeBundle() {
        for (const notice of ['LICENSE', 'THIRD_PARTY_LICENSES']) {
          copyFileSync(
            'node_modules/@arshad-shah/qpdf-wasm/' + notice,
            'dist/qpdf-' + notice + '.txt',
          );
        }
        copyFileSync('dist/index.html', 'dist/404.html');
        for (const route of [
          'collections',
          'settings',
          'starred',
          'file',
          'pdf',
          'ocr',
          'writer',
          'convert',
          'sheets',
          'slides',
        ]) {
          mkdirSync(`dist/${route}`, { recursive: true });
          copyFileSync('dist/index.html', `dist/${route}/index.html`);
        }
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: {
        globIgnores: ['ocr-assets/**'],
        runtimeCaching: [
          {
            urlPattern: /\/ocr-assets\//,
            handler: 'CacheFirst',
            options: { cacheName: 'opendesk-ocr-v1', cacheableResponse: { statuses: [200] } },
          },
        ],
        globPatterns: ['**/*.{js,mjs,wasm,css,html,ico,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      manifest: {
        name: 'OpenDesk',
        short_name: 'OpenDesk',
        description: 'Your local, private office workspace',
        theme_color: '#0e0e0e',
        background_color: '#0e0e0e',
        display: 'standalone',
        start_url: '.',
        shortcuts: [
          { name: 'Writer', url: './writer/' },
          { name: 'Sheets', url: './sheets/' },
          { name: 'Slides', url: './slides/' },
          { name: 'PDF Studio', url: './pdf/' },
        ],
        file_handlers: [
          {
            action: './',
            accept: {
              'application/pdf': ['.pdf'],
              'text/plain': ['.txt'],
              'text/csv': ['.csv'],
              'application/rtf': ['.rtf'],
              'application/vnd.oasis.opendocument.text': ['.odt'],
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
              'application/vnd.openxmlformats-officedocument.presentationml.presentation': [
                '.pptx',
              ],
            },
          },
        ],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'jsdom', setupFiles: ['./tests/setup.ts'], include: ['tests/**/*.test.ts'] },
});
