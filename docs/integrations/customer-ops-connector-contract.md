# Customer Ops 只读连接器契约

## 0.5.63 本机页面桥接

按用户明确要求，Zoho 识别客户后在栖页直接显示对应的 Customer 账号资料。此功能复用已登录 Customer 页面中的同源接口，与下文尚未实现的通用只读连接器分开：

- `GET /api/credential-vault/credentials?customerId=...`：按 Customer 客户范围返回账号元数据，不含明文。
- `POST /api/credentials/{id}/reveal`：仅在点“显示”时使用，要求原 `credential.secret.view` 权限并写访问审计。
- `POST /api/credentials/{id}/copy`：仅在点“复制密码”时使用，要求原 `credential.secret.copy` 权限并写独立访问审计。

现有 `handover_token` 留在 Customer 页面中用于同源请求，不传给栖页主进程或 Zoho。主进程将匹配 token、工单页面、公司、客户 ID 与已返回凭据 ID 关联，每次操作前后验证；读取密码前再次查询当前客户列表，避免旧凭据归属继续使用。账号字段只返回白名单；地址作为文本显示，支持裸服务器/IP及独立端口。

密码只用于本次面板显示或主进程剪贴板复制，不保存到 SQLite、历史、同步、诊断或 AI。显示 15 秒后遮蔽，窗口失焦或上下文变化清除；复制 30 秒后仅清除仍与本次内容相同的剪贴板。源代码契约已核对，本地测试使用虚构账号；实际服务与账号权限需要在用户环境中验证。

## 通用只读连接器规划

相邻 Customer Ops 项目存在面向其自身页面、受登录保护的内部接口，但没有发现可确认稳定、可供栖页跨应用调用的只读连接器 API。栖页不读取其数据库、不依赖其表结构、不复用用户密码，也不把内部页面接口冒充正式集成。`customer-ops` 只读连接器仍为占位；以下 API 契约属于未来接入设计。

0.5.47 已提供独立的**客户资料快捷入口**，不依赖上述 API：手动保存名称与 `?appPage=credentials&customerId=...` 地址，再在网页中选中客户名称，右键明确选择保存的入口。设置的 Customer 卡片及 Zoho 页右侧助手均可打开入口管理；旧的不可用 Customer API 动作已移除，避免与可用入口混淆。名称仅筛选候选，同名项显示空间、来源与客户 ID，不自动建立客户绑定。入口属于普通站点，访问仍由 Customer 原登录和权限控制。使用步骤见 [日常使用指南](../daily-use-guide.md)。

长期关联必须保存稳定 ID：

```text
Zoho Account ID <-> Customer Ops Customer ID
```

客户名称只可用于候选匹配，不能作为长期唯一键。

## 解析客户

`GET /customers/resolve?zohoAccountId=...&zohoContactId=...&customerName=...`

建议响应：

```json
{
  "matched": false,
  "multipleCandidates": true,
  "customerId": null,
  "candidates": [
    {
      "customerId": "stable-id",
      "displayName": "客户名称",
      "matchReason": "zohoAccountId"
    }
  ]
}
```

解析优先顺序为稳定 Account ID、稳定 Contact ID、最后才是人工确认的名称候选。多个候选不得自动绑定。

## 查询客户上下文

`GET /customers/{customerId}/context`

建议响应：

```json
{
  "customer": { "id": "stable-id", "name": "客户名称" },
  "systems": [{ "name": "SAP", "environment": "生产" }],
  "databases": [{ "type": "MSSQL", "connectionStatus": "unknown" }],
  "companies": [{ "name": "账套 A", "enabled": true }],
  "projects": [{ "id": "project-id", "name": "开发项目" }],
  "deployments": [{ "version": "1.2.3", "status": "deployed" }],
  "owners": [{ "role": "consultant", "displayName": "顾问" }]
}
```

上例只定义字段形状，不是实际客户数据。

## 语义约束

- `companies[].enabled` 仅表示账套启用状态。
- `databases[].connectionStatus` 才表示最近数据库连接检测结果。
- 两者必须分别展示；禁止把“启用”推断成“数据库连接正常”。
- `matched=false`、`multipleCandidates=true`、无接口、权限不足和无数据是不同状态。
- 人工绑定必须记录 Zoho Account ID、Customer Ops Customer ID、操作者和时间，支持解除绑定。

## 通用只读连接器禁止返回或记录

- 数据库密码
- SAP 密码
- VPN 密码
- API Token
- 管理员密码
- 完整连接字符串中的凭据

连接器凭据只存 `ConnectorSecretStore`。主进程执行请求并向渲染进程返回最小字段；日志只记录连接器、操作、耗时、状态和脱敏错误。

## 正式接入前仍需确认

1. 由 Customer Ops 提供稳定、版本化、只读且可撤销授权的 API。
2. 明确服务认证方式、调用方身份、限流和审计要求。
3. 明确稳定客户 ID 与 Zoho Account ID 的绑定写入位置。
4. 明确系统、数据库、账套、项目、部署和负责人字段的真实语义。
