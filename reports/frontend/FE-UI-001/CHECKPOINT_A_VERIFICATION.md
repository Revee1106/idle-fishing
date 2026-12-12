# FE-UI-001 检查点 A · 工程验证

**`FE_UI_001_CHECKPOINT_A_REWORK_REQUIRED`** · 2026-12-13 Asia/Taipei

代码候选 `dbfc09410da54ffc7464ee390cd08d816b9d42ea`，直接父提交 `00007275fb372b291bbe41355627fa2c6fcedf5f`。按现有 Web 开发目标构建并通过产物来源门禁。实际浏览器可游玩，插画和导航显示存在整改项。原样保存 [Gemini 交付报告](CHECKPOINT_A_REPORT.md)。

## 工程检查

| 检查 | 结果 |
| --- | --- |
| 收件和保护范围 | 106 个源码、资源和新测试变更均在任务白名单，原始交付报告单独归档。BE-009 冻结代码为祖先，保护路径和既有测试断言零差异。 |
| 资源 | [原始资源清单](../../../apps/game-client/assets/resources/ui/ASSET_MANIFEST.json) 的 39 张 PNG 全部匹配尺寸、字节数和 SHA-256，共 1,234,969 字节，均有来源及许可记载。新增 50 个 `.meta` 的根 UUID 无重复，5 个非标准 UUID 见整改项。 |
| 依赖、类型及测试 | Node v24.20.0、npm 11.4.2、TypeScript 5.9.3、Cocos Creator 3.8.8。`npm ci`、`npm run typecheck:cocos`、`npm --prefix apps/game-client run typecheck` 和检查点 A 专项测试退出码均为 0，专项 4/4。 |
| 构建及来源 | `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev` 与 `node apps/game-client/scripts/verify-build-artifacts.mjs --targets=web-mobile-fe003-dev` 退出码 0。Cocos 原始退出码 36，既有脚本判定成功。BE-009 从冻结源码重建 160 文件，组合指纹 `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`。 |
| 浏览器实测 | 独立 Chrome 档案和 loopback，普通 URL、系统实时时钟、默认自动 tick。真实 `Fe003DevBootEntry`、`EXPLICIT_DEV_REAL_ENGINE`、存储 `READY`，IndexedDB 与 Web Locks 可用。三尺寸均通过开始、停止以及商店往返。430×900 正常钓到 70g 池塘鲤鱼并入鱼护，成功次数 0→1、等级 1→2、金币 300→350。停止文案为「停止垂钓」。脚本异常 0，仍有既有 `/favicon.ico` 404。 |

三尺寸使用同一隔离档案和正常游戏保存，所以 360×640 与 320×568 截图显示 430×900 钓鱼后保留的进度。

- [430×900 主页](evidence/checkpoint-a/home-430x900.png) · [360×640 主页](evidence/checkpoint-a/home-360x640.png) · [320×568 主页](evidence/checkpoint-a/home-320x568.png) · [真实鱼获](evidence/checkpoint-a/catch-430x900.png)
- [浏览器操作记录](evidence/checkpoint-a/browser-run.json) · [退出码](evidence/checkpoint-a/exits.txt) · [产物校验](evidence/checkpoint-a/artifact-gate.json) · [证据 SHA-256](evidence/checkpoint-a/SHA256SUMS.txt)

重新构建用于保留和产物记录匹配的运行时来源 JSON。两次构建使用同一候选，包体摘要不同。本文截图与浏览器记录均来自已重新核验的包 `14ce32986cac2eafee7b45c05717d1326a0da4ddcd5c1e9f9768d75b5537e483`（25 个文件、2,700,259 字节）。[实际构建来源](evidence/checkpoint-a/build-provenance.json) · [冻结运行时来源](evidence/checkpoint-a/runtime-provenance.json)

## 交回 Gemini 的整改项

1. **Web 包缺少新增插画。** `web-mobile-fe003-dev` 的现有 staging 白名单没有 `resources/ui`。构建暂存目录实际缺该路径，三种尺寸的 `SceneWatercolorFallback` 均处于活动状态。当前看到的是程序绘制占位水景，新增背景、角色、图标及贴图未随包交付。请由主控确认符合现有构建授权的资源接入方案，再由 Gemini 落实并交回真实产物验证。
2. **底栏与地区路牌不可读。** 在三个尺寸打开主页都能复现，底栏只显示选中的「垂钓」，鱼护、钓具、商店与收藏的点击区域存在但图标与文字不可见。地区路牌背景可见，场地名称未绘制。玩家无法按可见导航找到各入口。请 Gemini 修正绘制及透明度并以真实截图回验。
3. **Cocos 元数据需核对。** 5 个脚本和目录 `.meta` 的根 UUID 含 `u`、`i`，不符合十六进制格式。现有 Cocos CLI 在该候选上成功构建，尚未观察到导入失败。`ASSET_MANIFEST.json` 在资源目录内缺 `.meta`。由 Gemini 核对编辑器生成的元数据和导入结果。

## 交付边界

检查点 B～D、历史全量回归、其他五个构建目标、微信开发者工具和真机安全区本轮未执行。Gemini 原报告中的三个历史测试缺正式 Web 前置产物，本轮未重跑该目标。BE-010 RR4 S1 维持暂停。

复现时在上述候选构建副本执行现有 Web 开发构建和校验。已有产物目录可用以下命令启动，再通过独立 Chrome 档案打开 `http://127.0.0.1:8767/`。

```powershell
& 'C:\Python312\python.exe' -m http.server 8767 --bind 127.0.0.1 --directory 'E:\idle-fishing-fe-ui-001-a-build\apps\game-client\build\web-mobile-fe003-dev'
```
