import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Doorchain',
        short_name: 'Doorchain',
        description: 'A private second opinion on suspicious messages.',
        start_url: '/',
        display: 'standalone',
        background_color: '#131218',
        theme_color: '#131218',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
        // Lets an installed PWA receive shared text from the phone's share sheet.
        share_target: { action: '/', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
      } as Record<string, unknown>,
      workbox: { globPatterns: ['**/*.{js,css,html,svg}'], navigateFallback: '/index.html' },
    }),
  ],
  // tests/firestore needs the emulator and runs through `npm run test:rules`.
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'], exclude: ['tests/firestore/**', 'node_modules/**'] },
});
