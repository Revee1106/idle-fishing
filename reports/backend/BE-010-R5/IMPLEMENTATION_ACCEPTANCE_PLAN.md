# BE-010-R5-A1 · R5-B 实施验收方案（PROVISIONAL）

- **阶段状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`（初步设计，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`（`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **执行边界**：本阶段仅制定方案，**尚未授权 R5-B 生产代码实施**。

---

## 1. R5-B 建议实施范围（需待 R5-A2 审核通过并另行授权）

- **允许修改生产源码**：
  - `packages/game-application/src/ad-time.ts`：引入统一时间基座状态机（`PROVEN_FOREGROUND` / `BACKGROUND_AWAY` / `UNPROVEN_CURSOR_ONLY`），合并原 `anchorLogicalMs/anchorMonoMs` 职责，增加 `projectedLogical >= confirmedCursorMs` 校验及后台/恢复交接方法。
  - `packages/game-application/src/application.ts`：移除独立 `anchorLogicalMs` / `anchorMonoMs` / `resetWorldAnchor()`；改写 `createGameRecord`、`adoptLoaded`、`sampleClock`、`onHide`、`hideTask`、`onShow`、`showTask`、`restoreForeground`（含严格保持“旧配置补算 → 广告收尾 → 新配置迁移”及 `PENDING_HIDE_COMMIT` 交接）。
- **绝对禁止修改范围**：
  - `packages/contracts/`、`docs/`、`config/`、`packages/game-core/`、`packages/game-config/`
  - `packages/game-application/src/save-repository.ts`、`save-format.ts`、`save-validation.ts`、`save-retention.ts`、`save-migration.ts`、`ad-reward.ts`、`ad-policy.ts`
  - 现有历史测试断言（`tests/backend/be-000` ～ `be-009` 及原 BE-010 140 项原有断言）
  - 前端 `apps/` 与历史交付报告

---

## 2. R5-B 核心验收测试矩阵（§10）

### 2.1 必须断言集（以下 14 项在每个 R5 新增场景中均须显式核验）

1. 真实 `createdAt`（精确等于发起瞬间逻辑时间基座 `trueLogicalAtBegin`）
2. 精确 `expiresAt`（`=== createdAt + cfg.ads.requestTimeoutMs`）
3. 精确 `completedAt`（成功发奖场景严格等于接收逻辑映射值；失败场景为 `undefined`）
4. 业务逻辑时间坐标与广告证据坐标关系（统一协调器模式下两者误差 `=== 0ms`）
5. 物理最新槽位 `cursorMs`（推进追平至当前逻辑时刻，且满足 `cursorMs <= clock.highWaterMs`）
6. 广告物理终态（`REWARDED` / `FAILED` + 精确 `failureCode` / `CANCELLED`）
7. 奖励及配额次数（`usedByDay[quotaDay][quotaGroup]`、加速 `speedUntil` / 扩展 `nextOfflineExtensionMs` / 预留释放等仅生效 1 次）
8. 业务流水（`GOLD` 广告精确生成 1 条 `reason === 'AD'` 金币流水；非 `GOLD` 或失败为 0 条）
9. 离线会话及报告数量（`Object.keys(reports).length` 与实际完整后台次数一一对应，无重复报告、无遗漏报告）
10. 离线区间覆盖情况（`report.startedAt`、`report.endedAt`、双后台场景下 `report2.startedAt >= report1.endedAt` 且无缝覆盖后台停驻区间）
11. 不重复结算（同一后台区间只产出一份报告；已 `REWARDED` / `COMPLETED` 广告绝不二次发奖）
12. 不遗漏合法结算责任（每次完整 `HIDE` 后台驻留后要么存在 `offline` 会话，要么在下次 `SHOW` 后转化为完整报告）
13. 后续业务连续性（场景收尾后发送 `START_FISHING` 等合法玩家命令必须返回 `ok: true` 且物理推进）
14. 下一条新广告可用性（前一条结束后重新 `BEGIN_AD` 并在 `100ms` 完成必须正常 `REWARDED`，`createdAt` 准确）

### 2.2 关键边界测试组合表（避免无效笛卡尔积，覆盖全部必验维度）

| 用例组 ID | 覆盖维度（异步 IO 差 / 广告阶段 / 生命周期组合） | 核心场景设置 | 关键预期结论 |
|---|---|---|---|
| **ACC-TIME-01..07** | **异步时间差边界** (`0ms`, `1ms`, `3000ms`, `59999ms`, `60000ms`, `60001ms`, `65000ms`) | 分别在 **新开局首提交**（`DP-A4` 类）、**正常 `onShow` 最终报告提交**（`DP-A2` 类）、**`recoverSave` 最终报告提交**（`DP-A1` 类）的 FilePort IO barrier 内推进这 7 组典型耗时。之后立即新开广告并分别在 `100ms`、`59999ms`、`60000ms`（精确边界含）、`60001ms`（超时 1ms）完成。 | 全 7 组时间差下：`createdAt === trueLogicalAtBegin`（`lagMs === 0`）；`100ms` / `60000ms` 完成全部 `REWARDED`；`60001ms` 精确失败为 `AD_EXPIRED`；下一条广告可正常接续。 |
| **ACC-AD-01..06** | **广告 6 个全阶段** | 1. 恢复前已有活动广告（`SHOWING`，收到回调后 `HIDE` 进冻结再恢复）；<br>2. 恢复期间（`OFFLINE` / 最终报告 barrier 内）收到有效/过期/不可信回调；<br>3. 恢复完成后新发起广告；<br>4. 新广告发起后 `100ms` 合法完成；<br>5. 正常超时（`expiresAt + 1` → `AD_EXPIRED`，看门狗兜底 `AD_ABANDONED`）；<br>6. 紧接发起下一条新广告并完成。 | 恢复前/中已登记回调按登记瞬间 `mapping` 不可变执行（INV-T08）；恢复后新广告不提前过期（INV-T01）；连续多条广告配额/终态连续递增且无旧请求状态残留。 |
| **ACC-LIFE-01..03** | **双入口对称性 + `HIDE→SHOW→HIDE` + 重复 `SHOW/HIDE`** | `direct`（`app.onHide/onShow`）与 `provider`（`FakeLifecycle.emit`）成对跑：<br>1. `HIDE -> SHOW (OFFLINE 推进中 barrier) -> HIDE`（复用原 `offline`）；<br>2. 连续重复 `HIDE -> HIDE`（间隔 5s）与重复 `SHOW -> SHOW`（`NO_CHANGE`/幂等不重置基座）；<br>3. `HIDE -> SHOW` 极短交错（`HIDE` 尚未出队时立刻 `SHOW`）。 | 两条入口产生逐字段等价的 `createdAt`/`completedAt`/报告数量/物理状态；复用旧会话不额外发报告；重复 `SHOW` 不破坏连续单调基准。 |
| **ACC-LIFE-04..07** | **三大写盘窗口 `HIDE`（最终报告 / 奖励收尾 / 配置迁移）** | `direct` 与 `provider` 双入口分别在以下 barrier 内触发 `HIDE`，后台驻留 `65,000ms` 后再 `SHOW`：<br>1. 最终报告 `commitCandidate(final)` barrier（原 `IND-B1`/`DP-B1`）；<br>2. 恢复中 `concludeAdsOnRecovery` 写 `COMPLETED` 及写 `REWARDED` barrier；<br>3. `upgradeSaveConfiguration` (`MIGRATING`) barrier（原 `DP-B2`）。 | 在报告/迁移提交期间 `HIDE` 后，`hideTask` 在 FIFO 出队时创建 `offline #2` 承接 65s 后台区间；若存在未决广告且延迟在 `HIDE` 后完成，按 `away` 映射并留待下次 `SHOW`；下次 `SHOW` 生成报告 #2（`report2.startedAt >= report1.endedAt`）；新广告 `100ms` 完成 `REWARDED`。 |
| **ACC-CUSTOM-01..03** | **自定义存档端口 + `HIDE` 失败恢复** | 1. 冷加载滞后历史游标发起广告 → `AD_TIME_UNVERIFIED`（守住原 R4 用例）；<br>2. 新开局/对齐后 `HIDE` 失败（`CLOCK_ERROR` / 写失败）经过 `65,000ms` 再 `SHOW`（原 `IND-A3`/`DP-A3`）；<br>3. 自定义端口 `recoverSave` 同进程恢复（验证 `R5-AUDIT-03`）。 | 滞后冷加载诚实 `AD_TIME_UNVERIFIED`；`HIDE` 失败后 `SHOW` 经 `suspended` 投影统一对齐业务与广告坐标，新广告 `100ms` 完成 `REWARDED`。 |
| **ACC-COLD-01..02** | **冷启动 vs 同进程恢复** | 1. 后台中 `reopen()` 冷启动：丢失内存证据，原活体 `SHOWING` 终结为 `AD_ABANDONED`，合成本次恢复后新开广告 `100ms` `REWARDED`；<br>2. 同进程 `FROZEN -> recoverSave` 恢复：保留有效内存 `away`/`anchors`/`pendingAdReceipt`。 | 冷启动不伪造历史内存证据，新广告坐标对齐；同进程恢复不断开已有有效证据链。 |
| **ACC-GEN-01** | **删除与新世代隔离** | 旧世代存在活动广告与 `PROVEN_FOREGROUND` 锚点 → `requestDelete` → `confirmDelete` → 经过 65s → `startNewGame`（首提交 barrier 推进 65s）→ 新开广告。 | 旧请求与旧 `anchors` 彻底隔离清除；新世代在 65s 首提交后新开广告仍 `REWARDED`。 |
| **ACC-CLOCK-01..03** | **单调重置与墙钟异常边界** | 1. 前台单调回退 `mono < active.mono`；<br>2. 恢复期墙钟 `< highWaterMs` → `CLOCK_ERROR` → 墙钟恢复 → `onShow()`/`recoverSave()` 重入；<br>3. 后台墙钟漂移导致 `completedAt > projectedLogical` 时 `resume` 保护检查。 | 单调重置后前台广告拒绝（`AD_TIME_UNVERIFIED`），世界相对推进不断；`CLOCK_ERROR` 期间不伪造基座；后台超前边界诚实退回 `UNPROVEN_CURSOR_ONLY`（INV-T09）。 |

---

## 3. R5-B 全量回归门禁要求（§10 & §11）

1. **原 BE-010 全部 140 项测试**：`npm run verify:be010` 全部通过（保留原有断言不删改）。
2. **补齐恢复后的 Gemini R4 全部独立探针**（`probe-r4-independent.test.mjs` 含 `IND-A1～A4`、`IND-B1` 等）在 R5-B 候选上必须全部绿测通过（先于 R5-A2 在固定 R4 基线复跑确认红测基线）。
3. **历史 Gemini R3/R2 独立探针全回归**：原 BE-010-R4 中保留的独立探针回归集合全部通过。
4. **BE-009 全套回归**：`npm run verify:be009` **246/246** 全部通过。
5. **BE-001 ～ BE-008 全历史回归**：`npm run verify` + `verify:be001` ～ `verify:be008` + 曲线一致性 + R5 29项矩阵/6项探针 + D02 9项 + SAVE-T06 + 原 19 项探针（按 D02 裁决保留 **18/19**，即 `R-A10` 保持原失败、不修改断言）。
6. **类型检查与构建产物验证**：清理 `packages/*/dist` 后全量构建，`typecheck`、`typecheck:cocos`、Node/Cocos ESM `dist-consumer` 消费验证全通过。

---

## 4. §11 已关闭问题与延期边界保护清单

| 保护项 | 保护状态 | 约束要求 |
|---|---|---|
| **BE10-FINAL-QA-01 ～ 03** | `CLOSED` | 保持关闭，不得重新破坏相关逻辑（冷游标防绑定、failed-HIDE 恢复、direct/provider 入口等价性）。 |
| **BE10-OBS-A**（原 P3 热切配置） | `ACCEPTED_OBSERVATION` | 保留既有 `MIGRATION_FAILED` 防御守卫与原测试预期，不作为阻断缺陷重新打开热切 `SHOWING` 支持。 |
| **历史 R-A10** | `APPROVED_LEGACY_DIFF` | 按 D02 正式裁决保留原失败，禁止修改旧断言凑 19/19。 |
| **BE-009 / FE-002** | `FROZEN` | 零改动、零协议漂移、零前端工作区写入。 |
| **平台及真机门禁** | `NOT_RUN` | 真实微信广告 SDK、真实微信时间采样、微信真机文件系统、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、微信可靠存储锁、`IF-012` 继续保持 `NOT_RUN` / 原状态，不得因 Node 模拟通过而宣称真机通过。 |
