import { createRouter, createWebHashHistory, type RouterHistory } from 'vue-router'
import DashboardView from './views/DashboardView.vue'
import CatalogView from './views/CatalogView.vue'
import LoansView from './views/LoansView.vue'
import ReadersView from './views/ReadersView.vue'
import AssistantView from './views/AssistantView.vue'
import DataView from './views/DataView.vue'

export const navigation = [
  { path: '/', title: '总览看板', icon: 'dashboard', component: DashboardView },
  { path: '/catalog', title: '图书管理', icon: 'book', component: CatalogView },
  { path: '/loans', title: '借阅管理', icon: 'exchange', component: LoansView },
  { path: '/readers', title: '读者管理', icon: 'users', component: ReadersView },
  { path: '/assistant', title: 'AI 智能助手', icon: 'spark', component: AssistantView },
  { path: '/data', title: '数据与备份', icon: 'database', component: DataView },
]

// 不传 BASE_URL：Hash 前保留当前 HTML 路径，也支持静态子目录部署。
export function createLibraryRouter(history: RouterHistory = createWebHashHistory()) {
  return createRouter({
    history,
    routes: [
      ...navigation.map(item => ({ ...item, meta: { title: item.title } })),
      { path: '/:pathMatch(.*)*', redirect: '/' },
    ],
  })
}
