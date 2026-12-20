import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { VitePWA } from 'vite-plugin-pwa'

const HEX_SHA_PATTERN = /^[0-9a-f]{7,}$/

function normalizeCommitSha(raw: string | undefined): string {
  const candidate = raw?.trim().toLowerCase() ?? ''
  return HEX_SHA_PATTERN.test(candidate) ? candidate.slice(0, 7) : ''
}

function resolveCommitSha(): string {
  const fromEnv =
    normalizeCommitSha(process.env.VERCEL_GIT_COMMIT_SHA) ||
    normalizeCommitSha(process.env.GITHUB_SHA)
  if (fromEnv) {
    return fromEnv
  }
  try {
    return normalizeCommitSha(
      execSync('git rev-parse --short=7 HEAD', {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    )
  } catch {
    return ''
  }
}

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }
const appVersion = packageJson.version
const appCommitSha = resolveCommitSha()

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_COMMIT_SHA__: JSON.stringify(appCommitSha),
  },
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
