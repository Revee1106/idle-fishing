# BE-010-R5-A1 · 设计问题与门禁状态报告（PROVISIONAL）

- **阶段状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`（初步设计，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 1. 阻断性证据门禁登记

| 编号 | 级别 | 当前状态 | 详细说明与恢复条件 |
|---|---|---|---|
| **R5-BLK-01** | `BLOCKER` | `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` | 家庭开发电脑缺失公司电脑上的 Gemini R4 独立复审原始目录 `E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI` 及审核工作区 `E:\idle-fishing-review-be010-gemini-r4`。导致原任务书 `§2` 独立复审材料读取与 `§4` 原始独立探针（`probe-r4-independent.test.mjs`，含 `IND-A1～A4`、`IND-B1`）复跑在 R5-A1 暂缓。**必须于公司电脑恢复原始目录后执行 R5-A2 补齐并验证通过后方可关闭本门禁**；严禁以 `NEW_DESIGN_PROBE` 冒充原始证据。 |

---

## 2. 独立复审已裁决 P1 缺陷及本阶段实测状态

| 编号 | 级别 | 源码定位 | 当前设计阶段状态 | 证据说明 |
|---|---|---|---|---|
| **BE10-R4-QA-01** | `P1` | `application.ts:630-631`、`1515-1516`、`1374-1375`、`1392-1393`（及衍生 `557`、`1451-1453`） | **根因已确认，方案 B（统一逻辑时间基座）已设计（PROVISIONAL）** | 本阶段 `NEW_DESIGN_PROBE`（`DP-A1`～`DP-A4`）在固定 R4 SHA `1f45ee0` 上复现了 `3000ms` / `65000ms` 的逻辑坐标撕裂及 `AD_EXPIRED`。待 R5-A2 补齐 `IND-A1～A4` 原探针复跑后定稿，并在 R5-B 实施。 |
| **BE10-R4-QA-02** | `P1` | `application.ts:1287-1292`、`1504-1516`、`1445-1455` | **根因已确认，8 维生命周期转换与 `PENDING_HIDE_COMMIT` 机制已设计（PROVISIONAL）** | 本阶段 `NEW_DESIGN_PROBE`（`DP-B1-direct`、`DP-B1-provider`）在双入口复现了最终报告提交期收到 `HIDE` 后出现 `BACKGROUND + offline=null`、后台 65s 区间丢失及随后 `AD_EXPIRED`（`lagMs=65500`）。待 R5-A2 补齐 `IND-B1` 原探针复跑后定稿。 |

---

## 3. R5-A1 源码审计补充发现的关联缺陷（PROVISIONAL）

以下问题为本阶段逐行审计 `application.ts` 时新识别出的同源结构缺陷，已全部纳入 R5-A1 统一设计收口覆盖，**不在 R5-A1 改生产代码**：

| 编号 | 级别 | 源码定位 | 缺陷描述 | 实测 / 证明情况 | 拟定处置 |
|---|---|---|---|---|---|
| **R5-AUDIT-01** | `P1` | `application.ts:1512-1514`、`1524`、`1298` | 当 `HIDE` 到达于 `upgradeSaveConfiguration` (`MIGRATING` 阶段，L1512) 写盘期间，`onHide`（L1289）未短路且确实入队了 `hideTask()`；但 `restoreForeground` 返回 L1514 后直接强行把 `runStateValue` 置为 `'BACKGROUND'`，导致随后出队的 `hideTask()` 在 L1298 检测到 `this.runStateValue !== 'RUNNING'` 而返回 `NO_CHANGE`。结果产生与 `BE10-R4-QA-02` 完全一致的孤立 `BACKGROUND + offline===undefined` 及 `65500ms` 失步。 | 已由 **`DP-B2`**（`NEW_DESIGN_PROBE`）实测红测复现：`hide2Error = NO_CHANGE ("run state is BACKGROUND")`，`midBackgroundOfflineId = null`，`lagMs = 65500`，新广告 `AD_EXPIRED`。 | 已纳入 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) §3–§4（#12 阶段）及 R5-B 验收用例 `ACC-LIFE-06`。 |
| **R5-AUDIT-02** | `P2` | `application.ts:1510-1512` | 若 `HIDE` 在最终报告提交期间到达，L1510 `concludeAdsOnRecovery()` 因 `!this.foreground`（L1201）延期收尾活体广告；但 L1512 未判断 `!this.foreground` 或是否存在待收尾活动广告，直接继续执行 `upgradeSaveConfiguration(active.data)`。这使旧配置活动广告跨入新配置，违背 [FINAL_DESIGN_SPEC.md](../BE-010/FINAL_DESIGN_SPEC.md) §2.6 "旧配置补算 → 广告收尾 → 配置迁移" 顺序。 | 源码静态审计确认（L1510 仅检查了 `concludeAdsOnRecovery` 内部，未在 L1512 前做门控）。 | 已纳入 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) 准则 L3：一旦在 `commitCandidate(final)` 后检测到 `!platformVisible`（或版本变更），同时暂缓 `concludeAdsOnRecovery` 与 `upgradeSaveConfiguration`，交由 `hideTask` 建 `offline #2` 留待下次 `SHOW` 按完整顺序收口。 |
| **R5-AUDIT-03** | `P2` | `application.ts:557`、`1607-1624` | `adoptLoaded()` 在同进程同身份恢复时保留了 `adTime` 内存证据，但 L557 仍无条件执行 `this.resetWorldAnchor()`。当自定义 `SaveRepository`（`formalSave === null`）走 `recoverSave()` 时（L1613 `if (this.formalSave)` 跳过 `restoreForeground`），`adoptLoaded` 会直接用当前 `mono` 绑定旧 `cursorMs` 而破坏业务推进坐标。 | 源码静态审计确认。 | 已纳入 [PROPOSED_TIME_MODEL.md](PROPOSED_TIME_MODEL.md) §3.4：同身份恢复不重置统一时间基座，仅跨世代/冷加载重置为 `UNPROVEN_CURSOR_ONLY`。 |
| **R5-AUDIT-04** | `P2` | `application.ts:1427, 1451-1453` | `restoreForeground` 的 `!this.state!.offline` 分支在 L1427 采样 `(wall, mono)`，经过 `await concludeAdsOnRecovery()`（L1446）与 `await upgradeSaveConfiguration()`（L1448）两个异步等待后，在 L1451 调用 `this.resetWorldAnchor(mono)`，把可能已推进过的新 `state.cursorMs` 绑定到了两段 `await` 前的旧 `mono`；且 L1452 `state.cursorMs === wall` 使用了入口旧局部变量 `state`。 | 源码静态审计确认。 | 已在方案 B 中彻底移除 `resetWorldAnchor()` 并改用统一基座坐标校验消除。 |

---

## 4. 既有关闭项与不重开边界（§11）

- **BE10-FINAL-QA-01 ～ 03**：维持 `CLOSED`。
- **BE10-OBS-A**（原 P3 热切配置）：维持非阻断观察项；保留既有 `MIGRATION_FAILED` 防御守卫。
- **历史 R-A10**：按 D02 正式裁决保留原失败，不修改旧断言。
- **BE-009 / FE-002**：维持冻结，零修改。
- **平台及真机门禁**：真实微信广告 SDK、真实微信时间采样、微信真机文件系统、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、微信可靠存储锁、`IF-012` 均维持 `NOT_RUN` / 原状态。
