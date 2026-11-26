// Vant 动画需要全局 RAF；由 Vitest 的 visual jsdom 提供实现。
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window)
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window)
