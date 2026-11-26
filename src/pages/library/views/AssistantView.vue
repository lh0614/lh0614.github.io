<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useLibrary } from '../useLibrary'
import LibraryIcon from '../components/LibraryIcon.vue'
import BookCover from '../components/BookCover.vue'
import ModalDialog from '../components/ModalDialog.vue'
const library = useLibrary()
const { state } = library
const input = ref('')
const messageList = ref<HTMLElement>()
const clearing = ref(false)
const prompts = [
  '推荐可借的科幻书',
  '想学写代码，有什么书？',
  '推荐心理成长类图书',
  '当前馆藏和借阅概况',
]
function bookFor(id: string) {
  return state.value.books.find(book => book.id === id && !book.archived)
}
function clearConversation() {
  library.clearMessages()
  clearing.value = false
}
async function send(question = input.value) {
  if (library.ask(question)) {
    input.value = ''
    await nextTick()
    messageList.value?.lastElementChild?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }
}
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <p class="eyebrow">A COMPANION FOR YOUR CURIOSITY</p>
        <h1>
          AI 智能助手
          <span class="count-label">本地规则版</span>
        </h1>
        <p>说说你的兴趣，一起找到值得翻开的下一本。</p>
      </div>
      <button class="button" :disabled="!state.messages.length" @click="clearing = true">
        清空会话
      </button>
    </div>
    <div class="assistant-layout">
      <div class="panel assistant-main">
        <div class="assistant-header">
          <span class="assistant-symbol"><LibraryIcon name="spark" /></span>
          <div>
            <strong>知阅 · 阅读伙伴</strong>
            <small>
              <span class="status-dot"></span>
              本地智能演示，未连接大模型
            </small>
          </div>
          <span class="subtle-chip">不发送外部请求</span>
        </div>
        <div ref="messageList" class="message-list" aria-live="polite" aria-relevant="additions">
          <div v-if="!state.messages.length" class="assistant-welcome">
            <span class="assistant-symbol large"><LibraryIcon name="spark" /></span>
            <h2>好书，从一个问题开始。</h2>
            <p>
              我可以检索当前馆藏，按主题推荐，
              <br />
              也可以帮你查看库存和借阅概况。
            </p>
            <div class="quick-prompts">
              <button v-for="prompt in prompts" :key="prompt" @click="send(prompt)">
                {{ prompt }}
                <span>↗</span>
              </button>
            </div>
          </div>
          <article
            v-for="message in state.messages"
            :key="message.id"
            class="message"
            :class="message.role"
          >
            <span class="message-avatar">
              <LibraryIcon v-if="message.role === 'assistant'" name="spark" />
              <span v-else>我</span>
            </span>
            <div class="message-body">
              <strong>
                {{ message.role === 'assistant' ? '知阅助手' : '你' }}
                <small>{{ message.createdOn }}</small>
              </strong>
              <p class="message-content">{{ message.content }}</p>
              <div v-if="message.sources.length" class="source-grid">
                <template v-for="source in message.sources" :key="source.bookId">
                  <RouterLink
                    v-if="bookFor(source.bookId)"
                    :to="{ path: '/catalog', query: { book: source.bookId } }"
                    class="source-book"
                  >
                    <BookCover :book="bookFor(source.bookId)!" small />
                    <div>
                      <h3>{{ bookFor(source.bookId)?.title }}</h3>
                      <p>{{ source.reason }}</p>
                      <span class="available-text">
                        当前可借 {{ library.available(source.bookId) }} 册 · 查看详情 →
                      </span>
                    </div>
                  </RouterLink>
                </template>
              </div>
              <small v-if="message.role === 'assistant'" class="muted">
                回答基于当时的本地馆藏；库存数为当前值。历史回答不自动重算。
              </small>
            </div>
          </article>
        </div>
        <form class="composer" @submit.prevent="send()">
          <label class="sr-only" for="assistant-input">向助手提问</label>
          <textarea
            id="assistant-input"
            v-model="input"
            rows="2"
            maxlength="500"
            placeholder="例如：推荐几本现在可借的科幻书…"
            @keydown.enter.exact="
              event => {
                if (!event.isComposing) {
                  event.preventDefault()
                  send()
                }
              }
            "
          ></textarea>
          <div>
            <span>{{ input.length }} / 500 · Enter 发送，Shift + Enter 换行</span>
            <button class="button primary" :disabled="!input.trim()" type="submit">
              发送
              <LibraryIcon name="arrow" />
            </button>
          </div>
        </form>
      </div>
      <aside class="assistant-aside">
        <div class="panel">
          <LibraryIcon name="book" />
          <h2>只推荐书架上的好书</h2>
          <p>
            检索范围限于当前未归档馆藏。推荐理由来自书名、作者、分类、标签和简介，不编造书单或评分。
          </p>
          <RouterLink to="/catalog" class="text-button">看看我的馆藏 →</RouterLink>
        </div>
        <div class="panel">
          <h3>可以这样问</h3>
          <button v-for="prompt in prompts" :key="prompt" class="prompt-link" @click="send(prompt)">
            {{ prompt }}
            <span>↗</span>
          </button>
        </div>
        <p class="helper-text">
          支持主题、分类与可借筛选；不支持价格、评分、年龄、出版时间或复杂排除条件。不会代你修改借阅或图书数据。仅保留最近
          80 条消息。
        </p>
      </aside>
    </div>
    <ModalDialog v-if="clearing" title="清空助手会话" @close="clearing = false">
      <p>将清除本地全部助手消息，不影响馆藏、读者或借阅记录。</p>
      <footer class="modal-actions">
        <button class="button" @click="clearing = false">取消</button>
        <button class="button danger" @click="clearConversation">确认清空</button>
      </footer>
    </ModalDialog>
  </section>
</template>
