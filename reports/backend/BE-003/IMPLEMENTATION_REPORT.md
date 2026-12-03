# BE-003 / IF-003 实现报告

基线 `492c7f9f6bcaaa34d55e44fe7d6099764a3352ff`，分支 `dev/be-003`。阶段候选为引入本文件的提交。完整 SHA 可用 `git log --diff-filter=A -1 --format=%H -- reports/backend/BE-003/IMPLEMENTATION_REPORT.md` 查询。 [本地提交与远程复核](evidence/git-delivery.log)

## 正式入口

`@idle-fishing/game-core/models` 的 `coreModels` 满足六个获准 `CoreApi` 方法的 `Pick` 类型约束。独立导出 `evaluatePersistentCondition` 和 `hasStructuralCandidate` 供后续业务层接线。生产模型只引用 contracts 类型和本包已批准原语。

| 模型 | 实现 |
|---|---|
| M01 `effectiveStats` | 正式 Nat 逐属性 BigInt 相加，返回独立对象。属性缩减复用已经审核的 `ratio` |
| A+B 条件 | 按持久化事实求值，完整遍历 ALL/ANY/NOT；缺失上下文、引用错误、越界谓词或预算违规以 typed fault 拒绝。成功物种计数读全局累计物种及其成功地区，纪录按正式 JSON scopeKey 读取最大值。`EQUIPMENT_OWNED` 的引用范围与 ConfigApi 永久装备池一致 |
| M02 `admission` | 按地区、钓位、装备存在与所有权、装备条件、杆距离/深度、鱼线几何的顺序去重。支持精确相等。消费型饵在此检查使用条件，免费饵隐式拥有，可复用饵检查持有 |
| M02 `hasStructuralCandidate` | 检查普通种群及正式挂载环境事件的临时种群。固定选址与装备上下文，按已批准三值语义保留可变事实，在 NOT 下仍为 unknown。按鱼饵地区物种→物种→食性→默认及重量档覆盖顺序筛选，显式零保留 |
| M03 `castWork`、`prepareWork` | 校验 `Version` 的三个字段，按锁定快照及配置计算、检查中间结果、夹取后调用 `workFromMs`。按结果或具体失败原因选择准备配置。REPLACEMENT 结果的普通准备时间与 `recoveryMs` 专用回收工作属于不同阶段 |
| M03 `waitDemand`、`waitRate` | 原公式和运算顺序，等待用纳工作单位。无池或活动为零时工作速率为零。非法输入和超范围量化走已有 typed fault。已发现一个真实 RELEASE 可接受、正常速度下等待速率不可安全量化的配置缺口，见问题报告 |

纯模型按快照/参数计算，不读墙钟、不抽随机、不修改玩家、配置、资产或游标。`prepareWork` 实现正式结果枚举的纯计算，FSM 的取消路径、替代回收阶段及 EMPTY 结算由后续接线承接。

## 构建

`test:be003` 执行新增 Node 源码测试。`verify:be003` 构建契约和正式产物，执行专项测试、NodeNext 与 Bundler 声明消费、Node ESM 和实际 Cocos ESM 在 Node 内的冒烟。Cocos 机制从同一份源码生成 `dist/cocos/models/*.mjs` 和 `*.d.mts`，保留原 spike 输出。

[验收矩阵](ACCEPTANCE_MATRIX.md) · [问题与裁决](ISSUE_REPORT.md) · [完整测试](TEST_REPORT.md)
