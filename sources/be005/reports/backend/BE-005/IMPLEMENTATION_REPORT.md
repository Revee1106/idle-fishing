# BE-005 / IF-005 实现报告

开发分支 `dev/be-005` 直接起自 BE-004 R1 冻结提交 `825f2772693e431b17988843e8e12f63014ed1a2`。在该工作区核对了工作树、七个远端保护引用以及三个工作区包的 Node ESM 解析和加载。根目录构建接线由本轮后端任务单独维护。 [远端基线](evidence/remote-baseline.txt) · [BE-004 R1](../BE-004/R1_REMEDIATION.md)

## M07 经验、纪录与等级

- `xpNormal` 使用锁定配置、个体实际重量和经验参考重量，按最终倍率一次量化，最低 1 XP。
- `xpSettlement` 从终止事实计算结果。失败进度取已锁定计划的首个失败节点工作位置；验证终止失败、工作范围与计划匹配。物理必败返回零失败经验。成功依据预结算首次信息和对应鱼种全局纪录，计算颜色、首次、普通纪录与里程碑附加经验。
- `grantXp` 逐级扣除精确经验需求、保留余量，使用 BigInt 累加等级、经验和自由点。冻结连续公式在安全整数等级上以 Number 求值，有限结果向上转换为 BigInt。超过可安全求值的等级或单事务升级次数会抛出 `NUMERIC_LIMIT`，输入保持原值。 [M07 源码](../../../packages/game-core/src/models/experience.ts)

经验分项按固定业务顺序输出。成功从 `normal` 开始，随后按适用性追加 `color`、`firstSpecies`、`firstRegion`、`firstColor`、`record`、`milestoneLARGE`、`milestoneGIANT`、`milestoneRECORD`。失败单列 `failure`；空竿、取消、替代事件返回空分项。所有实际分项的 BigInt 精确和为 `total`。普通体色跳过颜色经验和首次颜色经验。缺省可选奖励省略分项，显式配置的零额一次性里程碑仍返回唯一领取键。

公开 `xpClaimKey` 供 IF-007 使用。键采用无版本的稳定 JSON 数组，候选键按奖励顺序输出。

| 奖励 | JSON 数组 |
| --- | --- |
| 首次鱼种 | `["firstSpecies", speciesId]` |
| 地区首次鱼种 | `["firstRegion", regionId, speciesId]` |
| 首次特殊体色 | `["firstColor", speciesId, colorId]` |
| 重量里程碑 | `["milestone", speciesId, grade]` |

已存在的领取键，以及鱼种纪录上已登记的里程碑，都参与去重。普通最大纪录奖励基准在首次建立鱼种纪录时初始化，此后仅在实际发放正额普通纪录经验时返回新的基准。其余情况省略 `recordBaselineG`，调用方保留旧值。测试序列在每次调用之间显式传入更新后的结算前纪录，实际最大纪录更新和资产归属由后续事务层处理。 [纪录、首次及升级原始结果](evidence/m07-green.txt)

## M08 经济计算

- `salePrice` 使用当前定价定义和原始整数克重，按重量与颜色合成后的倍率一次量化。历史克重可以超出当前鱼种的重量档，历史定价引用缺失会产生 `CONFIG_INVALID`。
- `resetCost` 按已完成次数以 BigInt 从初始额乘至上限，达到上限即停止。纯模型的初始费用零分支直接返回零。
- `replenishQuote` 用 BigInt 同时约束保留余额、批量和有效库存容量。六参接口检查批量为正安全整数，配置相关 `maxBatch` 由持有配置的调用方验证。调用方传入扣除有效广告预留后的库存上限。
- `offlineGold` 只用新鱼自动出售收入和消耗饵参考成本计算资格金额，以广告倍率量化并封顶。购买鱼饵和事件金币属于独立现金流水。 [M08 源码](../../../packages/game-core/src/models/economy.ts) · [报价原始结果](evidence/m08-green.txt)

`coreModels: CoreApi` 覆盖 17 个方法，同时保留既有辅助导出。源码、NodeNext 与 Cocos Bundler 声明均检查完整类型。Node dist 与 Node 加载的正式 Cocos ESM 运行相同联合场景。根 `test` 与 `verify` 接线沿用既有定义，新增 `test:be005`、`verify:be005` 和独立消费者类型脚本。 [模型入口](../../../packages/game-core/src/models/index.ts) · [联合输出](evidence/be005-dist-model-chain.txt)

本次交付的状态边界为纯计算。所有模型返回候选数值和奖励建议，实际状态、纪录、claims、金币流水、鱼获、升级事件、库存和存档由后续事务处理。 [验收矩阵](ACCEPTANCE_MATRIX.md) · [测试报告](TEST_REPORT.md) · [问题报告](ISSUE_REPORT.md)
