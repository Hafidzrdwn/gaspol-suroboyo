import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const ICONS = '/assets/icons';

export default defineConfig({
  // public/assets tidak memakai hash, jadi hasil build dipisah supaya bisa di-cache selamanya.
  build: { assetsDir: 'app' },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{html,js,css,woff2,png,svg}'] },
      manifest: {
        id: '/',
        name: 'Gaspol Suroboyo',
        short_name: 'Gaspol',
        description: 'Keliling Surabaya low-poly di jalan aslinya, pakai motor dan mobil.',
        lang: 'id',
        start_url: '/',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        theme_color: '#1B2229',
        background_color: '#1B2229',
        categories: ['games'],
        icons: [
          { src: `${ICONS}/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${ICONS}/icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${ICONS}/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['{src,scripts}/**/*.test.ts'], passWithNoTests: true },
});
