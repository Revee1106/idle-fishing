# BE-001-REWORK-01 设计裁决登记（DESIGN_CLARIFICATIONS）

- 日期：2026-11-29
- 用途：准确记录本轮任务书中的补充裁决及其对应原始审核问题，供设计方确认与正式登记。
- 本文件不改写冻结设计源或公共契约。

| 裁决编号 | 对应原始问题 | 负责人裁决 | 实现落实 |
|---|---|---|---|
| DI-01 | BE001-DI-01 / BE001-B-ISS-01/02/03 | 正式历史 `legacyRulesetVersion` 映射表**为空表**；`schemaVersion=1`；P0 `enabledFeatures` 白名单为空。夹具映射只能通过明确隔离的非 RELEASE 测试入口使用。 | `manifest.ts` 私有冻结空表 + `validateConfigForTesting`（拒绝 RELEASE）；`SUPPORTED_SCHEMA_VERSIONS=[1]`；`P0_ENABLED_FEATURES=[]` |
| DI-02 | BE001-DI-02 | 正式 `config/rules`、`config/content` 内容待 Demo/S3；本轮只用合法测试样本，不伪造正式内容。 | 未修改 `config/`；测试夹具位于 `tests/backend/be-001/` |
| DI-03 | BE001-DI-03 | 按任务书 §7.1 条件作用域矩阵执行（A/B/C/D/E 分组，32 层/1024 节点），`TEMP_POPULATION` 与普通种群同等校验；记录发现/成就的上下文依赖供后续求值器使用。 | `semantics.ts` `allowedConditionTypes`、`checkConditionTree`、`conditionRoots`、`collectConditionContextRequirements` |
| DI-04 | BE001-DI-04 | 商店：`enabled=false` 历史 offer 可与同一物品启用 offer 共存；每个物品全局仅一个 `enabled=true`（忽略 `scopeRegionId`）；禁止售 FREE 饵；永久装备仅一份。广告：高级饵 = `kind==='CONSUMABLE'` 且声明 `adSupplyTier`；`baitSupply` 仅引用此类饵；全部共享唯一 `quotaGroup`；`dailyLimit===1`；空表合法。 | `checkCfg07`、`checkCfg08` |
| DI-05 | BE001-DI-05 | 静态硬约束本轮实现；复杂运行时求解、长期随机模拟与数值平衡留 IF-002+/S3。 | 语义实现只声明静态可证部分（见 ISSUE_REPORT） |
| DI-06 | BE001-DI-06 | 成就阶段 `stageOrder` 采用 **0-based**；`stageGroup`/`stageOrder` 成对；同组连续无重复无跳号；普通成就允许同时缺省。 | `checkCfg10` 成就阶段检查 |
| DI-07 | BE001-DI-07 / ISS-001/002/003 | 平台与历史门禁保持原状态；本轮未运行 Cocos/微信真机，不宣称平台运行通过。 | 未修改平台相关目录；TEST_REPORT 标注 NOT_RUN |

## 附加裁决落实

- **普通装备奖励与保底目标区分**：`Reward(EQUIPMENT)`/`EQUIPMENT_OWNED` 接受 ROD、LINE、REUSABLE BAIT；`PityDef.targetEquipmentId` 仅接受 `isSpecial=true` 的鱼竿（原审核要求普通 line 通过的子断言为错误预期，见 `DEFECT_CLOSURE_MATRIX.md`）。
- **`ads.speedMultiplier=1` 合法**：原审核要求严格大于 1 的子断言为错误预期。
- **合法零值**：零额外奖励、零失败经验、零初始金币、零权重/零活动度（非唯一可用种群时）均保持合法；不强制严格正数。
- **`shapeAlpha` 分辨率**：按冻结公式 `w = a + floor((b-a+1)·U^alpha)` 计算逆 CDF 跨度；`alpha=1000` 在 11 克区间内仍可安全取整，不违反 `2^-53`；真正不可表示的极端 alpha（如安全整数上限 9e15）拒绝。原审核 `alpha=1000` 应拒绝的预期基于不同公式，已按冻结条款纠正。

## 待设计方正式登记

上述条款用于后续设计方确认与正式登记；在正式登记前，本轮按负责人任务书执行，且不修改冻结设计源。
