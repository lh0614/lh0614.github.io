<template>
  <div class="login-page">
    <h2>欢迎大道的兄弟</h2>

    <van-field v-model="username" label="账号" placeholder="请输入账号" clearable />

    <van-field v-model="password" label="密码" type="password" placeholder="请输入密码" clearable />

    <div class="button-group">
      <van-button type="info" @click="goToVisitor">游客浏览</van-button>
      <van-button type="primary" @click="login">管理员登录</van-button>
    </div>
  </div>
</template>

<script>
export default {
  data() {
    return {
      username: '', // 用户名
      password: '', // 密码
    }
  },
  methods: {
    // 游客浏览方法
    goToVisitor() {
      // 假设游客浏览跳转到/a
      this.$router.push('/index')
    },

    // 管理员登录方法
    login() {
      if (this.username && this.password) {
        // 作出请求或其他处理逻辑，假设有 API 验证
        // 这里简单的模拟一下
        console.log('管理员登录', this.username, this.password)
        // 假设管理员登录跳转到/b
        //   this.$router.push('/b');
      } else {
        // 提示用户输入完整信息
        this.$toast.fail('请填写账号和密码')
      }
    },
  },
}
</script>

<style scoped>
.login-page {
  padding: 20px;
}

.button-group {
  margin-top: 20px;
  display: flex;
  justify-content: space-between;
}
</style>
