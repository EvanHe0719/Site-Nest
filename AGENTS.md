# 栖页开发约定

- 使用 Electron 与原生 HTML/CSS/JavaScript，复用现有主进程服务及 preload 白名单。
- 用户状态属于用户。测试必须使用临时 `QIYE_TEST_USER_DATA`，不得调用真实账号签到、写入真实 Drive 或读取密码库来冒充回归。
- 持久状态以 `electron/sync/record-sync-store.cjs` 的 SQLite 为准，JSON 为兼容镜像。迁移必须事务化并保留一致性旧库备份。
- 不删除浏览身份、Cookie、凭据或用户记录来处理一般错误。跨电脑只迁移经过白名单过滤的数据；凭据仍留在本机。
- 网页内容和导入脚本均为不可信输入；敏感动作由主进程校验。诊断不记录正文、网址参数、账号或密码。
- 不把扩展“已加载”、本地模拟签到或离线同步测试称为真实账号功能验收。

## 验证与交付

- `npm run check`：lint、类型检查、单元测试及串行 Electron 集成测试。
- `npm run audit:ui-actions`：界面动作与 IPC 审计。
- 发布版冒烟使用 `QIYE_TEST_PACKAGED_EXE` 指向 `release/<版本>/win-unpacked/栖页.exe`；备份主窗口回归可用 `QIYE_TEST_ARTIFACT_DIR` 保留隔离测试截图。
- `npm run build:code`：语法验证，不打包。
- 用户已确认后续默认生成目录版：交付使用 `npm run package:dir`，保留完整 `release/<版本>/win-unpacked/`，成功核验后更新 `release/启动栖页.lnk`。不覆盖已存在的非空版本目录，新发布先更新版本。只有用户明确要求安装版时才运行 `npm run package:win`；便携版也仅在明确要求时生成。版本以 `package.json` 为准。
- 测试失败应报告原因及重跑范围；不得删除断言或降低覆盖率来制造通过。
- 使用说明见 `docs/daily-use-guide.md`，同步协议与升级边界见 `docs/sync-conflict-resolution.md`，历史变更见 `CHANGELOG.md`。
