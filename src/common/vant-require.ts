import type { App } from 'vue'
import { Button, Field, Sidebar, SidebarItem, Tab, Tabs } from 'vant'
import 'vant/es/button/style'
import 'vant/es/field/style'
import 'vant/es/sidebar/style'
import 'vant/es/sidebar-item/style'
import 'vant/es/tab/style'
import 'vant/es/tabs/style'

const components = [Button, Field, Sidebar, SidebarItem, Tab, Tabs]

export function requireVant(app: App) {
  components.forEach(component => {
    app.use(component)
  })
}
