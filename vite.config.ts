/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The FSRS optimizer (E1) needs a cross-origin-isolated page — a shared
// `WebAssembly.Memory` is only allowed with these two headers. The whole app is
// same-origin, so `require-corp` costs nothing. `npm run serve` sends the same
// pair; the plain static deploy can't, so the optimizer is simply hidden there.
const crossOriginIsolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// Optional local HTTPS so a phone on the LAN gets a secure context (required for
// cross-origin isolation and service workers over anything but localhost). Drop
// a cert at certs/cert.pem + certs/key.pem — e.g. `mkcert -cert-file
// certs/cert.pem -key-file certs/key.pem <laptop-ip>` — and it's picked up.
const https =
  existsSync('certs/cert.pem') && existsSync('certs/key.pem')
    ? { cert: readFileSync('certs/cert.pem'), key: readFileSync('certs/key.pem') }
    : undefined

// `base` is '/' for a user/organization site or Cloudflare Pages; set VITE_BASE
// (e.g. "/learn_lang/") when deploying to a GitHub *project* Pages site.
// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  // fsrs-browser (E1) is ESM with dynamic imports — module workers only.
  worker: { format: 'es' },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'learn_lang',
        short_name: 'learn_lang',
        description:
          'Vocab-first, local-first language learning. Import Anki decks and review by typing the meaning.',
        theme_color: '#6d28d9',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the app shell, the self-hosted sql.js WASM (~1.2 MB) and the
        // fsrs-browser optimizer WASM (~0.4 MB) so import, review and (where the
        // page is isolated) optimization all work offline after the first load.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  server: { headers: crossOriginIsolation, https },
  preview: { headers: crossOriginIsolation, https },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
})
