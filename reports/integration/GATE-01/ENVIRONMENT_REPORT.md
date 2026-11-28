# GATE-01 真实环境与微信平台准备核验报告（Phase 2 更新）

- **候选完整 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **冻结候选工作区**：`E:\idle-fishing-gate01`（零跟踪文件差异）
- **微信运行隔离目录**：`E:\idle-fishing-gate01-wx-runtime`（40/41 文件与冻结构建 SHA-256 一致，仅配置正式 AppID `wxe5a726b21f022962`）
- **历史证据保留**：Phase 1 环境采样原件保留于 `evidence/environment.json`、`evidence/04-wechat-cli-probe.log` 及 `history/phase1-blocked/ENVIRONMENT_REPORT.md`；本次新增 Phase 2 实测证据见 `evidence/environment-phase2.json`、`evidence/05-wechat-cli-login-verified.log`、`evidence/06-wechat-cli-open.log`、`evidence/07-wechat-cli-preview.log`、`evidence/wechat-runtime-appid-audit.json`、`evidence/wechat-preview-info.json`、`evidence/wechat-preview-qr.png`。

## 1. 本机工具链实测基线（PASS）

| 组件 | 实测版本 | 实际路径 | 状态 |
| --- | --- | --- | --- |
| 操作系统 | `win32 x64` | - | PASS |
| Node.js / npm | `v24.20.0` / `11.4.2` | 系统 PATH | PASS |
| TypeScript / Python | `5.9.3` / `3.12.6` | 工作区 / 系统 PATH | PASS |
| Google Chrome | `158.0.8127.37` | `C:\Program Files\Google\Chrome\Application\chrome.exe` | PASS |
| Cocos Creator | `3.8.8` | `C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe` | PASS |
| 微信开发者工具 & CLI | `2.01.2510280` | `H:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat`（注：`E:` 盘同名目录为无 `cli.bat` 旧残留，未采用） | **PASS** |

## 2. 微信小游戏实际环境核查演进（Phase 1 → Phase 2）

| 检查项 | Phase 1 状态（16:59） | Phase 2 实测状态（21:30–21:33） | 实测证据 |
| --- | --- | --- | --- |
| CLI 服务端口及授权状态 | BLOCKED（服务端口关闭） | **PASS（已开启）** — `IDE server has started, listening on http://127.0.0.1:38346` | `evidence/05-wechat-cli-login-verified.log` |
| 微信开发者工具登录状态 | BLOCKED（未核验） | **PASS（已登录）** — `cli.bat islogin` 返回 `{"login":true}`（RC=0） | `evidence/05-wechat-cli-login-verified.log` |
| 正式微信小游戏 AppID | BLOCKED（仅 `touristappid`） | **PASS（已配置并实测校验）** — `wxe5a726b21f022962`（`compileType: "game"`，`libVersion: "widelyUsed"`），仅配置在隔离目录 `E:\idle-fishing-gate01-wx-runtime` | `evidence/wechat-runtime-appid-audit.json`（10/10 PASS） |
| 项目导入微信开发者工具 | BLOCKED | **PASS** — `cli.bat open --project E:\idle-fishing-gate01-wx-runtime` 返回 `√ open`（RC=0） | `evidence/06-wechat-cli-open.log` |
| 小游戏预览权限与远端编译打包 | BLOCKED | **PASS** — `cli.bat preview` 实测 `Fetching AppID () permissions` → `√ Using AppID: wxe5a726b21f022962` → `√ preview`（RC=0），确认主包 `2,104,449 B (2.0 MB)` + 分包 `/subpackages/spike-pack/ 2,352 B (2.3 KB)`，总计 `2,106,801 B (2.0 MB)` | `evidence/07-wechat-cli-preview.log`、`evidence/wechat-preview-info.json` |
| 真机预览入口（二维码） | BLOCKED | **READY** — 已生成实时可扫预览二维码 PNG（46,502 字节，2026-11-28 21:32:21 生成）；同时开发者工具已打开项目可直接点“真机调试” | `evidence/wechat-preview-qr.png` |
| 真机手机实测 | BLOCKED | **待负责人手机扫码执行** | 见 `MANUAL_OPERATIONS.md` |
| 真实激励广告位（`adUnitId`） | BLOCKED | **BLOCKED（按负责人指示暂不要求真实广告验收，不标 PASS）** | `evidence/environment-phase2.json` |
