# GATE-01 问题与阻塞项报告

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **代码/构建缺陷数**：`0`（冻结候选在本轮独立构建、10/10 静态审计及 41/41 SHA-256 校验中零缺陷、零漂移）
- **外部环境/前置阻塞项数**：`4`（均为真实微信环境与权限前置条件，非代码缺陷）

## 1. 当前阻塞项（BLOCKER）

### B1 — 微信开发者工具 CLI 服务端口关闭且登录状态未确认（阻塞 L4）

- **严重级别**：`BLOCKER`（阻塞 T01、T02/wx、T04、T05、T08、T10、T11 的开发者工具实测）
- **实测证据**：`evidence/04-wechat-cli-probe.log`
  - 执行 `"H:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat" islogin`（非交互输入 `N`）输出：`[error] 工具的服务端口已关闭。要使用命令行调用工具，请在下方输入 y 以确认开启，或手动打开工具 -> 设置 -> 安全设置，将服务端口开启。`
- **边界遵守**：AI 未自动回复 `y` 绕过安全设置，也未篡改工具配置文件。
- **解阻方式**：由负责人启动 `H:\Program Files (x86)\Tencent\微信web开发者工具\微信开发者工具.exe`，微信扫码登录并在 `设置 -> 安全设置` 中开启“服务端口”。详见 [MANUAL_OPERATIONS.md](MANUAL_OPERATIONS.md)。

### B2 — 缺少正式微信小游戏 AppID（当前仅配置游客号 `touristappid`）（阻塞 L4/L5）

- **严重级别**：`BLOCKER`（阻塞正式小游戏环境下的全部真实平台验收）
- **实测证据**：`evidence/wechat-gate01-audit.json` 与 `evidence/environment.json` 显示 `apps/game-client/build/wechatgame/project.config.json` 中 `"appid": "touristappid"`、`"compileType": "game"`。
- **基线约束**：任务第 4 节明确规定，不得将游客 AppID 或普通微信小程序 AppID 的测试结果当作正式微信小游戏验收通过。
- **解阻方式**：由负责人提供一个具有开发者/体验者/预览权限的**正式微信小游戏 AppID**（无需密码或 AppSecret）。

### B3 — 真实手机端微信真机运行、存档生命周期与 24h 性能尚未执行（阻塞 L5）

- **严重级别**：`BLOCKER`（阻塞 T01、T04、T05、T06、T08、T10、T11 真机验收）
- **依赖关系**：依赖 B1 + B2 解除后生成真机预览 / 真机调试二维码，由负责人使用真实手机微信扫码完成实测并回传型号、截图与关键状态记录。
- **解阻方式**：详见 [MANUAL_OPERATIONS.md](MANUAL_OPERATIONS.md) 第 3–4 步。

### B4 — 暂无可用真实微信激励视频广告位（`adUnitId`）与流量主资格（阻塞 T09-L6）

- **严重级别**：`BLOCKER`（仅限 T09 真实广告子项；适配器与 5 态 Mock Stub + 去重已 PASS）
- **现状说明**：当前未配置真实微信 `adUnitId`，也未确认该小游戏 AppID 是否已开通流量主激励视频广告资格。按任务第 8 节约束，不虚构广告位、不伪造播放或流量、不自行购买或申请收费服务。
- **政策依据**：依据设计文档 `docs/baseline-v0.2/14-开发路线与技术验证任务.md`，当真实激励广告受平台资格限制时，**在其余核心真实平台验收项完成后**，可由负责人书面批准与广告无关的核心研发继续推进，但 T09 真实广告项须继续保持 `BLOCKED`，不得解释为已通过。

## 2. 非阻塞观察记录（INFO / NOTE）

### N1 — 磁盘存在旧版残留微信开发者工具目录（已规避）

- **现象**：`E:\Program Files (x86)\Tencent\微信web开发者工具\` 目录存在残留文件，但 `code\package.nw` 为空且无 `cli.bat`；Windows 卸载注册表登记的正式安装目录为 `H:\Program Files (x86)\Tencent\微信web开发者工具\`（版本 `2.01.2510280`，包含完整可执行文件与 `cli.bat`）。
- **处理**：所有路径记录与人工指引均已指向 `H:` 盘真实安装目录，无业务影响。

### N2 — Cocos Creator 3.8.8 构建期间会改写 `apps/game-client/settings/v2/packages/engine.json`

- **现象**：运行 `npm --prefix apps/game-client run build:wechat` 时，Cocos 3.8.8 命令行构建会顺带格式化/更新跟踪文件 `apps/game-client/settings/v2/packages/engine.json`。
- **处理**：已在独立 GATE-01 工作区构建结束后立即执行 `git checkout -- apps/game-client/settings/v2/packages/engine.json` 恢复原状，确保 `E:\idle-fishing-gate01` 相对冻结候选 `ff6941f0` 零跟踪文件差异。后续再次触发 Cocos 命令行构建时应沿用此校验步骤。
