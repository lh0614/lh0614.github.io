import { computed, inject, ref, shallowRef, type InjectionKey } from 'vue'
import * as model from './model'
import { answerQuestion } from './ai'
import { createSeed } from './seed'
import {
  browserStorage,
  loadState,
  parseBackup,
  persistState,
  validateState,
  type StoragePort,
} from './storage'
import type { BookInput, LibraryState, LoanInput, Message, ReaderInput } from './types'

export function createLibrary(
  storage: StoragePort | undefined = browserStorage(),
  clock: () => Date = () => new Date()
) {
  const today = ref(model.localDay(clock()))
  const loaded = loadState(storage, today.value)
  const state = shallowRef(loaded.state)
  let blocked = loaded.blocked
  const warning = ref(loaded.warning)
  const notice = ref('')
  const failed = ref(false)
  function notify(message: string, isError = false) {
    notice.value = message
    failed.value = isError
  }
  function refreshDay() {
    today.value = model.localDay(clock())
  }
  function persist() {
    if (!blocked) warning.value = persistState(storage, state.value)
  }
  // 只在成功读入或无既有数据时保存；损坏存储保持原样，直到明确恢复。
  persist()
  function apply(
    transform: (current: LibraryState) => LibraryState,
    message: string,
    recover = false
  ) {
    try {
      refreshDay()
      const candidate = validateState(transform(state.value), today.value)
      state.value = candidate
      if (recover) blocked = false
      persist()
      notify(`${message}${warning.value ? '（仅内存，未持久保存）' : ''}`)
      return true
    } catch (error) {
      notify(error instanceof Error ? error.message : '操作未完成，数据未更改', true)
      return false
    }
  }
  return {
    state: computed(() => state.value),
    today,
    warning,
    notice,
    failed,
    notify,
    refreshDay,
    stats: computed(() => model.statistics(state.value, today.value)),
    available: (id: string) => model.available(state.value, id),
    saveBook: (book: BookInput, id?: string) =>
      apply(current => model.saveBook(current, book, id, today.value), '图书已更新'),
    removeBook: (id: string) =>
      apply(current => model.removeBook(current, id), '图书已删除或归档，历史记录保留'),
    saveReader: (reader: ReaderInput, id?: string) =>
      apply(current => model.saveReader(current, reader, id), '读者已更新'),
    removeReader: (id: string) => apply(current => model.removeReader(current, id), '读者已删除'),
    borrow: (loan: LoanInput) =>
      apply(current => model.borrowBook(current, loan, today.value), '借阅登记成功'),
    returnBook: (id: string) =>
      apply(current => model.returnBook(current, id, today.value), '归还成功，库存已更新'),
    renew: (id: string) =>
      apply(current => model.renewBook(current, id, today.value), '续借成功，应还日延长 14 天'),
    setView: (catalogView: 'grid' | 'table') =>
      apply(current => ({ ...current, preferences: { catalogView } }), '视图已切换'),
    restore: (raw: string) => apply(() => parseBackup(raw, today.value), '备份已恢复', true),
    reset: () => apply(() => createSeed(today.value), '已重置为演示数据', true),
    clearMessages: () => apply(current => ({ ...current, messages: [] }), '会话已清空'),
    ask: (question: string) =>
      apply(current => {
        const content = question.trim()
        model.assertRule(content.length > 0 && content.length <= 500, '请输入 1–500 字的问题')
        const answer = answerQuestion(current, content, today.value)
        const messages: Message[] = [
          {
            id: model.makeId('message'),
            role: 'user',
            content,
            sources: [],
            createdOn: today.value,
          },
          { id: model.makeId('message'), role: 'assistant', ...answer, createdOn: today.value },
        ]
        return { ...current, messages: [...current.messages, ...messages].slice(-80) }
      }, '本地回答已生成'),
  }
}
export type Library = ReturnType<typeof createLibrary>
export const libraryKey: InjectionKey<Library> = Symbol('library')
export function useLibrary(): Library {
  const library = inject(libraryKey)
  if (!library) throw new Error('Library provider is missing')
  return library
}
