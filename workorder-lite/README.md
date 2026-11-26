# workorder-lite

一个独立的轻量 IT 工单系统。前端使用 Vue 3、TypeScript、Vite、Element Plus；后端使用 Python 3.13、FastAPI、SQLAlchemy 2、Pydantic v2、PyMySQL 和 Alembic。

本项目的代码、依赖、构建产物与配置都位于 `workorder-lite/`，无需修改或启动工作区根目录的其他应用。

## 功能

- 注册、登录、退出；公开注册仅创建 USER，ADMIN 仅通过本机交互命令创建。
- bcrypt（cost 12）哈希密码；JWT（HS256，1 小时）存储在 HttpOnly、SameSite=Strict Cookie，不存入 localStorage、不返回到响应正文。服务端会话支持退出后立即撤销。
- USER 仅能查看和操作自己创建的工单；ADMIN 可访问全部工单。权限在后端列表、搜索、详情、状态更新中执行，访问他人工单返回 404，未登录返回 401。
- 创建工单：标题、问题描述、申请人、可选邮箱，初始状态为待处理。新工单绑定登录用户，新状态记录绑定实际操作用户；不接受客户端指定这些归属字段。
- 工单列表、分页、状态筛选；按编号、标题、描述、申请人或邮箱搜索。
- 工单详情、状态更新、可选变更说明和按时间顺序展示的状态记录。
- 前后端输入校验、加载/空/错误状态；服务不可用时显示提示，不返回数据库连接细节。
- MySQL 更新使用行锁和条件更新，状态与历史记录在同一事务提交。

| 当前状态 | 允许转到 |
| --- | --- |
| 待处理 `pending` | 处理中 `in_progress`、已取消 `cancelled` |
| 处理中 `in_progress` | 已完成 `completed`、已取消 `cancelled` |
| 已完成 `completed` | 无 |
| 已取消 `cancelled` | 无 |

创建和每次成功变更都会写入历史；重复设置同一状态或非法转换返回 HTTP 409，不增加历史记录。日期在数据库中按 UTC 保存，API 返回带 `Z` 的时间，界面按浏览器本地时区显示。

## 环境要求

- Python **3.13.x**、[uv](https://docs.astral.sh/uv/)。依赖锁定在 `backend/uv.lock`，安装在项目内 `backend/.venv`。
- Node.js **22.12+（22.x）或 24.x**、npm。前端依赖锁定在 `frontend/package-lock.json`。
- 已存在的 MySQL 数据库 **`codebear_test`**，建议 MySQL 8.0+。用户需要对本项目表具有建表、索引、外键及读写权限；不需要创建或删除数据库。

## 数据库配置与安全

应用、Alembic 和管理员命令统一**优先读取进程环境变量 `DATABASE_URL`，仅未设置时读取 `backend/.env`**，与当前工作目录无关。环境变量即使为空也不被文件覆盖。驱动必须是 `mysql+pymysql`，数据库必须是 `codebear_test`，字符集固定为 `utf8mb4`。请在本机安全配置，密码中的 URL 特殊字符需编码；本文不展示连接字符串。

- 不要将真实密码或完整连接地址写入源码、本文档、命令历史或提交记录。
- 不设置 `VITE_DATABASE_URL`：所有 `VITE_*` 都可能被打包到浏览器，数据库连接仅属于后端。
- `backend/.env`、`.env.*` 已被项目 `.gitignore` 忽略。若自行创建凭据文件，请限制为仅本人可读写（`chmod 600 .env`），不要提交或分享。
- 环境及文件都未配置 `DATABASE_URL` 时，迁移会报错退出，数据库相关 API 返回 HTTP 503；不会回退到其他数据库。
- `JWT_SECRET` 同样优先读环境、再读 `.env`，若设置必须至少 32 字节。不配置时生成仅存在于后端内存的随机签名密钥：适用于本机单进程测试，重启后旧登录全部失效。多进程/部署时必须配置统一的强随机密钥，不可硬编码。
- 本机 HTTP 使用非 Secure Cookie；HTTPS 部署须设置 `COOKIE_SECURE=true`。请求修改接口须携带 `X-Workorder-Client: web`，不开放跨域 CORS，配合 SameSite 防护跨站请求。密码不会被表单校验错误响应回显。
- **不要清库、重建数据库或运行 `drop_all()`。** 应用启动不会调用 `create_all()`、自动迁移或导入演示数据。

迁移只操作下列本项目表；不修改其他项目表、不删除已有行：

- `wol_work_orders`：工单。
- `wol_status_history`：状态记录。
- `wol_alembic_version`：本项目独立迁移版本表，不使用共享的 `alembic_version`。
- `wol_users`：用户名、bcrypt 哈希、USER/ADMIN 角色和创建时间。
- `wol_login_sessions`：可撤销会话，保存随机会话标识和失效时间，不存储 JWT 原文。

新增迁移 `0002_auth` 依赖原修订 `0001_work_orders`：新增认证表、工单 `creator_id` / `legacy_imported`、历史 `actor_id` 及外键/索引。不改原字段、编号和时间，不伪造历史操作人。迁移后旧关联字段为 NULL，仅管理员可见；经用户确认，本次将旧工单 #1、#2、#3 显式归入 `codebear-admin` 并标记历史导入，**不是对原始创建人的认定**。原有 8 条历史的操作人仍未知，升级后的操作记录真实用户。原修订仅从 `alembic/` 移至 `migrations/`，修订 ID 与内容不变。

如果发现同名工单表但没有受本项目管理的版本，迁移会拒绝继续，不会接管或覆盖这些表。MySQL DDL 可能隐式提交，发生部分迁移失败时应先备份、检查并人工恢复，不应删表重试或未经核对执行 `stamp`。破坏性的 `downgrade` 已明确禁用。

## 启动

以下命令从**工作区根目录**开始。先在进程环境或 `backend/.env` 安全配置 `DATABASE_URL`，升级前停止旧后端：

```bash
cd workorder-lite/backend
uv sync --frozen --python 3.13
.venv/bin/alembic upgrade head
.venv/bin/alembic current
.venv/bin/alembic check
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

`upgrade head` 是增量操作，再次运行不会重复初始化工单。首次迁移前仍建议备份现有数据库。`check` 用于确认模型与实际数据库结构一致，仅比较本项目表。

### 创建本机管理员

在 `workorder-lite/backend` 中执行：

```bash
.venv/bin/python -m app.admin --username codebear-admin
```

命令通过 `getpass` 两次交互读取密码，不支持密码参数、无默认密码。用户名 3–32 位字母/数字/下划线/短横线，统一小写；密码 8–72 个 UTF-8 字节（bcrypt 限制，不静默截断）。macOS 非交互启动器可附加 `--dialog` 使用隐藏输入框。已有同名账号会拒绝创建，绝不覆盖密码或将 USER 静默提升为 ADMIN。

**仅在首次创建这个管理员、且明确要归属这些旧工单时**，用以下命令替代上一条：

```bash
.venv/bin/python -m app.admin --username codebear-admin --legacy-order 1 --legacy-order 2 --legacy-order 3
```

归属与管理员创建在同一事务完成，保留旧 `updated_at` 和全部历史，不接管已归属记录。再次运行会安全拒绝，不应删除用户重试。管理员密码只由操作者输入，不写入 `.env` 或日志。完成后用该账号在网页登录；普通用户使用“注册新账号”。

### 启动前端

另开一个终端：

```bash
cd workorder-lite/frontend
npm ci
npm run dev
```

- 前端：<http://127.0.0.1:5174>
- API 文档：<http://127.0.0.1:8001/docs>
- 数据库连接健康检查：<http://127.0.0.1:8001/api/health>

前端将同源 `/api` 请求代理到 `http://127.0.0.1:8001`，无需启用宽泛 CORS。使用 5174/8001 避免占用工作区其他项目的默认端口；端口被占用时前端直接退出，不会静默换端口。

### 构建和部署

```bash
cd workorder-lite/frontend
npm run build
npm run preview
```

预览地址为 <http://127.0.0.1:4174>，仍需要后端运行。`preview` 仅用于本地验收，不是生产服务器。

部署时将 `frontend/dist/` 交给静态 Web 服务器，并将同一域名下的 `/api/` 反向代理到后端 8001 端口。静态资源使用相对路径 `./`；API 使用站点根路径 `/api/`。生产后端启动时不要加 `--reload`。

**这是带基础认证和角色隔离的本机测试版本，不要直接暴露到公网。** 尚无登录限流、密码找回、邮箱验证、多因素认证和会话清理任务；生产使用前需完善 HTTPS、密钥管理、限流、备份及监控。填写邮箱不会触发邮件发送。

## 验证命令

后端（工作目录 `workorder-lite/backend`）：

```bash
.venv/bin/pytest
.venv/bin/ruff check app migrations tests
.venv/bin/ruff format --check app migrations tests
.venv/bin/alembic upgrade head --sql
```

`--sql` 只编译 MySQL 增量 SQL，不连接数据库，也不要求密码；**不能代替真实迁移验证**。

**自动化测试禁止连接或清理 `codebear_test`。** 每项使用独立 SQLite 内存库，迁移流程使用 pytest 临时 SQLite 文件。测试加载时注册 SQLAlchemy 连接防护，所有非 SQLite 连接在建立前直接拒绝；自动 fixture 清除 `DATABASE_URL` 并将 `.env` 指向临时目录。测试覆盖 bcrypt、JWT 过期/篡改/撤销、注册角色限制、用户隔离、管理员权限、旧数据保留与显式归属、配置优先级及原工单规则。真实服务的本机验收与该测试集分开执行，不运行清理。SQLite 通过不能代替 MySQL 迁移和并发实测。

前端（工作目录 `workorder-lite/frontend`）：

```bash
npm run lint
npm run format:check
npm run typecheck
npm run test:unit
npm run build
```

`build` 已包含 `vue-tsc --noEmit`。前端测试使用 jsdom、真实 Element Plus 组件和模拟 API，覆盖列表搜索筛选、创建校验、详情文本安全、更新状态和终态限制。测试保留真实 Teleport 行为，且将 Element Plus 经 Vite 转换，以保持 `async-validator` 的默认导入行为与浏览器构建一致。

## 接口

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/health` | 检查数据库连接（公开，不返回业务数据） |
| POST | `/api/auth/register` | 注册 USER（username、password，不接受 role） |
| POST | `/api/auth/login` | 登录，设置 HttpOnly JWT Cookie |
| GET | `/api/auth/me` | 当前用户与角色 |
| POST | `/api/auth/logout` | 撤销当前会话并清除 Cookie |
| POST | `/api/work-orders` | 创建工单 |
| GET | `/api/work-orders?q=&page=1&page_size=20&sort_by=created_at&sort_order=desc` | 搜索、筛选、分页和排序；不筛状态时省略 `status` |
| GET | `/api/work-orders/{id}` | 详情与状态历史 |
| PATCH | `/api/work-orders/{id}/status` | 更新状态 |

列表在数据库端分页，不会先把所有工单或历史加载到内存。返回结构保持 `{ items, total, page, page_size }`，`total` 是**当前用户权限内、符合搜索和状态筛选的总数**，不是当前页数量。

| 查询参数 | 默认值 | 约束 |
| --- | --- | --- |
| `page` | `1` | 整数，1–2147483647；有效但超出末页时返回空 `items` 和真实 `total` |
| `page_size` | `20` | 整数，1–100，超过上限直接返回 422，不静默截断 |
| `sort_by` | `created_at` | 仅 `created_at`（创建时间）或 `priority`（优先级） |
| `sort_order` | `desc` | 仅 `asc` / `desc`；优先级降序为高→普通→低 |

排序使用白名单 ORM 列，值相同时再按编号同方向排序，静态数据翻页不会重复或漏项。持续有新工单插入时，页码分页仍可能因位置变化而移动，刷新后以当前数据为准。`q` 最长 120 字符，搜索中的 `%` 和 `_` 按普通字符处理。非法页码、非数字、越界页大小、非法排序字段/方向均返回带字段位置的 HTTP 422，不回显敏感输入或 SQL。

前端默认每页 10 条，可选 10/20/50/100 条，支持页码跳转和排序。更改搜索、状态、排序、页大小时回到第一页；列表请求保留乱序响应保护。

优先级取值为 `1`（低）、`2`（普通）、`3`（高），创建时可选，省略时默认为普通；创建接口拒绝其他值及非整数类型。列表和详情均返回 `priority`。升级前先停止旧后端，再执行 `.venv/bin/alembic upgrade head`：新修订 `0003_priority_sorting` 仅新增 `priority` 和排序索引，已有工单默认设为普通，不改原字段、归属、时间或历史记录，不删除或重建表。`alembic check` 用于核对迁移与模型。大偏移量分页及模糊搜索仍有成本，本次不声称已完成海量数据压测。

创建请求示例（不含数据库配置）：

```json
{
  "title": "办公室打印机离线",
  "description": "三楼打印机无法连接，请协助排查。",
  "requester_name": "测试用户",
  "requester_email": null
}
```

状态更新示例：

```json
{
  "target_status": "in_progress",
  "note": "已受理，正在排查网络连接。"
}
```

## 目录

```text
workorder-lite/
├── README.md
├── backend/
│   ├── app/              # API、数据库依赖、模型、校验和状态规则
│   ├── migrations/       # 独立版本表、保留旧修订的增量迁移
│   ├── tests/            # 不依赖真实数据库的测试
│   ├── alembic.ini
│   ├── pyproject.toml
│   └── uv.lock
└── frontend/
    ├── src/              # 工单列表、创建弹窗、详情与状态时间线
    ├── tests/            # API 和界面交互测试
    ├── package.json
    ├── package-lock.json
    └── vite.config.ts
```
