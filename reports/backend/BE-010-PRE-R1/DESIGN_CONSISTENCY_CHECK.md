# BE-010-PRE-R1 · 设计一致性检查

- 目标：所有文档对同一场景只保留**一套正式预期**；PRE 材料保留历史可追溯，但冲突段落已就地标注并修订。
- R1 权威文档：`CALLBACK_TIME_AND_ARBITRATION_SPEC.md`、`AD_TRANSITION_AND_REWARD_INVARIANTS.md`、`LEGACY_TEST_MIGRATION_PLAN.md`、`CONTRACT_FEASIBILITY_REPORT.md`、`DECISION_DISPOSITION.md`。
- **R2 取代（BE-010-PRE-R2）**：时间模型、预留、EXTENSION 与 D-17/D-18/D-19 状态由 `../BE-010-PRE-R2/` 统一；R2 结论为 `BE-010_PRE_R2_CONTRACT_BLOCKED`。

## 1. 文档层级

| 文档 | 角色 |
|---|---|
| `BE-010-PRE-R1/*` | **R1 权威修订**（本轮新增） |
| `BE-010-PRE/TASK.md`、`BASELINE_AND_DEPENDENCY_REPORT.md` | 历史基线事实，保持有效 |
| `BE-010-PRE/AD_*`、`CONTRACT_AND_VERSION_IMPACT.md`、`ACCEPTANCE_MATRIX.md`、`DESIGN_DECISIONS_REQUIRED.md`、`IMPLEMENTATION_PLAN.md`、`DESIGN_SUMMARY.md` | 已就地 `R1 修订`，与新权威一致 |

## 2. 七类冲突的原文与统一结果

| # | 冲突 | 原位置 | 原表述 | 统一结果 | 修订位置 |
|---|---|---|---|---|---|
| C-1 | 后台回调一律失败 vs 恢复发奖 | PRE `AD_TRANSACTION_SPEC.md` §D03.2；`AD_RECOVERY_MATRIX.md` C-07；`ACCEPTANCE_MATRIX.md` M5-04 | 后台/离线 → 保守 `FAILED` | **后台不是失败条件**；墙钟证据有效且在补算后处理 → 正常发奖；仅无法验证 → `AD_TIME_UNVERIFIED` | R1 仲裁 spec §1.4/§4；三处就地修订 |
| C-2 | COMPLETED→FAILED vs 保留完成权益 | PRE `AD_STATE_TRANSITION_MATRIX.md` 状态机/S7 | `COMPLETED --> FAILED` | **删除该转换**；`COMPLETED` 唯一正常终态 `REWARDED`；发奖失败保持 `COMPLETED` 并冻结 | R1 不变量 §1.1/§1.4；状态矩阵就地修订 |
| C-3 | 活动命令允许范围不一致 | PRE `AD_COMMAND_ADMISSION_MATRIX.md` | START/STOP/RESUME、SET_POLICIES 等部分允许 | **D-05 C（已批准）**：阻断全部 19 类玩家新写命令；仅已有自动钓鱼/内部奖励/tick/只读/生命周期 | R1 准入矩阵（PRE 文件就地替换） |
| C-4 | COMPLETED 过期后预留是否释放 | PRE `AD_REWARD_AND_RESERVATION_SPEC.md` §3；`AD_PERSISTENCE_INVARIANTS.md` | "COMPLETED 或已过期 → 0" | **COMPLETED 预留持续至发奖**；仅 `CREATED/SHOWING` 过期释放（按冻结 `start.ts`） | R1 不变量 §1.5；两处就地修订 |
| C-5 | 精确广告奖励 vs 合法级联金额 | PRE `AD_PERSISTENCE_INVARIANTS.md` T-AD-05 | `after.gold-before.gold == request.reward` | **直接奖励=锁值；整笔含合法级联**；用 `AdRewardRecomputeVerifier`/组合校验 | R1 不变量 §2 |
| C-6 | 完整新增流水 vs 有限留存流水 | PRE `AD_PERSISTENCE_INVARIANTS.md` T-AD-10 | 必须保留 AD 条目 | **AD 流水可被 R5 合法裁剪**；验证接受裁剪并校验后缀/余额连续 | R1 不变量 §2.3 |
| C-7 | 日配额合法裁剪 vs 历史连续性 | PRE `AD_STATE_TRANSITION_MATRIX.md` §5；`AD_PERSISTENCE_INVARIANTS.md` S-AD-15 | 可能被读作需完整历史 | **仅保留当前/前一日/活动发起日**；不要求历史连续 | R1 不变量 §5 |

## 3. 关键场景跨文档唯一预期

| 场景 | 唯一预期 | 文档 |
|---|---|---|
| BEGIN_AD 成功回执 | CREATED 已持久化 + 播放已调度；非奖励到账 | 事务 spec D01.3；仲裁 spec §3 |
| 极快回调先于 SHOWING | 允许 `CREATED→COMPLETED`；SHOWING 任务 no-op | 不变量 §1.2 |
| COMPLETED 后发奖失败 | 保持 COMPLETED，冻结/恢复；不 FAILED | 不变量 §1.4 |
| COMPLETED BAIT 预留 | 持续至 REWARDED | 不变量 §1.5 |
| GOLD 奖励 | 锁值 + 一条 AD 流水；可被裁剪 | 不变量 §2.4 |
| 活动窗口命令 | 玩家新写全阻断；幂等重放返回回执 | 准入矩阵 §1/§5 |
| 后台有效完成 | 正常发奖（墙钟证据） | 仲裁 spec §4 场景 5 |
| 超时边界 | 含 `expiresAt`；`expiresAt+1` 起超时 | 仲裁 spec §1.4/§4.1 |
| EXTENSION 升级 | 不裁剪已存临时额度；下次离线封顶消耗 | 不变量 §4 |
| 旧配置缺失 | 冻结，不重算 | 不变量 §1.4；恢复矩阵 V-03 |

## 4. 残留矛盾扫描

| 检查 | 结果 |
|---|---|
| 是否存在"后台回调失败"表述 | 已删除/标注废止（C-1） |
| 是否存在 `COMPLETED→FAILED` | 已删除（C-2） |
| 是否存在"COMPLETED 过期释放预留" | 已更正（C-4） |
| 是否存在"整笔金币增量=广告奖励" | 已更正（C-5） |
| 是否要求永久保留 AD 流水 | 已更正（C-6） |
| 是否要求完整配额历史 | 已澄清（C-7） |
| 活动命令允许范围 | 统一为 D-05 C（已批准） |

## 5. 历史可追溯

- PRE 原文保留在 git 历史与 `BE-010-PRE/` 中；冲突段以 `R1 修订` 标注并改为一致规则。
- 不删除任何历史报告/证据/测试；不重写 BE-008/BE-009 结果。
- R1 文档明确列出其取代的 PRE 段落。

## 6. 结论

七类冲突均已统一为单一有效规则；R1 文档与就地修订后的 PRE 文档一致；无两份互相冲突的有效规则。
