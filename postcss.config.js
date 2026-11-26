module.exports = {
  plugins: {
    // 与 .browserslistrc 共享 Vue 3 的现代浏览器目标。
    autoprefixer: {},
    'postcss-pxtorem': {
      rootValue: 100,
      propList: ['*'],
      // Gateway uses fixed desktop-console pixels and does not initialize the app's rem adapter.
      exclude: /[\\/]src[\\/]pages[\\/]gateway[\\/]styles\.less(?:\?.*)?$/,
    },
  },
}
