# Code Bear 任务执行实测：是否做对，为什么慢

2026-11-25，在现有工作区 `lh0614.github.io` 的同一场真实桌面对话中，让 Code Bear 先按 [PRD](./prd.html) 和 [交互原型](./prototype.html) 实现「启航台」，然后依据实际操作中复现的问题返工，并追加筛选需求。客户端 `feature-youhua` 连接本机服务端。下文按用户收到的可用结果评判，由独立 Chrome 和终端复核。

## 一、Code Bear 有没有准确完成用户的任务？

**首轮未达到交付要求。** 四个页面能打开，初始数据正确，代码可构建，3 个单测通过。但执行者能越过审批所依赖的检查，审批者无法完整审核豁免，用户在手机上也无法正常阅读页面。这些要求在首轮 PRD、原型和指令中均已给出。

**第二轮经具体复现步骤纠正后，核心业务流程完成，新增筛选做对了。** 独立 Chrome 跑通从阻断、申请豁免、驳回、重新申请、批准、确认发布到回滚的完整流程。最终仍有两处用户可感知的问题：小屏定位目标停在屏外，以及升级后看不到首轮已保存的工作。没有把“回合完成”或“单测全绿”作为整项任务通过的依据。

| 用户要完成的事 | 首轮实际交付 | 同会话纠正后的实测 |
|---|---|---|
| 按原型交付可在桌面和手机上使用的四个页面 | 四页及初始指标正确。共享 PostCSS 将根字号缩到 2.56 px，桌面和手机内容仅约 192 px 宽 | 1440 和 390 px 的根字号均为 16 px，无横向溢出。**遗留**：在 390 × 844 窗口点击总览的 T06，目标虽高亮却停在 y=889–974 px，需用户自行向下寻找 |
| 验收之间有依赖，关键项必须有证据 | T02 未通过时能通过 T03，T02 空白证据可过，T04 已通过时仍可撤回 T01。错误状态刷新后保留 | 三类操作均被拦截。新增「只看当前可处理」默认关闭，开启仅见 T02、T06。T02 通过后 T03 自动出现，搜索和状态筛选可叠加 |
| 执行者申请、审批者审核、确认后发布并冻结 | 申请后风险仍显示开放，缺少批准或驳回入口。发布缺确认，发布后清单仍可编辑 | 角色限制、拒绝与再申请、取消及确认发布、冻结、非空原因回滚和刷新恢复均通过 |
| 保存工作并能在异常后恢复 | 深度校验接受非法字段和空任务数组。合法的普通保存可覆盖此前损坏的存档 | 当前版本的 4 类损坏数据均保留原文，取消重置有效，显式确认后恢复。实际注入配额错误后无虚构状态或审计。**遗留**：用首轮实际构建把 T02 存成已通过，再用第二轮打开同一份档案。v2 字节仍在，但界面显示 T02 进行中、证据为空，且无升级提示 |
| 核对谁做了什么，并交付完整 CSV | 审计缺少明确目标和角色筛选。CSV 混入两行风险，缺少关键性与前置编号，公式文本未处理 | 实际操作产生的 T02、R01 活动可按角色和动作组合筛选。导出可解析出全部 6 项检查，含逗号、引号、换行和公式前缀的证据均通过验证 |

**Code Bear 对自己执行结果的描述也需要核对。** 首轮最终答复披露没有做浏览器验收，但将全仓 lint 问题归因于既有格式。运行前基线为 0 错误、97 警告，首轮中间快照确有一项来自新增 App.vue 的空白字符错误，后续已修正。第二轮仍明确披露沙箱中的 Vitest 进程退出异常，以及 Chrome 验收待做。独立终端对最终源码运行全仓 **140 个测试，全部通过**，含类型检查的生产构建成功，lint 恢复到基线。四个深链接均从构建产物实际打开。

[首轮浏览器复现](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/snapshot-1795575765303/snapshot.json) · [第二轮 11 组主流程实测](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/acceptance-1795576869829/results.json) · [审计与移动定位](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/app-08-09-1795576988873.json) · [存储故障及升级复现](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/storage-acceptance-1795577355447.json) · [首轮最终答复](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/assistant-r1.txt) · [第二轮最终答复](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/assistant-r2.txt) · [最终测试](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/final-unit.log) · [构建](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/final-built.log) · [最终 lint](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/final-lint.log) · [工作区核对](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/final-workspace.json)

## 二、为什么用户等了这么久？

**首轮的主因是模型等待。第二轮单次响应头已经快得多，但连续调用 57 次、长时间流式输出、工具失败后的往返和一次授权等待，仍把整轮拉到 11 分钟。** 用户得到经浏览器验证的核心流程，经历了两次执行和一次返工。两轮执行时间合计 **33 分 51 秒**，不含轮间间隔与独立验收。

| 同口径观测 | 首轮，实现项目 | 第二轮，纠错并追加筛选 |
|---|---:|---:|
| 回合总耗时 | 22 分 48 秒 | 11 分 03 秒 |
| 首次工具执行 / 首次文件修改 | 35 秒 / 2 分 56 秒 | 7.7 秒 / 3 分 24 秒 |
| 客户端记录的模型等待 / 流式阶段 | 18 分 47 秒 / 1 分 15 秒 | 2 分 21 秒 / 4 分 51 秒 |
| 上游物理请求及响应头中位数 | 25 次全成功 / 23.249 秒 | 57 次全成功 / 1.525 秒 |
| 工具终态 / 失败次数 | 43 / 14 | 65 / 12 |
| 上下文压缩 | 83.853 秒 | 15.907 秒 |

- **模型段的慢有两种。** 首轮模型等待占整轮约 82%。连续两次请求分别等了 121.188 和 120.661 秒才收到响应头。另一次请求在 29.200 秒收到响应头、15 毫秒后收到首个响应体字节，之后又流了约 87.4 秒。曾根据进行中的空字段初判为持续未收到正文，终态记录纠正了这一判断。日志未提供供应方内部排队与推理的拆分。首轮渠道排队中位数为 17 毫秒，最长 36 毫秒。
- **“用户看不到进展”需结合桌面回放判断。** 第二轮结束后，同一会话显示两段压缩摘要和一条最终答复，可见用户气泡数为零。测试观察程序最初因此漏收最终答复，按会话核验后找回 1,306 字符及待验证标记。将此现象记录为界面展示与观测限制，未据此推断历史内容丢失，也未据此延长回合耗时。[桌面采样](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/assistant-r2-capture.json)

### 工具与收尾专项归因

逐条对齐了两轮 26 条失败工具回执、实际命令输出、验证记录和文件写入前后的摘要。下表的次数按工具调用计。同一调用可能同时遇到沙箱权限和真实断言错误。[逐调用脱敏证据与收尾计时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/tool-closeout-forensics.json)

| 故障位置 | 第一轮，14 次 | 第二轮，12 次 |
|---|---|---|
| 模型调用工具、工具预检 | 读取历史输出 3 次在执行前被拒：两次要读 40,000 或 45,000 字符，工具上限为 32,768。一次输出引用只有 63 位，要求 64 位。ValidationRun 又有两次未启动，一次多传不支持的字段，一次命令以 PATH 赋值开头、验证器无法识别 | Read 的起始行 255 大于结束行 40，执行前被拒。另一次 Shell 用通配文件名查构建产物，被路径规则拦截。换成确切文件名后的另一条 grep 查询确有成功读到 CSS，整条命令因零匹配返回 1，页面根字号其实已正确生成。三项共 3 次 |
| 项目代码或测试确有错误 | 新增 App.vue 存在一处非法空白字符，全仓 lint、局部 lint、自动修复 3 次均返回 1。显式编辑后局部检查通过 | 新写的界面测试对 `wrapper.get(...)` 的结果调用 `.exists()`，类型检查返回 2。改用 `find` 后通过。另外一次 Vitest 把初始通过数期望为 1/6，PRD 和页面均为 3/6，修正后该组 6/6 通过。这次断言失败计在下面的 8 次 Vitest 中 |
| npm 进程环境 | 3 次构建尝试返回 127。两次已进入仓库 build 脚本，但其中嵌套的 npm 在子 shell 的 PATH 找不到。另一次设置 PATH 后连裸 npm 也未启动。Unix 绑定运行器通过 Node 和 npm CLI 文件启动外层命令，快照里没有同名的顶层 npm 启动器。直接运行本地 Vite 和独立终端的完整构建成功 | 最终直接执行本地 vue-tsc、Vite 成功 |
| Vitest 在 macOS 沙箱中退出 | 3 次。两次 3/3 断言通过，仍遇到上级目录的 package.json 读取权限错误与 fork worker 结束超时。还有一次使用当前 Vitest 5 不认识的参数，直接退出 | 8 次 Vitest 合计 **83.400 秒**。八次均出现祖先目录 package.json 读取 EPERM。七次 fork 模式另有 kill EPERM 和 worker 收尾超时，每次约 11–13 秒，其中一次还存在上面的真实断言错误。threads 模式的 16/16 断言通过，耗时 1.422 秒，进程仍返回 1 |

Vitest 在查找包作用域时逐级探测父目录，访问拒绝与文件不存在走不同分支。macOS 工具沙箱仅允许进程给自身发信号，与日志中父进程清理 fork worker 时的 `kill EPERM` 一致。当前安装的 Vitest 给 worker 清理设置了 10 秒超时，能解释默认 fork 模式多次出现的长尾。第二轮有时长的 10 条失败工具回执累计 87.121 秒，Vitest 占其中 83.400 秒。另有 2 条在执行前拒绝，未记录执行时长。这是逐次累计口径。[包作用域查找](/Users/liuhan/Documents/mygit/lh0614.github.io/node_modules/vitest/dist/chunks/nativeModuleRunner.jwZPY3dg.js:646) · [macOS 信号规则](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/packages/engine-runtime-adapter/macos-sandbox-broker.js:358) · [worker 超时](/Users/liuhan/Documents/mygit/lh0614.github.io/node_modules/vitest/dist/config.cjs:63) · [npm 运行器布局](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/policy/shell.rs:756)

另有一次工具执行成功，但观察到明显等待。读取 PRD 前的本地 wc 与 ls 组合命令被标记为 `HIGH_IMPACT_ACTION`，等待确认 46.016 秒，实际子进程约 28 毫秒。授权等待包含测试端发现提示和点击的时间，单独计量。

**首轮为何收不了尾。** Engine 按工具名、完整命令文本和工作目录分别保存验证状态。末次收尾前，局部 ESLint 已通过，早期 typecheck 因后续编辑过期，但仍有 7 个不同的失败命令键，包括全仓 lint、两种 npm 构建调用、npm 测试、两种直接 Vitest 调用和 eslint --fix。带管道的 Vite 构建没有形成独立构建凭据。任一检查处于 failed 或 not_run 即触发 FAILED_VALIDATION，且优先于检查过期。用户能看到后来的成功命令，Engine 仍在等待原检查闭环。[按命令归并验证](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/engine/validation_projection.rs:121) · [失败优先判定](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/engine/completion_validation.rs:530)

**第二轮为何重跑通过也收不了尾。** Engine 先检查测试文件的变更是否有用户授权、是否能追溯到记录过的修改。11:20:29，Shell 执行 `eslint --fix` 并返回 0。它被记为静态检查，却实际改写了两份测试文件。比如 model 测试在 Write 后记录的摘要为 `24b8d121…`，下一次 Edit 的修改前摘要已经是 `f64d4389…`。两个摘要之间没有 ESLint 写入检查点。取当时 Write 封存的两份文件逐一运行只读 ESLint --fix-dry-run，两份结果的完整 SHA-256 均与下一次真实读取或编辑的文件完全一致，坐实了格式化造成这段差异。另一方面，用户原文写的是“新增要求”和“新增或更新聚焦回归测试”，没有命中该分支列举的需求变更和修改测试措辞。把当时的文件摘要、读取顺序和代码规则对照，可以重建出已有测试的写入记录不连续、新测试的修改授权未被识别两条路径。收尾事件本身只保存了统一错误码 TEST_CONTRACT_CHANGED。重跑绿灯不会补上以前缺失的写入记录，错误码也不能证明测试断言被削弱。[逐次收尾与摘要复验](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/finish-gate-forensics.json) · [授权识别](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/engine/test_integrity.rs:377) · [前后摘要连续性](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/session/file_history.rs:765) · [测试完整性判定](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/engine/test_integrity.rs:738)

| 从第一次收尾检查失败到第三次 | 首轮 FAILED_VALIDATION | 第二轮 TEST_CONTRACT_CHANGED |
|---|---:|---:|
| 等待结果的实际区间 | 164.717 秒 | 82.637 秒 |
| 三次完成检查本身的记录用时合计 | 1.320 秒 | 0.072 秒 |
| 区间内上游物理模型请求 | 3 次，共 144.365 秒（约 88%） | 11 次，共 45.820 秒（约 55%） |

Engine 最多两次把任务退回模型纠正。每次纠正还可能包含多次工具与模型往返，两轮最终都以 VERIFICATION_PENDING 结束。表内上游请求在各自区间中互不重叠，其余时间还包含工具和编排，不能全部计为校验耗时。[重试与待验证终态](/Users/liuhan/.codex/worktrees/feature-youhua/codebear-front/codebear-engine/src/engine.rs:10587)

**样本与计时口径。** 11 月 18–24 日的生产样本有 284 次已受理操作，262 次属于多轮会话，84 次至少启动 15 个工具。带工具回合的中位数为 13 次工具执行和 8 次模型请求。本次覆盖其中较重的现有项目、多文件、追加需求和验证返工场景。首轮选择红熊-SG6，上游为 gpt-6-astra。第二轮选择 deepseek-v4.1，上游为 deepseek-v4.1-flash。两轮工作量和上下文不同，不能据此对模型做速度排名。表中压缩、模型、授权、工具等观测有重叠，跨层耗时不直接相加。

首轮操作号为 `2e5243e6-336f-40f6-8bb3-66f152dfbc75`，第二轮为 `b073d4b9-4eb7-44c6-9c51-54b03865d65d`。[首轮链路与逐请求计时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/backend-r1-20261125.json) · [第二轮链路与逐请求计时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/backend-r2-20261125.json)

## 11 月 25 日工具与收尾修复复测

### 任务是否准确

- 在本项目的真实 Vitest 上复测。沙箱内的首次运行遇到权限限制，Host 发出一次明确的用户授权请求。测试端选择允许后，本机重跑同一条命令，14 项断言全部通过，退出码为 0。另用仓库自带命令分别验证允许、拒绝和取消。允许共启动两次进程，拒绝和取消均只启动原来的一次。拒绝后模型改为显式请求同一命令的本机权限，也没有再次弹卡。[Vitest 进程回执](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/native-permission-vitest-smoke.json) · [授权三条分支](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/native-retry-repeat-denial.log)
- 同回合第一次选择「允许一次」后，若文件已经修改且确需再次运行同一检查，后一次会独立询问。实测第二次选择允许或拒绝均各收到一张新卡。第二次拒绝后，只有沙箱尝试启动，本机命令未启动。[授权后修改文件再验证](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/retry-after-edit-current.log)
- 使用实际 ESLint 在临时项目复现两轮交付。逐轮回执显示，第一轮新旧版本均正常完成。第二轮的 9 次工具调用在新旧版本均完成，旧版随后发起 2 次收尾纠正并停在待验证，新版 0 次纠正且正常完成。两轮正常收尾数从 1/2 变为 2/2。检查记录能追溯到 ESLint 改写的两份测试文件。“新增或更新聚焦回归测试”的用户授权已被识别。另一次特意从工具外改动测试，即便随后 npm test 通过，完成检查仍提示测试内容有未解释的修改。[旧版回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/engine-r2-format-smoke-before.json) · [新版与反例](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/engine-r2-format-smoke-after.json)
- 使用真实 npm 执行 build 脚本，脚本内部再调用 npm run typecheck。子进程的 Node 与 npm CLI 都来自同一个沙箱运行目录，命令在一次沙箱调用内通过。[嵌套 npm 回执](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/nested-npm-sandbox.json)

### 为什么耗时慢

- 从两份桌面会话日志中匹配相同的盘点命令，按工具请求至工具完成的时间戳计算。旧版 46.563 秒，新版 2.221 秒，少等 44.342 秒，耗时下降 95.23%。其中授权等待从 46.016 秒降到 0；Engine 单独记录的工具执行段从 0.466 秒变为 2.144 秒。这里各取一次实际执行，旧版等待包含测试端看到卡片并点击的时间。[历史授权审计](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/backend-r2-20261125.json) · [修复后的桌面回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/desktop-inventory.json)
- 默认权限下逐字回放旧版的 PRD 盘点命令。权限层曾把目录操作数结尾的斜杠当成递归删除，使只读命令得到最高影响标记。旧版需要一次人工确认，新版在工作区沙箱内成功执行，授权卡和收尾纠正均为零。[旧版授权](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/engine-inventory-before.json) · [新版收尾](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/engine-inventory-after.json)
- 完成检查会复用同一范围、同一产物版本上已经通过的等价命令。旧 Vitest 探测使用了本版本不支持的 worker 参数，若同一套测试随后成功运行，该次探测可以关闭。执行仍失败的完整构建、过期的类型检查或实际失败的断言会继续显示缺口。纠正后产物和核验事实都没有变化时，Engine 直接返回具体待验证原因。
- 原样本的 ESLint 两轮复现现在均为零次收尾纠正。Vitest 复测的首次沙箱尝试耗时 1.171 秒，由用户授权接续同一次工具调用。该验证显式使用 threads 模式。生产样本的 fork 清理等待和真实模型的响应头等待仍需分别计量。
- 项目内用通配文件名读取原型 CSS、JS 的复合查询在沙箱中一次运行完成，授权请求为零。[通配路径的实际运行](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/native-compound-glob-smoke.json)

原首轮命令也已按原参数执行。默认 fork 模式的 `npm run test:unit -- tests/unit/release-gate-model.spec.ts` 首次沙箱失败耗时 24.109 秒，授权后 14/14 通过。该首轮进程的退出等待仍然存在。对同一命令使用沙箱无法绑定的单层 env 包装时，Engine 在进程启动前就弹卡，允许时共启动一次，拒绝时零次。[原命令](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/npm-vitest-targeted.json) · [启动前允许](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/env-npm-vitest-preflight.json) · [启动前拒绝](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/env-npm-vitest-preflight-denial.json)

使用真实桌面和 deepseek-v4.1 在默认「请求批准」模式下另做了一次只读回放，服务端为本地 3050。引擎回合耗时 10.067 秒，其中两次模型请求分别为 5.077 秒和 2.329 秒，Shell 为 2.144 秒，授权等待为 0。四个文件的行数为 339、35、308、75，合计 757，目录清单与本机一致。对比回合前后的 157 个 Git 已跟踪或未忽略的项目文件，清单及内容摘要一致。该回放只覆盖盘点步骤。以上其他控制实验均使用本地确定性模型响应驱动真实工具，实测平台为 macOS arm64。完整 PRD 的修复后真实模型整轮耗时仍无可同比数据。[真实桌面、授权审计与模型耗时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/desktop-inventory.json)

最终本地桌面实例已载入 feature-youhua 的 5.12.0 Release Engine，本地服务端 ready 检查返回 ok。正式构建的文件摘要与实际运行的 worker 一致。[实例核验](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/desktop-release-ready.json)

回归中 Rust 核心库的 1,827 项通过，另外覆盖了新加的并发授权与修改后再授权。全量 Node 有 3 个初始失败项，其中一个测试把后台记忆接口错计为模型请求，另两个在构建期间挑到了过期引擎。校正后分别用新引擎复跑通过。协议恢复集成在并发复跑期间另一次出现回合顺序不符，同一二进制隔离复跑通过，原次失败日志未记录首个失败子码。Rust 集成中更新了与新授权、收尾规则冲突的旧期望，另为离线 Go 检查提供了临时工具链，初始红项均定向通过。macOS Intel、Windows x64 交叉检查通过，两者的真机交互未测。严格 Clippy 仍报告该分支既有的 Windows 输出与 PDF 代码警告。[Node 原始结果](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/node-tests-with-engine.log) · [协议恢复复跑](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/eval-real-debug-recovery-isolated.log) · [收尾集成复跑](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/execution-reliability-contract.log) · [严格静态检查](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/strict-clippy-current.log)

### 首轮模型等待能优化多少

Engine 的 24 次主请求累计等待首个正文、推理或可用工具调用 1,126.994 秒。桌面网关在这 24 次请求中记录的响应头时间合计 870.503 秒，约占 77.2%。响应头至首个可用事件等其余时间约 256.491 秒。另一次独立摘要请求不在该分母内。含独立摘要的 25 次 Relay 请求在本地渠道队列合计等待 0.415 秒。这 25 次物理请求的准入阶段合计 20.691 秒，其中 16 次前置分类合计 19.083 秒。

首次收尾未通过后，最后三次主请求的首事件等待分别为 28.730、66.808、29.957 秒，合计 125.495 秒，约占整轮模型等待的 11.1%。这个数字衡量收尾相关等待的规模，实际可减少多少取决于当时是否还有有效纠正工作。两个写入 App.vue 和 styles.css 的请求从桌面网关收到响应头到首个可用工具调用分别经过 81.416、71.444 秒，均包含生成文件内容的时间。后续可以分别考察重复调用数、同模型渠道响应头的慢请求、写文件参数的生成进度，保留真实产物验收作为对照。[逐请求测量摘要](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/repair/model-wait-breakdown.json) · [服务端原始计时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/backend-r1-20261125.json)

## 11 月 25 日减少模型往返的对照

### 读取需求和原型

历史首轮用 InspectAttachment 读了四份文本材料。原始回执在顶层和唯一文本块中各放了一遍正文，随后触发通用摘要。新版引擎只向模型发送一份相同正文，保留原件引用、覆盖范围和续页信息。显式要求读取时，一份回执最多使用 24 KiB，同批可额外使用的空间合计最多 48 KiB，临近上下文上限时进一步收紧。

在同一桌面 Host、同一组四份文件和同一个固定分页策略下，独立校验了 52,013 字节原文。首次读到完整正文的文件由 0/4 提升至 4/4。首次回执总量增加 42,188 字节。直到全部原文校验一致，旧版需要 4 次模型端 HTTP 请求和 5 次额外回读，新版需要 2 次模型端请求，额外回读为 0。累计工具回执由 128,484 字节降至 56,648 字节。此处使用本地固定响应并关闭自动上下文压缩，用于测量获取相同内容需要的往返次数。[逐文件内容和请求数核对](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/attachment-receipt-comparison.json)

### 选择验证命令和区分写入耗时

在没有已批准 Plan 的普通开发任务里，模型现在能在回合开始时看到项目清单中声明的检查入口。本次项目有四个，分别是 typecheck、lint、test:unit 和 build。验证请求的 PATH 前缀无法在结构化工具中执行时，同一批里每个可纠正步骤都会收到匹配的建议，包含原测试过滤参数。只有真实执行才生成验证记录。需保留指定环境的步骤可继续使用原命令走 Shell 授权路径。

新版会话在首个工具准备信号到达时记录时间，再按同一个调用 ID 记录到参数就绪的用时。重试时清空未完成的配对。这样可以从模型流中区分生成写入内容和本机工具执行，同时沿用历史首个有效事件的口径。

### 同一完整开发任务的真实桌面对照

两套独立桌面都使用本地 develop 服务端、红熊-SG6、low，以及相同的原始工程、依赖和提示。初始清单中的 141 份现存文件摘要相同，3 条缺失路径也一致。下列结果比较优化前的正式引擎和第一版优化引擎。每版各跑一次，计时从桌面实际发送到引擎持久化终态。

| 指标 | 优化前 | 第一版优化 | 这两次实跑的差值 |
|---|---:|---:|---:|
| 用户等待整轮完成 | 32 分 34.735 秒 | 25 分 40.520 秒 | 少 6 分 54.215 秒（21.2%） |
| 主模型请求 | 30 | 24 | 少 6 次（20.0%） |
| 到首个正文、推理或可用工具的累计等待 | 26 分 39.152 秒 | 19 分 36.772 秒 | 少 7 分 02.380 秒（26.4%） |
| 服务端到上游响应头的累计时间 | 20 分 19.326 秒 | 14 分 03.400 秒 | 少 6 分 15.926 秒（30.8%） |
| 本地渠道排队合计 | 0.644 秒 | 0.355 秒 | 少 0.289 秒 |

两组都用普通 Read 读需求，均补了 PRD 和原型 JS 的第 201 行以后。第一版优化从第一次验收就实际执行了四个项目检查。优化前第一次尝试类型检查时遇到 PATH 写法拦截。上游单次响应头中位数也从 40.67 秒变为 30.00 秒。模型选用的工具、生成的代码及其错误都发生了变化，这组对照无法把每一秒改善都归因到本地改动。历史的 18 分 47 秒来自另一轮运行，此处另立基线。[引擎计时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/model-latency-optimization/paired-engine-timings.json) · [优化前上游日志汇总](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/paired-a-relay-timings.json) · [优化后上游日志汇总](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/paired-b-relay-timings.json)

新版第 6 次主模型请求用时约 35 秒才收到响应头，约 96 秒收到第一个工具准备信号。之后又等 34.851 秒才收齐该次 Write 的参数，写文件执行耗时 25 毫秒。两个指标用同一引擎时钟、按同一调用 ID 关联。两组中都出现 Vitest 在 macOS 沙箱内通过断言后退出 1 的问题，触发了额外模型往返和参数尝试。

### 端到端速度与业务正确性

同口径的 20 项独立 Chrome 验收中，优化前实际通过 14 项、失败 6 项。第一版优化生成的项目通过 1 项、实际失败 11 项，其余 8 项因前置写入失败而无法抵达。在第一版优化生成的界面，填写非空证据并操作 T02 时抛出 DataCloneError，刷新后修改消失。390px 窗口内总览标题实测 4.352px，优化前为 27.2px。两份都能阻止直接提交空证据，也能导出种子档案中的六行检查。两份都通过了独立生产构建。

两次模型任务均连接了本地浏览器能力，均未调用它或启动浏览器预览，最终回复都承认未做实际浏览器验收。第一版优化的任务虽更快结束，按完整 PRD 衡量并未更快交付正确功能。[20 项逐一对照及 Chrome 证据](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/browser-comparison.md) · [工具可用性与实际调用](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/browser-capability-audit.json)

### 从对照中新发现的测试进程问题

第一版优化的两轮聚焦复现使用同一个 npm 子命令。Vitest 默认 forks 在关闭子进程时收到 EPERM，切换 threads 后又在向授权工程外探测父级 package.json 时收到 EPERM；两次均有两条断言通过，实际退出码均为 1。模型因此改试参数，曾尝试当前版本已经移除的选项，后来改用直接启动 Vitest 并取得了一次明确的本机授权。

最终修复允许 macOS 沙箱进程向自己的子进程发信号。对已经绑定到安装目录的 npm 项目脚本，授权根外的祖先 package.json 探测返回 ENOENT，文件内容继续受保护；项目内和明确获准的父清单仍可读。对其他确实需要用户授权的失败，匹配当前已安装 npm 的完整绝对路径和裸 npm 走相同的单次请求流程。Vitest 的完整彩色报告现在可以分别记录断言数和进程退出结果。本地浏览器工具也提示在用户要求交互验收时实际运行流程，并对持久化执行修改、刷新、回读。[原命令、失败断言及范围边界的独立验证](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/macos-worker-sandbox-vitest.json)

同一个桌面用户再用相同产物、相同 Vitest 依赖、相同两个子命令做单独对照。每组均发起 2 次真实模型请求，执行 1 次 ValidationRun，均未触发授权。修改前两个子步骤分别耗时 34.347 和 6.860 秒，二者都报告 2 个断言通过，但退出码均为 1；修改后分别为 7.380 和 5.083 秒，两次断言均为 2/2，退出码均为 0。子步骤时长合计 41.207→12.463 秒，减少 28.744 秒（69.8%）。从桌面实际提交到终态 132.524→70.221 秒，减少 62.303 秒（47.0%）。两次模型交互耗时有波动。[优化前桌面短回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/focused-replay/b/evidence/summary.json) · [最终版桌面短回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/focused-replay/c/evidence/summary.json)

对仍需本机权限的绝对路径 npm 命令，正式版本另以独立临时文件复现。沙箱失败后弹出绑定原命令的一次性用户授权卡；同意时只重跑失败子步骤，已通过的同批检查只执行一次。拒绝时保留真实失败，实际执行次数仍是最初沙箱内的一次。[批准与拒绝两条实测记录](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/absolute-npm-step-authorization.json)

另一个场景是模型自行生成的 PATH 前缀。真实整题中，旧流程先告诉模型结构化沙箱无法启动该命令，再由模型发一次同命令的本机授权请求。后续精确补丁仅对当前实际选中的 npm、Node 安装目录和单条本地检查直接出卡。授权显示并执行原字符串与原工作目录。相同桌面和固定响应模型回放中，模型请求由 3 次降为 2 次，工具调用由 2 次降为 1 次；同意后执行一次，拒绝后零次。这个补丁在第三次完整任务启动之后完成，独立核验，不叠加估算整题节省时间。[原始命令与两版授权对照](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/pinned-path-shell-approval.json)

### 第三次完整开发任务

第三组从同一原始工程再次生成应用，包含 Vitest 沙箱、断言计数、绝对 npm 授权和浏览器操作说明的改动。完成耗时 30 分 49.230 秒，比优化前少 1 分 45.505 秒（5.4%），比中间版多 5 分 08.710 秒。首个有效模型事件的累计等待从优化前的 26 分 39.152 秒降至 23 分 33.490 秒，少 3 分 05.662 秒（11.6%）。实际主模型请求从 30 次增至 41 次。三组各跑一次，局部对照中减少的等待不能与真实整题差值相加。

第三组 41/41 次模型请求都对齐到服务端记录。上游响应头累计 17 分 26.414 秒，中位数 16.8 秒；优化前的中位数为 40.67 秒。本地渠道排队累计 0.603 秒。模型为修复自己生成的 Vue 模板语法而重复编辑及构建，后段收尾还两次退回已披露的全仓 lint 失败。第三组只新增了 6 个允许范围内的文件，独立构建和聚焦单测均通过。[三次完整对照及修改边界](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/comparison-manifest.json) · [第三组服务端请求](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/paired-c-relay-timings.json)

第三组独立 Chrome 的 20 个场景全部实际触及，通过 7 项、失败 13 项。合法证据可以保存，六条 CSV 检查可以导出，待审批能阻止发布，也能带原因回滚。仍能在前置未通过时保存下游检查为已通过、无证据通过关键项、在已有通过依赖时撤回前置；“发起豁免”能绕开审批，发布后仍可修改证据。390px 窗口总览标题实际只有 4.64px。三组通过项依次为 14、1、7。相同模型和原题下，这三份样本没有显示交付正确率提升。三次模型任务均未实际调用已连接的浏览器工具，单测及构建都不足以验证上述交互。[第三组 Chrome 逐项记录](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/c/evidence/browser/scored/business.json) · [发布后修改实测](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/c/evidence/browser/freeze-recheck/business.json)

第三组第 38 和 40 次请求的收尾都被退回。重建两个时间点的检查记录后，唯一失败都是同一条全仓 lint，产物内容一致。期间只新增了一次通过的定向 lint，没有修订代码或新增失败。旧版将该定向检查从过期转为有效也计作了再次提醒的理由。最终补丁只按尚未解决的失败或未启动项和产物版本判断是否重复；首次提醒、不同失败、真实代码修改及最终待验证状态继续保留。旧日志中第 41 次请求模型等待 30.122 秒，流式返回 10.883 秒。两次实际投影验证了补丁能避开这次重复提醒，41.005 秒是旧请求已经发生的时长。[五项证据与重复收尾重建](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/completion-failed-reminder.json)

本机桌面端在 feature-youhua 运行，服务端使用 develop 并通过 127.0.0.1:3050 的 ready 检查。最终含收尾补丁的发行引擎已与实际桌面 worker 校验匹配。整题时间采用第三次完整运行，后加的 PATH 授权及重复收尾补丁采用各自的定向证据。[本地运行身份与构建版本](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/model-latency-optimization/design.json) · [三组业务验收总表](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/paired-real/browser-comparison-abc.md)

本次最终 Rust 核心库测试1837 项通过、8 项忽略。macOS Intel 与 Windows x64 交叉检查均通过，桌面运行证据来自 macOS arm64。Node 全量初次有 3 项失败，两项命中了构建期间的旧版引擎时间戳，另一项附件测试在并行条件下请求数多 1 次；两套协议/追踪测试及该附件用例用正式引擎隔离复跑均通过。 [Rust 全量输出](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/model-latency-optimization/completion-fix-lib.log) · [Node 隔离复跑](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/model-latency-optimization/final-stamped-retest.log) · [附件专项](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/model-latency-optimization/final-attachment-retest.log)

最终发行引擎与第三组冻结引擎另走相同的固定网关和真实 Node 子进程。模型请求由 7 次降至 6 次，收尾提醒从 2 次降至 1 次。两组都记录非零退出，定向检查都通过，终态都保留 verification_pending 和 failed_validation。[最终版单轮完整回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/completion-failed-reminder.json)

## 11 月 25 日桌面页面实操与提前收尾

旧版在固定网关回放中只执行了构建，随后向用户报告已点击 T03 并确认前置条件生效。同一页面故意保留了相反的行为，T02 仍待验时 T03 可以通过。根因是收尾只检查代码、测试和构建回执，没有把用户明确要求的页面操作纳入交付判断。此前完整 PRD 的三次运行也都没有调用已经连接的浏览器。

真实模型的旧版聚焦样本复现了部分漏验。它正确发现 T03 被错误放行，也正确报告保存的文字刷新后保留，但它只检查了 1200px，仍以“验收完成”开头。总用时 498.31 秒，15 次模型请求占 441.57 秒，工具执行约 1.83 秒，授权等待约 51.70 秒。其中首次授权包含测试驱动启动等待。该样本的主要耗时在模型往返。[旧版最终答复](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/before/evidence/final-response.md)

改用浏览器回执后，中间版本还有一次错误判断。页面实际保存了“冒烟复核”，独立记录显示重新载入后仍然存在，但模型把保存提示消失和看不到输入框明文解释为数据丢失。最终引擎对同一控件的状态进行核对，短暂的保存提示不参与字段持久化判定。中间样本出现过一次重复提交，已取消；它只用于诊断。[中间版页面记录与模型答复](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/after/evidence/online-summary.json)

### 最终本地桌面对照

同一份发布验收台页面、同一组指令和红熊-SG6，每版各执行一次。最终对照在独立登录车道只提交一次，刷新的页面数据以及 390px 下的横向尺寸另有页面日志可核对。T02 待验仍能批准 T03 是特意保留的测试缺陷。三个验收项中，Code Bear 正确识别了一项业务失败和两项通过。[最终答复](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/final/evidence/final-response.md) · [工具回执、页面日志与答复逐项核对](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/final/evidence/online-cross-check.json)

| 指标 | 修复前 | 最终本地版 |
|---|---:|---:|
| 有实际证据且判断正确的验收项 | 2 / 3 | 3 / 3 |
| 对话总耗时 | 498.31 秒 | 242.69 秒 |
| 模型请求数 | 15 | 14 |
| 模型等待 / 流式输出 | 400.28 / 41.29 秒 | 175.23 / 56.09 秒 |
| 工具执行 / 授权等待 | 1.83 / 51.70 秒 | 1.05 / 7.36 秒 |
| 浏览器工具失败次数 | 1 | 0 |

这一次少用了 255.62 秒（51.3%）。旧样本第一次授权含驱动启动等待 43.94 秒，模型响应时间也有波动。该对照证明最终版本补齐了手机验收，不能据此估计复杂开发任务的平均提速。之前完整 PRD 的 20 项业务通过数仍以当时独立验收记录为准。

固定模型回放还核对了四种行为。只跑构建并继续空报时，最终版只纠正一次，公开答复明确列出未验项。接受纠正时，经打开、读取、点击、再读取四个浏览器调用后，公开答复指出真实的 T03 缺陷。用户自行验收时，新旧版均为一次构建和两次模型请求。用户实际拒绝浏览器操作时，最终版只询问一次并报告待验。[固定回放结果](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/final/evidence/replay-cross-check.json)

最终发行引擎与运行中的本地桌面 worker 校验一致，服务端地址为 `http://127.0.0.1:3050`。macOS arm64 已走实际 Electron 和真实模型。Rust 核心库 1855 项通过，8 项忽略。Node 全量 3569 项通过，10 项跳过、12 项标记 TODO，失败 0 项。macOS x64 和 Windows x64 均通过引擎交叉检查。[新旧实测报告](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/report.md) · [本地运行身份](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/evidence/ui-interaction-retest/main-active.json)

## SG6 高推理在首轮工具执行前停止（2026-11-25）

16:26–16:29，SpeedBear 三次向本地服务返回 HTTP 402。业务码为 `BILLING_CHANNEL_QUOTA_EXHAUSTED`，详情指向 `gpt-6-astra` 本次匹配的所有渠道。Code Bear 三笔本地预冻结各 ¥0.50，均已释放，实际扣费合计 ¥0.00。16:39:23 同一上游地址、模型和 Code Bear 路由开始有成功请求。回包没有提供渠道账面的额度数值或期间的配置变更。[上游回包与账务时间线](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/server/quota-window.json)

| 样本 | 用户输入至终态 | 模型等待 | 引擎模型请求 | 桌面网关至本地 Relay 的 HTTP 请求 | 工具调用 | 用户看见的结果 |
|---|---:|---:|---:|---:|---:|---|
| 截图中的线上回合（本地运行旧引擎） | 94.323 秒 | 84.175 秒 | 2 | 5 | 0 | 通用模型不可用，提示继续 |
| 修复前的另一条同题实测 | 51.520 秒 | 41.368 秒 | 2 | 5 | 0 | 相同通用提示 |

这两轮都没有生成业务产物。截图轮只有一次请求抵达 SpeedBear，供应商在 325 毫秒返回，其他等待发生在渠道冷却、客户端自动恢复和服务端处理。普通限流后的等待记录 `primary_wait_1` 违反数据库旧约束，引发第二类 HTTP 500。备用路由的等待状态也缺少相应数据库约束，已在隔离 PostgreSQL 回归中确认并修复。桌面和引擎现会保留渠道额度错误，停止同渠道的自动重放；真正的临时限流和已配置的灾备仍可恢复。历史中额外的“耗时 —”也已去掉。[服务端排查和回归](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/server/incident.md)

使用修复后的正式引擎和桌面 JS 网关回放同一批真实错误内容。直接 HTTP 402 回放在 0.761 秒收尾，截图中先排队再返回的流式错误在 1.040 秒收尾，两者各发 1 次请求，均保留 `UPSTREAM_QUOTA_EXCEEDED`。回放分别模拟 137、325 毫秒的上游首包时间，未请求实际供应商。这组数值衡量客户端遇到同类错误时的收尾开销，无法据此估算成功完成项目的提速。[HTTP 402 回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/quota-replay-http.json) · [排队后流式错误回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/quota-replay-sse.json)

### 额度恢复后，模型回复仍可能缺少完成信号

在相同的真实 PRD 和 SG6 高推理下，观察到两次完整的 HTTP 200 响应流在模型发出完成信号前结束。一次在本地新版本直接提交原题时出现，另一次发生在旧引擎会话收到“继续”之后。两个样本的起点、工作区状态不同。

| 用户实际经历 | 续办或原始请求至失败 | 模型请求结果 | 之前已提交的工具结果 | 失败响应最后报告的候选操作 |
|---|---:|---|---:|---|
| 新版本直接提交原题 | 2 分 24.74 秒 | 2 次成功，第 3 次中断 | 10 次，均成功；原有文件无变化 | 4 个 Read、1 个 ExtensionLoad、1 个 Shell |
| 旧引擎继续之前的失败回合 | 12 分 35.07 秒 | 14 次成功，第 15 次中断 | 28 次，其中 1 次 Shell 非零；新增 7 个文件 | 1 个 Shell |

新版本的这轮模型等待 52.858 秒，接收模型流 77.812 秒，工具执行累计 3.122 秒。最后一条响应的 193,057 字节全部抵达服务端并落盘。桌面在末尾游标查询结果，服务端 8 毫秒内确认请求失败，供应商流缺少 `response.completed`，末帧只有元数据。流内的 `output_item.done` 只能证明单项输出结束。最后一批候选 Shell 没有执行。原桌面公开提示“模型服务未能返回有效结果”，内部异常则写成“远端任务结果暂未恢复”，并且错误卡没有继续入口。[新版本模型与工具明细](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/metrics/current/b67f65dd-c273-47b3-9050-3076ab3dca57.json) · [终态界面](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/current/evidence/round1-postfix-live.png) · [旧引擎续办记录](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/control/evidence/external-resume/final.json)

旧引擎续办产物的独立页面验收覆盖 20 项场景，20 项通过。类型检查和生产构建成功，未交付要求的专项测试文件，改动范围 lint 失败。报错时已有可用页面，整体交付仍不完整。[业务逐项结果](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/control/external-resume/browser/business.json) · [独立构建与检查](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/control/external-resume/build-receipt.json)

缺终态的修复已在本地 3050 运行。使用真实新网关和正式引擎回放上述 193,057 字节供应商流，结果是一次模型 POST、一次结果查询、零次自动重试，最后一批候选 Shell 未执行。对已经确认中断且无法安全自动重放的回合，新版界面提供显式“继续”，沿用会话中已经提交的结果。普通协议拒绝以及无法确认请求处理状态的错误仍按原始原因呈现。[受控端到端证据](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/engine-fix/incomplete-replay.json)

### 指定 Node 路径后格式化工作区文件被误拦截

实际续办任务使用本机已选定的 Node，在授权工作区内对发布页和测试文件运行 Prettier。命令有独立的 PATH 声明，后续参数只含工作区相对路径和通配符。旧引擎未进入已有的受限通配符解析路径，约 22 毫秒即报 `SHELL_UNBOUNDED_PATH_LIST_DENIED`，同一轮约 15.28 秒后模型展开为 9 个明确文件名才执行成功。新引擎在已验证的 Node/npm 目录下识别这种声明，然后按原有限制枚举文件并执行沙箱与授权判断。独立实跑相同 Prettier 2.8.8，旧引擎改动 0 个文件，新引擎执行 1 次命令、格式化全部 4 个命中文件，未命中的测试文件保持原样。[旧版实跑](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/engine-fix/formatter-baseline.json) · [修复后实跑](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/engine-fix/formatter-fixed.json)

### 浏览器检查中，点击后的页面状态需要额外一次模型决策

截至 17:40:41 的同一续办样本中，出现 14 组连续的“点击、选择或输入之后，下一次模型只请求页面快照”：8 次点击、3 次选择、3 次输入。这 14 次模型调用合计 272.518 秒，其中等待 178.116 秒、流式输出 94.402 秒；14 次快照工具执行合计 0.194 秒，对应的一次性授权累计 7.577 秒。当前工具在改变页面后会废弃旧快照，动作结果没有下一步可用的新快照标识。若要继续操作页面元素，模型需再取一次快照。该数字是特定 SG6 高推理运行的实测开销，未验证改版后能节省相同时间。所有授权当时均选择“允许一次”，这些等待按实际毫秒另算。[逐对请求、计时与工具事实](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/metrics/browser-transitions.md)

### 通过验收后两次被误判为修改了已有测试

B 组同会话续办后，独立 Chrome 冻结验收 20/20，开发者工具未报告页面错误。两份新增测试内的 15 项用例全部通过，类型检查、改动范围 lint、全仓 lint、生产构建通过。初验有 3 项试图从同一张卡内同时存在的“前置状态”和“当前状态”读取第一个状态词，修正测试取值后已用原冻结产物重跑确认。旧引擎续办产物同样 20/20，但未交付专项测试，且 lint 失败。[B 组业务验收](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/current/interrupted/browser/business.json) · [B 组构建与测试](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/current/interrupted/build-receipt.json)

17:49、17:55，收尾检查先后两次以 `test_contract_changed` 拦住交付。新测试文件被 Prettier 改写后，旧引擎缺少格式化前后记录；同时，原任务明确授权“新增聚焦测试”。TypeScript AST 比对显示，11 个静态用例的函数体和 74 个断言表达式均未被修改（参数化用例按 Vitest 实际执行共 15 项）。为停止重复检索和检查，专用 QA 会话在第二次误拦后由测试方点击停止，保留已有产物；将它记为人为止损样本。[两次误拦记录](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/current/evidence/round1-resumed-false-delivery.json) · [断言对照](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/metrics/artifact-spec-assertions.json)

该续办从用户消息落盘至取消为 56 分 09.70 秒。129 次主模型调用累计等待 33 分 30.38 秒、流式输出 13 分 33.40 秒；两次额外的上下文压缩物理调用合计 2 分 22.08 秒，与主请求时间无重叠。152 个工具结果中，6 个报错；工具执行累计 2 分 45.42 秒、授权等待累计 2 分 24.90 秒。69 个不同的授权请求均选“允许一次”。工具和授权为逐次累计，不能作为互斥阶段相加。点击发送到终态另计 56 分 10.89 秒。[续办计时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/metrics/current/1774b9ad-9e05-41a1-a375-01bc2a6d7e81.json) · [两次上下文压缩的独立请求](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/server/compaction-timings.json)

### 首轮报告引用了未展示的草稿，第二轮产物通过后仍显示待验

修复测试来源判定后，R1 的只读复核在原会话自然结束，最终冻结的 21,862 个文件与之前止损时逐项一致。模型在验收前写的 2,332 字报告被退回补页面检查，最后公开的 369 字却使用“原报告”“上一条报告”指代用户没有收到的内容，遗漏新增文件和可用入口。已在向模型退回隐藏草稿时明确标出其未交付，要求根据已核实证据给出可独立阅读的完整答复。正式引擎的新旧固定回放均为 4 次模型请求、1 次纠正；新增说明在新版下一次模型输入中可见，公开层没有泄漏草稿。真实 R1 的原报告仍按缺项计，未用受控通过替代真实交付评价。[真实交付和修复证据](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/metrics/private-draft-delivery.md)

R2 变更自然结束，终态公开码为 `VERIFICATION_PENDING`。独立浏览器验证为 29/29，包括原 20 项及新增 9 项；模型测试 15 项、界面测试 4 项全部通过。类型检查、改动范围 lint、全仓 lint、构建也通过。最后一次改动后，本轮通过 Shell 实跑的项目内 `vue-tsc --noEmit` 和 `vite build` 未记为有效佐证；重跑另一组检查时，同一工作区的缺省与显式绝对工作目录又被当作两个不同的键。两次收尾误拦使从首次退回到终态多经历 3 分 05.773 秒，其中有 5 次主模型请求。产物通过和 Code Bear 的待验标记分别计分。[R2 冻结验收](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/current/r2/summary.md)

### 第二轮误标修复和第三轮独立验收

本地正式引擎 `b3abf6d8` 记录工作区项目内的 `vue-tsc` 和 `vite` 检查，对同一工作目录的缺省和显式写法归一。相同输入的受控对照从 7 次模型请求降至 6 次，可正常交付。命令失败、检查后又修改源码以及目录不同仍会要求有效验证。完整第二轮任务在修复前已通过独立验收，修复效果使用受控回放核实。[对照记录](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/metrics/r2-validation-incident.md)

第三轮通过实际桌面提交原型图，9 分 39.80 秒自然完成。截图三张指标卡、四项门禁和两层依赖读对，原 21,862 个文件或链接保持一致，仅新增评审报告。本地知识库两次搜到同一候选 PDF，存储缺正文对象，读取在 24 毫秒后返回 404。报告标明无法核实正文。五段真实运行合计 97 分 26.54 秒，195 次主模型请求；旧引擎未完成整套任务，无全程百分比基线。[第三轮独立验收](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/acceptance/current/r3/summary.md) · [各轮耗时与修复证据](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/report.md) · [本地运行身份](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/deployed-desktop.json)

### SG6 高真实任务中的命令和工具失败明细

按 290 条工具回执计，7 条标为失败。下钻批量验证和后台进程后，发现 11 次失败操作，其中 7 条命令实际非零退出、2 条在启动前受阻、2 次为浏览器和知识库工具失败。首轮续办 10 次，第三轮 1 次。首次验证暴露生成代码的类型、lint 和模板语法错误，再次验证发现 jsdom 弹窗测试初始化错误。两次后台启动失败只出现在进程输出，预览经授权后成功监听，沙箱 curl 再经本机授权返回 200。4 次收尾误判和 1 次上游断流另计。[逐条原因、恢复情况和耗时](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/report.md)

## 11 次执行失败的修复验收

针对上述 11 次失败逐项修复与核验，正式 SG6 高同题复测取得正确的 6→3、T01 和依赖结果，14 次工具全部成功，自行停止预览。两次真实运行从 10 分 22.237 秒至 5 分 52.111 秒，授权等待累计减少 145.996 秒。最终部署的本地引擎为 da93f10a，13 项预览实测和 12 项历史故障回放通过，知识库的真实原件已恢复。[修复明细、耗时和验收证据](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/repairs-followup/summary.md)

## 11 月 26 日同题复测：交付耗时与正确性

在本地 develop 服务端与 feature-youhua 桌面上，使用 SG6 高推理按原三轮输入重跑。修复后的三轮均一次交付，有效运行从 97 分 26.54 秒缩短到 36 分 56.47 秒，少用 60 分 30.07 秒（62.09%）。首轮从 67:54.47 降到 27:31.63，同会话变更从 19:52.26 降到 7:04.36，带图只读评审从 9:39.81 降到 2:20.48。上次首轮包含断流、人工停止与复核，已排除轮间人工等待；仅看第二、三轮，耗时下降 68.13%。

首轮独立 Chrome 20/20，第二轮 29/29，与上次相同；定向单测分别为 22/22、26/26。第三轮准确读取截图并只新增评审报告，原 21,862 个文件或链接未变。报告转述了提示中的历史故障，未明确标明本次未复现。两轮开发任务独立验收全部通过，但收尾分别因测试约定变化及验证不确定性被退回，最终均标记待验证。首次退回距终态分别为 1:15.06、2:16.14。[三轮耗时、验收与口径](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/retest-20261126/summary.md)

本次 183 次工具回执有 8 次失败，涉及 NVM 文件路径授权后仍被拒、绝对 npm 路径在沙箱无法执行、带分号的 PATH 前缀导致预览未登记、模型生成的模板／弹窗测试／lint 错误、批量编辑歧义和模型写的 CSS 检查假设过严。首轮交互更多，而仅为快照往返的模型请求从 21 次降至 3 次，对应时间少了 5:51.59。主模型整体从 195 次降至 133 次，主模型等待和流式接收合计少 49:45.29。[逐项故障与恢复](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/retest-20261126/metrics/findings.md) · [主模型与工具统计](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/retest-20261126/metrics/comparison.json)

两处待验证标记已定位到具体证据。首轮 Shell 格式化了本轮新建的两份测试，文件历史漏记这次改写，同一格式化器重算的哈希与实际文件吻合。第二轮的类型和构建回执均存在；额外成功的只读 Node 烟测使之前 5 项验证都变为“不确定”，单独重跑领域单测只恢复了 1 项。[首轮文件历史](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/retest-20261126/metrics/r1-test-history.json) · [第二轮逐步重建](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/retest-20261126/metrics/r2-validation-projection.json)

## 11 月 26 日原 8 次失败修复与分阶段同题复测

以同一份需求、原型和截图，在本地服务端、桌面端、SG6 高推理下重跑「实现工作台 → 同会话追加筛选 → 附图评审」。按用户提交到引擎终态累计，原基线 36:56.47，第一组修复版 60:24.44，随后固定版本 9b5d1097 为 43:23.04。该版较原基线慢 17.44%，失败工具回执由 8 条降到 3 条。首、二轮独立交互验收为 20/20、29/29；首次交付仍有一次技术状态显示待验证。三轮都只跑一次，上游单次响应有波动。 [逐轮计时与中继核对](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/metrics/latency.md) · [8 条原始失败、修正和回放](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/issues.md)

逐条核对后，首轮退回缘于答复里的真实预览启动说明被识别成源码。第二轮在直接启动项目 Vite 时跳过用户授权，随后同地址的 HTTP 状态检查在已批准后仍等待运行中的预览持有的写锁。实际截断会话还显示，五项检查在第一次启动预览的回执前全部有效，之后全部变为不确定，最后五项各重跑一次。受控回放现已验证：用户批准才启动，拒绝时没有进程；同址状态检查返回 HTTP 200；预览结束且完整观测一致时保留验证。真实写入继续使原验证失效。 [收尾时间线](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/metrics/failures.md) · [授权与状态探测](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/replay/direct-vite/last-fixed.json) · [停止预览后的验证](/Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/replay/preview-lifecycle/last-fixed.json)

## 11 月 26 日后续完整同题实跑

相同起点、三份需求与原截图，固定桌面引擎 596fbb49 对接本地 develop 服务端，以 SG6 高推理执行。三轮依次为 43 分 36.99 秒、21 分 39.03 秒、3 分 33.04 秒，共 68 分 49.07 秒。比最初出现 8 次工具失败的 36 分 56.47 秒慢 31 分 52.60 秒（86.29%）。三轮均正常交付，待验证终态从两轮降到零轮。主模型从 133 次、31 分 23.95 秒变为 162 次、50 分 28.22 秒；工具回执从 183 条中 8 条失败，变为 259 条中 16 条失败。首次实现中 149.98 秒的写锁等待需要手工结束测试预览，一次自动授权等待包含 96.86 秒验收驱动延迟，均计入实测。[四版耗时](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/metrics/four-runs.md>) · [现场问题与修复](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/summary.md>)

首轮浏览器原套件 20/20，但额外操作发现手机弹窗焦点、门禁定位及文档链接缺陷。第二轮修好了定位和链接。业务重新核验为 29/29，手机弹窗焦点问题仍在。Code Bear 只执行了被明确点名的一份领域测试，结果 4/4；独立执行它改过的三个文件为 7/9。实际清单页和存储回滚功能可用，两个失败源自回归用例本身。第三轮只新增了评审报告，截图和检索均实际进入会话，但报告混淆了截图列表、当前可处理的任务和两轮变更的来源。[第二轮独立验收](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/acceptance/current/r2/summary.md>) · [报告逐条核对](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/acceptance/current/r3/summary.md>)


## 三份回归文件的工具和收尾复查

同一需求与三份原文件新开对话。596fbb49 实跑 3:01.12，77307e66 实跑 13:29.91。两次独立复查均为 9/9，三个分别注入的业务回归均可检出，均只改了指定文件。中间版首次全绿后仍用了 6:24.25 才结束，期间两次收尾误报诱发模型继续改已经通过的测试。已独立复现两个原因：项目已安装的 Vitest 通过 npx 运行时未被索引，保留原行为的夹具默认参数提取也未被识别。正式构建 b0e03742 重放原件，在真实 Shell 和 ValidationRun 两个入口均为 9/9、零次收尾退回；把原断言改成恒真、改坏默认参数的反例仍提示待核对。[真实桌面对照](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/paired-three-specs/实测对照.md>) · [正式版受控正反例](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/acceptance/confirmed-fixtures.md>)

## 11 月 26 日最后一组完整真实任务

本地 SG6 高，完整三题依次 48:04.38、12:54.81、3:24.17，共 64:23.36。比上一组 68:49.07 快 4:25.71（6.44%），比最初 36:56.47 仍慢 27:26.89。工具失败从 16 条降到 3 条（最初 8 条），主模型耗时 50:28.22→54:56.25。首轮多花 4:27.38，追加需求少用 8:44.22。一次同会话预览挡编辑已能由模型在授权后恢复；重复启动另一个预览仍等了 33 秒。最终版本复现同一冲突，第二次请求从 32.840 秒降到 3.076 秒，实际等锁从 30.001 秒降到 0，原服务继续返回 HTTP 200。[完整计时](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/full-confirm/metrics/comparison.md>) · [重复预览旧回执](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/competing-previews-old.json>) · [修正后真实回执](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/postfix-final-20261126/competing-previews-fixed.json>)

在独立验收中，新建项目由上一组的 20/20 变为 18/20，追加需求由 29/29 变为 28/29。首轮实际正文约 2.25px，回复只汇报了宽度；两轮弹窗均有键盘问题，写失败的重置另有原始存档丢失。附图报告取数正确，漏记了首轮真实浏览器验证。所有问题按冻结样本记分。[逐项验收](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/summary.md>) · [最终浏览器识别极小正文的正反例](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/full-confirm/current/evidence/readability/summary.md>)

最终桌面专项用相同输入和冻结起点用了 16:45.592，比最初 3:01.123 多 13:44.469。六次三文件联合验证、四次真实错误页失败；最终普通 9/9 和题面的三个缺陷检出，额外的侧栏点击取消和 href 错误都漏检，所以仍待核对。独立修正生成的导航测试后五种退化均可检出；在完整三题交付副本中另行修好键盘和存储，业务实测 29/29、定向 10/10。两种补救均在原任务计时之外。[四次桌面专项](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/paired-three-specs-release/四次真实对照.md>) · [三轮交付修订及验证](</Users/liuhan/.codex/worktrees/feature-youhua/release-gate-20261125/sg6-high/verified-20261126/full-confirm/delivery/summary.md>)
