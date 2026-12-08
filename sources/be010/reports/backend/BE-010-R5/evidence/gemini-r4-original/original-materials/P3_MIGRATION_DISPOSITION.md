# BE-010-R4 · P3 迁移观察项独立裁决

- **对象**：原 Gemini 独立探针 [probe-anchor-gaps.test.mjs](file:///E:/idle-fishing-review-output/BE-010-FINAL-REVIEW-GEMINI/probes/probe-anchor-gaps.test.mjs) 中的 `P3` 用例（R3 与 R4 均退出码 `1`，返回 `MIGRATION_FAILED`）。
- **最终裁决**：**保留为非阻断防御守卫观察项（`BE10-OBS-A`）；不得计为 PASS，不得修改原探针，亦不构成 R4 缺陷或退回理由。**

---

## 1. 核查原审核报告中的实际处置

在原 R3 审核输出 [REVIEW_REPORT.md](file:///E:/idle-fishing-review-output/BE-010-FINAL-REVIEW-GEMINI/REVIEW_REPORT.md) 第 4 节第 4 项及 [ISSUE_LIST.md](file:///E:/idle-fishing-review-output/BE-010-FINAL-REVIEW-GEMINI/ISSUE_LIST.md) `BE10-OBS-A` 中，Gemini 原处置为：
- `P3` 触发 `concludeAdsOnRecovery()` 保留活体未结算 `SHOWING` 会话，随后 `upgradeSaveConfiguration()` 触发 [save-migration.ts#L111](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-migration.ts#L111) `activeAdPending(state)` 守卫冻结为 `MIGRATION_FAILED`；
- 鉴于正式版本升级发生于冷启动重启，属防御性守卫、非阻塞观察项。

---

## 2. 对照冻结设计的四项核验结论

1. **运行中热切配置是否属于正式支持范围**：**否**。
   - 依据 `docs/interfaces/19-平台适配存档广告与版本接口.md` §6 & §9，正式配置与存档版本切换发生在启动初始化（`loadPersistentVersions` 加载激活新包 + 兼容旧包后执行 `ApplicationApi.initialize` 或冻结后的 `recoverSave` 恢复流程）。
   - `P3` 在**同进程已运行态**中于 `HIDE` 之后直接调用测试夹具辅助方法 `versions.setCurrent(newCfg)` 热切活跃配置版本，不属于正式平台运行时契约支持路径。
2. **迁移守卫是否符合冻结规则**：**符合**。
   - 依据 `FINAL_DESIGN_SPEC.md` §1 `D-03`（后台本身不是失败）与 §2.6（恢复/版本顺序：旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放命令），同进程 `HIDE -> SHOW` 时对仍存活且未结算的 `SHOWING` 请求（`adSession !== null && !settled`）**不得**强行终止为 `AD_ABANDONED`。
   - 同时依据 [save-migration.ts#L111](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-migration.ts#L111) 与 `19-平台适配存档广告与版本接口.md` §9（未完成广告请求期间阻止版本切换、迁移失败保留原档），在 `activeAdPending(state)` 为真时绝不允许带活体广告交易迁移至新配置版本，必须拒绝并冻结为 `MIGRATION_FAILED` 保护旧档（`confirmedFloor: "7"`）不被破坏。
3. **正式支持的冷启动 / 恢复迁移流程是否完整通过**：**是（5/5 PASS）**。
   - `tests/backend/be-010/r2-version.test.ts`（含于 `verify:be010` 140/140 中，[verify-be010.log](evidence/verify-be010.log)）完整覆盖：
     - `R2-04 ORDER`（旧 `COMPLETED` 先兑现旧权益再迁移新配置后开放命令）
     - `R2-04 SHOWING`（冷启动旧 `SHOWING` 先终止 `AD_ABANDONED` 再迁移新配置）
     - `R2-04 REWARDED`（已兑现请求幂等迁移不重复发奖）
     - `R2-04 MISSING`（缺旧配置包诚实冻结 `VERSION_UNSUPPORTED`）
     - `R2-04 SAME-PROCESS`（同进程 `REWARDED` 写入冻结 → `setCurrent(newCfg)` → `recoverSave` 先收尾旧奖励再迁移新配置）
4. **原 `P3` 是否可继续作为非阻断观察保留**：**是**。
   - 在 R4 复跑中，`P3` 依然准确触发 `MIGRATION_FAILED`（[probe-anchor-gaps.test.log](evidence/probe-anchor-gaps.test.log)），未引入绕过或静默吞单风险。保留原失败脚本不计为 PASS，亦不列为 R4 整改阻塞项。
