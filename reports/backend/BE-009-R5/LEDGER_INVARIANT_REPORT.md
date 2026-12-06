# BE-009-R5 流水保留不变量报告

- 任务：BE-009-R5 / R5-02
- 交叉引用：[DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md) §3；[ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)

## 1. 规则

单一有效容量 `C` 下，对每个实际采纳新候选的正常事务：

```
B = 原确认状态留存流水数量
N = 本次事务实际新增金币流水数量（含最终被合法裁剪的新增条目）
C = 本次提交适用的配置容量（候选状态自身版本）
A = 提交后流水数量

A          = min(B + N, C)
保留新流水  = min(N, C)
保留旧流水  = min(B, max(0, C − N))
```

最终留存必须是真实追加序列的合法连续后缀；旧留存条目逐字段不可变；新留存条目使用正式 `<epoch>:gold:<seq>` 身份、序号 ≥ 旧 `nextObjectSeq`、按追加顺序严格递增。

实现：`checkLedgerTransition` 在容量存在时执行三项精确等式（`ledger retention count`），并保留既有聚合净额校验（`ledger aggregate mismatch`）与追加序列校验（`new ledger entry sequence`）。

## 2. N 的可信推断

| 分配路径 | 源码位置 | 类别 | 可观测方式 |
|---|---|---|---|
| `recordGold` | `packages/game-core/src/engine/gold.ts` | 金币流水 | 留存可见或已被裁剪 |
| `recordPurchase` | `packages/game-core/src/engine/start.ts` | 金币流水 | 留存可见或已被裁剪 |
| `cmdBuyTank` | `packages/game-core/src/engine/commands.ts` | `:tank:` | 提交状态 `tanks` 中新键可见 |
| `openOffline` | `packages/game-application/src/application.ts` | `:offline:` | 提交状态 `offline.id` 变化可见 |

经源码核对，`nextObjectSeq` 不存在其他分配路径。因此区间 `[before.nextObjectSeq, after.nextObjectSeq)` 中排除可见新坦克/新离线会话序号后的数量即 `N`。可见新金币条目必须恰好是该分配序列的最后 `min(N, C)` 个。

- 坦克只创建不删除；离线会话跨事务存续，且两状态同时存在时 `id` 必须一致（既有 `offline lock` 校验），非金币序号在提交状态中始终可见。
- 序号跨度超过 1,000,000（`MAX_SEQUENCE_SCAN`）时无法逐序号核对，提交返回 FAILED（`ledger sequence range`），**不会**把未知跨度解释为合法裁剪。
- 现有状态字段已足够验证；未新增事务证据字段、未修改持久化格式或公共契约。

## 3. 正向矩阵（单元层）

以真实引擎 `recordGold`（按容量逐条裁剪）生成确认态与候选态；保留明细必须等于追加序列的末尾窗口。

| C | B | N | 保留（delta） | 说明 |
|---|---|---|---|---|
| 3 | 0 | 0 | — | 零收益 |
| 3 | 0 | 1 | 5 | 容量充足 |
| 3 | 0 | 3 | 5, 11, 13 | 恰好填满 |
| 3 | 1 | 2 | 50, 11, 13 | 旧+新增 |
| 3 | 2 | 0 | 50, −30 | 无新增，不删旧 |
| 3 | 3 | 0 | 50, −30, 20 | 满容量 |
| 3 | 2 | 1 | 50, −30, 13 | 满容量追加 |
| 3 | 2 | 3 | 11, 13, 7 | 新增超过剩余空间，旧前缀裁剪 |
| 1 | 0 | 2 | 11 | 单事务超过容量 |
| 1 | 1 | 1 | 11 | 旧被裁剪 |
| 1 | 2 | 2 | −2 | 正负混合 |
| 2 | 2 | 2 | 11, 13 | 容量不足的整组替换 |
| 2 | 2 | 1 | −30, 11 | 仅裁最旧 |
| 10 | 3 | 2 | 50, −30, 20, 11, 13 | 大容量 |

全部断言 `validateSaveTransition(..., { ledgerCapacity: C })` 通过，且最终明细等于 `(旧 + 新)` 序列的最后 `min(B+N, C)` 条。

## 4. 负向矩阵与实际拒绝原因

负向样本只修改留存明细，金币、累计收支与资产尽量保持不变；`validateSaveState` 均通过（结构上是合法候选），失败原因来自保留规则。

| 场景 | C | B | N | 实际结果与原因 |
|---|---|---|---|---|
| 容量充足、无新增，删除合法旧前缀 | 3 | 2 | 0 | 拒绝 `ledger retention count` |
| 容量充足、有新增，提前删除旧流水 | 3 | 2 | 1 | 拒绝 `ledger retention count` |
| 容量充足，遗漏本次新增 | 3 | 0 | 2 | 拒绝 `ledger retention count` |
| 新序列非后缀（删中间新增） | 3 | 0 | 3 | 拒绝 `new ledger entry sequence` |
| 容量不足，过度裁剪到空 | 1 | 2 | 0 | 拒绝 `ledger retention count` |
| 保留超出事务后窗口的旧条目（零净额） | 2 | 2 | 2 | 拒绝 `ledger retention count` |
| 无法确定新增数量（跨度 +1,000,001） | 3 | 1 | ≥1 | 拒绝 `ledger sequence range` |
| 原 R4-LEDGER-05 删除样本 | 3 | 2 | 0 | 累计水位先拒绝 `stats.counts.goldIn` |

实际原因日志：[evidence/retention-rejections.log](evidence/retention-rejections.log)；审核方三项文件级非法删除探针结果为 `FAILED`、`detail='ledger retention count'`、`sameFiles=true`：[evidence/r5-independent-probes-green.log](evidence/r5-independent-probes-green.log)。

## 5. 文件仓库与真实应用验收

| 场景 | 结果 |
|---|---|
| 文件仓库 C=1/2/3，B=1，N=2（+11/+13，金币 100→174） | 全部 COMMITTED，留存窗口正确，重开 VALID |
| 文件仓库零净额过度保留 | FAILED `ledger retention count`，文件字节不变 |
| 文件仓库零收益检查点 | COMMITTED rev2，流水逐字段不变，重开 VALID |
| 文件仓库无法确定的序号跨度 | FAILED `ledger sequence range`，文件字节不变 |
| pending 候选恢复（非法保留候选） | 恢复 FAILED，文件字节与物理 revision 不变 |
| ApplicationApi 容量 1/2/3 离线 +11/+13 | COMMITTED，金币 100→124，goldIn +24，重开 124 |
| 自动出售（容量 1，多检查点 10/85 次） | 全部 COMMITTED，保留末笔，累计与报告一致，重开一致 |
| 重复鱼竿奖励级联（+11/+13，容量 1） | 金币 124，仅保留 +13 |
| 配置缩容 3→1（应用迁移） | rev+1，仅保留末笔，金币/统计/水位不变 |
| 配置扩容 1→3 + 结算 +11/+13 | 留存 −10、11、13，金币 114，重开一致 |
| 坦克分配 + 金币扣费同一事务 | COMMITTED，N 正确扣除坦克序号 |

## 6. 无法由现有证据证明的边界

- 若某事务的序号跨度超过 1,000,000，现有状态无法逐一核对分配归属，一律拒绝；正式离线范围与检查点规模远低于该上限（实测最大单检查点 10 次提交、85 次检查点）。
- 伪造候选可以把区间内未知序号伪装为“被裁剪的金币条目”，但保留旧条目的数量仍被精确公式锁死；伪造不能产生额外的旧条目删除额度。
- 跨多个裁剪阶段的理论事务（同一提交内混合两套容量）在现有应用中不存在；公式以候选自身版本为准。
