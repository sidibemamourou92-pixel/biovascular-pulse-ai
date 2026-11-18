/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the API is proxied so the refresh cookie is same-origin,
// exactly as in production where Nginx serves both behind one host.
const apiTarget = process.env.VITE_DEV_API_PROXY ?? 'http://localhost:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: { '/api': { target: apiTarget } },
  },
  preview: { port: 4173 },
  // The face-tracking worker is an ES module (MediaPipe loads its WASM runtime
  // with a dynamic import inside module workers).
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
    // Lazily loaded pages compile their translation catalogues on first render.
    testTimeout: 15_000,
  },
})
