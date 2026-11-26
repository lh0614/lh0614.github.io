<template>
  <div class="login-page">
    <h2>欢迎大道的兄弟姐妹</h2>
    <p>这里整理了游戏属性、规则和灵兽技能等说明。</p>

    <div class="entry-actions">
      <van-button type="primary" block @click="goToVisitor">查看攻略</van-button>
      <van-button plain type="primary" block @click="goToAiWorkbench">AI 工作台</van-button>
      <a href="./library.html#/">知阅 · AI 图书管理 →</a>
    </div>
  </div>
</template>

<script>
export default {
  name: 'GuideEntry',
  methods: {
    goToVisitor() {
      this.$router.push('/index')
    },
    goToAiWorkbench() {
      this.$router.push('/ai-workbench')
    },
  },
}
</script>

<style scoped>
.login-page {
  padding: 20px;
}

.entry-actions {
  display: grid;
  gap: 12px;
}

.login-page p {
  margin-bottom: 20px;
  line-height: 1.6;
}
</style>
