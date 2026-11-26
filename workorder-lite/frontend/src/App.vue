<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { api, ApiError } from '@/api'
import type { AuthUser } from '@/model'
import WorkOrders from './WorkOrders.vue'

const user = ref<AuthUser | null>(null)
const checking = ref(true)
const checkError = ref('')
const busy = ref(false)
const registerMode = ref(false)
const error = ref('')
const notice = ref('')
const draft = reactive({ username: '', password: '', confirm: '' })

function expired() {
  user.value = null
  draft.password = ''
  draft.confirm = ''
}

async function restore() {
  checking.value = true
  checkError.value = ''
  error.value = ''
  try {
    user.value = await api.me()
  } catch (reason) {
    if (reason instanceof ApiError && reason.status === 401) {
      user.value = null
    } else {
      checkError.value = reason instanceof Error ? reason.message : '登录状态检查失败，请重试'
    }
  } finally {
    checking.value = false
  }
}

async function submit() {
  if (busy.value) return
  error.value = ''
  notice.value = ''
  if (registerMode.value && draft.password !== draft.confirm) {
    error.value = '两次密码不一致'
    return
  }
  busy.value = true
  try {
    const credentials = { username: draft.username, password: draft.password }
    if (registerMode.value) {
      await api.register(credentials)
      registerMode.value = false
      notice.value = '注册成功，请登录。公开注册账号的角色为 USER。'
    } else {
      user.value = await api.login(credentials)
    }
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '认证失败，请重试'
  } finally {
    draft.password = ''
    draft.confirm = ''
    busy.value = false
  }
}

async function logout() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await api.logout()
    expired()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '退出失败，请重试'
  } finally {
    busy.value = false
  }
}

function switchMode() {
  registerMode.value = !registerMode.value
  draft.password = ''
  draft.confirm = ''
  error.value = ''
  notice.value = ''
}

onMounted(() => {
  window.addEventListener('workorder-unauthorized', expired)
  void restore()
})
onBeforeUnmount(() => window.removeEventListener('workorder-unauthorized', expired))
</script>

<template>
  <div v-if="checking" class="auth-panel" role="status">正在检查登录状态…最多等待 15 秒</div>
  <section v-else-if="checkError" class="auth-panel" aria-label="登录检查失败">
    <el-alert :title="checkError" type="error" show-icon :closable="false" />
    <el-button data-testid="retry-auth" @click="restore">重试登录检查</el-button>
  </section>
  <template v-else-if="user">
    <section class="account-bar" aria-label="当前账号">
      <span
        >{{ user.username }} · {{ user.role === 'ADMIN' ? '管理员 ADMIN' : '普通用户 USER' }}</span
      >
      <el-button :loading="busy" data-testid="logout" @click="logout">退出登录</el-button>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
    </section>
    <WorkOrders :key="user.id" :user="user" />
  </template>
  <main v-else class="auth-panel">
    <p class="eyebrow">WORKORDER-LITE</p>
    <h1>{{ registerMode ? '注册账号' : '登录工单系统' }}</h1>
    <p class="muted">普通用户仅能查看和操作自己的工单。管理员可以访问全部工单。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-alert v-if="notice" :title="notice" type="success" :closable="false" />
    <el-form class="auth-form" label-position="top" :disabled="busy" @submit.prevent="submit">
      <el-form-item label="用户名">
        <el-input
          v-model="draft.username"
          name="username"
          autocomplete="username"
          maxlength="32"
          required
          placeholder="3–32 位字母、数字、下划线或短横线"
        />
      </el-form-item>
      <el-form-item label="密码">
        <el-input
          v-model="draft.password"
          name="password"
          type="password"
          :autocomplete="registerMode ? 'new-password' : 'current-password'"
          required
          placeholder="8–72 个 UTF-8 字节"
        />
      </el-form-item>
      <el-form-item v-if="registerMode" label="确认密码">
        <el-input
          v-model="draft.confirm"
          name="confirm"
          type="password"
          autocomplete="new-password"
          required
        />
      </el-form-item>
      <el-button type="primary" native-type="submit" :loading="busy">{{
        registerMode ? '注册' : '登录'
      }}</el-button>
      <el-button @click="switchMode">{{ registerMode ? '返回登录' : '注册新账号' }}</el-button>
    </el-form>
    <el-button v-if="error" text @click="restore">重新检查连接</el-button>
    <p class="muted">管理员由本机命令创建，不开放管理员注册。</p>
  </main>
</template>

<style scoped>
.auth-panel {
  max-width: 520px;
  margin: 70px auto;
  padding: 30px;
  background: white;
  border-radius: 12px;
}
.auth-form {
  margin-top: 24px;
}
.account-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 24px;
  background: #e9eefc;
}
</style>
