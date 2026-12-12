# Customer 客户快捷入口 QA — 0.5.47，2026-10-08

- 已目视实际 EXE 1480×820 添加／保存和 1060×820 重启后列表截图；标签、链接、保存、搜索和打开按钮可见，无横向溢出。证据：`.codex-artifacts/release-0.5.47/customer-exe/`。
- 实际原生右键链路、设置真实点击、网页导航、查询参数保留、过期目标校验及重启由交互断言验证；截图本身不证明保存或导航成功。
- 完整检查、打包核对与旧包保留结果见 `docs/releases/0.5.47-customer-shortcuts.md`。真实客户账号及密码展示未测试。

final result: passed

# AI 对话整理 QA — 0.5.46，2026-10-07

范围：置顶、单主题回收与恢复、整段 Markdown／TXT 导出；保留已有阅读、草稿及归档功能。

- 已目视实际 EXE 1480×920 与 1060×780 截图：标题操作、更多菜单、回收提示及恢复后的草稿完整，窄窗无横向溢出。证据：`.codex-artifacts/release-0.5.46/conversations-exe/`。删除、导出及持久化结果来自实际交互断言，未由截图推断。
- 实际 EXE 通过删除确认／取消、生成保护、置顶、搜索隔离、回收恢复、导出隔离、关闭历史后的保护，以及重启后消息和草稿恢复。系统文件选择结果仅在临时进程中模拟，主进程实际写文件。
- 753 项单元、81 项集成、lint、类型、191 文件语法及动作审计通过。202 个源码／资产与包内一致，旧目录保留，固定启动入口已更新。详见 `docs/releases/0.5.46-conversation-management.md`。
- 首次旧测试缺少新字段默认值与旧空态文案已修正，保留原隔离和持久化断言后重跑通过。未访问真实账号、用户数据库或云同步，其他系统缩放未验证。

final result: passed

# 脚本库与运行范围 QA — 0.5.45，2026-10-05

范围：名称／域名、状态与已有标签筛选；已安装／回收站；相关诊断优先；空间选择、精确主机排除及离线撤销授权。

- 已检查实际目录 EXE 的 1480×920 与 1060×760 截图，筛选与设置控件完整，窄窗可滚动，无横向溢出；截图见 `.codex-artifacts/release-0.5.45/script-library-exe/`。操作成功、资源停止和输入保护来自实际交互断言，未从截图推断。
- 实际 EXE 通过搜索／筛选／恢复、离线撤销、范围保存、输入保留、精确域名与子域名区分、空间匹配及重启持久化；原编辑器的草稿／审核／取消／诊断／停止流程专项通过。
- 730 项单元、80 项集成、类型与 lint、190 文件语法及动作审计通过；201 个源码／资产与包内一致，旧包未覆盖，固定入口已核验为 0.5.45。证据和校验值见 `docs/releases/0.5.45-userscript-library-scope.md`。
- 新用例初次把活动页的资源原因误断言为后台输入保护原因，已移动断言到隐藏网页后，保留输入保护检查并重跑通过；截图定位调整不改产品。网站排除／高级授权维持本机权限记录，未访问真实账号或云同步，其他缩放比例未验证。

final result: passed

# 网页脚本管理 QA — 0.5.44，2026-10-04

范围：当前页脚本诊断与日志筛选；远程检查取消和总时限；受管资源停止与受保护刷新；现有脚本编辑、本机草稿、语法提示和审核版本。

- 已目视实际目录 EXE 的 `.codex-artifacts/release-0.5.44/scripts-exe/scripts-editor-draft-wide-draft.png`（1480×920）及 `scripts-editor-commit-narrow-draft.png`（1060×760）：代码区、行号、保存反馈和主要操作完整，未见横向溢出。实际网页状态面板、停止、保存后刷新及未保存输入保护由交互断言验证；不从截图推断操作成功。
- 草稿跨重启、代码不执行的语法检查、取消审核保稿、新版原 ID 与数据保留、日志组合筛选和远程取消／迟到结果通过实际 EXE。运行资源清理、命令防重复／超时、同 URL 文档代际、权限确认竞态与草稿冲突另有单元及真实 Electron 回归；停止提示区分清理成功与未确认，不能撤销所有网页改动。
- lint、类型检查、707 项单元、79 项集成、187 个文件语法与动作审计（0 错误／0 警告）通过。196 个源码／资产文件与包内逐字节一致，常规宽窄窗口／AI／下载入口亦通过。固定启动入口指向 0.5.44，旧发布目录保留。证据及校验值见 `docs/releases/0.5.44-userscript-management.md`。
- 初次新增网页用例的排除文案断言、复用 EXE 冒烟脚本的旧版号均已修正并重跑，程序包不受这两处测试修正影响。仅使用隔离样本、本地网页及受控来源；未访问真实用户数据库、账号或云同步，其他系统缩放比例与真实网站效果未验证。

final result: passed

# 站点批量整理与下载恢复 QA — 0.5.43，2026-10-04（历史）

范围：“我的站点”按需进入批量管理与本机最近一步撤销；“下载与资料”按错误类型恢复，以及缺失原文件重新定位。

- 已独立目视实际目录包 `.codex-artifacts/release-0.5.43/site-bulk-exe/site-bulk-exercise-wide-selection.png`（1480×920）及 `site-bulk-reopen-narrow-selection.png`（1060×760）：选择框、选中背景、计数、目标分组、置顶和删除入口清楚，窄窗自然换行，没有横向溢出；退出批量管理后卡片打开与拖动恢复。实际界面专项另验证原生删除确认、取消、移组／取消置顶／删除的撤销、筛选清选、外空间禁选、内置站点保护、单项移组撤销及重启保存。交互结论来自断言，不由静态截图推断。
- 已目视实际包 `media-exe/missing-1060.png` 与 `media-exe/exercise-relocated.png`（1060×920）：文件缺失提示、重新定位／检查入口、笔记和标签仍可见；定位成功后播放器和保留的标签显示正常。1480px 缺失状态亦保存截图。取消、元数据保留、2 秒 WebM 解码、Range 与重启路径由实际 EXE 双 Inspector 探针验证；文件选择框的取消／选择回调仅在隔离测试进程中模拟。
- 复核发现并修复无响应网页的删除预检无限等待，以及确认期间同 ID 站点被同步修改后仍可能被删除的时序缺口。新增 8 秒整批时限和确认快照检查；超时或冲突整批拒绝，之后的站点队列仍可运行。
- `npm run check` 通过 638 项单元及 77 项集成；增加上述 4 项保护测试后重新跑全部单元为 642/642，最终 lint、181 文件语法检查及界面动作审计（0 错误／0 警告）通过。实际 EXE 批量与媒体专项均通过；188 个生产源码／资产文件与包内逐字节一致。记录在 `.codex-artifacts/release-0.5.43/`，详见发布说明。
- 所有数据为临时隔离样本，没有访问真实用户数据库、账号或云同步，没有验证真实抖音目标下载和其他系统缩放比例。固定入口已指向 0.5.43；检测到的用户 0.5.38 进程保持运行，未代为关闭。

final result: passed

# 站点拖拽、分组打开与最近关闭 QA — 0.5.42，2026-10-01（历史）

范围：“我的站点”的专用手柄拖拽排序、拖入分组与打开本组；按标题或网址筛选并恢复指定的最近关闭网页；相关异步导航及模态框恢复保护。保留现有品牌、站点图标与侧栏结构。

- 实际目录版为 `release/0.5.42/win-unpacked/栖页.exe`。包内交互日志为 `.codex-artifacts/release-0.5.42/packaged-actions.log`，截图及状态记录位于同目录 `packaged-actions/`；所有测试使用隔离的临时用户资料和本地 HTTP 网页，没有操作真实账号、用户网页草稿或云端数据。
- 已逐张目视实际包 `site-actions-exercise-dragged-groups.png`、`site-actions-exercise-final.png`（1480×920）和 `site-actions-reopen-final.png`（1060×700）：卡片底部专用拖拽柄、组头“打开本组”及原有分组选择／编辑入口清晰，宽窗三列、窄窗两列正常。窄窗保留纵向滚动，长分组名称省略，未发现页面横向溢出或关键操作被覆盖。截图体现移动后的布局；拖动交互是否成功以实际包测试断言为依据。
- 实际包站点专项使用 Chromium 从真实手柄产生的拖拽数据，验证卡片视图按左右位置、列表视图按上下位置排序，拖入左侧分组、保留置顶与所属空间，并通过第二次进程启动确认顺序及分组持久化。搜索结果仅剩一个站点时，打开本组仍处理当前空间的全部三个成员；首次仅一个成员拥有网页实例，另两个保留为待加载标签。再次打开复用三个标签和原网页实例，网页输入草稿与 JavaScript 哨兵保持；选择另一个成员后才增加该网页的请求，未选择成员、其他分组及其他空间站点没有请求。证据为 `site-actions-first-group.json`、`site-actions-exercise.json`、`site-actions-reopen.json` 和同轮本地服务器断言。
- 已目视实际包 `recently-closed-wide.png`（1280×820）、`recently-closed-narrow.png`、`recently-closed-stale-empty.png`（1060×700）：标题、搜索、空间筛选、记录标题／域名／空间／时间层级清楚，关闭及恢复按钮完整，失效提示与空态可读，未发现原生网页遮挡。实际包专项另外验证指定旧记录恢复、跨空间恢复、消费后刷新、重复点击与失效记录不误恢复其他网页、Esc／关闭按钮及焦点返回。取消对话框后回到同一站点的原活动副本标签，网页实例、未提交输入和 JavaScript 状态均保持；这项交互结论来自测试，并非从静态截图推断。
- 源码专项初次暴露待加载标签的 `webContentsId: null` 被前端数值归一化成 `0`。修复为只保留正的安全整数，其余保持 `null`，原“仅一个网页实例”断言未降低；证据为 `site-actions-first.log` 与修复后 `site-actions-recheck.log`。中间一次探针使用 Electron 未提供的 `Browser.getWindowForTarget` 失败，改为以已支持的窗口尺寸参数启动第二个真实窄窗口，保留交互、持久化及布局断言。最近关闭专项同时修复恢复结果未返回最新状态导致记录残留，以及取消模态框时按站点选中第一个副本的问题。
- 首次完整检查为 591 项单元通过、集成 74/76：旧菜单完整标签预期未包含新增“最近关闭列表…”；另一次侧栏测试在切空间后首次打开站点时收到迟到的空浏览状态，导致页面隐藏。菜单预期已补齐，未删除原有检查；空状态问题以确定性时序测试复现后修复，不以单次重跑通过代替定位。`site-presentation-before-fix.log` 记录两项失败，`site-presentation-after-fix.log` 记录最终 18/18 通过，覆盖迟到空状态、更新的本地导航、模态框和恢复附着期间的新操作。正常打开不会增加多余的标签选择 IPC。
- 最终完整 `npm run check` 通过：597 项单元测试、76 项串行 Electron 集成测试；界面动作审计为 107 项注册动作、60 个关键控件，0 错误／0 警告；177 个文件语法检查通过。实际 EXE 两项新增交互专项 2/2 通过，常规宽窄窗口发布验证通过，183 个源码／资产文件与工作区逐字节一致，记录见 `check.log`、`audit.log`、`build-code.log`、`packaged-actions.log` 和 `verification.json`。固定入口已指向 0.5.42；仍在运行的用户 0.5.38 实例未关闭。
- 目视范围限于上述实际包截图尺寸与状态，没有验证其他系统缩放比例。打开本组保留延后加载策略；这些本地交互及请求断言不构成真实网站网络提速、外部浏览器行为或真实账号功能的验收。

final result: passed

# 阅读、网页加载与运行位置 QA — 0.5.41，2026-10-01（历史）

范围：独立“小序对话”的列表折叠、专注阅读、字号与消息查找；网页加载反馈及侧栏拖动捕获修复；设置中的当前运行版本和程序目录。

- 实际目录版 EXE 为 `release/0.5.41/win-unpacked/栖页.exe`。截图与验证记录位于 `.codex-artifacts/release-0.5.41/`，使用临时用户目录、本地模拟 AI 和本地测试网页。
- 三张实际包截图已独立目视复核：`packaged-wide-reading-focus-search.png`（1480×920）、`packaged-narrow-reading-focus-search.png` 和 `packaged-narrow-runtime-location.png`（1060×700）。宽窄专注阅读中的展开列表、退出专注、字号、查找计数与前后切换、关闭、回到最新、输入和发送均完整可见；命中高亮清楚，没有明显控件遮挡或页面横向溢出。窄窗“关于”卡片完整显示 0.5.41、当前程序目录、打开程序目录入口和升级说明。
- 实际包验证覆盖专注模式隐藏对话列表、18px 字号生效、当前查找命中文字、切换至下一处匹配、退出专注后草稿保留，以及运行目录来自当前 EXE。字号与折叠偏好跨进程恢复、Ctrl+F／Esc、跨 Markdown 行内样式匹配、指定原文目标优先和宽表格横向定位，由源码 Electron 专项回归覆盖；这些交互结论以测试断言为依据。打开程序目录按钮的主进程路径限制与错误反馈由单元测试覆盖，本次实际包截图不证明已调用系统资源管理器。
- 包内导航专项 2/2 通过：慢加载／失败提示占据原生网页视图上方的独立区域，提示底部与网页框顶部一致；窄窗可用宽度为 640px，未被原生视图盖住。等待浏览身份初始化时停止不会迟到发出导航，失败后重试可恢复。证据为 `packaged-navigation.log` 及 `packaged-navigation/browser-load-feedback.json`。
- 侧栏捕获修复通过完整侧栏集成回归和两项新增单元测试：原生视图隐藏导致捕获丢失后，按下状态的移动可恢复拖动；悬停、其他指针不误改宽度，取消和失焦能结束拖动。原有侧栏偏好、键盘、折叠及网页实例保留验证继续通过。
- 完整 `npm run check` 通过：566 项单元测试、74 项串行 Electron 集成测试。实际包 178 个源码／资产文件与最终工作区一致，记录见 `check.log`、`verification.json` 和 `verify.log`。此次目视限于上述三种截图状态；没有验证其他系统缩放比例，也没有据本地导航数据宣称真实网站比外部浏览器更快。

final result: passed

# 草稿、阅读位置与下载流程 QA — 0.5.40，2026-10-01（历史）

范围：独立“小序对话”的本机草稿与回到最新；下载中心的三步引导、折叠画质与更多筛选，保留现有品牌和导航。

- 实际 EXE 截图在 `.codex-artifacts/release-0.5.40/`，包括 `packaged-wide-reading-position.png`、`packaged-narrow-draft-restored.png`、`packaged-wide-download-first-use.png` 和宽窄两档 `packaged-*-download-filters.png`。对应 1480×920 与 1060×700，版本 0.5.40，使用临时用户目录及本地模拟 AI。
- 聊天目视通过：蓝色用户消息、Markdown 层级与原布局保持；草稿内容及仅本机提示可见；回到最新按钮位于消息区内，未遮挡输入和发送控件。长消息正常在消息区滚动，没有页面横向溢出。
- 下载默认状态目视通过：新增下载卡片突出粘贴、预览和保存步骤；高级筛选与画质不会在首次使用时全部展开。预览、取消保存和筛选清除的行为由下载页专项回归覆盖，源代码截图为 `media-preview-1480.png` 与 `media-filters-1060.png`。
- 首次实际包复核发现展开高级筛选时，字段在右侧挤占搜索行并留下大片空白。补充 details 内容包装的布局规则后，高级字段在搜索下方完整占据一行：宽屏四字段横排，窄屏两列。新增位置和整行宽度断言通过，最终宽窄实际包截图再次独立目视通过。
- 草稿跨三次进程启动、空间/主题隔离、未发送不入消息、发送时新编辑保护、失败/停止恢复、清空后的迟到事件保护、删除标记完整性均通过；阅读测试覆盖流式、完成、停止、失败、重试、主题切换与 1060px 窗口配 420px 侧栏。
- 全量检查为 545 项单元测试、72 项集成测试；最后 CSS 修正后仅重跑受影响下载页专项，随后重新打包并完成全部实际 EXE 验证。包内 175 个源码/资产文件与当前工作区一致，详细日志、校验值和验证范围见 `docs/releases/0.5.40-drafts-reading-downloads.md`。

final result: passed

# AI 回答排版与复制 QA — 0.5.39，2026-10-01（历史）

范围：独立“小序对话”页的助手回答增加 Markdown 排版、表格、代码块和复制操作；保留右蓝左灰气泡及现有导航与主题管理。

- 实际 EXE 截图位于 `.codex-artifacts/release-0.5.39/`：`packaged-wide-markdown-answer.png`、`packaged-wide-markdown-code.png`、`packaged-narrow-markdown-answer.png`、`packaged-narrow-markdown-code.png`，对应 1480×920 与 1060×700。使用临时用户目录和本地 SSE 演示回答，没有连接真实 AI 账号或业务数据库。
- 四图独立目视复核通过：标题、正文、行内代码层级清楚；表格边框及列完整，代码语言条和复制反馈可见；右侧用户消息保持浅蓝。宽窄窗口均未见页面横向溢出或复制、输入控件被裁切。长回答通过消息区滚动，视口边缘的内容截断属于正常滚动状态。
- 定向 Electron 回归验证流式未闭合代码围栏、停止/重试、原文持久化及重开、完整回答和代码的精确复制、复制失败重试，以及复制操作跨流式/完成重绘的并发保护。复制验证使用替身，不覆盖系统剪贴板。
- 长代码与宽表格的块内横向滚动另以 1060px 窗口配 420px 侧栏验证，并保留源码截图；实际包截图中的普通长度 SQL 不用于证明超长行滚动。
- HTML/危险链接、远程图片不自动请求，以及四类病态文本完整纯文本回退检查通过；这些是本功能的定向验证，不声称完成全应用安全审计。
- 535 项单元测试、71 项集成测试、控件审计、语法检查及实际包验证通过；包内 174 个源码/资产文件与工作区一致。详细日志、校验值和范围见 `docs/releases/0.5.39-ai-markdown.md`。

final result: passed

# 侧栏调宽与对话气泡 QA — 0.5.38，2026-10-01（历史）

范围：按用户标出的侧栏右边界增加拖动调整；移除消息中的“你／小序”标签，右侧用户消息默认浅蓝，左侧助手回复保持浅灰。

- 实际 EXE 截图位于 `.codex-artifacts/release-0.5.38/`：`packaged-wide-resized-sidebar.png`、`packaged-narrow-resized-sidebar.png`、`packaged-wide-chat-bubbles.png`、`packaged-narrow-chat-bubbles.png`，对应 1480×920 与 1060×700。临时用户资料、本地模拟 AI 回答，无真实账号。
- 四图独立目视复核通过：拖宽后边界清楚，空间保持横排；站点卡片正常缩列，长标题省略且操作按钮可见。对话为右蓝左灰，无可见说话者标签；输入框、发送、重命名和归档可见，没有明显重叠或越界裁切。
- 这四图工具均收起；展开父子层级由实际 EXE 的几何断言和同目录 `packaged-wide-tools.png`、`packaged-narrow-tools.png` 记录，未仅凭收起截图宣称展开目视验收。
- 侧栏真实指针、键盘、双击、Escape、上下限、窄窗、折叠恢复、重启宽度记忆通过；网页仍为同一实例，未提交草稿与 JS 状态保持，HTTP 导航仅一次。
- 对话完成及流式状态的颜色、左右位置、纯正文和无障碍标签通过；既有停止、重试、搜索、归档与持久化检查保留。
- 完整工程检查及实际包验证通过，详见 `docs/releases/0.5.38-sidebar-resize-chat.md`。Windows 遮挡开关仅用于隔离测试，生产策略没有变更。

final result: passed

# 工具层级 QA — 0.5.37，2026-09-29（历史）

范围：用户要求工具展开项紧接父入口，以层级展示，固定的小序／下载排在整个工具组之后；其余布局保留。

- 参考：用户侧栏截图 `.codex-artifacts/release-0.5.37/reference-sidebar-before.png` 及对应文字修正，截图展示的是修改前问题。
- 实际包截图：同目录 `packaged-wide-tools.png`（1480×920）、`packaged-narrow-tools.png` 与 `packaged-narrow-rail.png`（1060×700）。均为临时用户目录，未使用真实账号。
- 目视结果：展开子项在工具正下方，缩进与细竖线清楚；常用固定项保持一级对齐并排在子项之后。窄窗默认四个子项无裁切、重叠或多余滚动条，底部账号与设置完整可见；图标侧栏没有残留缩进。
- 交互：实际 EXE 验证父子几何顺序、宽窄布局、固定历史入口、工具折叠、侧栏折叠与偏好恢复；源码侧栏回归补充固定／取消固定后的层级验证。
- 独立复核三张实际包截图通过。本轮范围内没有待修复视觉问题。

final result: passed

# 参考图侧栏与站点页 QA — 0.5.35，2026-09-27（历史）

## Source and implementation

- Source visual truth: `.codex-artifacts/reference-layout-0.5.35/reference.png`，用户提供的 1480 × 920 原图。
- Implementation: `.codex-artifacts/release-0.5.35/packaged-wide-sites.png`，最终 0.5.35 实际 EXE，1480 × 920；同目录 `packaged-narrow-sites.png`、`packaged-narrow-tools.png`、`packaged-narrow-rail.png` 为 1060 × 700。
- State: 默认个人空间、三个内置站点、无历史／未打开网页、默认固定小序和下载、工具折叠；与参考图的产品区域一致。截图使用临时用户目录，无真实账号或云端写入。
- Density: 原图与主实现截图均为 1480 × 920 像素，CSS 视口相同，1× 原尺寸比较，无裁剪、拉伸或密度换算。
- Existing native Electron product: 保留既有 HTML/CSS、PNG 品牌 Logo 和授权图标库，不另起 Web 原型。参考中的 Logo、助手素材和站点标记均已有可用资产，没有缺失图像需要生成。

## Comparison history and evidence

1. 在同一次视觉输入中打开用户原图、实际 EXE 宽屏截图和窄窗口展开工具截图。侧栏结构已符合参考，发现 [P2] 卡片底部常驻图钉占用最近打开时间的空间，且参考图只展示编辑与更多。
2. 从卡片底部移除图钉，置顶／取消置顶保留在原有“更多”和右键菜单中；真实交互回归改为通过该菜单验证，未删除置顶、排序或数据保留断言。
3. 重新生成 EXE 并重跑验证。最终再次将用户原图与更新后的 `packaged-wide-sites.png`、`packaged-narrow-sites.png`、`packaged-narrow-rail.png` 放在同一次视觉输入中，以 original 尺寸查看。卡片文字恢复空间，桌面导航与主区比例对齐，窄窗口及收起状态没有覆盖持久控件或横向溢出。
4. Focused inspection: 在原尺寸全图中逐项检查左侧 0–272 px 区域（空间、工具、分隔线、底部）及主区 566–1410 px、340–485 px 的卡片和底部操作。文字与图标在原尺寸可辨识，因此未额外生成缩放裁图。完整同输入对比用于判断布局，局部检查用于确认间距、字重与操作排列。

## Required fidelity surfaces

- Fonts and typography: 沿用参考对应的 Segoe UI／Microsoft YaHei UI 字体栈、标题层级及小号辅助文字。站点标题、域名、简介保持原内容；窄卡片的长标题省略且完整名称仍可通过原交互查看。
- Spacing and layout rhythm: 桌面侧栏 272 px、主区左右 70 px；工具置于我的站点之后，固定工具在工具标题下，已打开网页在分隔线下。主搜索行仅搜索、空间、总数。1060 px 窗口使用 244 px 侧栏与较小边距；收起为 72 px。
- Colors and visual tokens: 保留暖灰 `#f3f2ee`、侧栏 `#f8f7f4`、白色卡片、青绿色选中态及轻边框，未套用新主题。参考中的绿色描边和编号是设计标注，不作为控件边框复制。
- Image quality and asset fidelity: 原 Logo、助手素材、站点图标及既有功能图标原样复用，比例和边缘正常；没有把界面截图铺成背景，也没有新增近似绘制素材。
- Copy and content: 使用“我的站点”“网站按分组统一管理，随手可达。”及原站点内容；不显示右下设计说明卡。组内置顶文案与实际排序行为一致。

## Findings and intentional differences

- 无剩余可执行的 P0/P1/P2 问题。卡片图钉造成拥挤的问题已修复并重新捕获。
- 保留既有“全部类型”筛选，将其以紧凑样式放在卡片／列表切换左侧；它不在参考中，但用于保留原有仅置顶／自定义筛选功能。
- 有真实浏览历史或今日任务时仍显示既有继续浏览／任务区域；参考和此次对照均为空状态，没有用假数据填充界面。
- 工具展开时保留内部滚动；窄窗口末项可通过滚动与键盘到达。收起状态使用原图标轨道，不在狭窄宽度强行显示三段文字。

## Verification and limits

- 原生 Electron 交互回归覆盖横排空间、工具顺序、站点无侧栏重复入口、原分组数据、卡片／列表切换、菜单置顶顺序、工具偏好、快速切空间与网页复用、首次历史页附着和重启恢复。
- 实际 EXE 检查覆盖 1480 × 920／1060 × 700、展开工具、侧栏收起与重新加载、底部可见、完整站点数量和无横向溢出；包内 170 个源码／资产文件与最终工作区一致。
- 已检查验证进程 stdout/stderr，无错误；CDP 求值也检查 exceptionDetails。脚本未订阅全部 Console／Runtime 异步事件，因此不声称完整控制台错误审计。
- 本次没有真实账号授权、外部站点下载或云同步验收；这些不属于参考图调整范围。
- 全量工程检查和发布校验结果记录在 `docs/releases/0.5.35-reference-layout.md`。

## Implementation checklist

- [x] 空间横排、工具前置、移除独立固定站点。
- [x] 保留原分组、置顶数据、网页会话与账号入口。
- [x] 修复卡片底部拥挤，重新打包并对照最终截图。
- [x] 实际 EXE 宽窄窗口及收起状态检查。

final result: passed

---

# 历史：时间轴展示 QA — 2026-09-12

## Source and implementation

- Source: `C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-e6d38374-7dfc-46d7-b124-856224bdca35.png`, 696 × 435 reference crop.
- Implementation: `.codex-artifacts/timeline-presentation/timeline-panel-1060.png`, 750 × 579 native Electron component crop; full viewport 1060 × 920. Also checked `timeline-panel-1480.png` and the 1480 × 920 full viewport.
- Additional states: `timeline-work-1060.png`, `timeline-list-1060.png` (same artifact directory), open detail card and edit form, empty search, adjacent dates, month navigation and wheel anchor.
- Native Electron is the target product, not a standalone website. Reused the existing HTML/CSS, data-driven SVG chart and icon system; no raster assets occur in the reference and no image generation or template replacement was needed.
- Density: captures use native CSS sizing at 1×. Compare component hierarchy and proportions, not a pixel-identical full-screen overlay: the supplied reference is cropped, mixes two tracks, and uses different event values. The requested single-track view intentionally replaces that mixture. The title supplied in the reference is synthetic test data only.

## Comparison history and evidence

1. Opened reference plus 1060/1480 component captures in the same comparison input. P2: toolbar used too many rows; the detail card was oversized and below the point, hiding dates. Blocked at this stage.
2. Moved month navigation alongside the view switch and retained secondary actions in a native “更多” menu; reduced the card to 248 px, compacted fields, and anchored it beside the point within the plot. Repeated native captures and compared them with the reference in one input.
3. Final reference/component/work/list comparison confirms date pills remain visible, the personal curve stays purple, the work view shows only its green observation, and the list remains usable with its existing horizontal scrollbar. Adjacent date pills have two-row collision handling. Screenshot and automated bounds checks agree that the detail card does not cover the date axis.
4. Added live resize acceptance. P2: the narrow-window chart measured its width after clearing its content, when the page scrollbar temporarily disappeared (a 10 px mismatch). Waiting longer did not fix it. Measuring before clearing, then observing actual canvas size, resolved the failure. Both window-width tests now pass with resize and keyboard date activation assertions intact; recaptured the final component.

## Required fidelity surfaces

- Typography: retained app font stack; 12 px title, 11 px detail fields, quiet axis labels. Full summary remains accessible in “更多详情” and via the field tooltip; no underlying record truncation.
- Spacing/layout: compact two-strip toolbar at desktop widths; chart height 320 px, 248 px card. The extra footer explanation and expandable metadata intentionally retain existing data semantics absent in the mock. No overlapping persistent controls in 1060/1480 captures.
- Colors/tokens: work #25806b, personal #873cff, matching date capsules and nodes, white chart/card surfaces, subtle gray guide lines. Direction changes the vertical value, not the track color.
- Image quality/assets: reference is UI and quantitative data, not bitmap art. Existing application icons remain crisp; chart geometry is generated from real observations, not decorative artwork or a screenshot background.
- Copy/content: real record title/date/type/summary/strength; no fake dates or synthetic values added to user data. Single-record work view intentionally shows a point, not an invented curve. More metadata is collapsed rather than deleted.

## Verification

- 448 unit tests passed; two native presentation tests (1060/1480) and existing real-pointer month/drag/keyboard/wheel/background-isolation regression passed.
- Tests cover date-pill activation, one selected track, exact detail title, edit entry, list persistence, work isolation, adjacent-date collision and empty state. Console error collection reported zero in the isolated presentation fixture.
- Lint/typecheck and UI action audit passed. No real credentials, remote sync or user records were accessed. No package was produced.
- Residual P3: screenshot cannot be pixel-identical because the user explicitly excludes the reference's mixed-track chart and production metadata/actions must remain accessible.

final result: passed

---

# 顶部小序翡翠外观 QA — 2026-09-12（历史验收，未改动）

## Source and implementation

- Source visual: `C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-46ab46bb-1824-4287-81e7-388196457736.png` (100 × 104 screenshot crop).
- Source component: `electron/companion/page-widget.cjs`, existing core, eyes and halo; not a generated approximation.
- Implementation: `.codex-artifacts/emerald-header/resource-panel.png` (1180 × 760 Electron capture, idle header state, isolated user data).
- Focused implementation capture: `.codex-artifacts/emerald-header/companion-header.png` (172 × 38, native header crop). Opened alongside the supplied source in the final comparison input; the smaller core and halo are the intentional 30 px slot scaling.
- Asset: `assets/companion-emerald.png` (288 × 288 RGBA); reproducible with `scripts/capture-companion-header-asset.cjs` from the original component at 4× density.
- App slot: unchanged 30 × 30 CSS px. Source figure is larger than the header; compare the orb/core proportions and material after proportional reduction, not the surrounding source screenshot's number or background.

## Comparison evidence

Opened source crop and full app capture together in one visual comparison input. Full view confirms search/control spacing is unchanged. Focused inspection of the header and the opened 288 px asset confirms green core, dark reflective eyes, white rim and translucent surrounding halo. The original lower companion is unchanged.

## Required fidelity surfaces

- Fonts/typography: no text or fonts changed; existing tooltip and accessible button label retained.
- Spacing/layout: same button footprint, centered asset, no displaced adjacent controls or overflowing persistent UI.
- Colors/tokens: removed apricot/brown overrides; source emerald material retained; hover uses existing application green. Unconfigured state desaturates the same asset rather than becoming an unrelated flat circle.
- Image quality: real existing component rendered into a transparent asset, not a screenshot of surrounding UI or an invented drawing. High-resolution source scales down cleanly; bright eye highlights necessarily become sub-pixel details at titlebar size.
- Copy/content: unchanged.

## Interaction and safety

No handler or state resolver changed. Idle/focused/thinking/paused/unconfigured rules, badge and reduced-motion behavior remain. Source-level six-state unit tests pass. An isolated daily-essentials Electron run passed after the old apricot assertion was replaced with the new asset assertion; one intermediate run hit an unrelated resource sampling-not-ready assertion and its immediate retry passed.

Final verification: 4/4 header unit tests and the isolated daily-essentials integration pass, lint and typecheck pass. Intermediate verification also encountered a 90-second integration timeout; the same test passed on retry without changing production behavior. A new reduced-motion assertion initially used the wrong selector substring and was corrected to the actual titlebar selector. These failures are recorded rather than treating every run as passed.

## Comparison history

- Initial asset export incorrectly used an unscaled viewport; not accepted. Corrected rendering zoom and offscreen capture; inspected the resulting centered high-density asset and actual app capture.
- Header replaced the existing apricot face with the source asset; no actionable P0/P1/P2 differences in the final visual comparison.

## Follow-up polish

- P3: small titlebar size cannot preserve the source crop's large-eye detail pixel-for-pixel. Material and silhouette are preserved by proportional scaling; no claim of pixel-identical large-size appearance.
- Static halo is intentional to avoid constant header animation; only the existing AI-thinking breath remains.
- This is a source-only change, not included in the previously built portable executable.

final result: passed
