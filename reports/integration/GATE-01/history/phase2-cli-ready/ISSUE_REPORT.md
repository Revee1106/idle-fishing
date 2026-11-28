# GATE-01 问题与阻塞项报告（Phase 2 更新）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式小游戏 AppID**：`wxe5a726b21f022962`
- **Phase 1 历史报告保留**：`history/phase1-blocked/ISSUE_REPORT.md`
- **代码 / 构建 / 微信编译打包缺陷数**：**`0`**（未发现任何真实平台编译或打包缺陷）

## 1. Phase 1 阻塞项解决进展

| 编号 | 问题描述 | Phase 1 状态 | Phase 2 当前状态 | 实测证据 |
| --- | --- | --- | --- | --- |
| **B1** | 微信开发者工具 CLI 服务端口关闭且登录状态未确认 | `BLOCKER` | **RESOLVED（已解决）** | `evidence/05-wechat-cli-login-verified.log`（`{"login":true}`，HTTP 服务端口 `38346` 正常） |
| **B2** | 缺少正式微信小游戏 AppID（仅 `touristappid`） | `BLOCKER` | **RESOLVED（已解决）** | `evidence/07-wechat-cli-preview.log`（`√ Using AppID: wxe5a726b21f022962`、`√ preview`，隔离目录 `E:\idle-fishing-gate01-wx-runtime`） |
| **B3** | 开发者工具模拟器实视与真实手机真机运行/存档/24h 性能尚未执行 | `BLOCKER` | **OPEN（已就绪，待负责人扫码执行）** | 项目已在工具打开（`06-wechat-cli-open.log`），预览码已生成（`evidence/wechat-preview-qr.png`） |
| **B4** | 无可用真实微信激励视频广告位（`adUnitId`） | `BLOCKER` | **OPEN / DEFERRED（按负责人指示暂不要求真实广告验收，T09 真实广告继续标记 BLOCKED，不标 PASS）** | `evidence/environment-phase2.json` |

## 2. 仍待闭环项详情

### B3 — 开发者工具模拟器实视确认（L4-Sim）与真机实测（L5）

- **影响范围**：`T01`、`T02`（微信运行时复核）、`T04`、`T05`、`T06`、`T08`、`T10`、`T11`。
- **现状**：所有可由 AI 通过 CLI 执行的前置步骤（登录校验、隔离目录真 AppID 配置、10/10 静态审计、CLI 导入打开、远端权限与分包编译打包、预览二维码生成）已 100% 完成且零错误。
- **解阻方式**：负责人直接在已打开的微信开发者工具中快速确认模拟器画面与 Console，并用手机微信扫描 `evidence/wechat-preview-qr.png`（或点工具顶部“真机调试”）完成 5–8 分钟真机实测，详见 [MANUAL_OPERATIONS.md](MANUAL_OPERATIONS.md)。

### B4 — T09 真实激励视频广告（`adUnitId`）

- **现状**：负责人已确认当前暂不要求真实激励广告验收。
- **合规红线**：保留已 PASS 的适配器与 5 态 Mock Stub + 去重证据；T09 真实广告子项严格保持 **`BLOCKED`**，严禁标为 `PASS`。待 B3 全部实测通过后，可由负责人依设计文档 14 决定是否有条件批准进入与广告无关的核心研发。

## 3. 非阻塞观察记录（INFO / NOTE）

- **N1（沿用）**：`E:\Program Files (x86)\Tencent\微信web开发者工具\` 为旧残留目录；正式工具与 CLI 位于 `H:\Program Files (x86)\Tencent\微信web开发者工具\`。
- **N2（沿用）**：Cocos Creator 3.8.8 命令行构建会改写 `engine.json`；本轮未重复触发构建，`E:\idle-fishing-gate01` 仍保持零跟踪文件差异。
- **N3（新增 — CLI 能力边界说明）**：微信开发者工具官方文档化 `cli.bat` 支持登录检测、`open`、`preview` 与分包打包体积输出，但不支持通过命令行点击小游戏 WebGL `<canvas>` 内按钮或直接导出小游戏模拟器 Console 日志。为遵守规范（不引入未批准依赖、不探测未文档化内部服务、不虚构结果），模拟器界面与真机实测交由负责人按 [MANUAL_OPERATIONS.md](MANUAL_OPERATIONS.md) 直接核验并回传截图/日志。
