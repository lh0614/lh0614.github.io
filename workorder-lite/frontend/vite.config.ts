import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'
import { fileURLToPath, URL } from 'node:url'

const proxy = { '/api': 'http://127.0.0.1:8001' }

export default defineConfig({
  base: './',
  plugins: [vue()],
  // Keep this desktop UI independent of the parent project's mobile rem transform.
  css: { postcss: { plugins: [] } },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy },
  preview: { proxy },
  test: {
    environment: 'jsdom',
    // Transform Element Plus through Vite so async-validator's CJS default matches the browser build.
    server: { deps: { inline: ['element-plus'] } },
    include: ['tests/**/*.spec.ts'],
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: true,
  },
})
