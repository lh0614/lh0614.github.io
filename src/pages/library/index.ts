import { createApp } from 'vue'
import App from './App.vue'
import { createLibraryRouter } from './router'
import { createLibrary, libraryKey } from './useLibrary'
import './styles.less'

const app = createApp(App)
const router = createLibraryRouter()
app.provide(libraryKey, createLibrary())
app.use(router)
router.isReady().then(() => app.mount('#app'))
