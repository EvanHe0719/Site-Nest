# 栖页书签同步扩展

这是栖页的本机配套扩展，扩展 ID 固定为 `jecggihbimfjanhjabedkomnpjooeodc`。它只连接本机 `http://127.0.0.1:43127`，不访问网页正文，不读取 Cookie，也不直接登录 Google。

## 首次连接

1. 在栖页进入“设置与数据 → 账号与同步 → Chrome 书签”，打开配套扩展目录。无需从 Chrome 应用商店下载，也不需要 Google API 密钥。
2. 在 Chrome 打开 `chrome://extensions`，开启右上角“开发者模式”，点击“加载已解压的扩展程序”，选择上一步打开的目录（目录内应直接包含 `manifest.json`）。
3. 回到栖页的 Chrome 书签同步设置，生成配对码。
4. 打开 Chrome 工具栏中的“栖页书签同步”，填写配对码和本 Chrome 的名称，点击“连接栖页”。

每个 Chrome Profile 单独配对。扩展里的名称是为了区分 Profile，不是 Google 账号身份验证。首次连接读取该 Profile 的完整书签树；之后支持栖页与 Chrome 之间新增、改名、移动和删除。书签栏等系统文件夹与管理员管理的书签不能修改。

请保留扩展目录。栖页升级后，点击栖页的“打开扩展目录”更新稳定目录内的文件，再在 Chrome 扩展管理页点击本扩展的重新加载按钮；固定扩展 ID 不变。公司策略如果禁止开发者模式，需要由管理员允许，不能通过栖页绕过策略。

请同时运行 Chrome 与栖页。Chrome 的修改会触发同步；栖页中的待处理修改通常在下一次连接检查时执行，也可点“立即同步”。关闭一方时停止交换，重开后自动继续。Chrome 同步到 Google 云端的速度及成败由 Chrome 管理，扩展显示“已连接”不代表 Google 云端同步已经完成。

## 操作确认与断开

- 每次执行前会核对 Chrome 当前节点，节点已被改动时暂停该操作供栖页处理。
- 删除文件夹前核对整棵子树；恢复时新建节点，不复用 Chrome 原来的节点 ID。
- 执行结果先保存在扩展本地，收到栖页确认才清除。断连或确认丢失不会重复执行新增操作。
- Chrome 在操作中关闭时，该操作标记“结果待确认”，不盲目重放；在栖页检查后重试。
- 扩展“断开此 Chrome”只清除此 Profile 的连接令牌，不删除书签；如需撤销服务器授权，请在栖页解除配对。

配对令牌保存在本机扩展存储，只对扩展受信任上下文开放，不使用 Chrome storage.sync。它不是加密密码库，不应与账号密码混用。栖页侧令牌由系统安全存储保护。

## 开发协议

MV3 service worker，权限为 `bookmarks`、`storage`、`alarms` 及上述固定 loopback URL。`manifest.key` 只有公钥，用于保持扩展 ID，不能充当连接凭据。

- `POST /v1/pair`：`{code,clientId,label}` → `{token}`。
- `POST /v1/sync`：Bearer token，`{clientId,nodes,receipt?}` → `{command?,ackReceiptId?}`。
- `receipt`：`{id,commandId,status,code?}`，status 为 applied/conflict/failed/uncertain。
- 每次交换传递完整树快照；危险 URL 原样显示为书签数据，但扩展拒绝创建或恢复非 HTTP/HTTPS 项目。

测试使用模拟 Chrome API 和隔离配置，不读取用户真实书签。参考 [Chrome Bookmarks API](https://developer.chrome.com/docs/extensions/reference/api/bookmarks)、[Service worker 生命周期](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)、[存储 API](https://developer.chrome.com/docs/extensions/reference/api/storage)。
