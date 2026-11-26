<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { categories, type Book, type BookInput } from '../types'
import { suggestCategory } from '../ai'
import { useLibrary } from '../useLibrary'
import LibraryIcon from './LibraryIcon.vue'
const props = defineProps<{ book?: Book }>()
const emit = defineEmits<{ saved: []; cancel: [] }>()
const library = useLibrary()
const draft = reactive<BookInput>(
  props.book
    ? { ...props.book, tags: [...props.book.tags] }
    : {
        title: '',
        author: '',
        category: '文学小说',
        isbn: '',
        publisher: '',
        year: null,
        tags: [],
        summary: '',
        location: '',
        copies: 1,
      }
)
const tags = ref(draft.tags.join('，'))
const error = ref('')
const suggestion = ref<ReturnType<typeof suggestCategory>>()
watch([() => draft.title, tags, () => draft.summary], () => {
  suggestion.value = undefined
})
function suggest() {
  suggestion.value = suggestCategory(`${draft.title} ${tags.value} ${draft.summary}`)
}
function adoptCategory() {
  if (!suggestion.value) return
  draft.category = suggestion.value.category
  suggestion.value = undefined
}
function save() {
  const input = {
    ...draft,
    copies: Number(draft.copies),
    year: draft.year === null || String(draft.year) === '' ? null : Number(draft.year),
    tags: tags.value
      .split(/[,，;；]/)
      .map(tag => tag.trim())
      .filter(Boolean),
  }
  if (library.saveBook(input, props.book?.id)) emit('saved')
  else error.value = library.notice.value
}
</script>

<template>
  <form class="book-form" novalidate @submit.prevent="save">
    <p class="muted">完善书目信息，让好书更容易被发现。标有 * 的字段必填。</p>
    <div class="form-grid">
      <label>
        书名 *
        <input
          v-model="draft.title"
          name="title"
          maxlength="120"
          required
          placeholder="请输入图书名称"
        />
      </label>
      <label>
        作者 *
        <input
          v-model="draft.author"
          name="author"
          maxlength="100"
          required
          placeholder="请输入作者"
        />
      </label>
      <label>
        分类 *
        <select v-model="draft.category" name="category">
          <option v-for="category in categories" :key="category">{{ category }}</option>
        </select>
      </label>
      <label>
        ISBN
        <input
          v-model="draft.isbn"
          name="isbn"
          maxlength="30"
          placeholder="可留空，支持 ISBN-10 / 13"
        />
      </label>
      <label>
        出版社
        <input
          v-model="draft.publisher"
          name="publisher"
          maxlength="100"
          placeholder="未知可留空"
        />
      </label>
      <label>
        出版年份
        <input
          v-model="draft.year"
          name="year"
          type="number"
          min="1000"
          max="9998"
          placeholder="未知可留空"
        />
      </label>
      <label>
        总册数 *
        <input v-model="draft.copies" name="copies" type="number" min="1" max="9999" required />
      </label>
      <label>
        馆藏位置
        <input
          v-model="draft.location"
          name="location"
          maxlength="80"
          placeholder="例如 A 区 · 2 层"
        />
      </label>
      <label class="full-width">
        主题标签
        <input
          v-model="tags"
          name="tags"
          maxlength="310"
          placeholder="以逗号分隔，例如：科幻，宇宙，文明"
        />
      </label>
      <label class="full-width">
        简介
        <textarea
          v-model="draft.summary"
          name="summary"
          rows="3"
          maxlength="2000"
          placeholder="用几句话介绍这本书…"
        ></textarea>
      </label>
    </div>
    <div class="suggestion-box">
      <div class="suggestion-header">
        <button type="button" class="text-button" @click="suggest">
          <LibraryIcon name="spark" />
          智能分类建议
        </button>
        <span class="muted">本地关键词匹配，不补写书目事实</span>
      </div>
      <p v-if="suggestion">
        建议：
        <strong>{{ suggestion.category }}</strong>
        · {{ suggestion.reason }}
        <button type="button" class="text-button" @click="adoptCategory">采纳分类</button>
      </p>
      <p v-else-if="suggestion === null">暂未匹配到明确分类，请补充书名、标签或简介后重试。</p>
    </div>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <footer class="modal-actions">
      <button type="button" class="button" @click="emit('cancel')">取消</button>
      <button class="button primary" type="submit">保存图书</button>
    </footer>
  </form>
</template>
