# BE-009-R5 实现报告

- 任务：BE-009-R5（R4 复审两项 P1）
- 分支：`dev/be-009`
- 整改起点：`22105606cc9fa717fa3cbd1b62b5e7db31d5a21a`
- 状态：`BE-009_R5_READY_FOR_REVIEW`

## 1. 修改文件

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/save-validation.ts` | R5-01：`validateSaveStateCompat` 增加创建顺序单调时间、断链位置归因、末笔归因；R5-02：`checkLedgerTransition` 增加容量参数并强制 `A = min(B + N, C)`、`min(N, C)`、`min(B, max(0, C − N))`；序号跨度超限拒绝；`TransitionValidationOptions.ledgerCapacity` |
| `packages/game-application/src/save-repository.ts` | 普通提交与 pending 恢复两条采纳路径解析候选/采纳状态自身版本容量并传入同一不变量 |
| `tests/backend/be-009/r5-independent-probes.test.ts` | 新增：审核方 R4 独立反例 9 项（样本与断言不变，仅路径与 R1 比较器来源适配） |
| `tests/backend/be-009/r5-d04-causality.test.ts` | 新增：D04 四类异常及组合 9 项 |
| `tests/backend/be-009/r5-retention-matrix.test.ts` | 新增：B/N/C 保留矩阵、文件仓库与 ApplicationApi 验收 29 项 |
| `reports/backend/BE-009-R5/` | 本目录报告与证据 |

未修改公共契约、正式数值/内容配置、D02/D03/删除授权/Worker 锁/三槽协议。

## 2. R5-01 实现要点

- 识别仍要求：严格失败仅流水尾部规则、全部金币身份、磁盘顺序恰为 R1 `(at, id)` 排序、前部连续、容量上限、最新同毫秒组 ≥2、报告未裁剪、未计入序号仅金币、R1 比较器重建选择一致、档案引用保护、调整后严格复验。
- 新增：
  1. 按序号（创建顺序）排序后 `at` 必须非降（时间倒序无 R1 解释 → 冻结）。
  2. 中间断链必须由严格位于两邻接留存序号之间的缺失金币序号解释。
  3. 末笔余额不一致必须由大于最后留存序号的缺失金币序号解释；中间缺口不自动解释末笔差值。
- 保留真实 R1 12 连买兼容路径：留存 7/8/9、缺失 10/11/12 均位于最后一笔之后，满足末笔归因，rev13→rev14、金币 9880、水位 12 不变，后续购买/钓鱼/保存/重开通过。
- 冻结场景保持原文件字节、可信历史与物理 revision 不变，不开放业务。

## 3. R5-02 实现要点

- `checkLedgerTransition(before, after, goldIn, goldOut, capacity?)`：
  - 旧留存必须是前一账本的不变后缀；新条目正式金币身份、序号 ≥ 旧 `nextObjectSeq`、严格递增、为分配序列最后一段；
  - `N` 由序号跨度扣除新坦克/新离线会话推断；跨度 > 1,000,000 拒绝；
  - 容量存在时精确校验保留旧/新数量与总数；
  - 无裁剪时聚合精确相等；有裁剪时首条可见新流水期初余额与旧尾部余额之差必须等于 `(goldIn−visibleIn) − (goldOut−visibleOut)`；
  - 金币/统计守恒、goldIn/goldOut 不回退、末笔余额与连续性由既有校验保持。
- 仓库提交与恢复路径均传入候选自身版本容量；零收益检查点、配置缩容/扩容、迁移、非金币对象分配均按同一公式实测。

## 4. 验证摘要

BE-009 入口 **210/210**（原 163 + R5 47）；历史回归 **807/807** + 曲线 6/6；R3 独立边界 **3/3**；R2 独立边界 **16/16**；D02 9/9；真实 R1 现场 1/1；SAVE-T06 2/2；Node/Cocos ESM 消费通过；审核方独立探针 **5/9 → 9/9**；业务探针 2/2。详见 [TEST_REPORT.md](TEST_REPORT.md) 与 [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)。
