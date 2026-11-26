<script setup lang="ts">
import { computed } from 'vue'
import type { Book } from '../types'
const props = defineProps<{ book: Book; small?: boolean }>()
const theme = computed(
  () => [...props.book.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6
)
</script>

<template>
  <div class="book-cover" :class="[`cover-${theme}`, { small }]" aria-hidden="true">
    <span class="cover-edition">知阅藏书 / READING COLLECTION</span>
    <strong>{{ book.title }}</strong>
    <span class="cover-author">{{ book.author }}</span>
    <span class="cover-art">
      <i></i>
      <i></i>
      <i></i>
    </span>
    <span class="cover-category">
      {{ book.category }}
      <span>知 · 阅</span>
    </span>
  </div>
</template>
