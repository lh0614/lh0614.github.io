import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '@/pages/release-gate/App.vue'
import { STORAGE_KEY } from '@/pages/release-gate/model'

let wrapper: VueWrapper | null = null

beforeEach(() => {
  localStorage.clear()
  location.hash = ''
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  location.hash = ''
})

describe('release gate page', () => {
  it('renders the hash-addressed page and falls back to overview', async () => {
    location.hash = '#/risks'
    wrapper = mount(App)
    expect(wrapper.get('.location').text()).toContain('阻断与豁免')
    expect(wrapper.findAll('[data-testid="risk-open"]')).toHaveLength(2)

    location.hash = '#/unknown'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await flushPromises()
    expect(wrapper.get('.location').text()).toContain('发布总览')
  })

  it('filters actionable checks by default off and reveals T03 after T02 passes', async () => {
    location.hash = '#/checklist'
    wrapper = mount(App)

    const toggle = wrapper.get('[data-testid="only-actionable"]')
    expect((toggle.element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.find('#T01').exists()).toBe(true)

    await toggle.setValue(true)
    expect(wrapper.find('#T02').exists()).toBe(true)
    expect(wrapper.find('#T06').exists()).toBe(true)
    expect(wrapper.find('#T01').exists()).toBe(false)
    expect(wrapper.find('#T03').exists()).toBe(false)

    await wrapper.get('#T02').get('[data-testid="task-open"]').trigger('click')
    await wrapper.get('[data-testid="task-state"]').setValue('pass')
    await wrapper.get('[data-testid="task-evidence"]').setValue('幂等压测通过。')
    await wrapper.get('form.dialog-card').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="dialog-error"]').exists()).toBe(false)
    expect(wrapper.find('#T02').exists()).toBe(false)
    expect(wrapper.find('#T03').exists()).toBe(true)
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) as string)
    expect(saved.tasks[1].state).toBe('pass')
    expect(saved.audit[0].target).toBe('T02')
  })

  it('shows why an update was rejected and leaves the saved data untouched', async () => {
    location.hash = '#/checklist'
    wrapper = mount(App)

    await wrapper.get('#T03').get('[data-testid="task-open"]').trigger('click')
    await wrapper.get('[data-testid="task-state"]').setValue('pass')
    await wrapper.get('[data-testid="task-evidence"]').setValue('弱网回归完成。')
    await wrapper.get('form.dialog-card').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-testid="dialog-error"]').text()).toContain('前置验收尚未通过')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(wrapper.get('#T03').text()).toContain('未开始')
  })

  it('warns about corrupt data and replaces it only after confirmation', async () => {
    localStorage.setItem(STORAGE_KEY, '{broken')
    wrapper = mount(App)
    expect(wrapper.find('[data-testid="corrupt-notice"]').exists()).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{broken')

    await wrapper.get('[data-testid="corrupt-notice"] button').trigger('click')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{broken')

    await wrapper.get('form.dialog-card').trigger('submit')
    await flushPromises()
    expect(localStorage.getItem(STORAGE_KEY)).not.toBe('{broken')
    expect(wrapper.find('[data-testid="corrupt-notice"]').exists()).toBe(false)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).tasks).toHaveLength(6)
  })

  it('combines activity filters and clears them', async () => {
    location.hash = '#/activity'
    wrapper = mount(App)

    await wrapper.get('[data-testid="audit-role"]').setValue('审批者')
    expect(wrapper.find('[data-testid="audit-empty"]').exists()).toBe(true)

    await wrapper.get('[data-testid="audit-clear"]').trigger('click')
    expect(wrapper.find('[data-testid="audit-empty"]').exists()).toBe(false)
  })

  it('keeps overview stats and blocker links independent of checklist filters', async () => {
    location.hash = '#/checklist'
    wrapper = mount(App)
    await wrapper.get('[data-testid="only-actionable"]').setValue(true)
    await wrapper.get('[data-testid="task-search"]').setValue('T06')
    expect(wrapper.find('#T02').exists()).toBe(false)

    location.hash = '#/overview'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await flushPromises()
    expect(wrapper.get('[data-testid="blocking-count"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="blocker-R01"]').attributes('href')).toBe('#/risks')
    expect(wrapper.get('[data-testid="blocker-T02"]').attributes('href')).toBe('#/checklist')
    expect(wrapper.get('.summary').text()).toContain('3 / 6')
  })
})
