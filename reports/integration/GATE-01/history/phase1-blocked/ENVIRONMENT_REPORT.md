# GATE-01 真实环境与微信平台准备核验报告

- **候选完整 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **核验工作区**：`E:\idle-fishing-gate01`
- **采样时间**：`2026-11-28T08:57:59Z`（北京时间 2026-11-28 16:57–16:59）
- **原始采样证据**：
  - `evidence/environment.json`
  - `evidence/04-wechat-cli-probe.log`
  - `evidence/wechat-gate01-audit.json`

## 1. 本机基础工具链实测结果

| 组件 | 预期基线 | 本次实测值 | 实际路径 | 状态 |
| --- | --- | --- | --- | --- |
| 操作系统 | Windows x64 | `win32 x64` | - | PASS |
| Node.js | `v24.20.0` | `v24.20.0` | 系统 PATH | PASS |
| npm | `11.4.2` | `11.4.2` | 系统 PATH | PASS |
| TypeScript | `5.9.3` | `Version 5.9.3` | 工作区 `node_modules` | PASS |
| Python | `3.12.6` | `Python 3.12.6` | 系统 PATH | PASS |
| Google Chrome | `158.0.8127.37` | `158.0.8127.37` | `C:\Program Files\Google\Chrome\Application\chrome.exe` | PASS |
| Cocos Creator | `3.8.8` | `3.8.8` | `C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe` | PASS |
| 微信开发者工具 | `2.01.2510280` | `2.01.2510280`（注册表与安装目录确认） | `H:\Program Files (x86)\Tencent\微信web开发者工具\微信开发者工具.exe` | PASS（已安装） |
| 微信开发者工具 CLI | 可用 | 存在 `cli.bat` | `H:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat` | BLOCKED（服务端口关闭） |

> **环境附注（非阻塞）**：磁盘上另存在一个旧残留目录 `E:\Program Files (x86)\Tencent\微信web开发者工具\`，其中 `code\package.nw` 为空且缺失 `cli.bat`。实际有效安装位于 `H:\Program Files (x86)\Tencent\微信web开发者工具\`（与 Windows 卸载注册表登记路径一致）。后续人工操作和 CLI 调用均应使用 `H:` 盘路径。

## 2. 微信小游戏实际运行前置条件核查

| 检查项 | 当前实测状态 | 证据 / 详情 | 是否阻塞 GATE-01 |
| --- | --- | --- | --- |
| 微信开发者工具可执行文件及 CLI | **已就绪（路径已确认）** | `H:\Program Files (x86)\Tencent\微信web开发者工具\微信开发者工具.exe` 与 `cli.bat` 均存在 | 否 |
| CLI 服务端口及授权状态 | **关闭（BLOCKED）** | 执行 `"H:\...\cli.bat" islogin`（非交互传入 `N`）返回：`[error] 工具的服务端口已关闭。要使用命令行调用工具，请在下方输入 y 以确认开启，或手动打开工具 -> 设置 -> 安全设置，将服务端口开启。` 见 `evidence/04-wechat-cli-probe.log`。**AI 严格遵守安全边界，未擅自自动开启服务端口。** | **是（阻塞 DevTools 自动化导入/编译/预览）** |
| 微信开发者工具登录状态 | **未核验（BLOCKED）** | 因服务端口关闭，CLI 无法查询登录态；需负责人打开开发者工具扫码登录。 | **是** |
| 实际微信小游戏 AppID | **未配置（仅游客号，BLOCKED）** | `apps/game-client/build/wechatgame/project.config.json` 与 `buildConfig_wechatgame.json` 当前为 `"appid": "touristappid"`，`"compileType": "game"`。严禁将游客 AppID 或普通小程序 AppID 当作正式小游戏验收通过。 | **是** |
| 项目导入配置 | **构建侧就绪，待真实 AppID** | `compileType=game`，`game.json` 已注册分包 `spike-pack`（`subpackages/spike-pack/`），10/10 静态审计通过。 | 待真 AppID |
| 构建产物路径 | **已独立构建并校验** | `E:\idle-fishing-gate01\apps\game-client\build\wechatgame`（41 个文件，2,084,105 字节，41/41 SHA-256 与 REWORK-08 一致）。 | 否 |
| 小游戏预览权限 | **未核验（BLOCKED）** | 依赖负责人登录 + 真实微信小游戏 AppID 对应的开发者/体验者权限。 | **是** |
| 真机调试权限 | **未核验（BLOCKED）** | 依赖真实小游戏 AppID 下的真机预览/真机调试二维码与手机微信扫码。 | **是** |
| 激励广告资源（`adUnitId`） | **未配置（BLOCKED）** | 当前无已配置的真实微信激励视频广告位 `adUnitId`，也不具备流量主审核信息；当前仅存在适配器与 5 态 Mock Stub 验证。 | **是（T09 真实广告阻塞；可依文档 14 由负责人决定是否延后）** |

## 3. 安全与合规声明

- 本次核验过程中未向负责人索要微信号密码、`AppSecret` 或任何不必要的敏感凭证。
- 本次核验未绕过微信开发者工具安全确认弹窗，在收到 `Enable IDE Service (y/N)` 提示时显式输入 `N` 退出并留存日志（`evidence/04-wechat-cli-probe.log`）。
- 所需全部人工准备操作已合并整理至 [MANUAL_OPERATIONS.md](MANUAL_OPERATIONS.md)，负责人可一次性完成登录、开启服务端口与提供真实小游戏 AppID。
