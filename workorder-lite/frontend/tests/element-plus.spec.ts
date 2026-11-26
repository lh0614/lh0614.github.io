import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { ElSelect, ElOption } from 'element-plus'
import { expect, it } from 'vitest'

it('renders Element Plus select with the installed Vue runtime', async () => {
  const component = defineComponent({
    components: { ElSelect, ElOption },
    setup: () => ({ value: ref('pending') }),
    template:
      '<el-select v-model="value"><el-option value="" label="全部状态" /><el-option value="pending" label="待处理" /></el-select>',
  })
  const wrapper = mount(component, {
    attachTo: document.body,
  })
  try {
    await flushPromises()
    expect(wrapper.text()).toContain('待处理')
  } finally {
    wrapper.unmount()
  }
})
