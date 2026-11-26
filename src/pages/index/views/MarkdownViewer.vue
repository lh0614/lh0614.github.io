<template>
  <div class="markdown-viewer">
    <div v-html="compiledMarkdown"></div>
  </div>
</template>

<script>
import DOMPurify from 'dompurify'
import { marked } from 'marked'

export default {
  props: {
    content: {
      type: String,
      required: true,
    },
  },
  computed: {
    compiledMarkdown() {
      return DOMPurify.sanitize(marked(this.content))
    },
  },
}
</script>

<style scoped>
.markdown-viewer {
  padding: 20px;
  background-color: #f9f9f9;
  border-radius: 5px;
}
</style>
