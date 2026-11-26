<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLibrary } from '../useLibrary'
import { categories, type Book } from '../types'
import { activeCount, normalizeISBN } from '../model'
import BookCover from '../components/BookCover.vue'
import BookForm from '../components/BookForm.vue'
import ModalDialog from '../components/ModalDialog.vue'
import LibraryIcon from '../components/LibraryIcon.vue'
const library = useLibrary()
const { state } = library
const route = useRoute()
const router = useRouter()
const query = ref('')
const category = ref('')
const status = ref('active')
const sort = ref('newest')
const page = ref(1)
const editing = ref<Book>()
const formOpen = ref(false)
const detailId = ref('')
const removing = ref<Book>()
const removeError = ref('')
const detail = computed(() => state.value.books.find(book => book.id === detailId.value))
const filtered = computed(() => {
  const search = query.value.trim().toLowerCase()
  return state.value.books
    .filter(book => {
      const matches =
        `${book.title} ${book.author}`.toLowerCase().includes(search) ||
        (book.isbn && normalizeISBN(book.isbn).includes(normalizeISBN(search)))
      return (
        matches &&
        (!category.value || book.category === category.value) &&
        (status.value === 'archived' ? book.archived : !book.archived) &&
        (status.value !== 'available' || library.available(book.id) > 0) &&
        (status.value !== 'unavailable' || library.available(book.id) === 0)
      )
    })
    .sort((a, b) =>
      sort.value === 'title'
        ? a.title.localeCompare(b.title, 'zh-CN')
        : sort.value === 'stock'
        ? library.available(b.id) - library.available(a.id)
        : b.createdOn.localeCompare(a.createdOn)
    )
})
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 8)))
const visible = computed(() => filtered.value.slice((page.value - 1) * 8, page.value * 8))
watch([query, category, status, sort], () => {
  page.value = 1
})
watch(pages, count => {
  page.value = Math.min(page.value, count)
})
watch(
  () => route.query,
  value => {
    query.value = typeof value.q === 'string' ? value.q : ''
    detailId.value = typeof value.book === 'string' ? value.book : ''
    if (value.new === '1') openForm()
  },
  { immediate: true }
)
function openForm(book?: Book) {
  editing.value = book
  detailId.value = ''
  formOpen.value = true
}
function closeForm() {
  formOpen.value = false
  if (route.query.new) router.replace('/catalog')
}
function closeDetail() {
  detailId.value = ''
  if (route.query.book)
    router.replace({ path: '/catalog', query: query.value ? { q: query.value } : {} })
}
function clearFilters() {
  query.value = ''
  category.value = ''
  status.value = 'active'
}
function requestRemove(book: Book) {
  removing.value = book
  removeError.value = ''
}
function remove() {
  if (removing.value && library.removeBook(removing.value.id)) removing.value = undefined
  else removeError.value = library.notice.value
}
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <p class="eyebrow">YOUR READING COLLECTION</p>
        <h1>
          图书管理
          <span class="count-label">
            {{ state.books.filter(book => !book.archived).length }} 种馆藏
          </span>
        </h1>
        <p>整理每一本好书，留住每一次发现。</p>
      </div>
      <button class="button primary" @click="openForm()">
        <LibraryIcon name="plus" />
        录入图书
      </button>
    </div>
    <div class="panel catalog-toolbar">
      <div class="search-input">
        <LibraryIcon name="search" />
        <input
          v-model="query"
          aria-label="搜索馆藏"
          placeholder="搜索书名、作者、ISBN"
          maxlength="120"
        />
      </div>
      <select v-model="category" aria-label="筛选分类">
        <option value="">全部分类</option>
        <option v-for="item in categories" :key="item">{{ item }}</option>
      </select>
      <select v-model="status" aria-label="筛选可借状态">
        <option value="active">全部在馆</option>
        <option value="available">当前可借</option>
        <option value="unavailable">已全部借出</option>
        <option value="archived">已归档</option>
      </select>
      <select v-model="sort" aria-label="排序方式">
        <option value="newest">最近录入</option>
        <option value="title">书名排序</option>
        <option value="stock">可借数量</option>
      </select>
      <div class="view-switch">
        <button
          class="icon-button"
          :class="{ selected: state.preferences.catalogView === 'grid' }"
          aria-label="卡片视图"
          :aria-pressed="state.preferences.catalogView === 'grid'"
          @click="library.setView('grid')"
        >
          <LibraryIcon name="grid" />
        </button>
        <button
          class="icon-button"
          :class="{ selected: state.preferences.catalogView === 'table' }"
          aria-label="表格视图"
          :aria-pressed="state.preferences.catalogView === 'table'"
          @click="library.setView('table')"
        >
          <LibraryIcon name="list" />
        </button>
      </div>
    </div>
    <div v-if="!filtered.length" class="empty-state panel">
      <LibraryIcon name="book" />
      <h2>还没有找到这本书</h2>
      <p>尝试其他关键词或筛选条件，也可以录入一本新书。</p>
      <button class="button" @click="clearFilters">清除筛选</button>
    </div>
    <div v-else-if="state.preferences.catalogView === 'grid'" class="catalog-grid">
      <article v-for="book in visible" :key="book.id" class="book-card">
        <button
          class="cover-button"
          :aria-label="`查看《${book.title}》详情`"
          @click="detailId = book.id"
        >
          <BookCover :book="book" />
        </button>
        <div class="book-card-body">
          <span class="category-label">{{ book.category }}</span>
          <h2>
            <button class="title-button" @click="detailId = book.id">{{ book.title }}</button>
          </h2>
          <p class="book-author">{{ book.author }}</p>
          <p class="book-summary">{{ book.summary || '暂无简介' }}</p>
          <div class="book-stock">
            <span class="badge" :class="library.available(book.id) > 0 ? 'green' : 'neutral'">
              {{ book.archived ? '已归档' : `可借 ${library.available(book.id)} / ${book.copies}` }}
            </span>
            <span>{{ book.location || '位置未录入' }}</span>
          </div>
          <div class="card-actions">
            <button class="text-button" @click="openForm(book)">编辑</button>
            <button
              class="text-button danger-text"
              :disabled="activeCount(state, book.id) > 0 || book.archived"
              :title="activeCount(state, book.id) ? '仍有未归还记录' : ''"
              @click="requestRemove(book)"
            >
              {{ state.loans.some(loan => loan.bookId === book.id) ? '归档' : '删除' }}
            </button>
            <RouterLink
              v-if="library.available(book.id) > 0"
              :to="{ path: '/loans', query: { book: book.id } }"
              class="text-button borrow-link"
            >
              办理借阅 →
            </RouterLink>
          </div>
        </div>
      </article>
    </div>
    <div v-else class="panel table-scroll">
      <table>
        <thead>
          <tr>
            <th>图书 / 作者 / 简介</th>
            <th>分类</th>
            <th>ISBN</th>
            <th>可借 / 总量</th>
            <th>位置</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="book in visible" :key="book.id">
            <td>
              <button class="title-button" @click="detailId = book.id">{{ book.title }}</button>
              <small>{{ book.author }}</small>
              <small class="book-list-summary">{{ book.summary || '暂无简介' }}</small>
            </td>
            <td>{{ book.category }}</td>
            <td>{{ book.isbn || '未录入' }}</td>
            <td>{{ library.available(book.id) }} / {{ book.copies }}</td>
            <td>{{ book.location || '未录入' }}</td>
            <td class="row-actions">
              <button class="text-button" @click="openForm(book)">编辑</button>
              <button
                class="text-button danger-text"
                :disabled="activeCount(state, book.id) > 0 || book.archived"
                @click="requestRemove(book)"
              >
                {{ state.loans.some(loan => loan.bookId === book.id) ? '归档' : '删除' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="pagination">
      <span>共 {{ filtered.length }} 种图书 · 每页 8 种</span>
      <div>
        <button class="button" :disabled="page === 1" @click="page--">上一页</button>
        <span aria-live="polite">{{ page }} / {{ pages }}</span>
        <button class="button" :disabled="page >= pages" @click="page++">下一页</button>
      </div>
    </div>
    <ModalDialog v-if="formOpen" :title="editing ? '编辑图书' : '录入新书'" wide @close="closeForm">
      <BookForm :book="editing" @saved="closeForm" @cancel="closeForm" />
    </ModalDialog>
    <ModalDialog v-else-if="detail" title="图书详情" wide @close="closeDetail">
      <div class="book-detail">
        <BookCover :book="detail" />
        <div>
          <span class="eyebrow">{{ detail.category }}</span>
          <h2>{{ detail.title }}</h2>
          <p>{{ detail.author }}</p>
          <span class="badge green">
            {{
              detail.archived
                ? '已归档'
                : `当前可借 ${library.available(detail.id)} / ${detail.copies} 册`
            }}
          </span>
          <p class="description">{{ detail.summary || '暂无简介' }}</p>
          <div class="tags">
            <span v-for="tag in detail.tags" :key="tag">{{ tag }}</span>
          </div>
          <dl>
            <dt>ISBN</dt>
            <dd>{{ detail.isbn || '未录入' }}</dd>
            <dt>出版社 / 年份</dt>
            <dd>{{ detail.publisher || '未录入' }} / {{ detail.year || '未录入' }}</dd>
            <dt>馆藏位置</dt>
            <dd>{{ detail.location || '未录入' }}</dd>
          </dl>
        </div>
      </div>
      <footer class="modal-actions">
        <button class="button" @click="openForm(detail)">编辑信息</button>
        <RouterLink
          v-if="library.available(detail.id) > 0"
          class="button primary"
          :to="{ path: '/loans', query: { book: detail.id } }"
        >
          办理借阅
        </RouterLink>
      </footer>
    </ModalDialog>
    <ModalDialog v-else-if="removing" title="确认删除 / 归档" @close="removing = undefined">
      <p>确定处理《{{ removing.title }}》吗？有借阅历史时仅归档；没有历史的图书会被永久删除。</p>
      <p class="muted">不会删除任何借阅历史。此操作不可撤销。</p>
      <p v-if="removeError" class="form-error" role="alert">{{ removeError }}</p>
      <footer class="modal-actions">
        <button class="button" @click="removing = undefined">取消</button>
        <button class="button danger" @click="remove">确认处理</button>
      </footer>
    </ModalDialog>
  </section>
</template>
