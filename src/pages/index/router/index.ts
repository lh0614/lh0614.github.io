import { createRouter, createWebHashHistory, RouteRecordRaw } from 'vue-router'
import IndexView from '../views/index.vue'
import LoginView from '../views/login.vue'
import AiWorkbench from '../views/AiWorkbench.vue'

export const routes: RouteRecordRaw[] = [
  {
    path: '/index',
    name: 'index',
    component: IndexView,
    props: route => ({
      section: typeof route.query.section === 'string' ? route.query.section : '',
    }),
  },
  {
    path: '/ai-workbench',
    name: 'ai-workbench',
    component: AiWorkbench,
  },
  {
    path: '/',
    name: 'login',
    component: LoginView,
  },
]

export default createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
})
