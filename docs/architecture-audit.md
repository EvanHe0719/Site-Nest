# 栖页架构审计与增量改造记录

## 0.5.19 现行架构（2026-09-08）

- 技术栈保持 Electron 44 + 原生 HTML/CSS/JavaScript；一个主窗口与每标签 `WebContentsView`，未更换浏览器内核或引入第二套界面框架。
- `electron/sync/record-sync-store.cjs` 管理 `userData/site-nest.db`，SQLite 保存当前状态、记录、待上传操作、冲突与因果版本；`site-nest-data.json` 仅作为原子写入的兼容镜像。应用状态 schema 19 与同步数据库 schema 2 独立编号。schema 1 升级前创建含已提交 WAL 内容的一致性本地副本，不应把未加密副本当作诊断附件。
- Google 使用按记录的增量协议与白名单；逐条冲突选择与待上传解决操作在同一 SQLite 事务提交。暂时关闭的同步类别保留待上传、待应用内容。跨电脑及升级边界见 [同步冲突处理](sync-conflict-resolution.md)。
- `electron/data-safety.cjs`、`data-safety-ipc.cjs` 与 `renderer/data-safety.js` 提供用户可操作的加密备份与恢复。格式使用 scrypt 派生密钥、AES-256-GCM 认证加密及载荷校验；恢复先显示增删改预览，并在写入前复查本机状态，生成同密码加密的回退备份。只允许主设置页通过固定 IPC 选择文件，网页不能指定任意路径。可迁移数据之外的本机凭据与浏览存储不迁移，恢复后的签到和网页脚本暂停。
- `runtime-diagnostics.cjs` 只持久化最近 30 条允许的进程退出/签到异常事件；输出版本、固定原因、状态、时间和退出码，不保存 URL、正文、堆栈、账号或原始错误消息。诊断失败不能再次导致应用异常。
- `DailyCheckinScheduler` 统一每日时间、去重、记录、45 秒默认检查时限与停止信号。站点 runner 负责尊重取消信号并清理自己创建的窗口；停止不能撤回已提交的站点请求，也不等于已签到或未签到。
- 日程按每次重复事件的发生时间生成稳定提醒 ID，保留未失效的稍后提醒；调度器在错误后重试并避免旧定时器继续触发。程序完全退出不会唤醒 Windows，真实系统通知仍依赖用户环境。
- 小序长期记忆支持搜索、编辑与同记录确认替换，拒绝覆盖预览后已改变的记忆。网页总结只在明确触发及安全检查后读取可见文本；主进程保存有期限且绑定来源页面的总结，转换为个人记录或日程时仅打开草稿，由用户最终保存。
- 内嵌扩展继续依赖 `electron-chrome-extensions` 兼容层。Bitwarden 隔离环境能展示登录页，但真实账号解锁、识别、自动填充和重启后的密码库行为本次暂不验收，不列为已通过能力。

使用入口、备份排除项和排错步骤见 [日常使用指南](daily-use-guide.md)。本节描述实现边界，不代表所有外部站点或目标电脑已经验收；测试与发布结果由对应发布记录说明。

以下内容保留各版本当时的事实，旧章节中的 JSON 唯一存储、单分区和早期工具链描述不是当前架构。

## 0.5.5 搜索与设置审计（2026-08-30）

- 桌面与前端仍为 Electron 44 + 原生 HTML/CSS/JavaScript；不新增 UI 框架、路由库、搜索进程或外部全文服务。
- 网页打开继续使用主进程 `workspaceBrowserContexts[workspaceId].tabs` 和每页签 `WebContentsView`；通用搜索只增加统一解析/搜索服务，没有创建并行 SessionService。
- `Ctrl/Cmd + K` 本轮开发前未占用；`Ctrl/Cmd + L` 仍只聚焦当前网页地址栏。地址栏、粘贴并转到、空页、聚合首页和全局面板共用主进程解析边界。
- 搜索设置和历史存入原子 JSON 状态，schema v10；历史仅记录用户已执行的搜索/直接 URL，不记录输入过程，并删除或拒绝敏感认证内容。
- 设置仍是原渲染页路由，但使用 Settings Registry 和 Hash/History 状态组织分类。只将当前分类卡片挂回 DOM；Zoho 表单使用 `<template>` 在用户展开后创建。
- 新增状态不改名或重建 `persist:qiye-sites` / `persist:qiye-sap-support`，不清理 Cookie、Cache、LocalStorage、IndexedDB、Google/Zoho 安全凭据或 Chrome 书签。

## 0.5.0 最终审计（2026-08-30）

- 桌面与浏览：Electron 44、`BrowserWindow` 和现有多 `WebContentsView` 会话模型；没有更换框架、引入 CEF、第二套 Chromium 或 Chrome 扩展运行时。
- 前端：原生 HTML/CSS/JavaScript，无 UI 框架和独立状态库；图标继续使用现有内置集合。TypeScript 仅以 `checkJs` 方式对核心 JavaScript 做静态检查，不把项目迁移成 TypeScript。
- 状态与迁移：主进程缓存 + 原子 JSON `site-nest-data.json`，schema v8；任务、用户脚本公开记录、翻译公开配置和内存设置均通过归一化兼容旧字段。
- 会话与登录：所有网页仍使用 `persist:qiye-sites`；生命周期休眠只销毁 WebContents，不清理 Cookie、LocalStorage、IndexedDB、Cache、安全凭据或 Google/Zoho 状态。
- 安全存储：翻译 API Key、Google/Zoho OAuth 令牌和连接器密钥继续使用 Electron `safeStorage`；渲染进程没有读取 Token 的 IPC。
- IPC：右键、弹窗、翻译、任务、用户脚本、资源扫描和生命周期都通过 context-isolated preload 白名单；网页主世界不获得 Electron/Node API。
- 测试与构建：`dev`、`lint`、TypeScript `checkJs`、Node 单元测试、真实 Electron 集成测试与 `build:code` 和打包脚本分离；普通开发/CI 不调用 electron-builder。
- 外部真实性：SAP Support Notes 仍缺少本机真实账号授权验证；本地 SSO/OAuth/POST/重定向/下载夹具已覆盖浏览器机制，跳转审计删除 query 与 fragment。翻译 Provider、Zoho、Emma 与 Customer Ops 的联机能力只在提供真实配置时启用，不用 Fixture 填充正式界面。

## 0.4.1 增量审计（2026-08-30）

- 侧栏、Chrome 书签、设置页、当前会话与顶部标签均由 `renderer/index.html`、`renderer/app.js` 和 `renderer/styles.css` 管理，没有组件框架或并行 Store。
- Chrome 书签读取、合并和导入元数据仍由主进程 `chrome:profiles` / `chrome:import` 与 schema v4 的 `bookmarks` / `importMeta` 提供；迁入设置不迁移或复制数据。
- 页签唯一运行时模型仍为主进程 `workspaceBrowserContexts[workspaceId].tabs` 与 `WebContentsView`。左侧和顶部均调用同一 `browser:duplicate-tab`，UI 不直接修改视图集合。
- 会话显式记录 `browserProfileId`；当前注册的唯一真实 Profile 仍映射 `persist:qiye-sites`。复制页签复用该身份并创建独立 WebContentsView，不清理 Cookie。
- 侧栏固定站点区域只是展示层；`sites.workspaceId`、`pinned`、`order` 及“我的站点”、首页、工作应用中的管理能力保留。
- 仓库仍无 ESLint 和 TypeScript 配置；实际质量命令是 `npm run check`、单元/集成测试和 Electron Builder 构建。

## 0.4.0 执行前审计（2026-08-30）

- 桌面端：Electron 44，Windows x64 便携版由 electron-builder 26.15.3 打包。
- 前端：原生 HTML/CSS/JavaScript，没有前端框架、路由库、独立状态管理库、TypeScript 或第二套图标库。
- 状态：主进程内存缓存配合 `site-nest-data.json`；写入使用同目录临时文件、同步并原子替换。
- 浏览：每个标签对应一个 `WebContentsView`。现有 `workspaceBrowserStates[workspaceId].tabs` 已经是浏览会话模型，本轮扩展而不是另建并行模型。
- Cookie/Session/Cache：内置网页继续共用 `persist:qiye-sites` 持久分区；浏览器登录状态由 Chromium 分区保存。本轮没有迁移、重命名或清理该分区。
- Google：系统浏览器 + loopback + PKCE 的 Desktop OAuth；令牌由 Electron `safeStorage` 加密。Google Drive appData 同步白名单不包含当前会话、Cookie、连接器凭据或工单缓存。
- IPC：`ipcMain.handle` 与 context-isolated preload 白名单。渲染进程只接收公开连接状态、工单摘要与上下文，不接收 Token、Client Secret、Cookie 或 Authorization Header。
- 安全存储：0.4.0 新增通用 `ConnectorSecretStore`，使用 Electron `safeStorage`；系统加密不可用时拒绝保存连接器凭据。
- 自动化/助手/页面动作：位于 `electron/assistants/`、主进程助手 IPC 和 `renderer` 页面动作抽屉。动作 ID 必须在本地 manifest 和目录中注册，不接受远程 JavaScript。
- 测试与构建：仓库提供 `check`、`test:unit`、`test:integration`、`test`、`dist:win` 和 `build`。仓库没有 ESLint 或 TypeScript，因此不能宣称执行不存在的 lint/typecheck。

### 0.4.0 最小改造方案

1. schema v4 只扩展现有标签为跨空间“当前会话”，不把固定站点迁移成会话。
2. 左侧跨空间显示当前会话，固定站点仍按当前空间过滤；普通打开复用规范化 URL，显式新建允许副本。
3. 工作首页只消费连接器返回的真实数据或真实空/错误状态，领域指标不写在 UI 中。
4. 连接器 Registry、Connection、Execution、SecretStore、Cache 与 IPC 位于主进程；Zoho 是本轮唯一真实查询实现。
5. Emma、Customer Ops、Gitee 和 B1 只注册只读契约/占位，避免错误耦合或重复现有 Zoho-to-Gitee 插件。
6. 继续复用 `persist:qiye-sites`，避免升级导致网站退出登录。

以下 0.2 内容保留为历史审计记录。

本文记录“多空间、本地优先的网页工作台”迭代开始前的仓库事实、风险和兼容策略。结论来自当前代码与本机数据的只读审计，不代表已经接入任何云端服务。

## 当前技术栈

- 桌面壳层：Electron 44，主窗口为 `BrowserWindow`。
- 网页承载：远程站点由单个 `WebContentsView` 显示，不使用 `iframe`。
- 前端：原生 HTML、CSS、JavaScript；没有框架、路由库、状态管理库或 TypeScript。
- 本地数据：Electron `userData` 目录中的 `site-nest-data.json`。迭代前 schema 为 `version: 2`。
- Chrome 书签：只读解析 Chrome 配置中的 `Bookmarks` 与 `AccountBookmarks`，合并后写入栖页自己的全局书签库。
- 登录会话：所有内置网页和奶昔签到窗口共用 `persist:qiye-sites` 持久分区。
- 自动签到：主进程中的隐藏 `BrowserWindow` 复用同一持久分区，验证页面状态后才提交奶昔签到请求。
- 构建：`build:code` 只验证 main/preload/renderer 代码；`package:portable` 和 `package:win` 才调用 electron-builder，必须显式执行。

## 迭代前数据事实

只读检查发现现有用户数据为 v2，包含 4 个站点、16 条 Chrome 书签、4 个固定站点和奶昔自动化状态；尚无 Workspace 字段。真实数据仅用于统计和之后的只读哈希比对，迁移验证必须在临时 `userData` 副本中完成。

## 主要风险

1. 旧版状态清洗函数会重建已知字段并丢弃未知字段。
2. 旧版读取逻辑把 JSON 损坏、迁移错误和文件不存在都回退为默认数据；随后保存可能覆盖原文件。
3. 旧版直接写目标 JSON，进程中断时存在半写文件风险。
4. 站点 URL 去重、排序和固定状态原本是全局语义，不能直接套用到多空间。
5. 当前只有一个真实浏览分区；把旧站点自动迁移到新分区会令所有现有网站退出登录。
6. `WebContentsView` 位于渲染页面上方，页面动作抽屉必须收窄原生 View，不能只用 HTML 覆盖。

## 最小改造方案

### 数据与迁移

- schema 升级到 v3，增加三个稳定 ID 的系统空间：`personal`、`work`、`research`。
- 旧站点默认迁移为 `workspaceId: personal`、`siteKind: normal`、`openMode: internal`、`browserProfileId: default`、`assistantIds: []`。
- Chrome 书签保持全局；书签被添加为站点时才选择目标空间。
- 迁移必须幂等。首次把 v2 持久化为 v3 前，保留独立 v2 备份。
- 写入采用同目录临时文件加替换；解析或迁移失败时抛错并禁止覆盖原文件。
- URL 去重、站点顺序、固定站点和最近访问都按空间计算。

### 会话兼容

- 所有既有站点继续使用 `browserProfileId: default`，其适配器仍映射到原分区 `persist:qiye-sites`。
- 本轮只建立 BrowserProfile 数据接口，不宣称个人/工作 Cookie 已真实隔离。
- 不主动迁移、清除或重命名旧分区；SAP/NodeSeek 的显式修复动作仍只在用户点击时执行。

### 自动化与助手

- 保留原 `automations` 路由和奶昔 IPC，把界面归入自动化中心的“签到任务”。
- 助手 manifest 随应用本地打包，渲染进程只提交固定的助手 ID 和动作 ID。
- 主进程重新获取当前页面上下文、检查启用状态与最小权限，再执行白名单动作。
- 不允许远程脚本，不读取页面正文，不记录完整 URL、Cookie、令牌、密码或请求头。
- 未配置的连接器明确标记为未配置，不产生成功日志。

## 验证策略

- 用 Node 内置 `node:test` 覆盖迁移幂等性、空间隔离、站点 CRUD、Zoho 严格匹配、工单号提取、权限检查和日志脱敏。
- Electron 集成回归一律使用临时 `QIYE_TEST_USER_DATA`；验证 v2 副本迁移、空间重启持久化、旧路由和关键页面。
- 分别做 1480×920 与 1060×700 截图检查，再运行 Windows 便携版构建。
- 仓库没有 ESLint 和 TypeScript，因此不能把语法检查冒充 lint/typecheck；最终报告分别列出实际存在和执行的命令。
