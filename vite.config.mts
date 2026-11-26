import { readdirSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))
// Vite 以 HTML 为入口，新增根目录 <page>.html 即可参与多页面构建。
const input = Object.fromEntries(
  readdirSync(resolve('.'), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.html'))
    .map(entry => [entry.name.replace(/\.html$/, ''), resolve(entry.name)])
)

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  appType: 'mpa',
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve('./src'),
      api: resolve('./src/api'),
      assets: resolve('./src/assets'),
      utils: resolve('./src/space/utils'),
      common: resolve('./src/common'),
      request: resolve('./src/common/request'),
      components: resolve('./src/components'),
      pages: resolve('./src/pages'),
      router: resolve('./src/router'),
      styles: resolve('./src/styles'),
      store: resolve('./src/store'),
    },
    preserveSymlinks: true,
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://mengceng-docker.suanshubang.com',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    rolldownOptions: { input },
  },
  test: {
    include: ['tests/unit/**/*.spec.{js,ts}'],
    environment: 'jsdom',
    environmentOptions: {
      jsdom: { url: 'http://localhost/', pretendToBeVisual: true },
    },
    setupFiles: ['./tests/setup.js'],
    server: { deps: { inline: ['vant'] } },
    clearMocks: true,
  },
}))
