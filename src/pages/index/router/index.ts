import Vue from 'vue'
import Router from 'vue-router'
import IndexView from '../views/index.vue'
import loginView from '../views/login.vue'
import adminView from '../views/admin.vue'
Vue.use(Router)
export default new Router({
  routes: [
    {
      path: '/index',
      name: 'index',
      component: IndexView,
    },
    {
      path: '/',
      name: 'login',
      component: loginView,
    },
    {
      path: '/admin',
      name: 'admin',
      component: adminView,
    },
  ],
})
