<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useLibrary } from '../useLibrary'
import { exportBackup, MAX_BYTES, parseBackup } from '../storage'
import { createCsvReport, type CsvReportType } from '../reports'
import type { LibraryState } from '../types'
import LibraryIcon from '../components/LibraryIcon.vue'
import ModalDialog from '../components/ModalDialog.vue'
const library = useLibrary()
const { state, warning, today } = library
const fileInput = ref<HTMLInputElement>()
const pending = ref<{ raw: string; state: LibraryState; name: string }>()
const resetting = ref(false)
const confirmation = ref('')
const error = ref('')
const busy = ref(false)
let reader: FileReader | undefined
onBeforeUnmount(() => reader?.abort())
function downloadFile(content: string, type: string, filename: string, message: string) {
  let url = ''
  let anchor: HTMLAnchorElement | undefined
  try {
    url = URL.createObjectURL(new Blob([content], { type }))
    anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.append(anchor)
    anchor.click()
    library.notify(message)
  } catch {
    library.notify('浏览器无法发起下载，请检查下载权限', true)
  } finally {
    anchor?.remove()
    if (url)
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url)
        } catch {
          // 忽略浏览器不支持撤销下载 URL 的情况。
        }
      }, 1000)
  }
}
function download() {
  downloadFile(
    exportBackup(state.value),
    'application/json;charset=utf-8',
    `知阅备份-${today.value}.json`,
    '备份下载已发起，请妥善保存 JSON 文件'
  )
}
function downloadReport(report: CsvReportType) {
  const filenames = {
    books: `知阅馆藏-${today.value}.csv`,
    readers: `知阅读者-${today.value}.csv`,
    loans: `知阅借阅-${today.value}.csv`,
  }
  try {
    downloadFile(
      createCsvReport(report, state.value, today.value),
      'text/csv;charset=utf-8',
      filenames[report],
      'CSV 报表下载已发起，请妥善保管文件'
    )
  } catch {
    library.notify('无法生成 CSV 报表，请检查当前数据后重试', true)
  }
}
function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = ''
  pending.value = undefined
  if (file.size > MAX_BYTES) {
    error.value = '文件超过 4 MB 限制，当前数据未更改'
    return
  }
  busy.value = true
  reader?.abort()
  const current = new FileReader()
  reader = current
  current.onload = () => {
    if (reader !== current) return
    try {
      const raw = String(current.result)
      const restored = parseBackup(raw, today.value)
      pending.value = { raw, state: restored, name: file.name }
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '无法读取备份'
    }
    busy.value = false
  }
  current.onerror = () => {
    error.value = '读取文件失败，当前数据未更改'
    busy.value = false
  }
  current.readAsText(file)
}
function restore() {
  if (pending.value && library.restore(pending.value.raw)) pending.value = undefined
  else error.value = library.notice.value
}
function requestReset() {
  resetting.value = true
  confirmation.value = ''
}
function reset() {
  if (confirmation.value === '重置' && library.reset()) resetting.value = false
}
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <p class="eyebrow">YOUR LIBRARY, YOUR DATA</p>
        <h1>数据与备份</h1>
        <p>把阅读的积累，安心地留在自己手中。</p>
      </div>
      <span class="badge" :class="warning ? 'red' : 'green'">
        {{ warning ? '临时内存模式' : '已保存到当前浏览器' }}
      </span>
    </div>
    <div class="panel data-summary">
      <span class="data-icon"><LibraryIcon name="database" /></span>
      <div>
        <h2>你的本地图书馆</h2>
        <p>
          {{ state.books.length }} 种图书（含归档） · {{ state.readers.length }} 位读者 ·
          {{ state.loans.length }} 笔借阅 · {{ state.messages.length }} 条消息
        </p>
        <small>存储键：ai-library-state-v1 · 数据格式 v1 · 单标签页使用</small>
      </div>
    </div>
    <div class="data-grid">
      <article class="panel data-card">
        <span class="stat-icon violet"><LibraryIcon name="download" /></span>
        <h2>导出完整备份</h2>
        <p>将馆藏、读者、借阅、助手会话与视图偏好打包为 JSON 文件，保存在自己的设备上。</p>
        <ul>
          <li>建议在大量录入后与清理浏览器前备份</li>
          <li>备份包含读者信息，请勿随意公开分享</li>
        </ul>
        <button class="button primary" @click="download">
          <LibraryIcon name="download" />
          导出 JSON 备份
        </button>
      </article>
      <article class="panel data-card">
        <span class="stat-icon green"><LibraryIcon name="database" /></span>
        <h2>从备份恢复</h2>
        <p>选择知阅导出的 JSON 文件。校验通过并确认后，将整体替换当前库，而不是合并数据。</p>
        <ul>
          <li>最大 4 MB；最多 1000 本书、1000 位读者</li>
          <li>最多 5000 笔借阅、80 条消息</li>
          <li>检查版本、字段、唯一性、引用、日期与库存</li>
        </ul>
        <input
          ref="fileInput"
          class="sr-only"
          type="file"
          accept="application/json,.json"
          aria-label="选择 JSON 备份文件"
          @change="selectFile"
        />
        <button class="button" :disabled="busy" @click="fileInput?.click()">
          {{ busy ? '正在校验…' : '选择备份文件' }}
        </button>
      </article>
      <article class="panel data-card">
        <span class="stat-icon blue"><LibraryIcon name="download" /></span>
        <h2>导出 CSV 报表</h2>
        <p>分别导出馆藏、读者或借阅记录，便于在表格软件中查看与分析；不会修改当前数据。</p>
        <ul>
          <li>UTF-8 BOM 编码；防护表格公式注入</li>
          <li>读者报表不含备注；借阅报表不含助手会话</li>
          <li>CSV 可能包含读者个人信息，请妥善保管</li>
        </ul>
        <div class="csv-actions">
          <button class="button" @click="downloadReport('books')">导出馆藏 CSV</button>
          <button class="button" @click="downloadReport('readers')">导出读者 CSV</button>
          <button class="button" @click="downloadReport('loans')">导出借阅 CSV</button>
        </div>
      </article>
    </div>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <section class="panel privacy-panel">
      <h2>关于本地数据</h2>
      <div>
        <p>
          <strong>仅在当前浏览器</strong>
          <br />
          无后端、无登录、不跨设备同步。更换浏览器、清理站点数据或隐私模式退出后，数据可能丢失。
        </p>
        <p>
          <strong>独立且不上传</strong>
          <br />
          不接真实模型，不加载远程封面。导入与重置不会修改原攻略工作台的数据。多标签页同时编辑可能互相覆盖。
        </p>
      </div>
    </section>
    <section class="panel danger-zone">
      <div>
        <h2>重置为演示数据</h2>
        <p>替换当前图书、读者、借阅和会话，恢复 24 本演示图书及虚构读者。请先导出备份。</p>
      </div>
      <button class="button danger-outline" @click="requestReset">重置为演示数据</button>
    </section>
    <ModalDialog v-if="pending" title="确认恢复备份" @close="pending = undefined">
      <p>已校验：{{ pending.name }}</p>
      <p>
        将恢复 {{ pending.state.books.length }} 种图书、{{
          pending.state.readers.length
        }}
        位读者、{{ pending.state.loans.length }} 笔借阅。
      </p>
      <p class="form-error">这会替换当前全部知阅数据，不能撤销。建议先取消并导出当前备份。</p>
      <footer class="modal-actions">
        <button class="button" @click="pending = undefined">取消</button>
        <button class="button primary" @click="restore">确认替换数据</button>
      </footer>
    </ModalDialog>
    <ModalDialog v-else-if="resetting" title="确认重置演示数据" @close="resetting = false">
      <p>当前库将被覆盖，原攻略与工作台不受影响。请确认你已保存需要的备份。</p>
      <label>
        输入“重置”以继续
        <input v-model="confirmation" aria-label="输入重置以确认" autocomplete="off" />
      </label>
      <footer class="modal-actions">
        <button class="button" @click="resetting = false">取消</button>
        <button class="button danger" :disabled="confirmation !== '重置'" @click="reset">
          确认重置
        </button>
      </footer>
    </ModalDialog>
  </section>
</template>
