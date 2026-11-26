# AGENTS.md

## 项目概览

- 「大道攻略」移动端攻略站点，包含攻略入口、正文和 AI 工作台；工作台当前由本地规则生成回答，不接真实模型、不配置 API Key，也不向外部服务发送会话、角色档案或反馈。
- Vue 3 + TypeScript + Vite 的移动端多页面应用，使用 Vue Router 4、Vant 4、Less 和 rem 适配。
- `vite.config.mts` 会扫描根目录 `*.html` 作为独立构建入口；HTML 通过模块脚本引用 `src/pages/<page>/index.ts`，首页为根目录 `index.html`。
- 生产构建输出到 `dist/`；不要直接编辑生成文件或 `node_modules/`。

## 关键目录与边界

- `src/pages/index/`：当前页面入口；`index.ts` 初始化 Vue、Router、Vant 和 rem 适配，`router/` 管理页面内路由，`views/` 放视图组件。
- `src/pages/index/ai-workbench/`：`useWorkbench.ts` 管理会话状态与回复生命周期，`engine.ts` 负责本地分析，`storage.ts` 负责持久化校验，`model.ts` / `types.ts` 定义会话模型、导出与类型；界面入口为 `views/AiWorkbench.vue`。
- `src/pages/index/ai-workbench/knowledge.ts`：攻略章节标识、知识库摘要和引用匹配；攻略正文位于 `views/index.vue`，调整章节时需同步检查标识、引用与正文的一致性。
- `src/common/`：HTTP 请求封装和跨页面公共能力；`src/api/`：面向业务的接口调用。
- `src/space/utils/`：通用工具；`src/styles/`：全局 Less 变量和 Vant 主题覆盖；`src/assets/`：静态资源。
- `tests/unit/`：Vue Test Utils 2 + Vitest（jsdom）单元测试。
- `qa-codebear-unverified-20260918/`：独立 CommonJS/`node:test` 验收样例，不属于应用单测；在该目录内按其 README 运行测试。

## 路由、数据与安全边界

- 使用 Hash 路由：`/#/` 为入口，`/#/index` 为攻略正文，`/#/ai-workbench` 为工作台；`/#/index?section=lssm` 可直达章节，非法章节回退到 `attributes`。当前不暴露管理员登录或管理路由。
- 工作台在 `localStorage` 的 `ai-workbench-state-v2` 中保存会话、草稿、共享档案与反馈，不跨设备同步。保留损坏数据校验、存储失败提示，以及仅从内置知识库恢复引用的限制；不要直接信任浏览器存储内容。
- Markdown 统一通过 `views/MarkdownViewer.vue` 的 `marked` + `DOMPurify.sanitize` 渲染；保留 `engine.ts` 对用户文本的 Markdown 转义，不绕过净化或引入可执行 HTML、远程图片注入。
- `/api` 代理仅用于开发环境，生产 API 需另行配置；客户端变量使用 `import.meta.env.VITE_*`，不得存放密钥。生产资源路径为 `./`，支持静态站点子目录部署。

## 常用命令

在仓库根目录执行：

```bash
npm run dev        # 启动 Vite 开发服务器
npm run build      # 类型检查与生产构建
npm run preview    # 预览生产构建
npm run typecheck  # vue-tsc 类型检查
npm run test:unit  # 运行 Vue/Vitest 单元测试
npm run lint       # ESLint 检查（不自动修复）
```

开发服务默认 `http://localhost:5173/`，生产预览默认 `http://localhost:4173/`；预览前先构建，`npm run preview` 不是生产服务器。

独立验收样例：

```bash
cd qa-codebear-unverified-20260918
node --test test/math.test.js
```

使用 Node.js 22.12+（22.x）或 24.x，通过 `npm ci` 按锁文件安装依赖。验证结果以当前工作区实际执行为准，不沿用历史检查状态。

## 编码约定

- 遵循 `.eslintrc.js`、`.prettierrc.js` 和 `tsconfig.json`：TypeScript strict 模式、2 空格、单引号、无分号、100 字符行宽、ES5 尾逗号。
- Vue 组件使用 `.vue`，入口和模块优先使用 TypeScript；Vite 配置使用 ESM `vite.config.mts`，其余配置保持现有 CommonJS 风格。
- 优先使用 `@/` 指向 `src/`；新增 Vite 别名时同步检查 TypeScript `paths`。
- 保持页面入口边界：页面专属代码留在对应 `src/pages/<page>/`，共享请求、样式和工具放入现有公共目录。
- 不提交构建产物、依赖目录或无关格式化改动。

## 验证要求

- 修改 Vue/TypeScript/配置后至少运行 `npm run lint`、类型检查和受影响测试；涉及打包、入口、依赖、样式或 Vite 配置时再运行 `npm run build`（已包含类型检查）。
- `tests/unit/example.spec.ts` 覆盖入口、路由、攻略 Tab、工作台基础交互与 Markdown 安全；`ai-workbench-model.spec.ts` 覆盖本地分析、持久化与导出，`ai-workbench.spec.ts` 覆盖工作台会话和消息交互。应用单测范围由 `vite.config.mts` 的 `tests/unit/**/*.spec.{js,ts}` 限定，环境为 jsdom，初始化文件为 `tests/setup.js`。
- 修改 `qa-codebear-unverified-20260918` 时运行其 README 中的 `node --test test/math.test.js`。
- 报告每条命令的真实结果；已知失败必须说明具体原因，不能用其他通过的检查替代。
- 提交前检查 Git 状态和限定路径差异，保留工作区中与当前任务无关的已有改动。
