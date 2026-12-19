import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode !== 'test' && !process.env.VITEST
      ? [
          VitePWA({
            registerType: 'autoUpdate',
            includeManifestIcons: false,
            manifest: {
              name: 'Voice Teleprompter',
              short_name: 'Teleprompter',
              lang: 'es',
              display: 'standalone',
              theme_color: '#0a0a0a',
              background_color: '#0a0a0a',
              start_url: '/',
              scope: '/',
              icons: [
                {
                  src: '/icons/icon.svg',
                  sizes: 'any',
                  type: 'image/svg+xml',
                },
                {
                  src: '/icons/icon-192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
                {
                  src: '/icons/icon-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                },
                {
                  src: '/icons/icon-maskable-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'maskable',
                },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
              globIgnores: ['**/mockServiceWorker.js'],
              navigateFallback: 'index.html',
            },
          }),
        ]
      : []),
  ],
  test: {
    browser: {
      enabled: true,
      provider: playwright(),
      instances: [
        {
          browser: 'chromium',
          headless: true,
        },
      ],
    },
    globals: true,
    css: true,
    setupFiles: ['./vitest.setup.ts'],
  },
}))
