# BE-005 自审

- 生产改动仅涉及 `models/experience.ts`、`models/economy.ts` 和 `models/index.ts`。根 `package.json` 只增加 BE-005 命令。样本、完整消费者与测试声明配置集中在 `tests/backend/be-005/`。 [实际路径](evidence/scope.txt)
- 接线为显式 `CoreApi` 编译约束。NodeNext 和 Cocos Bundler 从产品声明赋值给完整接口，两份构建产物实跑全部 17 个方法并逐字段比较结果。 [构建回归](evidence/verify-be005.txt) · [联合输出](evidence/be005-dist-model-chain.txt)
- 余额、XP、点数、等级和库存均以 Nat 读写。数值转换限于冻结公式中的重量、工作比值和安全等级，倍率统一用 `mulNatByMultiplier`。复核精确 XP 上限、合成倍率一次量化、逐级升级和费用封顶中间值。 [M07](evidence/m07-green.txt) · [M08](evidence/m08-green.txt)
- 联合用例以正式 RELEASE 获取配置，运行实际准入、抛竿、环境、等待、抽样、个体和捕获模型。成功与两类失败的终止输入由测试提供，失败使用实际计划中的首失败节点；计划仍保留物理必败的后续客观负载节点供核对。经验及报价模型无 RNG 参数，联合用例对比操作前后的 RNG、玩家及终止事实。 [联合输出](evidence/be005-dist-model-chain.txt)
- 一次性键保留永久目标及固定发放顺序，检查既有 claims 和鱼种里程碑历史。普通纪录奖励独立于宽泛的 `newRecord` 标记，连续样本显式传递旧基准。 [M07](evidence/m07-green.txt)
- M07/M08 的代码与配置边界分开验证。RELEASE 拒绝零初始重置费用，纯模型受控输入仍覆盖零值终止。使用正式配置的其余关键正常场景与历史回归均使用原门禁。 [问题报告](ISSUE_REPORT.md)
- 回归口径区分 Node 加载 Cocos ESM、真正目标运行时、完整事务和完整 24h 捕鱼。版本与后续门禁沿用冻结基线。 [测试报告](TEST_REPORT.md)
