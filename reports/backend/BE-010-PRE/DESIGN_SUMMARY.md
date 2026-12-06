# BE-010-PRE · 设计摘要

- 任务：BE-010-PRE（正式广告事务实施前设计）
- 执行者：DeepSeek
- 日期：2026-12-06
- 分支：`dev/be-010`（基于 BE-009 冻结归档 `f152de61fd5a4adeba14991e5dc3489d92eb0105`）
- 代码基线：`03c64fc6e1057c9cee8c813450d1b43b447384f4`（未改动）
- **R1 修订（BE-010-PRE-R1）**：本摘要已被 `../BE-010-PRE-R1/DESIGN_SUMMARY.md` 取代；PRE 材料保留历史可追溯。

## 1. 最终状态

**最终状态见 `../BE-010-PRE-R2/DESIGN_SUMMARY.md`：`BE-010_PRE_R2_CONTRACT_BLOCKED`。**

历史：PRE → `BE-010_PRE_DESIGN_DECISION_REQUIRED`；R1 → `BE-010_PRE_R1_DESIGN_READY_FOR_REVIEW`（已被 R2 取代）。D-03/D-05 保持已批准；D-17/D-18/D-19 的 R1 采纳状态已撤销。

## 2. 设计结论摘要

### 2.1 现状与缺口

- 现有公共契约（`AdRequest/AdState/AdProvider/GoldEntry('AD')/OfflineReport/CommandReply.adRequestId`）**足以**表达完整广告事务。
- 当前 `BEGIN_AD` 仅把目标交给内部 `AdCoordinator.beginAd`，**不持久化请求、不写配额、不启动正式播放、不发奖**（`application.ts:772-807`）。
- 核心已预留：超时失败（`world.ts:53-73`）、BAIT 预留（`start.ts:30-48`）、离线报告锁值（`economy.ts:59-65`）、存档校验骨架（`save-validation.ts:109-166`）。

### 2.2 正式事务（建议）

```
BEGIN_AD → [持久化 CREATED + 回执] → 队列外 show() → [持久化 SHOWING]
        → 有效回调 → [持久化 COMPLETED] → [原子 REWARDED: 权益+配额+AD流水+报告标记]
        → 失败/取消/超时 → [终态 + 释放预留]
```

- 命令成功回执 = CREATED 已持久化 + 播放已调度，**不等于**观看完成或奖励到账。
- 恢复时：`CREATED/SHOWING` → FAILED（不重播）；`COMPLETED` → 发奖一次；`REWARDED` → 幂等。
- BAIT 发奖**兑现预留**，不得复用"扣除预留"的通用奖励路径（否则发 0）。
- 五类权益公式、配额、跨日、版本切换严格沿用 19 §8/§9；**不新增经济规则**。

### 2.3 不变量

- 广告使用独立的 `ads.nextSeq/lastTerminalSeq` 水位，**不进入 BE-009 的 `nextObjectSeq` 对象身份规则**。
- 单状态：请求 ID 自洽、锁字段、`completedAt` 范围、GOLD 报告存在、非终态配置可解。
- 相邻事务：锁字段不可变、状态单调、REWARDED 与权益/配额/流水一一对应、失败/取消零资产、预留边界。
- 复用 BE-009 的 `validateSaveStateWithIdentity` / `validateSaveTransition` / 三槽恢复 / D03/D04 / C04，不重定义。

## 3. 交付物

| 文档 | 作用 |
|---|---|
| `TASK.md` | 授权与边界 |
| `BASELINE_AND_DEPENDENCY_REPORT.md` | 基线、源码事实、缺口 |
| `AD_TRANSACTION_SPEC.md` | AD-D01～D06 与事务边界 |
| `AD_STATE_TRANSITION_MATRIX.md` | 状态/权益/配额转换 |
| `AD_COMMAND_ADMISSION_MATRIX.md` | 19 条命令准入 |
| `AD_REWARD_AND_RESERVATION_SPEC.md` | 五类权益与预留 |
| `AD_RECOVERY_MATRIX.md` | 崩溃/生命周期/版本恢复 |
| `AD_PERSISTENCE_INVARIANTS.md` | 单状态/相邻事务不变量 |
| `CONTRACT_AND_VERSION_IMPACT.md` | 端口/契约/版本影响 |
| `ACCEPTANCE_MATRIX.md` | 9 类验收矩阵 |
| `DESIGN_DECISIONS_REQUIRED.md` | 16 项待裁决 |
| `IMPLEMENTATION_PLAN.md` | 后续实现计划（不执行） |
| `DESIGN_SUMMARY.md` | 本文 |

## 4. 契约与版本结论

- **不修改** `packages/contracts`（推荐路径）。
- **不提升** `schemaVersion`（保持 `1`）/`engineVersion`（保持 `engine.v0.3`）。
- 仅演进 `game-application` 内部端口（D-01），并迁移 BE-008 旧阶段测试（D-07）。
- 现有 BE-008/BE-009 存档结构不变，无需迁移链。

## 5. 边界确认

- 本轮**未修改**任何生产代码、公共契约、持久化格式、正式配置、历史测试、前端。
- `dev/be-009` 未改动（仍为 `f152de61…`）；`main` 未合并（`6115f52…`）；未创建 tag；未启动 BE-010 编码。
- 平台门禁保持 `NOT_RUN`：真实微信广告 SDK、微信文件系统、Android/iOS 真机、24h 性能、平台数据清除、真实浏览器多标签页、跨进程锁。
- 本设计不自行宣布冻结；不将建议写成已批准决议。

## 6. 下一步

由项目负责人逐项裁决 `DESIGN_DECISIONS_REQUIRED.md`；至少批准 D-01、D-07 后方可下发 BE-010 正式实现任务。
