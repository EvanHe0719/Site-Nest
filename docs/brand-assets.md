# 栖页品牌与侧栏图标

0.5.33 按用户选定方向更新：简洁现代的抽象页面标记，保留青绿色。替换应用 Logo 与侧栏功能图标，保留站点自己的图标。

## 应用 Logo

- `assets/app-icon-master.png`：内置 ImageGen 生成的原始 1254×1254 PNG，作为唯一图形来源，原图保留透明背景。
- `assets/app-icon.png`：通过 `scripts/make-icon.ps1` 等比生成的 256×256 RGBA PNG。脚本只做尺寸转换，不再绘制旧六边形。
- 标题栏、聚合页品牌图案继续使用 `app-icon.png`。0.5.36 起 Windows 主窗口、独立网页窗口、受管理窗口、托盘、通知与 EXE 使用同源的 `assets/app-icon.ico`，包含 16／20／24／32／40／48／64／128／256px 九种尺寸；其他平台仍使用 PNG。
- Windows 发布包把 ICO 额外复制到 `resources/app-icon.ico`，供系统直接读取；每个窗口设置相同的 AppUserModelID、任务栏图标路径与重新启动信息。原应用身份不变，不删除用户设置或系统图标缓存。
- 正式包使用 `local.qiye.sitehub`；源码开发启动使用 `local.qiye.sitehub.development`，避免 Electron 的开发快捷方式与正式包竞争同一个 Windows 应用身份。此开发启动修订晚于 0.5.36 打包，不影响现有正式包。
- 旧的未引用 `assets/app-icon.svg` 已移除，避免把旧稿当作当前来源。新素材是位图，不宣称存在可编辑矢量母版。

更新导出时执行：

```powershell
./scripts/make-icon.ps1
```

原始生成使用内置 `image_gen`，未调用 CLI 或外部 API。最终提示词：

```text
Create one finished production app icon for a Chinese desktop browsing workspace called 栖页 (Site Nest). Brand direction: simple, modern, quiet, teal green, abstract page / resting place. Deliver one square 1024x1024 PNG icon with genuinely transparent pixels outside a rounded-square teal tile. The tile occupies about 90% of the canvas, centered with a small even margin. Use a deep rich teal-green tile (#167C69, very subtle light variation only). Inside it place a bold, uniquely composed white and pale-mint geometric folded-page symbol: two clean interlocking page forms make a welcoming open corner and a subtle abstract Q-like silhouette. The mark must immediately read as a compact page/bookmark/workspace symbol at 16px and 24px, with wide clean negative spaces and no thin lines or intricate detail. White main shape, one restrained mint secondary fold. Flat vector-like finish, precise smooth curves, optically centered, strong silhouette. No hexagon, no central dot, no house roof, no literal bird/nest/leaf, no AI sparkles, no text, no letters printed, no mockup, no multiple options, no presentation board, no glow, no drop shadow outside the tile, no checkerboard pattern. This image will be used unchanged as the Windows EXE, taskbar and titlebar app logo.
```

生成结果为两片展开的页面与折角；实际输出尺寸以文件为准，生产导出固定 256×256。没有将提示词中的字母意象当作必须辨识的文字或功能含义。

## 侧栏功能图标

8 个独立 `nav-*` 图标来自 Lucide 1.48.0，离线内置，不新增运行时依赖。保持 24×24 viewBox，统一圆角端点和描边；侧栏大多数图标以 20px、1.8 描边显示。小序使用对话气泡，自动化使用流程图，避免共用同一个闪光图案。

图标几何与来源、完整 ISC／上游版权声明见 `assets/third-party/lucide-icons.md` 和 `lucide-LICENSE.txt`，随应用包分发。新增键仅用于侧栏，不替换网站简称、favicon、第三方 Google 标志或小序形象。

## 视觉核对

在浅色和深色背景检查 16、20、24、32、48px Logo，在实际主窗口检查标题栏和侧栏；维持带文字的导航标签。尺寸转换后的 PNG 四角透明，不能用黑色或棋盘格充当透明背景。

最初品牌素材验证位于 `.codex-artifacts/release-0.5.33/`；0.5.36 的 Windows 原生窗口图标与任务栏属性验证位于 `.codex-artifacts/taskbar-icon-0.5.36/`，发布验证位于 `.codex-artifacts/release-0.5.36/`。新版仍按约定交付完整目录，安装版仅在明确要求时生成。

任务栏仍异常时，还要核对开始菜单快捷方式的 AppUserModelID，以及 `Get-StartApps` 和 `shell:AppsFolder` 的实际映射；原生 HICON 正确不代表任务栏已显示正确。2026-09-29 现场证实旧 `Electron.lnk` 占用正式应用身份，定向修正后 AppsFolder 已指向 0.5.36。证据见 `.codex-artifacts/taskbar-live-0.5.36/`，实际任务栏显示需另行目视确认。
