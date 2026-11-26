<template>
  <details class="profile-panel">
    <summary>角色档案 · 自动本地保存</summary>
    <p>所有会话共用；修改只影响之后的回答。不填写账号、密码等敏感信息。</p>
    <div class="profile-grid">
      <label v-for="field in fields" :key="field.key" :for="`profile-${field.key}`">
        {{ field.label }}
        <input
          :id="`profile-${field.key}`"
          :value="modelValue[field.key]"
          :placeholder="field.placeholder"
          :maxlength="field.key.endsWith('Stats') ? 500 : 100"
          autocomplete="off"
          @input="update(field.key, $event)"
        />
      </label>
    </div>
    <p>数值以逗号分隔，支持万、亿和 %；两套配置中的百分比须使用相同单位。</p>
    <button type="button" @click="$emit('analyze')">按档案分析配置差距</button>
  </details>
</template>

<script setup lang="ts">
import { RoleProfile } from './types'

const props = defineProps<{ modelValue: RoleProfile }>()
const emit = defineEmits<{
  (event: 'update:modelValue', value: RoleProfile): void
  (event: 'analyze'): void
}>()
const fields: Array<{ key: keyof RoleProfile; label: string; placeholder: string }> = [
  { key: 'realm', label: '境界', placeholder: '例如：玄仙以前' },
  { key: 'build', label: '流派', placeholder: '例如：道法 / 治疗续航' },
  { key: 'spiritBeast', label: '灵兽与技能', placeholder: '例如：青龙，强疗，塑魂 5' },
  { key: 'budget', label: '周期预算', placeholder: '例如：0元 / 每月 100元' },
  {
    key: 'currentStats',
    label: '当前配置（方案 A）',
    placeholder: '攻击 100万，敏捷 1200，暴击 50%',
  },
  {
    key: 'targetStats',
    label: '目标配置（方案 B）',
    placeholder: '攻击 150万，敏捷 1400，暴击 60%',
  },
]
function update(key: keyof RoleProfile, event: Event) {
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: (event.target as HTMLInputElement).value.slice(0, 500),
  })
}
</script>

<style scoped>
.profile-panel {
  margin-top: 12px;
  border-top: 1px solid #e3eaf5;
  padding-top: 10px;
}
summary {
  cursor: pointer;
  color: #385a8c;
  font-weight: 600;
}
p {
  color: #718096;
  font-size: 12px;
  line-height: 1.6;
}
.profile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
label {
  display: grid;
  gap: 5px;
  font-size: 12px;
  color: #536782;
}
input {
  width: 100%;
  box-sizing: border-box;
  padding: 9px;
  border: 1px solid #d9e3f1;
  border-radius: 8px;
  font: inherit;
  background: #fff;
  color: #263447;
}
button {
  padding: 8px 12px;
  border: 1px solid #baceec;
  border-radius: 8px;
  color: #2760b4;
  background: #edf4ff;
  cursor: pointer;
}
input:focus-visible,
button:focus-visible,
summary:focus-visible {
  outline: 2px solid #477af1;
  outline-offset: 2px;
}
@media (max-width: 500px) {
  .profile-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
