<template>
  <main class="ai-workbench">
    <header class="workbench-header">
      <button type="button" aria-label="返回首页" @click="goBack">‹</button>
      <div class="header-title">
        <h1>
          AI 工作台
          <span class="demo-badge">前端演示</span>
        </h1>
        <p>本地攻略助手 · 无模型接口 · 数据不外发</p>
      </div>
      <button
        class="sidebar-toggle"
        type="button"
        :aria-expanded="sidebarOpen"
        aria-controls="conversation-sidebar"
        @click="sidebarOpen = !sidebarOpen"
      >
        会话列表
      </button>
      <button type="button" data-test="new-conversation" @click="startConversation">
        ＋ 新建会话
      </button>
    </header>

    <div class="workbench-body">
      <button
        v-if="sidebarOpen"
        class="sidebar-shade"
        type="button"
        aria-label="关闭会话列表"
        @click="sidebarOpen = false"
      ></button>
      <aside
        id="conversation-sidebar"
        class="conversation-sidebar"
        :class="{ 'is-open': sidebarOpen }"
        aria-label="会话管理"
      >
        <div class="sidebar-heading">
          <strong>会话记录</strong>
          <span>{{ conversations.length }}</span>
        </div>
        <label class="sr-only" for="conversation-search">搜索会话</label>
        <input
          id="conversation-search"
          v-model="search"
          type="search"
          placeholder="搜索标题或消息"
        />
        <ul class="conversation-list">
          <li
            v-for="conversation in filteredConversations"
            :key="conversation.id"
            :class="{ selected: conversation.id === activeConversationId }"
          >
            <button
              class="conversation-select"
              type="button"
              :aria-current="conversation.id === activeConversationId ? 'true' : undefined"
              @click="selectConversation(conversation.id)"
            >
              <strong>{{ conversation.title }}</strong>
              <small>
                {{ conversation.messages.filter(message => message.role === 'user').length }} 个问题
                · {{ formatTime(conversation.updatedAt) }}
              </small>
            </button>
            <div v-if="renamingId === conversation.id" class="rename-editor">
              <input
                v-model="renameDraft"
                aria-label="会话名称"
                maxlength="60"
                @keydown.enter.prevent="saveName"
                @keydown.esc="renamingId = ''"
              />
              <button type="button" :disabled="!renameDraft.trim()" @click="saveName">
                保存名称
              </button>
              <button type="button" @click="renamingId = ''">取消</button>
            </div>
            <div v-else class="conversation-actions">
              <button
                type="button"
                class="rename-conversation"
                @click="beginRename(conversation.id, conversation.title)"
              >
                重命名
              </button>
              <button
                type="button"
                class="delete-conversation"
                @click="requestDelete('conversation', conversation.id)"
              >
                删除会话
              </button>
            </div>
          </li>
        </ul>
        <p v-if="!filteredConversations.length" class="empty-state">
          没有匹配的会话，试试其他关键词。
        </p>
        <p class="privacy-note">
          记录和角色档案仅存于当前浏览器。清理站点数据会丢失记录，建议定期导出。
        </p>
      </aside>

      <section class="chat-column" aria-label="当前会话">
        <div class="conversation-toolbar">
          <h2 :title="activeConversation.title">{{ activeConversation.title }}</h2>
          <div class="toolbar-actions">
            <button type="button" data-test="copy-conversation" @click="copyConversation">
              复制会话
            </button>
            <button type="button" data-test="export-conversation" @click="exportConversation">
              导出 Markdown
            </button>
            <button
              class="clear-button"
              type="button"
              :disabled="isPristine"
              @click="requestDelete('clear', activeConversationId)"
            >
              清空
            </button>
          </div>
        </div>
        <div v-if="storageWarning" class="warning-banner" role="alert">{{ storageWarning }}</div>
        <div v-if="pendingAction" class="confirmation-panel" role="alert" data-test="confirmation">
          <p>{{ confirmationText }}</p>
          <button type="button" class="danger" @click="confirmAction">
            确认{{ pendingAction.kind === 'clear' ? '清空' : '删除' }}
          </button>
          <button type="button" @click="pendingAction = null">取消</button>
        </div>

        <section class="assistant-panel" aria-label="对话设置">
          <div class="panel-heading">
            <div>
              <strong>选择问答场景</strong>
              <p>{{ activeScenario.description }}</p>
            </div>
            <label for="answer-length">
              回答长度
              <select
                id="answer-length"
                v-model="activeConversation.answerLength"
                :disabled="isReplying"
              >
                <option value="concise">简洁</option>
                <option value="standard">标准</option>
                <option value="detailed">详细</option>
              </select>
            </label>
          </div>
          <div class="scenario-list" role="group" aria-label="问答场景">
            <button
              v-for="scenario in scenarios"
              :key="scenario.id"
              type="button"
              :class="{ active: activeConversation.scenarioId === scenario.id }"
              :aria-pressed="activeConversation.scenarioId === scenario.id"
              :disabled="isReplying"
              @click="selectScenario(scenario.id)"
            >
              {{ scenario.label }}
            </button>
          </div>
          <div class="quick-prompts" aria-label="快捷提问">
            <button
              v-for="prompt in activeScenario.prompts"
              :key="prompt"
              type="button"
              :disabled="isReplying"
              @click="useQuickPrompt(prompt)"
            >
              {{ prompt }}
            </button>
          </div>
          <ProfilePanel
            v-model="profile"
            @analyze="useQuickPrompt('结合角色档案比较当前配置和目标配置，给出属性提升优先级')"
          />
          <details class="knowledge-panel">
            <summary>站内知识库 · {{ knowledgeBase.length }} 条摘要</summary>
            <p>来源为站内历史攻略，不保证实时有效；点击章节可核对完整原文。</p>
            <ul>
              <li v-for="reference in knowledgeBase" :key="reference.id">
                <RouterLink :to="{ path: '/index', query: { section: reference.section } }">
                  {{ reference.title }}
                </RouterLink>
                <p>{{ reference.excerpt }}</p>
              </li>
            </ul>
          </details>
        </section>

        <section
          ref="messageList"
          class="message-list"
          aria-label="消息记录"
          aria-live="polite"
          :aria-busy="isReplying"
        >
          <p v-if="!messages.length" class="empty-state">当前没有消息，输入问题开始。</p>
          <article
            v-for="message in messages"
            :key="message.id"
            class="message-row"
            :class="`message-row--${message.role}`"
            :data-message-id="message.id"
          >
            <div class="avatar" aria-hidden="true">
              {{ message.role === 'assistant' ? 'AI' : '我' }}
            </div>
            <div class="message-body">
              <div class="message-heading">
                <strong>{{ message.role === 'assistant' ? '攻略助手' : '你' }}</strong>
                <time :datetime="new Date(message.createdAt).toISOString()">
                  {{ formatTime(message.createdAt) }}
                </time>
              </div>
              <MarkdownViewer v-if="message.role === 'assistant'" :content="message.content" />
              <p v-else class="user-message">{{ message.content }}</p>
              <p
                v-if="message.replyToId && !messages.some(item => item.id === message.replyToId)"
                class="muted"
              >
                对应问题已删除，此回答保留供参考。
              </p>
              <div v-if="message.references?.length" class="references" aria-label="攻略引用">
                <span>来源章节</span>
                <RouterLink
                  v-for="reference in message.references"
                  :key="reference.id"
                  :to="{ path: '/index', query: { section: reference.section } }"
                  :title="reference.excerpt"
                >
                  {{ reference.title }} ↗
                </RouterLink>
              </div>
              <div class="message-actions">
                <template v-if="message.role === 'assistant'">
                  <button type="button" @click="copyReply(message)">
                    {{ copiedMessageId === message.id ? '已复制' : '复制回答' }}
                  </button>
                  <template v-if="message.question">
                    <button
                      type="button"
                      class="feedback-up"
                      :aria-pressed="message.feedback === 'up'"
                      @click="setFeedback(message, 'up')"
                    >
                      有帮助
                    </button>
                    <button
                      type="button"
                      class="feedback-down"
                      :aria-pressed="message.feedback === 'down'"
                      @click="setFeedback(message, 'down')"
                    >
                      待改进
                    </button>
                    <button type="button" class="feedback-open" @click="beginFeedback(message)">
                      补充反馈
                    </button>
                  </template>
                </template>
                <button
                  v-else
                  type="button"
                  class="edit-message"
                  :disabled="isReplying"
                  @click="beginEdit(message)"
                >
                  编辑并重发
                </button>
                <button
                  type="button"
                  class="delete-message"
                  @click="requestDelete('message', message.id)"
                >
                  删除消息
                </button>
              </div>
              <div v-if="feedbackId === message.id" class="feedback-editor">
                <label :for="`feedback-${message.id}`">反馈仅本地保存，不会提交到外部服务</label>
                <textarea
                  :id="`feedback-${message.id}`"
                  v-model="feedbackDraft"
                  maxlength="300"
                  rows="2"
                ></textarea>
                <button type="button" @click="saveFeedback(message)">保存反馈</button>
                <button type="button" @click="feedbackId = ''">取消</button>
              </div>
              <p v-else-if="message.feedbackNote" class="feedback-note">
                本地反馈：{{ message.feedbackNote }}
              </p>
              <div
                v-if="message.suggestions?.length && message === messages[messages.length - 1]"
                class="follow-up"
                aria-label="后续追问"
              >
                <span>继续了解</span>
                <button
                  v-for="suggestion in message.suggestions"
                  :key="suggestion"
                  type="button"
                  :disabled="isReplying"
                  @click="useQuickPrompt(suggestion)"
                >
                  {{ suggestion }}
                </button>
              </div>
            </div>
          </article>
          <p v-if="isReplying" class="replying-indicator" role="status">
            正在根据站内攻略整理建议…
          </p>
          <p v-if="replyError" class="warning-banner" role="alert">{{ replyError }}</p>
        </section>

        <form class="composer" @submit.prevent="sendMessage">
          <div v-if="editingMessageId" class="edit-notice">
            编辑模式：重新发送将替换该问题并移除之后的消息。
            <button type="button" @click="cancelEdit">取消编辑</button>
          </div>
          <label for="ai-question" class="sr-only">向 AI 提问</label>
          <textarea
            id="ai-question"
            ref="questionInput"
            v-model="draft"
            :placeholder="activeScenario.placeholder"
            maxlength="500"
            rows="2"
            @keydown="onQuestionKeydown"
          ></textarea>
          <div class="composer-footer">
            <span>{{ draft.length }}/500 · Ctrl/⌘ + Enter 发送</span>
            <div>
              <button
                v-if="canRegenerate"
                class="regenerate-button"
                type="button"
                @click="regenerateReply"
              >
                重新回答
              </button>
              <button v-if="isReplying" class="stop-button" type="button" @click="stopReply">
                停止生成
              </button>
              <button v-else class="send-button" type="submit" :disabled="!canSend">
                {{ editingMessageId ? '重新发送' : '发送' }}
              </button>
            </div>
          </div>
          <p class="operation-status" role="status">
            {{ operationStatus || '本地规则演示，不能替代实时游戏数据。' }}
          </p>
        </form>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import MarkdownViewer from './MarkdownViewer.vue'
import ProfilePanel from '../ai-workbench/ProfilePanel.vue'
import { knowledgeBase } from '../ai-workbench/knowledge'
import { conversationMarkdown, markdownFilename, scenarios } from '../ai-workbench/model'
import { ChatMessage } from '../ai-workbench/types'
import { useWorkbench } from '../ai-workbench/useWorkbench'

const router = useRouter()
const {
  conversations,
  activeConversationId,
  activeConversation,
  messages,
  activeScenario,
  search,
  filteredConversations,
  profile,
  draft,
  editingMessageId,
  isReplying,
  replyError,
  storageWarning,
  canSend,
  canRegenerate,
  switchConversation,
  newConversation,
  renameConversation,
  deleteConversation,
  sendMessage,
  stopReply,
  regenerateReply,
  editMessage,
  cancelEdit,
  deleteMessage,
  clearConversation,
  selectScenario,
  setFeedback,
} = useWorkbench()
const sidebarOpen = ref(false)
const renamingId = ref('')
const renameDraft = ref('')
const feedbackId = ref('')
const feedbackDraft = ref('')
const questionInput = ref<HTMLTextAreaElement>()
const messageList = ref<HTMLElement>()
const operationStatus = ref('')
const copiedMessageId = ref('')
const isPristine = computed(
  () =>
    messages.value.length === 1 &&
    !messages.value[0].question &&
    messages.value[0].role === 'assistant' &&
    !draft.value &&
    !isReplying.value
)
type PendingAction = { kind: 'conversation' | 'message' | 'clear'; id: string }
const pendingAction = ref<PendingAction | null>(null)
const confirmationText = computed(() =>
  pendingAction.value?.kind === 'conversation'
    ? '删除此会话及其所有消息？此操作不可恢复，角色档案不受影响。'
    : pendingAction.value?.kind === 'clear'
    ? '清空当前会话的所有消息和草稿？其他会话及角色档案不受影响。'
    : '仅删除这条消息？已有回答会保留；正在生成的回答将被取消。'
)
let disposed = false
let copyTimer: number | undefined
const downloadTimers = new Map<number, string>()

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}
function goBack() {
  void router.push('/')
}
function startConversation() {
  newConversation()
  sidebarOpen.value = false
}
function selectConversation(id: string) {
  switchConversation(id)
  sidebarOpen.value = false
}
function beginRename(id: string, title: string) {
  renamingId.value = id
  renameDraft.value = title
}
function saveName() {
  renameConversation(renamingId.value, renameDraft.value)
  renamingId.value = ''
}
function requestDelete(kind: PendingAction['kind'], id: string) {
  pendingAction.value = { kind, id }
  sidebarOpen.value = false
}
function confirmAction() {
  const action = pendingAction.value
  if (!action) return
  if (action.kind === 'conversation') deleteConversation(action.id)
  else if (action.kind === 'message') deleteMessage(action.id)
  else if (activeConversationId.value === action.id) clearConversation()
  pendingAction.value = null
  feedbackId.value = ''
  operationStatus.value = action.kind === 'clear' ? '当前会话已清空' : '已删除'
}
function useQuickPrompt(prompt: string) {
  if (isReplying.value) return
  draft.value = prompt.slice(0, 500)
  void nextTick(() => questionInput.value?.focus())
}
function beginEdit(message: ChatMessage) {
  editMessage(message)
  void nextTick(() => questionInput.value?.focus())
}
function onQuestionKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
    event.preventDefault()
    sendMessage()
  }
}
function beginFeedback(message: ChatMessage) {
  feedbackId.value = message.id
  feedbackDraft.value = message.feedbackNote || ''
}
function saveFeedback(message: ChatMessage) {
  message.feedbackNote = feedbackDraft.value.trim().slice(0, 300)
  activeConversation.value.updatedAt = Date.now()
  feedbackId.value = ''
  operationStatus.value = '反馈已记录在当前会话；若本地保存失败，上方会显示提示。'
}
async function copyText(content: string, messageId = '') {
  const conversationId = activeConversationId.value
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
    await navigator.clipboard.writeText(content)
    if (disposed || conversationId !== activeConversationId.value) return
    copiedMessageId.value = messageId
    operationStatus.value = messageId ? '回答已复制到剪贴板' : '完整会话已复制到剪贴板'
  } catch {
    if (!disposed && conversationId === activeConversationId.value)
      operationStatus.value = '复制失败，请手动选择内容或导出 Markdown。'
  }
  if (disposed) return
  if (copyTimer !== undefined) window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copiedMessageId.value = ''
  }, 1800)
}
function copyReply(message: ChatMessage) {
  void copyText(message.content, message.id)
}
function copyConversation() {
  void copyText(conversationMarkdown(activeConversation.value))
}
function exportConversation() {
  let url = ''
  const anchor = document.createElement('a')
  try {
    url = URL.createObjectURL(
      new Blob([conversationMarkdown(activeConversation.value)], {
        type: 'text/markdown;charset=utf-8',
      })
    )
    anchor.href = url
    anchor.download = markdownFilename(activeConversation.value.title)
    document.body.appendChild(anchor)
    anchor.click()
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url)
      downloadTimers.delete(timer)
    }, 1000)
    downloadTimers.set(timer, url)
    operationStatus.value = '已发起 Markdown 下载；请查看浏览器下载记录。'
  } catch {
    if (url) URL.revokeObjectURL(url)
    operationStatus.value = '导出失败，可尝试复制完整会话。'
  } finally {
    anchor.remove()
  }
}
watch(activeConversationId, () => {
  pendingAction.value = null
  renamingId.value = ''
  feedbackId.value = ''
  operationStatus.value = ''
  copiedMessageId.value = ''
})
watch(
  () => [activeConversationId.value, messages.value.length, isReplying.value],
  async () => {
    await nextTick()
    if (messageList.value) messageList.value.scrollTop = messageList.value.scrollHeight
  }
)
onBeforeUnmount(() => {
  disposed = true
  if (copyTimer !== undefined) window.clearTimeout(copyTimer)
  downloadTimers.forEach((url, timer) => {
    window.clearTimeout(timer)
    URL.revokeObjectURL(url)
  })
})
</script>

<style scoped lang="less">
.ai-workbench {
  display: flex;
  flex-direction: column;
  width: min(100%, 1180px);
  height: 100vh;
  height: 100dvh;
  margin: 0 auto;
  overflow: hidden;
  color: #263447;
  background: #f4f7fb;
  font-size: 14px;
  box-shadow: 0 0 40px #203c6512;
}
.ai-workbench * {
  box-sizing: border-box;
}
button,
input,
textarea,
select {
  font: inherit;
}
button {
  padding: 7px 10px;
  color: #4c6180;
  background: #fff;
  border: 1px solid #dce5f1;
  border-radius: 8px;
  cursor: pointer;
}
button:hover:not(:disabled) {
  background: #edf4ff;
}
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
button:focus-visible,
input:focus-visible,
textarea:focus-visible,
select:focus-visible,
summary:focus-visible,
a:focus-visible {
  outline: 2px solid #477af1;
  outline-offset: 2px;
}
.workbench-header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 0 0 auto;
  padding: 16px 20px;
  background: linear-gradient(120deg, #235acb, #6960d9);
  color: #fff;
}
.workbench-header button {
  color: #fff;
  background: #ffffff18;
  border-color: #ffffff40;
}
.workbench-header button:hover {
  color: #245db7;
}
.header-title {
  flex: 1;
  min-width: 0;
}
h1 {
  margin: 0;
  font-size: 21px;
}
.header-title p {
  margin: 5px 0 0;
  font-size: 11px;
  opacity: 0.85;
}
.demo-badge {
  display: inline-block;
  font-size: 10px;
  padding: 3px 7px;
  border: 1px solid #ffffff70;
  border-radius: 10px;
  vertical-align: middle;
}
.workbench-body {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
}
.conversation-sidebar {
  flex: 0 0 238px;
  display: flex;
  flex-direction: column;
  padding: 20px 12px;
  border-right: 1px solid #e1e7f0;
  background: #f8faff;
  min-height: 0;
}
.sidebar-heading {
  display: flex;
  justify-content: space-between;
  margin: 0 4px 16px;
}
.sidebar-heading span {
  color: #7f91ad;
}
input,
select {
  padding: 8px;
  border: 1px solid #dce5f1;
  border-radius: 8px;
  color: #263447;
  background: #fff;
  min-width: 0;
}
.conversation-list {
  list-style: none;
  padding: 0;
  margin: 14px 0;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.conversation-list li {
  border: 1px solid transparent;
  border-radius: 10px;
  margin-bottom: 10px;
  padding: 7px;
}
.conversation-list .selected {
  background: #eaf1ff;
  border-color: #cadaf8;
}
.conversation-select {
  display: grid;
  gap: 6px;
  text-align: left;
  width: 100%;
  background: transparent;
  border: 0;
  padding: 5px;
}
.conversation-select strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conversation-select small,
.privacy-note {
  color: #718096;
  font-size: 11px;
  line-height: 1.6;
}
.conversation-actions {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}
.conversation-actions button {
  font-size: 11px;
  padding: 4px 7px;
  background: transparent;
}
.rename-editor input {
  width: 100%;
  margin: 5px 0;
}
.rename-editor button {
  font-size: 11px;
  margin-right: 4px;
}
.privacy-note {
  margin: 0;
}
.chat-column {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.conversation-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  background: #fff;
  border-bottom: 1px solid #e3eaf5;
}
h2 {
  font-size: 14px;
  margin: 0;
  flex: 1;
  min-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.toolbar-actions {
  display: flex;
  gap: 6px;
  font-size: 11px;
}
.assistant-panel {
  padding: 13px 18px;
  background: #fff;
  border-bottom: 1px solid #e3eaf5;
  flex: 0 0 auto;
  max-height: 42%;
  overflow-y: auto;
}
.panel-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 10px;
}
.panel-heading p {
  margin: 5px 0 0;
  color: #718096;
  font-size: 12px;
}
.panel-heading label {
  font-size: 11px;
  display: grid;
  gap: 5px;
  flex: 0 0 auto;
}
select {
  padding: 5px 8px;
}
.scenario-list,
.quick-prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 10px;
}
.scenario-list button {
  padding: 6px 13px;
  font-size: 12px;
}
.scenario-list .active {
  background: #eaf1ff;
  color: #275cc7;
  border-color: #b9ccf3;
}
.quick-prompts button {
  font-size: 11px;
  color: #6b7f9d;
  border: 0;
  background: #f4f7fc;
}
.knowledge-panel {
  margin-top: 10px;
  font-size: 12px;
}
summary {
  cursor: pointer;
}
.knowledge-panel p {
  color: #718096;
  line-height: 1.6;
}
.knowledge-panel ul {
  padding-left: 18px;
}
.knowledge-panel a,
.references a {
  color: #386bbd;
  text-decoration: underline;
}
.message-list {
  flex: 1;
  min-height: 80px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 20px 18px;
}
.message-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 22px;
}
.avatar {
  display: grid;
  place-items: center;
  flex: 0 0 30px;
  height: 30px;
  border-radius: 10px;
  background: #e0eaff;
  color: #3963b0;
  font-weight: 600;
  font-size: 12px;
}
.message-body {
  flex: 1;
  min-width: 0;
}
.message-heading {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 8px;
  font-size: 12px;
}
time {
  color: #8798b2;
  font-size: 10px;
}
.user-message {
  background: #e6efff;
  color: #2b507d;
  border-radius: 0 12px 12px;
  padding: 12px;
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.message-body :deep(.markdown-viewer) {
  font-size: 13px;
  padding: 14px;
  color: #34445c;
  background: #fff;
  border: 1px solid #e6ebf5;
  border-radius: 0 12px 12px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}
.message-body :deep(.markdown-viewer h2) {
  display: block;
  white-space: normal;
  font-size: 16px;
  margin: 4px 0 10px;
}
.message-body :deep(.markdown-viewer h3) {
  font-size: 14px;
  margin: 14px 0 5px;
}
.message-body :deep(.markdown-viewer p) {
  margin: 6px 0;
}
.message-body :deep(.markdown-viewer ul),
.message-body :deep(.markdown-viewer ol) {
  padding-left: 22px;
}
.message-body :deep(.markdown-viewer pre) {
  overflow-x: auto;
  max-width: 100%;
}
.message-body :deep(.markdown-viewer blockquote) {
  color: #8792a6;
  border-left: 3px solid #dbe5f7;
  margin: 12px 0 0;
  padding-left: 10px;
  font-size: 11px;
}
.message-body :deep(.markdown-viewer img) {
  max-width: 100%;
}
.message-actions,
.references,
.follow-up {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
  font-size: 11px;
}
.message-actions button {
  font-size: 11px;
  padding: 4px 7px;
  color: #6b7e9b;
  background: transparent;
}
.message-actions button[aria-pressed='true'] {
  color: #215bbe;
  border-color: #88adeb;
  background: #e8f0ff;
}
.references span,
.follow-up span {
  color: #7888a0;
}
.follow-up button {
  font-size: 11px;
  text-align: left;
}
.muted,
.feedback-note {
  color: #7b8ba2;
  font-size: 11px;
  overflow-wrap: anywhere;
}
.feedback-editor {
  margin-top: 12px;
  font-size: 12px;
}
.feedback-editor textarea {
  display: block;
  width: 100%;
  margin: 8px 0;
  padding: 8px;
  border: 1px solid #dce5f1;
  border-radius: 8px;
  resize: vertical;
}
.composer {
  padding: 12px 18px max(10px, env(safe-area-inset-bottom));
  background: #fff;
  border-top: 1px solid #dfe7f3;
}
.composer > textarea {
  width: 100%;
  min-height: 54px;
  max-height: 160px;
  padding: 9px;
  border: 1px solid #dce5f1;
  border-radius: 10px;
  resize: vertical;
  line-height: 1.5;
  color: #263447;
  background: #fbfcff;
}
.composer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 7px;
}
.composer-footer span {
  font-size: 10px;
  color: #8794a8;
}
.composer-footer > div {
  display: flex;
  gap: 6px;
}
.composer-footer button {
  font-size: 12px;
  white-space: nowrap;
}
.composer-footer .send-button {
  background: #326ee2;
  border-color: #326ee2;
  color: #fff;
  min-width: 64px;
}
.composer-footer .stop-button,
.danger {
  color: #c04045;
  background: #fff0f0;
  border-color: #efc1c3;
}
.operation-status {
  min-height: 16px;
  margin: 6px 0 0;
  font-size: 10px;
  color: #7d8fa9;
}
.edit-notice {
  color: #946329;
  padding: 0 0 10px;
  font-size: 12px;
}
.edit-notice button {
  margin-left: 8px;
  font-size: 11px;
}
.confirmation-panel,
.warning-banner {
  padding: 10px 18px;
  background: #fff6e7;
  color: #805923;
  font-size: 12px;
}
.confirmation-panel p {
  margin: 0 0 8px;
}
.confirmation-panel button {
  margin-right: 8px;
}
.empty-state,
.replying-indicator {
  font-size: 12px;
  color: #7890b0;
  padding: 12px;
  line-height: 1.7;
}
.sidebar-toggle,
.sidebar-shade {
  display: none;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 760px) {
  .workbench-header {
    flex-wrap: wrap;
    padding: 12px;
    gap: 8px;
  }
  h1 {
    font-size: 18px;
  }
  .workbench-header button {
    padding: 6px 8px;
    font-size: 11px;
  }
  .header-title p {
    font-size: 10px;
  }
  .sidebar-toggle {
    display: block;
  }
  .sidebar-shade {
    display: block;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 0;
    background: #182b4b66;
    z-index: 3;
  }
  .conversation-sidebar {
    display: none;
    position: absolute;
    inset: 0 auto 0 0;
    width: min(86%, 280px);
    z-index: 4;
    box-shadow: 6px 0 20px #20385b1c;
  }
  .conversation-sidebar.is-open {
    display: flex;
  }
  .conversation-toolbar {
    padding: 10px 12px;
  }
  .assistant-panel {
    padding: 12px;
    max-height: 40%;
  }
  .message-list {
    padding: 16px 12px;
  }
  .message-row {
    gap: 7px;
  }
  .avatar {
    flex-basis: 25px;
    height: 25px;
    font-size: 10px;
  }
  .composer {
    padding: 10px 12px max(10px, env(safe-area-inset-bottom));
  }
}
</style>
