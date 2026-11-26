import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import App from '@/pages/gateway/App.vue'
import {
  GATEWAY_STORAGE_KEY,
  createDemoKey,
  createDemoLog,
  createInitialState,
  isGatewayState,
  loadGatewayState,
  saveGatewayState,
  simulateReply,
} from '@/pages/gateway/model'

enableAutoUnmount(afterEach)

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
})

describe('gateway demo model', () => {
  it('creates clearly fictional seed data and local replies', () => {
    const state = createInitialState(1_700_000_000_000)

    expect(state.models).toHaveLength(4)
    expect(state.keys.every(key => key.maskedValue.startsWith('sk-demo-'))).toBe(true)
    expect(state.logs.every(log => log.path.startsWith('/v1/'))).toBe(true)
    expect(simulateReply('你好', 'GPT-4o')).toContain('本地模拟回复')
    expect(simulateReply('如何设计 API 中转？', 'GPT-4o')).toContain('不会连接模型服务')

    const key = createDemoKey('  测试项目  ', 1_700_000_000_000)
    const log = createDemoLog('GPT-4o', 1_700_000_000_000)
    expect(key.name).toBe('测试项目')
    expect(key.maskedValue).toMatch(/^sk-demo-••••••••-/)
    expect(log.keyName).toBe('Playground 演示')
    expect(log.status).toBe('success')
  })

  it('falls back safely when local storage is malformed or unavailable', () => {
    window.localStorage.setItem(GATEWAY_STORAGE_KEY, '{bad json')
    const warning = vi.fn()
    const fallback = loadGatewayState(warning)

    expect(isGatewayState(fallback)).toBe(true)
    expect(warning).toHaveBeenCalledWith('本地演示数据格式无效，已使用临时示例数据。')

    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })
    const unavailable = loadGatewayState(warning)

    expect(isGatewayState(unavailable)).toBe(true)
    expect(warning).toHaveBeenLastCalledWith('浏览器存储暂不可用，仍可继续体验；刷新后可能无法保留修改。')
    getItem.mockRestore()
  })

  it('persists demo settings without writing conversation text and tolerates write failures', () => {
    const state = createInitialState()
    state.messages.push({
      id: 'private-prompt',
      role: 'user',
      content: 'this should stay in memory',
      createdAt: Date.now(),
    })

    expect(saveGatewayState(state)).toBe(true)
    const persisted = JSON.parse(window.localStorage.getItem(GATEWAY_STORAGE_KEY) ?? '{}')
    expect(persisted.messages).toEqual([])
    expect(window.localStorage.getItem(GATEWAY_STORAGE_KEY)).not.toContain('this should stay in memory')

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(saveGatewayState(state)).toBe(false)
    setItem.mockRestore()
  })
})

describe('gateway console', () => {
  it('navigates to the virtual key page and manages fictional keys', async () => {
    const wrapper = mount(App)
    const keysNav = wrapper.findAll('.nav-item').find(button => button.text().includes('虚拟 API Key'))

    expect(keysNav).toBeDefined()
    expect(wrapper.text()).toContain('纯前端演示')
    await keysNav!.trigger('click')
    expect(wrapper.text()).toContain('管理用于界面演示的虚构掩码记录')

    const initialRows = wrapper.findAll('.key-row').length
    await wrapper.get('#new-key-name').setValue('测试项目')
    await wrapper.get('.key-create-form').trigger('submit')

    expect(wrapper.findAll('.key-row')).toHaveLength(initialRows + 1)
    expect(wrapper.text()).toContain('测试项目')
    expect(wrapper.find('.key-row').text()).toContain('sk-demo-')

    await wrapper.find('.key-row .key-actions button').trigger('click')
    expect(wrapper.find('.key-row').text()).toContain('已禁用')
  })

  it('filters request logs and creates a local playground reply', async () => {
    const wrapper = mount(App)
    const logsNav = wrapper.findAll('.nav-item').find(button => button.text().includes('请求日志'))
    expect(logsNav).toBeDefined()
    await logsNav!.trigger('click')

    await wrapper.get('.search-field input').setValue('Claude')
    expect(wrapper.findAll('.table-scroll tbody tr')).toHaveLength(1)
    expect(wrapper.find('.table-scroll').text()).toContain('Claude 3.7 Sonnet')

    const playgroundNav = wrapper.findAll('.nav-item').find(button => button.text().includes('Playground'))
    expect(playgroundNav).toBeDefined()
    await playgroundNav!.trigger('click')
    vi.useFakeTimers()
    await wrapper.get('#playground-prompt').setValue('你好')
    await wrapper.get('.composer').trigger('submit')

    expect(wrapper.text()).toContain('本地模拟生成中')
    await vi.advanceTimersByTimeAsync(420)
    await flushPromises()

    expect(wrapper.text()).toContain('本地模拟回答')
    expect(wrapper.text()).toContain('不会连接模型服务')
    await logsNav!.trigger('click')
    await wrapper.get('.search-field input').setValue('')
    expect(wrapper.text()).toContain('Playground 演示')
  })
})
