# FE-003 问题清单与交接事项（Issue Report）

---

## 1. 本轮正式关闭事项

| 编号 | 说明 | 关闭验证证据 |
| --- | --- | --- |
| **BE-009 运行时接入** | 在 `dev/fe-003` 合入冻结 BE-009（`03c64fc6`/`f152de61`），完成 `createPersistentGameApplication` 正式装配与同步指纹验证 | [`INTEGRATION_BASELINE.md`](INTEGRATION_BASELINE.md)、[`20-sync-final.log`](evidence/20-sync-final.log) |
| **FE002-H02** | `FormalAppController` 与 `SaveAndReportsPanel` 现允许 `FROZEN` 状态在二次确认下执行合法删档与恢复，并验证 `CONFIRM_REQUIRED` 过期与 `DELETED -> startNewGame` | [`08-fe003-node.log`](evidence/08-fe003-node.log)、[`09-fe003-chrome-persistence.log`](evidence/09-fe003-chrome-persistence.log) |
| **FE-003 Web 平台端口** | 实现 `WebIndexedDbFilePort`、`RuntimeIdentityProvider`、单调时钟严检（拒 `Date.now` 回退）及真实 Chrome 双标签 `navigator.locks` 验收 | [`PLATFORM_CAPABILITY_REPORT.md`](PLATFORM_CAPABILITY_REPORT.md)、[`PERSISTENCE_ACCEPTANCE_REPORT.md`](PERSISTENCE_ACCEPTANCE_REPORT.md) |

---

## 2. 本轮新增行为观察记录（非阻塞，如实建档）

| 编号 | 类别 | 现象与依据 | 处理结论 |
| --- | --- | --- | --- |
| **`FE003-OBS-01`** | BE-009 × R5 重试交互特征 | 在真实 `ThreeSlotSaveRepository`（`this.formalSave` 启用）下：① 若写槽位**落盘后**抛出 `SAVE_UNCERTAIN`，`recoverStandard()` 采纳已提交命令，`retryPendingCommand()` 与句柄 `H1` 借助 `seq` 幂等表安全重放且零重扣（`ok: true`）；② 若写槽位**落盘前**抛出 `SAVE_UNCERTAIN`，`recoverStandard()` 回滚未提交事务并调用 `restoreForeground(true)` 推进 `stateRevision`，保留不可变 `expectedRevision` 的 FE-002-R5 历史信封会由后端以 `STALE_REVISION` 安全拒绝（零重复扣款），用户可立即在当前最新版本重新发起业务指令。 | **不违规**：符合 BE-009 语义及 FE-002-R5 不可变信封契约，无需修改后端或破坏 R5 核心；已纳入 Chrome `P07_P08_P09` 与 Node 专项实测记录。 |
| **`FE003-OBS-02`** | BE-009 空域双开竞态行为 | 双标签同时对空域并发 `initialize()` 时，`load()` 与 `createGameRecord()` 分段加锁：首个窗口建档 `generation=1`，次个窗口在写入阶段被 `SAVE_CONFLICT` 冻结为 `INITIAL_COMMIT_STATE_UNAVAILABLE` 并保护首窗不被覆盖（重开新窗正常加载同一 `epoch`）。同时，次标签随后开启已有域时，`restoreForeground()` 会推进物理版本，旧未刷新首标签再提交将被 BE-009 物理版本校验（`SAVE_CONFLICT`）阻断，阻止陈旧端覆盖新版存档。 | **不违规**：Web Locks + 乐观物理版本双重保护按设计生效；已在 `P13_2`、`P12` 及 `P13_6` 中明确建档测试。 |
| **`FE003-OBS-03`** | 控制对照工作树环境变量 | 在分离只读 Git worktree（`66b70242`）运行 `sync-be008-runtime.mjs` 复测构建时，因目录内通过 Junction 复用父仓库含 BE-009 符号链接的 `node_modules/@idle-fishing/*` 导致 `@idle-fishing/contracts` 解析差异。 | **非缺陷**：通过对比 `dev/fe-002`（`3a3d2a5b`）、`66b70242` 原档及 `sync-be008-runtime.mjs` 零改动核验闭环，临时 worktree 已彻底清理。 |

---

## 3. 仍保持延期 / 外部阻断事项（禁止在本轮超范围关闭）

| 编号 | 当前归属 / 阻断原因 | 后续承接阶段 |
| --- | --- | --- |
| **`ISS-005`** | 正式数值与内容包（`config/rules`、`config/content`）尚未交付；`MainGame.scene` 保持 `PRODUCTION_UNBOUND` | 正式内容交付阶段 |
| **`FE-003-WX-SPIKE`** | 微信小游戏缺少经真机验证的可靠跨域/跨实例 `SaveDomainLock`（详见 [`WECHAT_PLATFORM_BLOCKERS.md`](WECHAT_PLATFORM_BLOCKERS.md)） | 独立专项 `FE-003-WX-SPIKE`（前置研究，不得拖至 `IF-012`） |
| **`ISS-003`** | 微信设备端 `wx.getPerformance().now()` 时间单位未经 L6 真机核验 | 真机 / 微信专项 |
| **`BE-010` 广告** | 尚未合入未冻结的 `dev/be-010` 广告协调器；真广告激励发放仍在后端等待定稿，当前保持 `AD_UNAVAILABLE` | `BE-010` 冻结后前端广告接入阶段 |
| **`IF-012` 完整端到端集成** | 需待 `ISS-005` + `BE-010` + 微信专项/正式内容齐备后合围 | `IF-012` |
| **FE-002 历史遗留项** | `NEW-05`（桌面宽度小屏细化适配）、`ORIG-03`～`ORIG-07`（视觉/多分辨率/本地真包压测/全真机矩阵）维持延期 | 按原排期延续 |
