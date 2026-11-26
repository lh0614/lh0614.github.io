<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useLibrary } from '../useLibrary'
import type { Reader, ReaderInput } from '../types'
import { loanStatus } from '../model'
import LibraryIcon from '../components/LibraryIcon.vue'
import ModalDialog from '../components/ModalDialog.vue'
const library = useLibrary()
const { state, today } = library
const query = ref('')
const filter = ref('all')
const formOpen = ref(false)
const editingId = ref<string>()
const historyId = ref('')
const removing = ref<Reader>()
const error = ref('')
const draft = reactive<ReaderInput>({ name: '', code: '', group: '', note: '', active: true })
const readers = computed(() =>
  state.value.readers.filter(
    reader =>
      `${reader.name} ${reader.code}`.toLowerCase().includes(query.value.trim().toLowerCase()) &&
      (filter.value === 'all' || reader.active === (filter.value === 'active'))
  )
)
const history = computed(() => state.value.loans.filter(loan => loan.readerId === historyId.value))
const historyReader = computed(() =>
  state.value.readers.find(reader => reader.id === historyId.value)
)
function openForm(reader?: Reader) {
  editingId.value = reader?.id
  Object.assign(draft, reader || { name: '', code: '', group: '', note: '', active: true })
  error.value = ''
  formOpen.value = true
}
function save() {
  if (library.saveReader({ ...draft }, editingId.value)) formOpen.value = false
  else error.value = library.notice.value
}
function requestRemove(reader: Reader) {
  removing.value = reader
  error.value = ''
}
function remove() {
  if (removing.value && library.removeReader(removing.value.id)) removing.value = undefined
  else error.value = library.notice.value
}
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <p class="eyebrow">CONNECT THROUGH READING</p>
        <h1>
          读者管理
          <span class="count-label">{{ state.readers.length }} 位读者</span>
        </h1>
        <p>每一个名字背后，都有一段与书相遇的故事。</p>
      </div>
      <button class="button primary" @click="openForm()">
        <LibraryIcon name="plus" />
        新增读者
      </button>
    </div>
    <div class="panel catalog-toolbar">
      <div class="search-input">
        <LibraryIcon name="search" />
        <input
          v-model="query"
          aria-label="搜索读者"
          placeholder="搜索姓名、读者编号"
          maxlength="80"
        />
      </div>
      <select v-model="filter" aria-label="读者状态">
        <option value="all">全部读者</option>
        <option value="active">已启用</option>
        <option value="inactive">已停用</option>
      </select>
      <span class="muted">仅记录姓名与编号，不采集电话或证件号。</span>
    </div>
    <div v-if="!readers.length" class="empty-state panel">
      <LibraryIcon name="users" />
      <h2>暂无匹配的读者</h2>
      <p>换个关键词，或添加第一位读者。</p>
    </div>
    <div v-else class="panel table-scroll">
      <table>
        <thead>
          <tr>
            <th>读者</th>
            <th>读者编号</th>
            <th>分组</th>
            <th>当前在借</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="reader in readers" :key="reader.id">
            <td>
              <div class="reader-cell">
                <span class="avatar">{{ reader.name.slice(0, 1) }}</span>
                <strong>{{ reader.name }}</strong>
              </div>
            </td>
            <td>{{ reader.code }}</td>
            <td>{{ reader.group || '未分组' }}</td>
            <td>
              {{
                state.loans.filter(loan => loan.readerId === reader.id && !loan.returnedOn).length
              }}
              本
            </td>
            <td>
              <span class="badge" :class="reader.active ? 'green' : 'neutral'">
                {{ reader.active ? '已启用' : '已停用' }}
              </span>
            </td>
            <td>
              <div class="row-actions">
                <button class="text-button" @click="historyId = reader.id">借阅记录</button>
                <button class="text-button" @click="openForm(reader)">编辑</button>
                <button
                  class="text-button"
                  @click="library.saveReader({ ...reader, active: !reader.active }, reader.id)"
                >
                  {{ reader.active ? '停用' : '启用' }}
                </button>
                <button
                  class="text-button danger-text"
                  :disabled="state.loans.some(loan => loan.readerId === reader.id)"
                  title="有关联借阅时请停用，以保留历史"
                  @click="requestRemove(reader)"
                >
                  删除
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="helper-text">停用后不能新借，仍可归还已有借阅。有关联历史的读者不能删除。</p>
    <ModalDialog
      v-if="formOpen"
      :title="editingId ? '编辑读者' : '新增读者'"
      @close="formOpen = false"
    >
      <form novalidate @submit.prevent="save">
        <div class="form-grid">
          <label>
            姓名 *
            <input v-model="draft.name" name="readerName" maxlength="60" required />
          </label>
          <label>
            读者编号 *
            <input
              v-model="draft.code"
              name="readerCode"
              maxlength="40"
              required
              placeholder="例如 ZY0011"
            />
          </label>
          <label class="full-width">
            分组
            <input v-model="draft.group" name="readerGroup" maxlength="80" />
          </label>
          <label class="full-width">
            备注
            <textarea v-model="draft.note" name="readerNote" rows="3" maxlength="500"></textarea>
          </label>
          <label class="checkbox-label full-width">
            <input v-model="draft.active" type="checkbox" />
            启用此读者，允许办理新借阅
          </label>
        </div>
        <p v-if="error" role="alert" class="form-error">{{ error }}</p>
        <footer class="modal-actions">
          <button type="button" class="button" @click="formOpen = false">取消</button>
          <button class="button primary" type="submit">保存读者</button>
        </footer>
      </form>
    </ModalDialog>
    <ModalDialog
      v-else-if="historyReader"
      :title="`${historyReader.name}的借阅记录`"
      wide
      @close="historyId = ''"
    >
      <p class="muted">{{ historyReader.code }} · {{ historyReader.group || '未分组' }}</p>
      <p v-if="!history.length" class="empty-state">还没有借阅记录。</p>
      <div v-else class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>图书</th>
              <th>借出日</th>
              <th>应还日</th>
              <th>归还日</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="loan in history" :key="loan.id">
              <td>{{ state.books.find(book => book.id === loan.bookId)?.title }}</td>
              <td>{{ loan.borrowedOn }}</td>
              <td>{{ loan.dueOn }}</td>
              <td>{{ loan.returnedOn || '尚未归还' }}</td>
              <td>{{ loanStatus(loan, today) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <footer class="modal-actions">
        <button class="button" @click="historyId = ''">关闭记录</button>
      </footer>
    </ModalDialog>
    <ModalDialog v-else-if="removing" title="确认删除读者" @close="removing = undefined">
      <p>确定永久删除读者「{{ removing.name }}」吗？此操作不可撤销。</p>
      <p v-if="error" role="alert" class="form-error">{{ error }}</p>
      <footer class="modal-actions">
        <button class="button" @click="removing = undefined">取消</button>
        <button class="button danger" @click="remove">确认删除</button>
      </footer>
    </ModalDialog>
  </section>
</template>
