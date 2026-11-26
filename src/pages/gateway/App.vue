<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ChatMessage,
  createDemoKey,
  createInitialState,
  createDemoLog,
  DemoLog,
  formatDate,
  formatNumber,
  formatTime,
  GatewayPage,
  GatewayState,
  loadGatewayState,
  saveGatewayState,
  simulateReply,
} from './model'

const navGroups: { title: string; items: { id: GatewayPage; label: string; icon: string }[] }[] = [
  {
    title: '工作空间',
    items: [
      { id: 'overview', label: '总览', icon: '◫' },
      { id: 'models', label: '模型与渠道', icon: '✳' },
      { id: 'keys', label: '虚拟 API Key', icon: '⌘' },
      { id: 'logs', label: '请求日志', icon: '▤' },
    ],
  },
  {
    title: '开发工具',
    items: [
      { id: 'playground', label: 'Playground', icon: '⌁' },
      { id: 'settings', label: '本地设置', icon: '⚙' },
    ],
  },
]

const pageTitles: Record<GatewayPage, string> = {
  overview: '总览',
  models: '模型与渠道',
  keys: '虚拟 API Key',
  logs: '请求日志',
  playground: 'Playground',
  settings: '本地设置',
}

const state = ref<GatewayState>()
const warning = ref('')
state.value = loadGatewayState(message => {
  warning.value = message
})
const data = computed(() => state.value!)
const activePage = ref<GatewayPage>('overview')
const mobileNavOpen = ref(false)
const notice = ref('')
const keyName = ref('')
const logSearch = ref('')
const logStatus = ref<'all' | 'success' | 'error'>('all')
const prompt = ref('')
const selectedModel = ref('gpt-4o')
const sending = ref(false)
const copied = ref(false)
let noticeTimer: ReturnType<typeof setTimeout> | undefined

watch(
  state,
  value => {
    if (value && !saveGatewayState(value)) {
      warning.value = '浏览器存储不可用或空间不足；当前修改仍可继续，但刷新后可能丢失。'
    } else if (value) {
      warning.value = ''
    }
  },
  { deep: true }
)

const pageTitle = computed(() => pageTitles[activePage.value])
const enabledModels = computed(() => data.value.models.filter(model => model.enabled))
const activeModel = computed(
  () => data.value.models.find(model => model.id === selectedModel.value && model.enabled) ?? enabledModels.value[0]
)
const successRate = computed(() => {
  const logs = data.value.logs
  if (!logs.length) return 100
  return Math.round((logs.filter(log => log.status === 'success').length / logs.length) * 100)
})
const filteredLogs = computed(() => {
  const query = logSearch.value.trim().toLocaleLowerCase()
  return data.value.logs.filter(log => {
    const matchesQuery =
      !query || `${log.model} ${log.keyName} ${log.path}`.toLocaleLowerCase().includes(query)
    const matchesStatus = logStatus.value === 'all' || log.status === logStatus.value
    return matchesQuery && matchesStatus
  })
})
const chartBars = [36, 54, 42, 71, 49, 83, 62, 95, 57, 77, 48, 68]
const chartLabels = ['09:00', '11:00', '13:00', '15:00', '17:00', '现在']

function persistNotice(message: string) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 3000)
}

function navigate(page: GatewayPage) {
  activePage.value = page
  mobileNavOpen.value = false
  if (page === 'playground' && !enabledModels.value.some(model => model.id === selectedModel.value)) {
    selectedModel.value = enabledModels.value[0]?.id ?? ''
  }
}

function toggleModel(id: string) {
  const model = data.value.models.find(item => item.id === id)
  if (!model) return
  if (model.enabled && enabledModels.value.length === 1) {
    persistNotice('至少保留一个启用模型，才能继续使用 Playground。')
    return
  }
  model.enabled = !model.enabled
  if (!model.enabled && selectedModel.value === model.id) {
    selectedModel.value = enabledModels.value.find(item => item.id !== model.id)?.id ?? ''
  }
  persistNotice(`${model.name} 已${model.enabled ? '启用' : '暂停'}（仅演示状态）`)
}

function addKey() {
  const name = keyName.value.trim()
  if (!name) return
  data.value.keys.unshift(createDemoKey(name))
  keyName.value = ''
  persistNotice('已添加虚构的演示 Key；没有生成或保存真实密钥。')
}

function toggleKey(id: string) {
  const key = data.value.keys.find(item => item.id === id)
  if (!key) return
  key.enabled = !key.enabled
  persistNotice(`${key.name} 已${key.enabled ? '启用' : '禁用'}（仅演示状态）`)
}

function deleteKey(id: string) {
  const index = data.value.keys.findIndex(item => item.id === id)
  if (index < 0) return
  const [removed] = data.value.keys.splice(index, 1)
  persistNotice(`已删除演示 Key「${removed.name}」`)
}

function appendLog(log: DemoLog) {
  data.value.logs.unshift(log)
  data.value.logs = data.value.logs.slice(0, 200)
  data.value.callsToday += 1
  data.value.tokensToday += log.tokens
}

function sendPrompt() {
  const question = prompt.value.trim()
  if (!question || sending.value || !activeModel.value) return
  sending.value = true
  const now = Date.now()
  const userMessage: ChatMessage = {
    id: `msg-${now}-user`,
    role: 'user',
    content: question,
    createdAt: now,
  }
  data.value.messages.push(userMessage)
  prompt.value = ''
  const modelName = activeModel.value.name
  window.setTimeout(() => {
    const answer: ChatMessage = {
      id: `msg-${Date.now()}-assistant`,
      role: 'assistant',
      content: simulateReply(question, modelName),
      createdAt: Date.now(),
    }
    data.value.messages.push(answer)
    appendLog(createDemoLog(modelName))
    sending.value = false
  }, 420)
}

function clearLogs() {
  data.value.logs = []
  persistNotice('演示请求记录已清空。')
}

function resetDemo() {
  if (!window.confirm('将当前控制台恢复为初始虚构演示数据？此操作不会影响其他应用。')) return
  state.value = createInitialState()
  selectedModel.value = 'gpt-4o'
  activePage.value = 'overview'
  warning.value = ''
  persistNotice('已恢复初始演示数据。')
}

async function copyExample() {
  const text = `curl https://your-demo-host.example/v1/chat/completions \\\n  -H "Authorization: Bearer sk-demo-••••••••" \\\n  -H "Content-Type: application/json"`
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    persistNotice('已复制示例命令（仅文本示例，不可用于真实请求）。')
    window.setTimeout(() => (copied.value = false), 1800)
  } catch {
    persistNotice('浏览器未开放剪贴板权限，请手动查看示例。')
  }
}

function formatTokens(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}K` : String(value)
}
</script>

<template>
  <div class="gateway-shell" :class="{ 'theme-dark': data.theme === 'dark' }">
    <button
      v-if="mobileNavOpen"
      class="mobile-scrim"
      type="button"
      aria-label="关闭导航菜单"
      @click="mobileNavOpen = false"
    ></button>
    <aside class="sidebar" :class="{ 'sidebar-open': mobileNavOpen }">
      <a class="brand" href="#" @click.prevent="navigate('overview')">
        <span class="brand-mark"><span></span><span></span><span></span></span>
        <span class="brand-name">relay<span>ai</span><small>GATEWAY CONSOLE</small></span>
        <span class="brand-chevron">⌄</span>
      </a>

      <div class="workspace-switcher">
        <span class="workspace-avatar">N</span>
        <span class="workspace-copy"><strong>Northstar Studio</strong><small>个人工作空间</small></span>
        <span class="switch-caret">⌄</span>
      </div>

      <nav class="side-nav" aria-label="主导航">
        <section v-for="group in navGroups" :key="group.title" class="nav-group">
          <p class="nav-group-title">{{ group.title }}</p>
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="nav-item"
            :class="{ active: activePage === item.id }"
            :aria-current="activePage === item.id ? 'page' : undefined"
            @click="navigate(item.id)"
          >
            <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span>
            <span>{{ item.label }}</span>
            <span v-if="item.id === 'logs'" class="nav-count">{{ data.logs.length }}</span>
            <span v-if="item.id === 'playground'" class="nav-new">LIVE</span>
          </button>
        </section>
      </nav>

      <div class="sidebar-bottom">
        <div class="plan-card">
          <div class="plan-card-top"><span class="plan-spark">✦</span><span>演示工作区</span><span class="plan-pill">LOCAL</span></div>
          <p>所有数据仅保存在当前浏览器</p>
          <div class="plan-meter"><span></span></div>
          <small><span>本地存储状态</span><b>仅此设备</b></small>
        </div>
        <button class="user-card" type="button" @click="navigate('settings')">
          <span class="user-avatar">林</span>
          <span class="user-copy"><strong>林同学</strong><small>本地演示账户</small></span>
          <span class="user-more">···</span>
        </button>
      </div>
    </aside>

    <div class="main-area">
      <header class="topbar">
        <div class="topbar-left">
          <button class="mobile-menu-button" type="button" aria-label="打开导航菜单" @click="mobileNavOpen = true">☰</button>
          <div class="breadcrumb"><span>工作空间</span><b>/</b><strong>{{ pageTitle }}</strong></div>
        </div>
        <div class="topbar-actions">
          <span class="connection-status"><i></i>本地演示模式</span>
          <span class="topbar-divider"></span>
          <button class="top-icon-button" type="button" aria-label="切换主题" @click="data.theme = data.theme === 'light' ? 'dark' : 'light'">
            {{ data.theme === 'light' ? '☾' : '☀' }}
          </button>
          <span class="top-date">{{ formatDate(Date.now()) }}</span>
          <span class="top-avatar">林</span>
        </div>
      </header>

      <main class="page-content">
        <div class="demo-banner" role="note">
          <span class="banner-icon">ⓘ</span>
          <span><strong>纯前端演示</strong><span>模型响应、API Key 与请求记录均为虚构数据；任何请求都不会转发。</span></span>
          <button type="button" aria-label="了解演示边界" @click="navigate('settings')">了解详情 <span>↗</span></button>
        </div>
        <div v-if="warning" class="storage-warning" role="alert"><span>!</span>{{ warning }}</div>

        <template v-if="activePage === 'overview'">
          <section class="page-heading overview-heading">
            <div>
              <p class="eyebrow"><span class="eyebrow-dot"></span> WELCOME BACK</p>
              <h1>早上好，林同学 <span class="wave">✦</span></h1>
              <p class="heading-subtitle">在一个地方管理你的 AI 模型与 API 调用。</p>
            </div>
            <button class="button button-primary" type="button" @click="navigate('playground')"><span>＋</span> 打开 Playground</button>
          </section>

          <section class="metric-grid" aria-label="用量概览">
            <article class="metric-card">
              <div class="metric-top"><span>今日请求数</span><span class="metric-icon icon-violet">↗</span></div>
              <strong>{{ formatNumber(data.callsToday) }}</strong>
              <div class="metric-foot"><span class="trend-positive">↑ 12.8%</span><span>较昨日</span><span class="metric-foot-spacer"></span><span class="tiny-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
            </article>
            <article class="metric-card">
              <div class="metric-top"><span>Token 用量</span><span class="metric-icon icon-blue">⌁</span></div>
              <strong>{{ formatTokens(data.tokensToday) }}</strong>
              <div class="metric-foot"><span class="trend-positive">↑ 8.2%</span><span>较昨日</span><span class="metric-foot-spacer"></span><span class="tiny-bars blue-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
            </article>
            <article class="metric-card">
              <div class="metric-top"><span>成功率</span><span class="metric-icon icon-green">✓</span></div>
              <strong>{{ successRate }}<small>%</small></strong>
              <div class="metric-foot"><span class="trend-positive">↑ 0.6%</span><span>较昨日</span><span class="metric-foot-spacer"></span><span class="tiny-bars green-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
            </article>
            <article class="metric-card">
              <div class="metric-top"><span>可用模型</span><span class="metric-icon icon-orange">✳</span></div>
              <strong>{{ enabledModels.length }}<small class="metric-unit"> / {{ data.models.length }}</small></strong>
              <div class="metric-foot"><span class="metric-muted">{{ data.models.length - enabledModels.length }} 个已暂停</span><span class="metric-foot-spacer"></span><button class="text-action" type="button" @click="navigate('models')">管理模型 →</button></div>
            </article>
          </section>

          <section class="dashboard-grid">
            <article class="panel usage-panel">
              <div class="panel-heading-row">
                <div><h2>请求趋势</h2><p>近 24 小时的模拟调用量</p></div>
                <button class="select-chip" type="button">最近 24 小时 <span>⌄</span></button>
              </div>
              <div class="chart-summary"><strong>{{ formatNumber(data.callsToday) }}</strong><span>次请求</span><span class="chart-summary-divider"></span><span class="trend-positive">↑ 12.8%</span><span>vs. 昨日</span></div>
              <div class="chart-area" role="img" aria-label="近 24 小时演示请求趋势图">
                <div class="chart-y-labels"><span>1.2k</span><span>900</span><span>600</span><span>300</span><span>0</span></div>
                <div class="chart-plot">
                  <div class="chart-grid-line" v-for="line in 5" :key="line"></div>
                  <div class="chart-columns">
                    <span v-for="(bar, index) in chartBars" :key="index" class="chart-bar" :style="{ height: `${bar}%` }" :class="{ 'bar-highlight': index === chartBars.length - 1 }"></span>
                  </div>
                </div>
              </div>
              <div class="chart-x-labels"><span v-for="label in chartLabels" :key="label">{{ label }}</span></div>
            </article>

            <article class="panel model-summary-panel">
              <div class="panel-heading-row"><div><h2>模型状态</h2><p>已接入的演示模型</p></div><button class="more-button" type="button" aria-label="管理模型" @click="navigate('models')">···</button></div>
              <div class="model-summary-list">
                <div v-for="model in data.models.slice(0, 4)" :key="model.id" class="model-summary-row">
                  <span class="provider-avatar" :class="`provider-${model.color}`">{{ model.provider.slice(0, 1) }}</span>
                  <span class="model-summary-copy"><strong>{{ model.name }}</strong><small>{{ model.provider }}</small></span>
                  <span class="model-latency">{{ model.latency }}<small>ms</small></span>
                  <span class="status-dot" :class="model.enabled ? 'dot-active' : 'dot-paused'" :title="model.enabled ? '已启用' : '已暂停'"></span>
                </div>
              </div>
              <button class="panel-link" type="button" @click="navigate('models')">查看全部模型 <span>→</span></button>
            </article>
          </section>

          <section class="bottom-grid">
            <article class="panel recent-panel">
              <div class="panel-heading-row"><div><h2>最近请求</h2><p>实时查看最近的演示 API 调用</p></div><button class="panel-link inline-link" type="button" @click="navigate('logs')">全部记录 <span>→</span></button></div>
              <div class="recent-list">
                <div v-for="log in data.logs.slice(0, 4)" :key="log.id" class="recent-row">
                  <span class="request-status" :class="`request-${log.status}`">{{ log.status === 'success' ? '✓' : '!' }}</span>
                  <span class="recent-model"><strong>{{ log.model }}</strong><small>{{ log.path }}</small></span>
                  <span class="recent-tokens">{{ formatNumber(log.tokens) }} <small>tokens</small></span>
                  <span class="recent-time">{{ formatTime(log.createdAt) }}</span>
                </div>
                <div v-if="!data.logs.length" class="empty-inline">还没有演示请求，去 Playground 试一试。</div>
              </div>
            </article>
            <article class="playground-promo">
              <div class="promo-orbit orbit-one"></div><div class="promo-orbit orbit-two"></div>
              <span class="promo-label"><i></i> READY TO TEST</span>
              <div class="promo-glyph">✳</div>
              <h2>试试你的<br />AI Playground</h2>
              <p>在浏览器本地体验模型调试流程。<br />无需 API Key，也不会发送任何请求。</p>
              <button type="button" @click="navigate('playground')">开始体验 <span>→</span></button>
            </article>
          </section>
        </template>

        <template v-else-if="activePage === 'models'">
          <section class="page-heading">
            <div><p class="eyebrow"><span class="eyebrow-dot"></span> MODEL ROUTING</p><h1>模型与渠道</h1><p class="heading-subtitle">管理演示模型状态与渠道信息。状态仅用于本地展示，不会实际路由请求。</p></div>
            <span class="heading-count"><b>{{ enabledModels.length }}</b> / {{ data.models.length }} 个模型已启用</span>
          </section>
          <div class="section-notice"><span>ⓘ</span>以下供应商和模型名称仅作演示展示，不代表真实连接或可用性。</div>
          <section class="model-card-grid">
            <article v-for="model in data.models" :key="model.id" class="panel model-card" :class="{ 'model-disabled': !model.enabled }">
              <div class="model-card-top"><span class="provider-avatar provider-large" :class="`provider-${model.color}`">{{ model.provider.slice(0, 1) }}</span><button class="toggle" :class="{ 'toggle-on': model.enabled }" type="button" role="switch" :aria-checked="model.enabled" :aria-label="`${model.enabled ? '暂停' : '启用'} ${model.name}`" @click="toggleModel(model.id)"><i></i></button></div>
              <h2>{{ model.name }}</h2><p class="model-provider-name">{{ model.provider }} <span>·</span> {{ model.family }}</p>
              <div class="model-card-meta"><span>演示延迟</span><strong>{{ model.latency }} ms</strong></div>
              <div class="model-card-meta"><span>状态</span><span class="status-label" :class="model.enabled ? 'label-active' : 'label-paused'"><i></i>{{ model.enabled ? '运行中' : '已暂停' }}</span></div>
              <button class="model-playground-link" type="button" :disabled="!model.enabled" @click="selectedModel = model.id; navigate('playground')">在 Playground 测试 <span>→</span></button>
            </article>
          </section>
          <section class="provider-info panel"><div class="provider-info-icon">✳</div><div><h3>关于演示模型</h3><p>模型名称、供应商、延迟和启用状态均为本地样例。页面不会保存厂商密钥、发起网络请求或建立真实的模型渠道。</p></div><button type="button" @click="navigate('settings')">查看本地设置 →</button></section>
        </template>

        <template v-else-if="activePage === 'keys'">
          <section class="page-heading">
            <div><p class="eyebrow"><span class="eyebrow-dot"></span> ACCESS TOKENS</p><h1>虚拟 API Key</h1><p class="heading-subtitle">管理用于界面演示的虚构掩码记录。这里不会生成或接收真实凭据。</p></div>
            <span class="key-count"><b>{{ data.keys.length }}</b> 个演示 Key</span>
          </section>
          <div class="security-banner"><span class="security-icon">⌑</span><span><strong>演示 Key 不具备认证能力</strong><small>以下值为虚构掩码，仅展示管理流程。切勿输入真实 API Key、密码或令牌。</small></span><span class="security-lock">LOCAL ONLY</span></div>
          <section class="panel key-create-panel"><div class="key-create-copy"><span class="create-key-icon">＋</span><span><strong>添加一个演示 Key</strong><small>只需取一个名称；系统会创建带 demo 标记的虚构掩码，不会收集真实密钥。</small></span></div><form class="key-create-form" @submit.prevent="addKey"><label class="sr-only" for="new-key-name">演示 Key 名称</label><input id="new-key-name" v-model="keyName" maxlength="40" placeholder="例如：我的测试项目" required /><button class="button button-primary" type="submit">＋ 添加演示 Key</button></form></section>
          <section class="key-list-section"><div class="list-heading"><div><h2>已创建的演示 Key</h2><p>状态变化只影响当前浏览器里的演示数据</p></div><span>{{ data.keys.filter(key => key.enabled).length }} 个启用中</span></div>
            <div class="key-list">
              <article v-for="key in data.keys" :key="key.id" class="panel key-row" :class="{ 'key-disabled': !key.enabled }">
                <span class="key-row-icon">⌘</span><div class="key-info"><strong>{{ key.name }}</strong><small>创建于 {{ formatDate(key.createdAt) }}</small></div>
                <code>{{ key.maskedValue }}</code><span class="key-status" :class="key.enabled ? 'key-status-on' : 'key-status-off'"><i></i>{{ key.enabled ? '启用' : '已禁用' }}</span>
                <div class="key-actions"><button type="button" :aria-label="`${key.enabled ? '禁用' : '启用'} ${key.name}`" @click="toggleKey(key.id)">{{ key.enabled ? '禁用' : '启用' }}</button><button type="button" class="delete-action" :aria-label="`删除 ${key.name}`" @click="deleteKey(key.id)">删除</button></div>
              </article>
              <div v-if="!data.keys.length" class="empty-panel panel"><span>⌘</span><strong>还没有演示 Key</strong><p>添加一个虚构记录来预览管理流程。</p></div>
            </div>
          </section>
          <p class="page-footnote">为了安全，本演示不提供真实密钥创建、查看、复制或提交功能。</p>
        </template>

        <template v-else-if="activePage === 'logs'">
          <section class="page-heading">
            <div><p class="eyebrow"><span class="eyebrow-dot"></span> ACTIVITY</p><h1>请求日志</h1><p class="heading-subtitle">查看本地生成的虚构调用记录。Playground 发送消息时会追加一条演示日志。</p></div>
            <button class="button button-secondary" type="button" :disabled="!data.logs.length" @click="clearLogs">清空记录</button>
          </section>
          <section class="log-summary-grid"><article class="panel log-summary"><span>总记录数</span><strong>{{ formatNumber(data.logs.length) }}</strong><small>仅当前浏览器演示数据</small></article><article class="panel log-summary"><span>成功率</span><strong>{{ successRate }}<small>%</small></strong><small>依当前显示的样例记录计算</small></article><article class="panel log-summary"><span>累计 Token</span><strong>{{ formatTokens(data.logs.reduce((sum, log) => sum + log.tokens, 0)) }}</strong><small>虚构用量统计</small></article></section>
          <section class="panel logs-panel"><div class="logs-toolbar"><div class="logs-toolbar-title"><h2>请求记录</h2><span class="table-count">{{ filteredLogs.length }}</span></div><div class="logs-filters"><label class="search-field"><span aria-hidden="true">⌕</span><input v-model="logSearch" type="search" aria-label="搜索请求记录" placeholder="搜索模型、Key 或路径" /></label><label class="sr-only" for="log-status-filter">按状态筛选</label><select id="log-status-filter" v-model="logStatus"><option value="all">所有状态</option><option value="success">成功</option><option value="error">失败</option></select></div></div>
            <div class="table-scroll"><table><thead><tr><th>状态</th><th>模型</th><th>虚拟 Key</th><th>请求路径</th><th>延迟</th><th>Tokens</th><th>时间</th></tr></thead><tbody><tr v-for="log in filteredLogs" :key="log.id"><td><span class="status-label" :class="log.status === 'success' ? 'label-active' : 'label-error'"><i></i>{{ log.status === 'success' ? '成功' : '失败' }}</span></td><td><strong class="table-model">{{ log.model }}</strong></td><td>{{ log.keyName }}</td><td><code class="path-code">{{ log.method }} {{ log.path }}</code></td><td>{{ formatNumber(log.latency) }} ms</td><td>{{ formatNumber(log.tokens) }}</td><td>{{ formatTime(log.createdAt) }}</td></tr><tr v-if="!filteredLogs.length"><td colspan="7" class="empty-table">{{ data.logs.length ? '没有符合条件的请求记录。' : '暂无记录；在 Playground 发送一条演示消息即可生成本地日志。' }}</td></tr></tbody></table></div>
            <div class="table-footer"><span>显示 {{ filteredLogs.length }} 条记录</span><span>纯前端演示 · 不含真实请求</span></div>
          </section>
        </template>

        <template v-else-if="activePage === 'playground'">
          <section class="page-heading playground-heading"><div><p class="eyebrow"><span class="eyebrow-dot"></span> TRY IT YOURSELF</p><h1>Playground</h1><p class="heading-subtitle">在浏览器本地试用交互流程。输入不会发送到任何模型或外部服务。</p></div><span class="playground-mode"><i></i> 离线模拟</span></section>
          <div class="playground-disclaimer"><span>ⓘ</span><span>回复由本地规则即时生成，仅供演示。请勿在对话中输入个人隐私、密码或真实凭据。</span></div>
          <section class="playground-layout"><div class="panel chat-panel"><div class="chat-topbar"><div><span class="chat-live-dot"></span><strong>新建对话</strong><small>本地会话</small></div><button class="clear-chat-button" type="button" @click="data.messages = [{ id: `welcome-${Date.now()}`, role: 'assistant', content: '对话已清空。你可以继续体验本地模拟回复。', createdAt: Date.now() }]">清空对话</button></div><div class="chat-messages" aria-live="polite" :aria-busy="sending"><article v-for="message in data.messages" :key="message.id" class="chat-message" :class="`message-${message.role}`"><span class="chat-avatar" :class="message.role === 'assistant' ? 'assistant-avatar' : 'human-avatar'">{{ message.role === 'assistant' ? '✳' : '林' }}</span><div class="message-content"><div class="message-meta"><strong>{{ message.role === 'assistant' ? activeModel?.name || '本地助手' : '你' }}</strong><time>{{ formatTime(message.createdAt) }}</time></div><p>{{ message.content }}</p><span v-if="message.role === 'assistant'" class="local-answer-tag"><i></i> 本地模拟回答</span></div></article><div v-if="sending" class="typing-indicator" role="status"><span></span><span></span><span></span><small>本地模拟生成中…</small></div></div><form class="composer" @submit.prevent="sendPrompt"><label class="sr-only" for="playground-prompt">输入你的问题</label><textarea id="playground-prompt" v-model="prompt" rows="2" maxlength="500" placeholder="给 {{ activeModel?.name || 'AI 助手' }} 发送一条消息…" :disabled="sending || !activeModel" @keydown.enter.exact.prevent="sendPrompt"></textarea><div class="composer-footer"><span>Enter 发送 · Shift + Enter 换行 <small>{{ prompt.length }}/500</small></span><button class="send-button" type="submit" :disabled="!prompt.trim() || sending || !activeModel">{{ sending ? '生成中…' : '发送' }} <span>↑</span></button></div></form><p class="chat-disclaimer">✦ 所有对话均为本地演示，不会发送到模型服务。</p></div>
            <aside class="playground-settings"><section class="panel playground-settings-card"><div class="settings-card-heading"><span class="settings-card-icon">✳</span><span><strong>模型设置</strong><small>仅切换界面演示模型</small></span></div><label for="playground-model">选择模型</label><select id="playground-model" v-model="selectedModel" :disabled="!enabledModels.length"><option v-for="model in enabledModels" :key="model.id" :value="model.id">{{ model.name }}</option></select><p class="model-context-note"><span>ⓘ</span> 当前选择仅用于生成演示回复，不会连接此模型。</p><div class="settings-divider"></div><div class="setting-detail"><span>温度</span><strong>0.7 <small>演示值</small></strong></div><div class="fake-slider"><span></span></div><div class="setting-detail"><span>最大输出</span><strong>2,048 <small>tokens</small></strong></div><div class="fake-select">标准回复 <span>⌄</span></div></section><section class="panel snippet-card"><div class="snippet-title"><span>⌘</span><strong>API 示例</strong><small>示例文本</small></div><p>以下命令仅为格式示意，不会连接真实服务。</p><pre><code>curl https://your-demo-host.example/v1/chat/completions \\
  -H "Authorization: Bearer sk-demo-••••" \\
  -H "Content-Type: application/json"</code></pre><button type="button" @click="copyExample">{{ copied ? '已复制示例' : '复制示例文本' }} <span>↗</span></button></section></aside></section>
        </template>

        <template v-else>
          <section class="page-heading"><div><p class="eyebrow"><span class="eyebrow-dot"></span> PREFERENCES</p><h1>本地设置</h1><p class="heading-subtitle">管理当前浏览器中的演示外观与数据。不会影响同站点的其他应用。</p></div></section>
          <section class="settings-page-grid"><div class="settings-main-column"><article class="panel settings-section"><div class="settings-section-heading"><span class="settings-section-icon appearance-icon">◐</span><div><h2>外观</h2><p>自定义控制台的显示主题。</p></div></div><div class="theme-options"><button class="theme-option" :class="{ selected: data.theme === 'light' }" type="button" :aria-pressed="data.theme === 'light'" @click="data.theme = 'light'"><span class="theme-preview light-preview"><i></i><i></i><i></i></span><span>浅色模式</span><i class="theme-radio"></i></button><button class="theme-option" :class="{ selected: data.theme === 'dark' }" type="button" :aria-pressed="data.theme === 'dark'" @click="data.theme = 'dark'"><span class="theme-preview dark-preview"><i></i><i></i><i></i></span><span>深色模式</span><i class="theme-radio"></i></button></div></article><article class="panel settings-section"><div class="settings-section-heading"><span class="settings-section-icon storage-icon">▣</span><div><h2>本地数据</h2><p>数据仅保存在当前浏览器的 localStorage。</p></div></div><div class="storage-status-row"><span><i></i> 本地存储</span><strong>{{ warning ? '不可用 / 临时模式' : '已启用' }}</strong></div><div class="storage-status-row"><span><i></i> 数据范围</span><strong>此浏览器 · 此设备</strong></div><div class="storage-footnote">清理浏览器站点数据会移除此演示内容。浏览器存储不可用时，页面仍可临时使用，但刷新可能丢失更改。</div></article><article class="panel settings-section boundary-section"><div class="settings-section-heading"><span class="settings-section-icon boundary-icon">ⓘ</span><div><h2>演示边界</h2><p>这是一个纯前端界面原型，不是生产中转服务。</p></div></div><ul><li>不会连接模型供应商、调用 API 或请求外部地址。</li><li>密钥、调用量、延迟、成功率和响应均为虚构演示数据。</li><li>不提供真实凭据输入、保存、认证、计费或安全保护。</li><li>Playground 回复由浏览器本地规则生成，不代表 AI 模型输出。</li></ul></article></div><aside class="settings-side-column"><article class="panel danger-zone"><span class="danger-icon">↻</span><h2>重置演示数据</h2><p>恢复初始模型、虚拟 Key、请求日志和对话。此操作只影响本页面的本地演示数据。</p><button type="button" @click="resetDemo">恢复默认数据</button></article><div class="about-card"><span class="about-logo">✳</span><strong>Relay AI Gateway</strong><small>前端演示版本 1.0</small><p>为产品体验和界面评估构建。<br />请勿当作实际 API 中转服务使用。</p></div></aside></section>
        </template>

        <footer class="page-footer"><span>Relay AI <b>·</b> 纯前端演示控制台</span><span><i></i> 数据仅保存在此浏览器，不会向外发送</span></footer>
      </main>
    </div>
    <div v-if="notice" class="toast-notice" role="status"><span>✓</span>{{ notice }}<button type="button" aria-label="关闭提示" @click="notice = ''">×</button></div>
  </div>
</template>
