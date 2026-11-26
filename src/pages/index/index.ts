import { createApp } from 'vue'
import App from './app.vue'
import router from './router'
import { autoRem } from '@/space/utils'
import { requireVant } from '@/common/vant-require'
import '@/styles/vant.less'

if (import.meta.env.DEV && window.innerWidth <= 760) {
  import('vconsole').then(({ default: VConsole }) => {
    new VConsole({ maxLogNumber: 1000 })
  })
}

const app = createApp(App)
requireVant(app)
app.use(router)

autoRem({
  screenMode: 'portrait',
  baseScreenWidth: 414,
})

router.isReady().then(() => app.mount('#app'))
