<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { api, ApiError } from '@/api'
import {
  formatDate,
  pageSizes,
  priorities,
  priorityLabels,
  type SortField,
  type SortOrder,
  statusColors,
  statusLabels,
  statuses,
  transitions,
  type AuthUser,
  type OrderDetail,
  type OrderInput,
  type OrderSummary,
  type Status,
} from '@/model'

defineProps<{ user: AuthUser }>()

const filters = reactive({
  q: '',
  status: '' as Status | '',
  page: 1,
  page_size: 10,
  sort_by: 'created_at' as SortField,
  sort_order: 'desc' as SortOrder,
})
const rows = ref<OrderSummary[]>([])
const total = ref(0)
const loading = ref(false)
const listError = ref('')
let listVersion = 0
const errorText = (error: unknown) => (error instanceof Error ? error.message : '操作失败，请重试')

async function loadList() {
  const version = ++listVersion
  loading.value = true
  listError.value = ''
  try {
    const result = await api.list({ ...filters })
    if (version !== listVersion) return
    // A status change may remove the last item on the current filtered page.
    const lastPage = Math.max(1, Math.ceil(result.total / filters.page_size))
    if (filters.page > lastPage) {
      filters.page = lastPage
      await loadList()
      return
    }
    rows.value = result.items
    total.value = result.total
  } catch (error) {
    if (version === listVersion) {
      rows.value = []
      total.value = 0
      listError.value = errorText(error)
    }
  } finally {
    if (version === listVersion) loading.value = false
  }
}

function search() {
  filters.page = 1
  void loadList()
}

function reset() {
  filters.q = ''
  filters.status = ''
  filters.sort_by = 'created_at'
  filters.sort_order = 'desc'
  search()
}

function changePage(page: number) {
  if (page === filters.page) return
  filters.page = page
  void loadList()
}

function changePageSize(size: number) {
  if (size === filters.page_size) return
  filters.page_size = size
  search()
}

const createOpen = ref(false)
const creating = ref(false)
const createError = ref('')
const form = ref<FormInstance>()
const draft = reactive<OrderInput>({
  title: '',
  description: '',
  requester_name: '',
  requester_email: '',
  priority: 2,
})
const rules: FormRules = {
  title: [{ required: true, whitespace: true, message: '请输入工单标题', trigger: 'blur' }],
  description: [{ required: true, whitespace: true, message: '请描述遇到的问题', trigger: 'blur' }],
  requester_name: [
    { required: true, whitespace: true, message: '请输入申请人姓名', trigger: 'blur' },
  ],
  requester_email: [{ type: 'email', message: '请输入有效邮箱', trigger: 'blur' }],
}

function startCreate() {
  Object.assign(draft, {
    title: '',
    description: '',
    requester_name: '',
    requester_email: '',
    priority: 2,
  })
  createError.value = ''
  createOpen.value = true
}

async function submitCreate() {
  if (creating.value) return
  // Lock before asynchronous validation so double clicks cannot submit twice.
  creating.value = true
  createError.value = ''
  try {
    if (!(await form.value?.validate().catch(() => false))) return
    const created = await api.create({
      ...draft,
      requester_email: draft.requester_email?.trim() || null,
    })
    createOpen.value = false
    ElMessage.success('工单已创建')
    reset()
    showDetail(created)
  } catch (error) {
    createError.value = errorText(error)
  } finally {
    creating.value = false
  }
}

const detailOpen = ref(false)
const detail = ref<OrderDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const selectedId = ref<number | null>(null)
const target = ref<Status | ''>('')
const note = ref('')
const updating = ref(false)
let detailVersion = 0
const allowed = computed(() => (detail.value ? transitions[detail.value.status] : []))

function showDetail(order: OrderDetail) {
  detailVersion++
  selectedId.value = order.id
  detail.value = order
  detailError.value = ''
  detailLoading.value = false
  target.value = ''
  note.value = ''
  detailOpen.value = true
}

async function openDetail(id: number) {
  const version = ++detailVersion
  selectedId.value = id
  detail.value = null
  detailOpen.value = true
  detailLoading.value = true
  detailError.value = ''
  target.value = ''
  note.value = ''
  try {
    const result = await api.detail(id)
    if (version === detailVersion) detail.value = result
  } catch (error) {
    if (version === detailVersion) detailError.value = errorText(error)
  } finally {
    if (version === detailVersion) detailLoading.value = false
  }
}

async function submitStatus() {
  if (!detail.value || !target.value || updating.value) return
  updating.value = true
  detailError.value = ''
  try {
    detail.value = await api.update(detail.value.id, target.value, note.value)
    target.value = ''
    note.value = ''
    ElMessage.success('工单状态已更新')
    await loadList()
  } catch (error) {
    // A conflicting update must not leave stale actions enabled in the drawer.
    if (error instanceof ApiError && error.status === 409 && selectedId.value !== null) {
      await openDetail(selectedId.value)
    }
    detailError.value = errorText(error)
  } finally {
    updating.value = false
  }
}

onMounted(loadList)
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="./"><span class="brand-icon">W</span> workorder-lite</a>
      <span class="topbar-caption">IT 服务支持 · 轻量工单系统</span>
    </header>
    <main>
      <section class="page-heading">
        <div>
          <p class="eyebrow">IT SERVICE DESK</p>
          <h1>工单中心</h1>
          <p class="muted">从问题提交到处理完成，让每一次支持都有迹可循。</p>
        </div>
        <el-button type="primary" size="large" data-testid="new-order" @click="startCreate">
          ＋ 新建工单
        </el-button>
      </section>

      <section class="workflow-strip" aria-label="工单流转规则">
        <span><i class="status-dot pending"></i>待处理</span>
        <span class="flow-arrow">→</span>
        <span><i class="status-dot in-progress"></i>处理中</span>
        <span class="flow-arrow">→</span>
        <span><i class="status-dot completed"></i>已完成</span>
        <span class="flow-hint">待处理 / 处理中可取消；已完成和已取消不可再变更</span>
      </section>

      <section class="list-panel">
        <div class="panel-heading">
          <h2>{{ user.role === 'ADMIN' ? '全部工单' : '我的工单' }}</h2>
          <span class="muted">共 {{ total }} 条匹配结果</span>
        </div>
        <el-form class="filters" @submit.prevent="search">
          <el-input
            v-model="filters.q"
            maxlength="120"
            clearable
            aria-label="搜索工单"
            placeholder="搜索编号、标题、描述、申请人或邮箱"
            @clear="search"
          />
          <el-select
            v-model="filters.status"
            aria-label="筛选状态"
            placeholder="全部状态"
            @change="search"
          >
            <el-option label="全部状态" value="" />
            <el-option
              v-for="status in statuses"
              :key="status"
              :label="statusLabels[status]"
              :value="status"
            />
          </el-select>
          <el-button type="primary" native-type="submit">搜索</el-button>
          <el-button @click="reset">重置</el-button>
          <el-button :loading="loading" @click="loadList">刷新</el-button>
        </el-form>
        <div class="sort-controls" aria-label="工单排序">
          <span>排序</span>
          <el-select v-model="filters.sort_by" aria-label="排序字段" @change="search">
            <el-option label="创建时间" value="created_at" />
            <el-option label="优先级" value="priority" />
          </el-select>
          <el-select v-model="filters.sort_order" aria-label="排序方向" @change="search">
            <el-option
              :label="filters.sort_by === 'priority' ? '从高到低' : '最新优先'"
              value="desc"
            />
            <el-option
              :label="filters.sort_by === 'priority' ? '从低到高' : '最早优先'"
              value="asc"
            />
          </el-select>
        </div>
        <el-alert v-if="listError" :title="listError" type="error" show-icon :closable="false" />
        <el-table v-loading="loading" :data="rows" stripe row-key="id" style="width: 100%">
          <el-table-column label="编号" width="100"
            ><template #default="{ row }">#{{ row.id }}</template></el-table-column
          >
          <el-table-column label="工单标题" min-width="240">
            <template #default="{ row }">
              <el-button link type="primary" class="title-link" @click="openDetail(row.id)">{{
                row.title
              }}</el-button>
            </template>
          </el-table-column>
          <el-table-column prop="requester_name" label="申请人" min-width="120" />
          <el-table-column label="状态" width="110">
            <template #default="{ row }: { row: OrderSummary }"
              ><el-tag :type="statusColors[row.status]" effect="light">{{
                statusLabels[row.status]
              }}</el-tag></template
            >
          </el-table-column>
          <el-table-column label="优先级" width="100">
            <template #default="{ row }: { row: OrderSummary }">{{
              priorityLabels[row.priority]
            }}</template>
          </el-table-column>
          <el-table-column label="创建时间" min-width="180">
            <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="90" fixed="right">
            <template #default="{ row }"
              ><el-button link type="primary" @click="openDetail(row.id)">详情</el-button></template
            >
          </el-table-column>
          <template #empty
            ><el-empty
              :description="
                listError
                  ? '暂时无法加载工单，请检查服务后刷新'
                  : '暂无工单，试试新建工单或调整筛选条件'
              "
              :image-size="85"
          /></template>
        </el-table>
        <div class="pagination">
          <el-pagination
            :current-page="filters.page"
            :page-size="filters.page_size"
            :page-sizes="pageSizes"
            :total="total"
            layout="total, sizes, prev, pager, next, jumper"
            background
            @update:current-page="changePage"
            @update:page-size="changePageSize"
          />
        </div>
      </section>
      <footer>workorder-lite <span>简单、清晰、可追溯的 IT 支持</span></footer>
    </main>

    <el-dialog
      v-model="createOpen"
      title="新建工单"
      width="min(600px, 94vw)"
      destroy-on-close
      :close-on-click-modal="false"
      :close-on-press-escape="!creating"
      :show-close="!creating"
    >
      <p class="dialog-intro">请提供问题信息，工单创建后将进入「待处理」状态。</p>
      <el-alert v-if="createError" :title="createError" type="error" :closable="false" show-icon />
      <el-form
        ref="form"
        :model="draft"
        :rules="rules"
        label-position="top"
        :disabled="creating"
        @submit.prevent="submitCreate"
      >
        <el-form-item label="工单标题" prop="title"
          ><el-input
            v-model="draft.title"
            maxlength="120"
            show-word-limit
            placeholder="简要描述需要解决的问题"
        /></el-form-item>
        <el-form-item label="问题描述" prop="description"
          ><el-input
            v-model="draft.description"
            type="textarea"
            :rows="5"
            maxlength="5000"
            show-word-limit
            placeholder="请描述现象、发生时间及已尝试的解决办法"
        /></el-form-item>
        <div class="form-grid">
          <el-form-item label="申请人" prop="requester_name"
            ><el-input v-model="draft.requester_name" maxlength="100" placeholder="姓名"
          /></el-form-item>
          <el-form-item label="联系邮箱（选填）" prop="requester_email"
            ><el-input v-model="draft.requester_email" maxlength="255" placeholder="用于联系申请人"
          /></el-form-item>
        </div>
        <el-form-item label="优先级" prop="priority">
          <el-select v-model="draft.priority" aria-label="工单优先级">
            <el-option
              v-for="priority in priorities"
              :key="priority"
              :value="priority"
              :label="priorityLabels[priority]"
            />
          </el-select>
        </el-form-item>
        <div class="form-actions">
          <el-button @click="createOpen = false">取消</el-button
          ><el-button type="primary" native-type="submit" :loading="creating">创建工单</el-button>
        </div>
      </el-form>
    </el-dialog>

    <el-drawer
      v-model="detailOpen"
      title="工单详情"
      size="min(620px, 100vw)"
      destroy-on-close
      :close-on-click-modal="!updating"
      :close-on-press-escape="!updating"
      :show-close="!updating"
    >
      <div v-loading="detailLoading" class="detail-body">
        <el-alert
          v-if="detailError"
          :title="detailError"
          type="error"
          :closable="false"
          show-icon
        />
        <el-button
          v-if="!detailLoading && selectedId !== null"
          :disabled="updating"
          @click="openDetail(selectedId)"
          >刷新详情</el-button
        >
        <template v-if="detail">
          <div class="detail-heading">
            <span class="muted">工单 #{{ detail.id }}</span
            ><el-tag :type="statusColors[detail.status]">{{ statusLabels[detail.status] }}</el-tag>
          </div>
          <h2 class="detail-title">{{ detail.title }}</h2>
          <dl class="metadata">
            <div>
              <dt>优先级</dt>
              <dd>{{ priorityLabels[detail.priority] }}</dd>
            </div>
            <div>
              <dt>申请人</dt>
              <dd>{{ detail.requester_name }}</dd>
            </div>
            <div>
              <dt>联系邮箱</dt>
              <dd>{{ detail.requester_email || '未填写' }}</dd>
            </div>
            <div>
              <dt>创建时间</dt>
              <dd>{{ formatDate(detail.created_at) }}</dd>
            </div>
            <div>
              <dt>更新时间</dt>
              <dd>{{ formatDate(detail.updated_at) }}</dd>
            </div>
          </dl>
          <p class="muted">
            {{ detail.legacy_imported ? '历史导入归属（非原始创建者）' : '创建者' }}：{{
              detail.creator_id ? `用户 #${detail.creator_id}` : '历史数据／未知'
            }}
          </p>
          <h3>问题描述</h3>
          <p class="description">{{ detail.description }}</p>
          <section class="status-form">
            <h3>更新状态</h3>
            <el-form
              v-if="allowed.length"
              label-position="top"
              :disabled="updating"
              @submit.prevent="submitStatus"
            >
              <el-form-item label="目标状态"
                ><el-select v-model="target" aria-label="目标状态" placeholder="请选择下一状态"
                  ><el-option
                    v-for="status in allowed"
                    :key="status"
                    :value="status"
                    :label="statusLabels[status]" /></el-select
              ></el-form-item>
              <el-form-item label="变更说明（选填）"
                ><el-input
                  v-model="note"
                  type="textarea"
                  :rows="2"
                  maxlength="500"
                  show-word-limit
                  placeholder="记录处理进展或取消原因"
              /></el-form-item>
              <el-button type="primary" native-type="submit" :disabled="!target" :loading="updating"
                >确认更新</el-button
              >
            </el-form>
            <el-alert
              v-else
              title="该工单已结束，不能再变更状态"
              type="info"
              :closable="false"
              show-icon
            />
          </section>
          <h3>状态变更记录</h3>
          <el-timeline class="history">
            <el-timeline-item
              v-for="entry in detail.status_history"
              :key="entry.id"
              :timestamp="formatDate(entry.changed_at)"
              placement="top"
              :type="statusColors[entry.to_status]"
            >
              <strong
                >{{ entry.from_status ? statusLabels[entry.from_status] : '创建工单' }} →
                {{ statusLabels[entry.to_status] }}</strong
              >
              <p class="muted">
                操作人：{{ entry.actor_id ? `用户 #${entry.actor_id}` : '历史记录／未知' }}
              </p>
              <p v-if="entry.note" class="history-note">{{ entry.note }}</p>
            </el-timeline-item>
          </el-timeline>
        </template>
      </div>
    </el-drawer>
  </div>
</template>
