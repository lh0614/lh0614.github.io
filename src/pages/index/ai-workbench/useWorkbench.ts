import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { analyzeLocally } from './engine'
import { createConversation, createMessage, createWelcomeMessage, scenarios } from './model'
import { loadWorkbenchState, saveWorkbenchState } from './storage'
import { ChatMessage, MessageFeedback, ScenarioId, emptyProfile } from './types'

export function useWorkbench() {
  const storageWarning = ref('')
  const restored = loadWorkbenchState(message => {
    storageWarning.value = message
  })
  const conversations = ref(
    restored?.conversations.length ? restored.conversations : [createConversation()]
  )
  const activeConversationId = ref(restored?.activeConversationId || conversations.value[0].id)
  const profile = ref(restored?.profile ?? emptyProfile())
  const activeConversation = computed(
    () =>
      conversations.value.find(item => item.id === activeConversationId.value) ??
      conversations.value[0]
  )
  const messages = computed(() => activeConversation.value.messages)
  const activeScenario = computed(
    () => scenarios.find(item => item.id === activeConversation.value.scenarioId) ?? scenarios[0]
  )
  const search = ref('')
  const filteredConversations = computed(() => {
    const query = search.value.trim().toLocaleLowerCase()
    return conversations.value
      .filter(
        item =>
          !query ||
          `${item.title} ${item.messages.map(message => message.content).join(' ')}`
            .toLocaleLowerCase()
            .includes(query)
      )
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
  })
  const editingMessageId = ref('')
  const editingDraft = ref('')
  const draft = computed({
    get: () => (editingMessageId.value ? editingDraft.value : activeConversation.value.draft ?? ''),
    set: value => {
      if (editingMessageId.value) editingDraft.value = value
      else activeConversation.value.draft = value
    },
  })
  const isReplying = ref(false)
  const replyError = ref('')
  const canSend = computed(
    () => Boolean(draft.value.trim()) && draft.value.length <= 500 && !isReplying.value
  )
  const lastUser = computed(() =>
    messages.value
      .slice()
      .reverse()
      .find(message => message.role === 'user')
  )
  const canRegenerate = computed(
    () => Boolean(lastUser.value) && !isReplying.value && !editingMessageId.value
  )
  let replyTimer: number | undefined
  let generation = 0

  function persist() {
    const saved = saveWorkbenchState({
      conversations: conversations.value,
      activeConversationId: activeConversationId.value,
      profile: profile.value,
    })
    if (!saved)
      storageWarning.value =
        '本地保存失败（空间不足或权限受限）。当前仍可使用，请及时导出会话；刷新可能丢失修改。'
    return saved
  }
  const stopWatching = watch([conversations, activeConversationId, profile], persist, {
    deep: true,
  })

  function touch() {
    activeConversation.value.updatedAt = Date.now()
  }

  function stopReply() {
    generation += 1
    if (replyTimer !== undefined) window.clearTimeout(replyTimer)
    replyTimer = undefined
    isReplying.value = false
  }

  function cancelEdit() {
    editingMessageId.value = ''
    editingDraft.value = ''
  }

  function switchConversation(id: string) {
    if (!conversations.value.some(item => item.id === id) || activeConversationId.value === id)
      return
    stopReply()
    cancelEdit()
    replyError.value = ''
    activeConversationId.value = id
  }

  function newConversation() {
    stopReply()
    cancelEdit()
    replyError.value = ''
    const conversation = createConversation()
    conversations.value.unshift(conversation)
    activeConversationId.value = conversation.id
    search.value = ''
  }

  function renameConversation(id: string, title: string) {
    const conversation = conversations.value.find(item => item.id === id)
    if (!conversation || !title.trim()) return
    conversation.title = title.trim().slice(0, 60)
    conversation.titleEdited = true
    conversation.updatedAt = Date.now()
  }

  function deleteConversation(id: string) {
    if (activeConversationId.value === id) {
      stopReply()
      cancelEdit()
      replyError.value = ''
    }
    conversations.value = conversations.value.filter(item => item.id !== id)
    if (!conversations.value.length) conversations.value = [createConversation()]
    if (!conversations.value.some(item => item.id === activeConversationId.value))
      activeConversationId.value = conversations.value[0].id
  }

  function scheduleReply(question: ChatMessage) {
    const conversation = activeConversation.value
    // 在发送时取快照，生成中修改档案或切换会话不会改变这次回答。
    const request = {
      question: question.content,
      scenarioId: conversation.scenarioId,
      answerLength: conversation.answerLength,
      profile: { ...profile.value },
    }
    const token = ++generation
    isReplying.value = true
    replyError.value = ''
    replyTimer = window.setTimeout(() => {
      if (token !== generation || activeConversationId.value !== conversation.id) return
      replyTimer = undefined
      try {
        const answer = analyzeLocally(request)
        conversation.messages.push({
          ...createMessage('assistant', answer.content),
          ...answer,
          question: question.content,
          replyToId: question.id,
        })
        conversation.updatedAt = Date.now()
      } catch {
        replyError.value = '本地分析失败，问题已保留。可重新回答或修改问题后重试。'
      } finally {
        isReplying.value = false
      }
    }, 350)
  }

  function sendMessage() {
    if (!canSend.value) return
    const content = draft.value.trim()
    const conversation = activeConversation.value
    if (editingMessageId.value) {
      const index = messages.value.findIndex(
        message => message.id === editingMessageId.value && message.role === 'user'
      )
      if (index < 0) {
        cancelEdit()
        return
      }
      conversation.messages = conversation.messages.slice(0, index)
      cancelEdit()
    }
    const firstQuestion = !conversation.messages.some(message => message.role === 'user')
    const message = createMessage('user', content)
    conversation.messages.push(message)
    if (firstQuestion && !conversation.titleEdited) conversation.title = content.slice(0, 28)
    conversation.draft = ''
    touch()
    scheduleReply(message)
  }

  function regenerateReply() {
    if (!canRegenerate.value || !lastUser.value) return
    const question = lastUser.value
    const index = messages.value.findIndex(message => message.id === question.id)
    activeConversation.value.messages = messages.value.slice(0, index + 1)
    touch()
    scheduleReply(question)
  }

  function editMessage(message: ChatMessage) {
    if (isReplying.value || message.role !== 'user') return
    editingMessageId.value = message.id
    editingDraft.value = message.content
  }

  function deleteMessage(id: string) {
    stopReply()
    cancelEdit()
    activeConversation.value.messages = messages.value.filter(message => message.id !== id)
    touch()
  }

  function clearConversation() {
    stopReply()
    cancelEdit()
    const conversation = activeConversation.value
    conversation.messages = [createWelcomeMessage()]
    conversation.draft = ''
    if (!conversation.titleEdited) conversation.title = '新会话'
    replyError.value = ''
    touch()
  }

  function selectScenario(id: ScenarioId) {
    if (isReplying.value) return
    activeConversation.value.scenarioId = id
    touch()
  }

  function setFeedback(message: ChatMessage, feedback: MessageFeedback) {
    message.feedback = message.feedback === feedback ? null : feedback
    touch()
  }

  onBeforeUnmount(() => {
    stopReply()
    stopWatching()
    persist()
  })

  return {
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
    persist,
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
  }
}
