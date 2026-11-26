import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { requireVant } from '@/common/vant-require'
import App from '@/pages/index/app.vue'
import { routes } from '@/pages/index/router'
import GuideView from '@/pages/index/views/index.vue'
import LoginView from '@/pages/index/views/login.vue'
import MarkdownViewer from '@/pages/index/views/MarkdownViewer.vue'
import AiWorkbench from '@/pages/index/views/AiWorkbench.vue'
import { clearWorkbenchState } from '@/pages/index/ai-workbench/storage'

const vant = { install: requireVant }
enableAutoUnmount(afterEach)
beforeEach(() => {
  clearWorkbenchState()
})

describe('GuideEntry (Vue 3 + Vant 4)', () => {
  it('opens the guide through the real button without collecting credentials', async () => {
    const pushedPaths: string[] = []
    const wrapper = mount(LoginView, {
      global: {
        plugins: [vant],
        mocks: {
          $router: {
            push(path: string) {
              pushedPaths.push(path)
            },
          },
        },
      },
    })

    expect(wrapper.find('input').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('管理员登录')
    expect(wrapper.findAll('button')).toHaveLength(2)
    expect(wrapper.get('a[href="./library.html#/"]').text()).toContain('AI 图书管理')
    await wrapper.findAll('button')[0].trigger('click')
    expect(pushedPaths).toEqual(['/index'])

    await wrapper.findAll('button')[1].trigger('click')
    expect(pushedPaths).toEqual(['/index', '/ai-workbench'])
  })
})

describe('Vue Router 4', () => {
  it('navigates from the entry page to the guide through router-view', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router, vant] } })

    expect(wrapper.findComponent(LoginView).exists()).toBe(true)
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/index')
    expect(wrapper.findComponent(GuideView).exists()).toBe(true)
    expect(wrapper.get('h3').text()).toBe('属性说明')
  })

  it('opens the AI workbench route', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/ai-workbench')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router, vant] } })

    expect(wrapper.findComponent(AiWorkbench).exists()).toBe(true)
    expect(wrapper.get('h1').text()).toBe('AI 工作台 前端演示')
  })

  it('supports direct access to the guide and does not expose an admin route', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/index')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router, vant] } })
    await flushPromises()

    expect(wrapper.get('h3').text()).toBe('属性说明')
    expect(router.getRoutes().map(route => route.path)).not.toContain('/admin')
  })
})

describe('GuideView (Vant 4 Tabs)', () => {
  it('keeps the default tab and switches content using v-model:active', async () => {
    const wrapper = mount(GuideView, { global: { plugins: [vant] } })
    // Vant registers child tabs and renders their titles during the next update.
    await flushPromises()
    expect(wrapper.get('h3').text()).toBe('属性说明')

    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs).toHaveLength(7)
    await tabs[1].trigger('click')
    await flushPromises()
    expect(wrapper.get('h3').text()).toBe('增减说明')

    await tabs[0].trigger('click')
    await flushPromises()
    expect(wrapper.get('h3').text()).toBe('属性说明')
  })
})

describe('AI Workbench', () => {
  function mountWorkbench() {
    return mount(AiWorkbench, {
      global: {
        plugins: [
          createRouter({
            history: createMemoryHistory(),
            routes,
          }),
        ],
      },
    })
  }

  it('supports scenarios, quick prompts and contextual local replies', async () => {
    const wrapper = mountWorkbench()
    const scenarioButton = wrapper
      .findAll('.scenario-list button')
      .find(button => button.text() === '属性分析')

    expect(scenarioButton).toBeDefined()
    await scenarioButton!.trigger('click')
    expect(wrapper.text()).toContain('分析攻击、防御、暴击、抗性等属性。')

    const quickPrompt = wrapper
      .findAll('.quick-prompts button')
      .find(button => button.text() === '暴击和抗暴击怎么计算？')
    expect(quickPrompt).toBeDefined()
    await quickPrompt!.trigger('click')

    const textarea = wrapper.get('textarea')
    const sendButton = wrapper.get('button[type="submit"]')
    expect(textarea.element.value).toBe('暴击和抗暴击怎么计算？')
    expect(sendButton.attributes('disabled')).toBeUndefined()
    await wrapper.get('form').trigger('submit')

    expect(wrapper.text()).toContain('停止生成')
    await new Promise(resolve => window.setTimeout(resolve, 400))
    await flushPromises()
    expect(wrapper.text()).toContain('属性分析建议')
    expect(wrapper.text()).toContain('暴击率 - 对方抗暴击 + 无视抗性')
    expect(wrapper.text()).toContain('重新回答')
  })

  it('stops a pending reply and clears the conversation', async () => {
    const wrapper = mountWorkbench()
    await wrapper.get('textarea').setValue('敏捷有什么作用？')
    await wrapper.get('form').trigger('submit')

    const stopButton = wrapper.findAll('button').find(button => button.text() === '停止生成')
    expect(stopButton).toBeDefined()
    await stopButton!.trigger('click')
    await new Promise(resolve => window.setTimeout(resolve, 400))
    expect(wrapper.text()).not.toContain('敏捷主要影响')

    const clearButton = wrapper.findAll('button').find(button => button.text() === '清空')
    expect(clearButton).toBeDefined()
    await clearButton!.trigger('click')
    expect(wrapper.find('.message-row--user').exists()).toBe(true)
    await wrapper.get('[data-test="confirmation"] .danger').trigger('click')
    expect(wrapper.text()).not.toContain('敏捷有什么作用？')
    expect(wrapper.text()).toContain('先选择问答场景，或点击上方快捷问题开始。')
    expect(clearButton!.attributes('disabled')).toBeDefined()
  })

  it('regenerates the latest answer', async () => {
    const wrapper = mountWorkbench()
    await wrapper.get('textarea').setValue('青龙技能如何选择？')
    await wrapper.get('form').trigger('submit')
    await new Promise(resolve => window.setTimeout(resolve, 400))
    await flushPromises()

    const regenerateButton = wrapper.findAll('button').find(button => button.text() === '重新回答')
    expect(regenerateButton).toBeDefined()
    await regenerateButton!.trigger('click')
    expect(wrapper.text()).toContain('停止生成')
    await new Promise(resolve => window.setTimeout(resolve, 400))
    await flushPromises()
    expect(wrapper.text()).toContain('青龙通常围绕强弱疗或强化爆伤选择')
  })
})

describe('MarkdownViewer', () => {
  it('renders Markdown and preserves safe links', () => {
    const wrapper = mount(MarkdownViewer, {
      props: { content: '# 标题\n\n**正文** [链接](https://example.com)' },
    })

    expect(wrapper.get('h1').text()).toBe('标题')
    expect(wrapper.get('strong').text()).toBe('正文')
    expect(wrapper.get('a').attributes('href')).toBe('https://example.com')
  })

  it('removes script tags, event handlers and unsafe link protocols', () => {
    const wrapper = mount(MarkdownViewer, {
      props: {
        content:
          '# 标题\n<img src="x" onerror="alert(1)"><script>alert(1)</script>' +
          '<a href="javascript:alert(1)">危险链接</a><iframe src="https://example.com"></iframe>',
      },
    })

    expect(wrapper.get('h1').text()).toBe('标题')
    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.find('[onerror]').exists()).toBe(false)
    expect(wrapper.get('a').attributes('href')).toBe(undefined)
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('sanitizes reactive content updates', async () => {
    const wrapper = mount(MarkdownViewer, { props: { content: '# 初始内容' } })
    await wrapper.setProps({ content: '## 新内容\n<img src="x" onerror="alert(1)">' })

    expect(wrapper.find('h1').exists()).toBe(false)
    expect(wrapper.get('h2').text()).toBe('新内容')
    expect(wrapper.find('[onerror]').exists()).toBe(false)
  })
})
