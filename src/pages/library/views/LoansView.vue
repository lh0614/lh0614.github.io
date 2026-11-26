<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLibrary } from '../useLibrary'
import { addDays, dueSoonLoans, loanStatus, overdue, validDay } from '../model'
import type { Loan, LoanInput } from '../types'
import ModalDialog from '../components/ModalDialog.vue'
import LibraryIcon from '../components/LibraryIcon.vue'
const library = useLibrary()
const { state, stats, today } = library
const route = useRoute()
const router = useRouter()
const filter = ref('all')
const query = ref('')
const page = ref(1)
const formOpen = ref(false)
const error = ref('')
const dueDateManuallySet = ref(false)
const pending = ref<{ loan: Loan; action: 'return' | 'renew' }>()
const draft = reactive<LoanInput>({
  bookId: '',
  readerId: '',
  borrowedOn: today.value,
  dueOn: addDays(today.value, 14),
})
const bookName = (id: string) => state.value.books.find(book => book.id === id)?.title || '未知图书'
const readerName = (id: string) =>
  state.value.readers.find(reader => reader.id === id)?.name || '未知读者'
const dueSoonIds = computed(
  () => new Set(dueSoonLoans(state.value.loans, today.value).map(loan => loan.id))
)
const filtered = computed(() =>
  state.value.loans
    .filter(loan => {
      const search = `${bookName(loan.bookId)} ${readerName(loan.readerId)} ${
        state.value.readers.find(reader => reader.id === loan.readerId)?.code
      }`.toLowerCase()
      return (
        search.includes(query.value.trim().toLowerCase()) &&
        (filter.value === 'all' ||
          (filter.value === 'active' && !loan.returnedOn) ||
          (filter.value === 'overdue' && overdue(loan, today.value)) ||
          (filter.value === 'due-soon' && dueSoonIds.value.has(loan.id)) ||
          (filter.value === 'returned' && !!loan.returnedOn))
      )
    })
    .sort((a, b) => b.borrowedOn.localeCompare(a.borrowedOn))
)
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 10)))
const visible = computed(() => filtered.value.slice((page.value - 1) * 10, page.value * 10))
watch([filter, query], () => {
  page.value = 1
})
watch(pages, count => {
  page.value = Math.min(page.value, count)
})
watch(
  () => draft.borrowedOn,
  day => {
    if (validDay(day) && !dueDateManuallySet.value) draft.dueOn = addDays(day, 14)
  }
)
watch(
  () => route.query,
  value => {
    const status = typeof value.status === 'string' ? value.status : 'all'
    filter.value = ['all', 'active', 'overdue', 'due-soon', 'returned'].includes(status)
      ? status
      : 'all'
    if (value.new === '1' || typeof value.book === 'string')
      openForm(typeof value.book === 'string' ? value.book : '')
  },
  { immediate: true }
)
function setFilter(value: string) {
  filter.value = value
  router.replace({ path: '/loans', query: value === 'all' ? {} : { status: value } })
}
function openForm(bookId = '') {
  library.refreshDay()
  dueDateManuallySet.value = false
  Object.assign(draft, {
    bookId,
    readerId: '',
    borrowedOn: today.value,
    dueOn: addDays(today.value, 14),
  })
  error.value = ''
  formOpen.value = true
}
function closeForm() {
  formOpen.value = false
  if (route.query.new || route.query.book) router.replace('/loans')
}
function submit() {
  if (library.borrow({ ...draft })) closeForm()
  else error.value = library.notice.value
}
function requestAction(loan: Loan, action: 'return' | 'renew') {
  pending.value = { loan, action }
  error.value = ''
}
function confirm() {
  if (!pending.value) return
  const success =
    pending.value.action === 'return'
      ? library.returnBook(pending.value.loan.id)
      : library.renew(pending.value.loan.id)
  if (success) pending.value = undefined
  else error.value = library.notice.value
}
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <p class="eyebrow">BOOKS ON THEIR JOURNEY</p>
        <h1>借阅管理</h1>
        <p>从借出到归还，每一次流转都有迹可循。</p>
      </div>
      <button class="button primary" @click="openForm()">
        <LibraryIcon name="plus" />
        办理借阅
      </button>
    </div>
    <div class="mini-stats">
      <div class="panel">
        <LibraryIcon name="exchange" />
        <span>
          当前未归还
          <strong>
            {{ stats.active }}
            <small>笔</small>
          </strong>
        </span>
      </div>
      <div class="panel">
        <LibraryIcon name="alert" />
        <span>
          逾期待归还
          <strong class="danger-text">
            {{ stats.overdue }}
            <small>笔</small>
          </strong>
        </span>
      </div>
      <div class="panel">
        <LibraryIcon name="check" />
        <span>
          累计已归还
          <strong>
            {{ state.loans.filter(loan => loan.returnedOn).length }}
            <small>笔</small>
          </strong>
        </span>
      </div>
    </div>
    <div class="panel catalog-toolbar">
      <div class="filter-tabs" aria-label="借阅筛选">
        <button
          v-for="item in [
            { id: 'all', label: '全部记录' },
            { id: 'active', label: '借阅中' },
            { id: 'overdue', label: '已逾期' },
            { id: 'due-soon', label: '7 日内到期' },
            { id: 'returned', label: '已归还' },
          ]"
          :key="item.id"
          :class="{ selected: filter === item.id }"
          :aria-pressed="filter === item.id"
          @click="setFilter(item.id)"
        >
          {{ item.label }}
        </button>
      </div>
      <div class="search-input">
        <LibraryIcon name="search" />
        <input
          v-model="query"
          aria-label="搜索借阅记录"
          placeholder="搜索图书、读者或编号"
          maxlength="120"
        />
      </div>
    </div>
    <div v-if="!visible.length" class="panel empty-state">
      <LibraryIcon name="exchange" />
      <h2>暂无借阅记录</h2>
      <p>该筛选下还没有记录，试试其他条件。</p>
    </div>
    <div v-else class="panel table-scroll">
      <table>
        <thead>
          <tr>
            <th>图书</th>
            <th>读者</th>
            <th>借出日</th>
            <th>应还日</th>
            <th>状态</th>
            <th>操作 / 归还日</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="loan in visible" :key="loan.id">
            <td>
              <RouterLink
                class="title-button"
                :to="{ path: '/catalog', query: { book: loan.bookId } }"
              >
                {{ bookName(loan.bookId) }}
              </RouterLink>
              <small>{{ loan.renewals ? '已续借一次' : '标准借期' }}</small>
            </td>
            <td>{{ readerName(loan.readerId) }}</td>
            <td>{{ loan.borrowedOn }}</td>
            <td :class="{ 'danger-text': overdue(loan, today) }">{{ loan.dueOn }}</td>
            <td>
              <span
                class="badge"
                :class="loan.returnedOn ? 'neutral' : overdue(loan, today) ? 'red' : 'green'"
              >
                {{ loanStatus(loan, today) }}
              </span>
            </td>
            <td>
              <div v-if="!loan.returnedOn" class="row-actions">
                <button class="text-button" @click="requestAction(loan, 'return')">归还</button>
                <button
                  class="text-button"
                  :disabled="!!loan.renewals || overdue(loan, today)"
                  @click="requestAction(loan, 'renew')"
                >
                  续借
                </button>
              </div>
              <span v-else>{{ loan.returnedOn }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="pagination">
      <span>共 {{ filtered.length }} 笔记录</span>
      <div>
        <button class="button" :disabled="page === 1" @click="page--">上一页</button>
        <span>{{ page }} / {{ pages }}</span>
        <button class="button" :disabled="page >= pages" @click="page++">下一页</button>
      </div>
    </div>
    <p class="helper-text">
      默认借期 14 天。调整借出日会自动更新应还日；手动修改应还日后将保留该设置。
      未逾期、未归还的借阅可续借一次，延长 14 天；应还日当天不计逾期。
    </p>
    <ModalDialog v-if="formOpen" title="办理借阅" @close="closeForm">
      <form novalidate @submit.prevent="submit">
        <div class="form-grid">
          <label class="full-width">
            选择图书 *
            <select v-model="draft.bookId" name="bookId">
              <option value="">请选择可借图书</option>
              <option
                v-for="book in state.books.filter(book => library.available(book.id) > 0)"
                :key="book.id"
                :value="book.id"
              >
                {{ book.title }} · 可借 {{ library.available(book.id) }} 册
              </option>
            </select>
          </label>
          <label class="full-width">
            选择读者 *
            <select v-model="draft.readerId" name="readerId">
              <option value="">请选择启用读者</option>
              <option
                v-for="reader in state.readers.filter(reader => reader.active)"
                :key="reader.id"
                :value="reader.id"
              >
                {{ reader.name }} · {{ reader.code }}
              </option>
            </select>
          </label>
          <label>
            借出日 *
            <input v-model="draft.borrowedOn" name="borrowedOn" type="date" :max="today" />
          </label>
          <label>
            应还日 *
            <input
              v-model="draft.dueOn"
              name="dueOn"
              type="date"
              :min="draft.borrowedOn"
              @input="dueDateManuallySet = true"
            />
          </label>
        </div>
        <p class="helper-text">每位读者同一本书最多有一笔未归还借阅。不计算罚款。</p>
        <p v-if="error" role="alert" class="form-error">{{ error }}</p>
        <footer class="modal-actions">
          <button type="button" class="button" @click="closeForm">取消</button>
          <button type="submit" class="button primary">确认借出</button>
        </footer>
      </form>
    </ModalDialog>
    <ModalDialog
      v-else-if="pending"
      :title="pending.action === 'return' ? '确认归还' : '确认续借'"
      @close="pending = undefined"
    >
      <p>{{ readerName(pending.loan.readerId) }} · 《{{ bookName(pending.loan.bookId) }}》</p>
      <p v-if="pending.action === 'return'">确认图书已收到？归还后可借库存将增加 1 册。</p>
      <p v-else>
        应还日将从 {{ pending.loan.dueOn }} 延长至
        {{ addDays(pending.loan.dueOn, 14) }}。每笔借阅只能续借一次。
      </p>
      <p v-if="error" role="alert" class="form-error">{{ error }}</p>
      <footer class="modal-actions">
        <button class="button" @click="pending = undefined">取消</button>
        <button class="button primary" @click="confirm">
          {{ pending.action === 'return' ? '确认归还' : '确认续借' }}
        </button>
      </footer>
    </ModalDialog>
  </section>
</template>
