<template>
  <div class="game-instructions">
    <h2>11</h2>
    <markdown-viewer :content="markdownContent" />
  </div>
</template>

<script>
import MarkdownViewer from './MarkdownViewer.vue'

export default {
  name: 'AdminPlaceholder',
  components: {
    MarkdownViewer,
  },
  data() {
    return {
      markdownContent: `
         
        `,
    }
  },
}
</script>

<style scoped>
.game-instructions {
  padding: 20px;
}
</style>
