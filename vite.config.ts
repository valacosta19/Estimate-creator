import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    manifest: { name: 'Knalet Gutter Estimator', short_name: 'Knalet', theme_color: '#111413', background_color: '#ece7dc', display: 'standalone', icons: [] },
    workbox: { navigateFallback: '/index.html', runtimeCaching: [{ urlPattern: /\/api\//, handler: 'NetworkFirst', options: { cacheName: 'api-cache', networkTimeoutSeconds: 3 } }] }
  })],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
  build: { outDir: 'dist/web' }
});
