# 大道攻略

基于 Vue 3、TypeScript、Vue Router 4、Vant 4 和 Vite 的移动端攻略站点。当前包含入口页和攻略页；管理员登录及管理路由保持关闭。

## 开发环境

- Node.js 22.12+（22.x）或 24.x，使用 npm 和仓库中的 `package-lock.json`。
- 安装或切换分支后运行 `npm ci`，不要混用其他包管理器的锁文件。
- Vue 3 不支持 IE 11、Android 4.4 等缺少原生 Proxy 的旧浏览器。

```bash
npm ci
npm run dev        # Vite 开发服务，默认 http://localhost:5173/
npm run lint       # ESLint 检查，不自动改写文件
npm run typecheck  # vue-tsc 检查 TypeScript 和 Vue 组件类型
npm run test:unit  # Vue Test Utils 2 + Vitest（jsdom）回归测试
npm run build      # 先检查类型，再由 Vite 构建到 dist/
npm run preview    # 本地预览 dist/，默认 http://localhost:4173/
```

## 目录与路由

- `index.html`：Vite 的 HTML 入口，通过模块脚本加载 `src/pages/index/index.ts`。
- `vite.config.mts`：Vue 插件、别名、开发代理、构建与 Vitest 配置；自动发现根目录 `*.html` 作为多页面构建入口。新增页面时创建根目录 `<page>.html`，引用 `src/pages/<page>/index.ts`，访问 `/<page>.html`。
- `src/pages/index/router/`：使用 Hash 路由，避免静态托管需要服务端路由回退。
- `/#/`：攻略入口；`/#/index`：攻略正文；`/#/ai-workbench`：AI 工作台。
- `/#/index?section=lssm`：直接打开指定攻略章节；非法章节回退到属性说明。
- `src/common/vant-require.ts`：按需注册 Vant 组件并引入相应样式。
- `src/styles/vant.less`：Vant 4 CSS 变量主题覆盖，保留现有 Less 与 rem 适配。
- `tests/unit/`：真实按钮点击、路由导航、Tab 切换和 Markdown 安全渲染测试。

开发环境保留 `/api` 代理；生产环境的 API 服务需要单独配置，当前攻略展示不依赖接口。`VConsole` 仅在 `import.meta.env.DEV` 为真时动态加载。客户端环境变量使用 `import.meta.env.VITE_*`，不要在其中存放密钥。

生产构建使用相对资源路径 `./`，支持静态站点子目录部署。`npm run preview` 仅用于本地验证，不是生产服务器。

## AI 工作台（完整前端版）

工作台使用本地规则和站内攻略，不接真实模型、不配置 API Key，也不发送对话、档案或反馈到外部服务。桌面端展示会话侧栏，移动端通过“会话列表”展开。

- **会话管理**：新建、自动标题、重命名、按标题或消息搜索、切换、确认删除；自动保存会话、各自的草稿、场景、回答长度和当前会话。
- **角色档案**：境界、流派、灵兽、周期预算、当前配置（方案 A）和目标配置（方案 B）；所有会话共享，修改只影响之后的回答。
- **本地分析**：结论、角色诊断、依据、行动清单、七天安排；同名数值支持万、亿、百分比并列出目标差距。示例：`攻击 100万，敏捷 1200，暴击 50%`。差距顺序不是实战收益排名，不会计算完整伤害、胜率或精确充值回报。
- **消息操作**：停止生成、重新回答、编辑并重发、单条删除、点赞/点踩及文字反馈、复制回答/完整会话、导出 Markdown、后续追问、简洁/标准/详细回答。
- **编辑与删除边界**：编辑重发会替换该问题并移除之后的消息，发送前会提示；删除单条问题只删该条，已有回答标记原问题已删除。切换会话、清空或离开页面会取消待完成回复。
- **知识库引用**：覆盖现有 7 个攻略章节，回答可点击来源核对原文。没有覆盖的信息会提示不确定，历史攻略仍需游戏内核实。

数据保存于当前浏览器、当前站点的 `localStorage`（`ai-workbench-state-v2`），不跨设备同步。损坏记录会被跳过；空间不足或权限受限时显示保存失败提示，仍能临时使用。清理站点数据会丢失会话与档案，请定期导出，不要在档案中填入密码、密钥等敏感内容。反馈仅作本地标记，不会训练或改进真实模型。

页面模块位于 `src/pages/index/ai-workbench/`，会话状态、本地分析、持久化校验和知识库分别维护；`tests/unit/ai-workbench*.spec.ts` 覆盖这些模块与完整交互。

## 知阅 · AI 图书管理（纯前端）

启动 `npm run dev` 后访问 **http://localhost:5173/library.html#/**，或从原首页的「知阅 · AI 图书管理」进入。生产环境运行 `npm run build`，把整个 `dist/` 部署到静态站点；也可通过 `npm run preview` 在 `http://localhost:4173/library.html#/` 预览。不要直接双击 HTML。入口及 Hash 路由兼容静态子目录，原攻略和工作台不变。

- **总览**：实时馆藏/库存/借阅/逾期统计，未来 7 个本地日历日（含今天与第 7 天）的到期提醒及快捷入口，近 30 天借还趋势、分类分布和可借书单。
- **图书**：搜索、分类与库存筛选、排序、分页、卡片/表格切换；录入、编辑、详情、删除/归档与显式采纳的分类建议。ISBN 可选，填写时校验 ISBN-10/13 与规范化唯一性。
- **读者与借还**：读者编号唯一，支持启停用和历史查询；默认借期 14 天，未逾期记录允许续借一次、延长 14 天；归还需确认。应还日当天不逾期，借阅页可按“7 日内到期”筛选并通过 `status=due-soon` 直达。有未归还记录的图书禁止删除/归档，有历史的数据不级联删除。
- **本地模拟助手**：基于馆藏元数据、关键词和同义词确定性检索与推荐，支持主题、分类和可借过滤、馆藏统计；不是大模型，不能联网或进行任意推理。对不支持的筛选明确提示，不生成评分或外部书目事实，不代替业务操作。输入最多 500 字，保留最近 80 条消息，文本不作为 HTML 执行。
- **数据管理**：导出完整 JSON，导入先校验再确认整体替换（不是合并），输入“重置”后可恢复演示数据；另可分别导出馆藏、读者与借阅 CSV。CSV 使用 UTF-8 BOM 和 CRLF，防护公式注入；读者 CSV 不含备注，借阅 CSV 不含助手会话。首次包含 24 本图书、10 位虚构读者及多状态借阅；版本相关出版社/ISBN 未知时留空，不伪造书目信息。

数据仅保存在此浏览器的 `ai-library-state-v1`，与原工作台的 `ai-workbench-state-v2` 隔离；不接后端、不配置 API Key、不上传数据、不使用远程封面或字体、无账号权限、无跨设备同步。**仅适合单标签页使用**，多标签页同时编辑可能覆盖。清理浏览器或退出隐私模式可能丢失数据，请定期导出。CSV 和 JSON 备份都可能包含读者个人信息；CSV 不是加密备份，请妥善保管、勿公开分享。

损坏或不支持版本的存储不会被启动过程静默覆盖，页面以空白临时库提供操作，并提示从「数据与备份」显式导入或重置。存储权限/容量错误保留内存操作，但明确提示未持久保存。备份最多 4 MB、1000 本书、1000 位读者、5000 笔借阅和 80 条消息；任何校验失败都不部分替换数据。

代码位于 `src/pages/library/`；新入口不加载旧站 `autoRem`。验证使用 `npm run lint`、`npm run test:unit`、`npm run build`（含类型检查）。领域、存储、AI 和界面回归见 `tests/unit/library-*.spec.ts`。

## 构建与迁移说明

- 使用 `createApp`、Vue Router 4 和 Vant 4，不使用 Vue 2 兼容运行时。
- Vue 与 `@vue/compiler-sfc` 固定为相同版本，删除 Vue 2 编译器、装饰器及旧 polyfill。
- 使用 Vite 8 和官方 Vue 插件，移除 Vue CLI / webpack / Babel 配置及相关依赖，保留 `dev`、`build`、`lint` 和 `test:unit` 命令。
- `MarkdownViewer` 继续通过 DOMPurify 净化 HTML，原有安全整改不变。
- 原有交互与安全用例由 Vitest 运行；`tests/setup.js` 提供 Vant 所需的动画帧 API。独立 `qa-codebear-unverified-20260918/` 验收样例不纳入应用单测。
- Vite 只负责转译，类型检查由 `vue-tsc` 执行并作为构建前置检查；Less、PostCSS 和 rem 配置继续生效。

不要提交 `dist/`、`node_modules/`、本地环境凭据或运行状态文件。
