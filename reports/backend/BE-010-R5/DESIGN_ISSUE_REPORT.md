# BE-010-R5-A2 · 设计问题与门禁状态报告（设计收口）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口完成，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED` **已解除**（原 `61/61` 证据摘要 + 原探针复跑一致）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 1. 阻断性证据门禁登记

| 编号 | 级别 | 当前状态 | 详细说明与恢复条件 |
|---|---|---|---|
| **R5-BLK-01** | `BLOCKER` | `CLOSED` | 公司电脑原始审核目录已恢复并核验：原 `evidence/SHA256SUMS.txt` `61/61 OK`；原探针在独立固定 R4 工作树真实复跑 `11 tests / 5 pass / 6 fail`，失败集合与关键数字与原始日志一致（`evidence/gemini-r4-original/`）。原始目录/工作区零修改；未以 `NEW_DESIGN_PROBE` 冒充原始证据。 |

---

## 2. 独立复审已裁决 P1 缺陷及本阶段实测状态

| 编号 | 级别 | 源码定位 | 当前设计阶段状态 | 证据说明 |
|---|---|---|---|---|
| **BE10-R4-QA-01** | `P1` | `application.ts:630-631`、`1515-1516`、`1374-1375`、`1392-1393`（及衍生 `557`、`1451-1453`） | **根因已确认，方案 B（统一逻辑时间基座）设计收口** | 原探针 `IND-A1～A4` 复跑与 A1 `DP-A1`～`DP-A4` 一致复现 `3000ms` / `65000ms` 坐标撕裂及 `AD_EXPIRED`；`R5-A2` 以 `TIME_COORDINATE_PROOF.md` 给出持续不变量，待 R5-B 实现。 |
| **BE10-R4-QA-02** | `P1` | `application.ts:1287-1292`、`1504-1516`、`1445-1455` | **根因已确认，8 维生命周期转换与 `PENDING_HIDE_COMMIT` 机制设计收口** | 原探针 `IND-B1 direct/provider` 复跑与 A1 `DP-B1-direct`/`DP-B1-provider` 一致复现 `BACKGROUND + offline=null`、65s 丢失及 `AD_EXPIRED`（`lagMs=65500`）；A2 以所有权矩阵收紧跳过条件。 |

---

## 3. R5-A1 源码审计发现的关联缺陷（A2 已实测确认）

以下问题为本阶段逐行审计 `application.ts` 时新识别出的同源结构缺陷，已全部纳入 R5-A1 统一设计收口覆盖，**不在 R5-A1 改生产代码**：

| 编号 | 级别 | 源码定位 | 缺陷描述 | 实测 / 证明情况 | 拟定处置 |
|---|---|---|---|---|---|
| **R5-AUDIT-01** | `P1` | `application.ts:1512-1514`、`1524`、`1298` | 当 `HIDE` 到达于 `upgradeSaveConfiguration` (`MIGRATING` 阶段，L1512) 写盘期间，`onHide`（L1289）未短路且确实入队了 `hideTask()`；但 `restoreForeground` 返回 L1514 后直接强行把 `runStateValue` 置为 `'BACKGROUND'`，导致随后出队的 `hideTask()` 在 L1298 检测到 `this.runStateValue !== 'RUNNING'` 而返回 `NO_CHANGE`。结果产生与 `BE10-R4-QA-02` 完全一致的孤立 `BACKGROUND + offline===undefined` 及 `65500ms` 失步。 | 已由 **`DP-B2`**（`NEW_DESIGN_PROBE`）实测红测复现：`hide2Error = NO_CHANGE ("run state is BACKGROUND")`，`midBackgroundOfflineId = null`，`lagMs = 65500`，新广告 `AD_EXPIRED`。 | 已纳入 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) §3–§4（#12 阶段）及 R5-B 验收用例 `ACC-LIFE-06`。 |
| **R5-AUDIT-02** | `P2（已实测确认）` | `application.ts:1510-1512` | 若 `HIDE` 在最终报告提交期间到达，L1510 `concludeAdsOnRecovery()` 因 `!this.foreground`（L1201）延期收尾活体广告；但 L1512 未判断 `!this.foreground` 或是否存在待收尾活动广告，直接继续执行 `upgradeSaveConfiguration(active.data)`。这使旧配置活动广告跨入新配置，违背 [FINAL_DESIGN_SPEC.md](../BE-010/FINAL_DESIGN_SPEC.md) §2.6 "旧配置补算 → 广告收尾 → 配置迁移" 顺序。 | **已由 `DP-A2-AUDIT02` 红测确认**：正式冷启动升级窗口 + 报告提交中 `HIDE` + 旧配置活体 `SHOWING` → `FROZEN/MIGRATION_FAILED`，旧配置留存、广告仍 `SHOWING`。 | 已纳入 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) 准则 L3：一旦在 `commitCandidate(final)` 后检测到 `!platformVisible`（或版本变更），同时暂缓 `concludeAdsOnRecovery` 与 `upgradeSaveConfiguration`，交由 `hideTask` 建 `offline #2` 留待下次 `SHOW` 按完整顺序收口；验收 `ACC-MIGRATE-01`。 |
| **R5-AUDIT-03** | `P2（已实测确认）` | `application.ts:557`、`1607-1624` | `adoptLoaded()` 在同进程同身份恢复时保留了 `adTime` 内存证据，但 L557 仍无条件执行 `this.resetWorldAnchor()`。当自定义 `SaveRepository`（`formalSave === null`）走 `recoverSave()` 时（L1613 `if (this.formalSave)` 跳过 `restoreForeground`），`adoptLoaded` 会直接用当前 `mono` 绑定旧 `cursorMs` 而破坏业务推进坐标。 | **已由 `DP-A2-AUDIT03` 红测确认**：自定义端口同进程 `recoverSave` + 65s → `lag=66100ms`、`AD_EXPIRED`。 | 已纳入 [PROPOSED_TIME_MODEL.md](PROPOSED_TIME_MODEL.md) §3.4：同身份恢复不重置统一时间基座，仅跨世代/冷加载重置为 `UNPROVEN_CURSOR_ONLY`；验收 `ACC-CUSTOM-04`。 |
| **R5-AUDIT-04** | `P2（已实测确认）` | `application.ts:1427, 1451-1453` | `restoreForeground` 的 `!this.state!.offline` 分支在 L1427 采样 `(wall, mono)`，经过 `await concludeAdsOnRecovery()`（L1446）与 `await upgradeSaveConfiguration()`（L1448）两个异步等待后，在 L1451 调用 `this.resetWorldAnchor(mono)`，把可能已推进过的新 `state.cursorMs` 绑定到了两段 `await` 前的旧 `mono`；且 L1452 `state.cursorMs === wall` 使用了入口旧局部变量 `state`。 | **已由 `DP-A2-AUDIT04` 红测确认**：孤立后台 + 后台登记回调 + 65s `SHOW` → `lag=65100ms`、`AD_EXPIRED`；属 `QA-01` 在 `!offline` 分支的同源表现。 | 已在方案 B 中彻底移除 `resetWorldAnchor()` 并改用统一基座坐标校验消除；验收 `ACC-AUDIT-04`。 |

---

## 4. 既有关闭项与不重开边界（§11）

- **BE10-FINAL-QA-01 ～ 03**：维持 `CLOSED`。
- **BE10-OBS-A**（原 P3 热切配置）：维持非阻断观察项；保留既有 `MIGRATION_FAILED` 防御守卫。
- **历史 R-A10**：按 D02 正式裁决保留原失败，不修改旧断言。
- **BE-009 / FE-002**：维持冻结，零修改。
- **平台及真机门禁**：真实微信广告 SDK、真实微信时间采样、微信真机文件系统、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、微信可靠存储锁、`IF-012` 均维持 `NOT_RUN` / 原状态。

---

## 5. A2 收口结论

| 项目 | 结论 |
|---|---|
| 原始证据门禁 `R5-BLK-01` | `CLOSED`（`61/61` 哈希 + 原探针复跑一致） |
| `BE10-R4-QA-01` / `QA-02` | 根因完成复核（原探针 + A1/A2 红测），设计修复见方案 B 与 L3/责任矩阵 |
| `R5-AUDIT-01` | P1，`DP-B2` 红测；与 `BE10-OBS-A` 明确区分 |
| `R5-AUDIT-02` | P2，新增整改项，`DP-A2-AUDIT02` 红测（正式升级窗口冻结） |
| `R5-AUDIT-03` | P2，新增整改项，`DP-A2-AUDIT03` 红测（自定义端口同进程恢复） |
| `R5-AUDIT-04` | P2，新增验收项，`DP-A2-AUDIT04` 红测（`!offline` 分支同源） |
| `R5-DESIGN-01～05` | 设计闭环，见 `TIME_COORDINATE_PROOF.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`DESIGN_REVIEW_RESPONSE.md` |
| 冻结规则冲突 | 未发现；未采用 `DESIGN-04` 中越权的"延期 COMPLETED"路径 |
| 生产源码/契约/配置/测试断言 | 零修改 |
| 当前状态 | `BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（**尚未授权 R5-B**） |
