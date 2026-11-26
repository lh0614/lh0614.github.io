<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { navigation } from './router'
import { useLibrary } from './useLibrary'
import LibraryIcon from './components/LibraryIcon.vue'
import ModalDialog from './components/ModalDialog.vue'
const route = useRoute()
const router = useRouter()
const { warning, notice, failed, today, refreshDay } = useLibrary()
const mobileOpen = ref(false)
const search = ref('')
let timer: ReturnType<typeof setInterval>
watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  }
)
onMounted(() => {
  timer = setInterval(refreshDay, 30000)
  window.addEventListener('focus', refreshDay)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('focus', refreshDay)
})
function findBook() {
  router.push({ path: '/catalog', query: { q: search.value.trim() } })
}
</script>

<template>
  <div class="library-app">
    <a
      class="skip-link"
      href="#main-content"
      @click.prevent=";($refs.main as HTMLElement)?.focus()"
    >
      跳到主内容
    </a>
    <aside class="sidebar">
      <RouterLink to="/" class="brand">
        <span class="brand-mark"><LibraryIcon name="book" /></span>
        <span>
          知阅
          <small>ZH I YUE · LIBRARY</small>
        </span>
      </RouterLink>
      <p class="nav-label">我的图书馆</p>
      <nav aria-label="主导航">
        <RouterLink
          v-for="item in navigation"
          :key="item.path"
          :to="item.path"
          :class="{ active: route.path === item.path }"
        >
          <LibraryIcon :name="item.icon" />
          <span>{{ item.title }}</span>
          <span v-if="item.path === '/assistant'" class="nav-ai">AI</span>
        </RouterLink>
      </nav>
      <div class="sidebar-bottom">
        <div class="local-note">
          <span class="status-dot"></span>
          本地优先 · 安心阅读
          <small>
            你的书架，你的数据。
            <br />
            记得定期导出一份备份。
          </small>
        </div>
        <a href="./index.html#/" class="old-entry">
          返回大道攻略
          <span>↗</span>
        </a>
        <div class="profile">
          <span class="avatar">阅</span>
          <span>
            图书管理员
            <small>本地演示空间</small>
          </span>
          <span class="profile-dot">●</span>
        </div>
      </div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <button class="icon-button mobile-menu" aria-label="打开导航" @click="mobileOpen = true">
          <LibraryIcon name="menu" />
        </button>
        <div class="breadcrumb">
          我的图书馆
          <span>/</span>
          <strong>{{ route.meta.title }}</strong>
        </div>
        <form class="global-search" role="search" @submit.prevent="findBook">
          <LibraryIcon name="search" />
          <input
            v-model="search"
            aria-label="全局搜索图书"
            placeholder="搜索书名、作者或 ISBN…"
            maxlength="120"
          />
          <button type="submit" aria-label="搜索">↵</button>
        </form>
        <span class="top-date">{{ today.replaceAll('-', '.') }}</span>
        <span class="avatar top-avatar">阅</span>
      </header>
      <main id="main-content" ref="main" class="main-content" tabindex="-1">
        <div v-if="warning" class="warning-banner" role="alert">
          <LibraryIcon name="alert" />
          <span>
            {{ warning }}
            <RouterLink to="/data">数据与备份 →</RouterLink>
          </span>
        </div>
        <RouterView />
        <footer class="page-footer">
          <span>知阅 · 让每一本书，遇见它的读者。</span>
          <span>纯前端演示 · 数据仅保存在此浏览器</span>
        </footer>
      </main>
    </div>
    <div v-if="notice" class="toast" :class="{ error: failed }" :role="failed ? 'alert' : 'status'">
      <LibraryIcon :name="failed ? 'alert' : 'check'" />
      <span>{{ notice }}</span>
      <button class="icon-button" aria-label="关闭提示" @click="notice = ''">
        <LibraryIcon name="close" />
      </button>
    </div>
    <ModalDialog v-if="mobileOpen" title="我的图书馆" @close="mobileOpen = false">
      <nav class="mobile-nav" aria-label="移动导航">
        <RouterLink
          v-for="item in navigation"
          :key="item.path"
          :to="item.path"
          @click="mobileOpen = false"
        >
          <LibraryIcon :name="item.icon" />
          {{ item.title }}
        </RouterLink>
      </nav>
    </ModalDialog>
  </div>
</template>
