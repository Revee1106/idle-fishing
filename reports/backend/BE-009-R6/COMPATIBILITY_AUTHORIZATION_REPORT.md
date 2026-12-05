# BE-009-R6 兼容授权报告（R6-02）

- 交叉引用：[DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md) §3、
  [OBJECT_IDENTITY_AND_TRANSITION_SPEC.md](OBJECT_IDENTITY_AND_TRANSITION_SPEC.md) §7.3/§9
- 测试：`tests/backend/be-009/r6-compat-authorization.test.ts`（13 项）
- 复核探针：`evidence/probes/pending-and-allocations.test.mjs`（原样断言，6/6 中 5 项相关）

## 1. 问题与根因

R5 的 pending 恢复用

```
ledgerCompat = previous.legacy !== undefined || highest.legacy !== undefined
```

跳过整个 `checkLedgerTransition`。只要任一端带 legacy 标记，额外删除旧流水也能通过，
确认历史由 rev1 推进到 rev3。

根因：例外是“标记存在”而非“已验证的确定变换”。

## 2. 正式授权规则（实现）

D04 兼容检查点被定义为：

> 对**前一确认槽的原始物理 payload**，用现行兼容识别算法得到的唯一结果 `allowed.data`；
> 待采纳候选 `highest.state` 必须与之逐字段相等。

实现 `save-repository.ts`：

```
authorizedCompatCheckpoint(previous, candidate):
  previous.legacy === undefined                    -> false
  parse(previous.raw).payload                      -> 失败则 false
  validateSaveStateCompat(payload)                 -> 未识别/失败则 false
  same(allowed.data, candidate.state)              -> 唯一授权条件
```

约束：

- REORDER 只允许顺序恢复；流水集合与每条明细不变；
- CLEAR_PREFIX 只允许兼容算法确定的前缀清理；
- 所有非流水字段（金币、统计、RNG、资产、命令水位、时钟）随逐字段相等一起被锁定；
- 兼容检查点之后的业务事务以调整后状态为 `before`，走普通校验。

`ledgerCompat` 开关被删除；普通 pending 与普通 commit 使用同一完整校验。

## 3. 目标槽验证（不合法候选不推进历史）

对 legacy 相关 pending 事务，标记目标槽若存在：

| 目标槽状态 | 处置 |
|---|---|
| 空（写入从未发生） | 保持既有故障恢复：以前态下限做零收益检查点 |
| 未动过的旧槽（revision ≤ expectedRevision） | 同上 |
| 等于标记候选（slot/revision/hash） | 进入精确兼容授权或普通事务校验 |
| 其它（损坏、不同内容、不同 revision） | 冻结 `CONCURRENT_RECOVERY_STATE_CHANGED` |

因此 strict 失败或无法验证的候选既不会被采纳，也不会被“前态检查点”顺带推进确认历史。

## 4. 组合矩阵与实际结果

`r6-compat-authorization.test.ts`：

| # | 场景 | 结果 |
|---|---|---|
| CP-01 | before legacy、REORDER 精确、候选正确 | RECOVERED_VALID rev3，保留 `gold:9, gold:11`，金币 150 |
| CP-02 | before legacy、CLEAR_PREFIX 精确 | RECOVERED_VALID，仅保留授权结果（空），金币不变 |
| CP-03 | REORDER 精确后再删 `gold:9`（R5 原反例） | FAILED，`stable=true`，确认历史 rev1 |
| CP-04 | 改写保留明细（delta/余额/统计） | FAILED，rev1，文件不变 |
| CP-05 | 金币 / goldIn / RNG / paidResets / 命令水位 / 高水位 / 资产 各自单独变化 | 全部 FAILED，rev1，文件不变 |
| CP-06 | 普通 pending 合法追加 | RECOVERED_VALID rev3，明细 `10, -4, 11`，金币 117 |
| CP-07 | 普通 pending 删除旧流水 | FAILED，stable，rev1 |
| CP-08 | 兼容检查点槽写 / 历史写 / 清标失败 | 先 FROZEN，恢复 RECOVERED_VALID，金币与流水不变，事务标记清除 |
| CP-09 | 已确认兼容候选但事务标记未清理 | 仅重写确认 + rev3 检查点，明细保持 `9, 11` |
| CP-10 | before 严格、after 带 legacy | 冻结，rev1，文件不变 |
| CP-11 | 精确检查点上追加金币/流水/水位 | FAILED，rev1，文件不变 |

复核方原始探针（`pending-and-allocations.log`，最终代码）：

- `D04_PENDING_EXACT`：`RECOVERED_VALID`，revision 3，`[gold:9, gold:11]`，金币 150；
- `D04_PENDING_EXTRA_DROP`：`FAILED`，`sameFiles=true`，确认历史 1；
- 两个普通 pending 容量用例：合法缩容恢复、过度裁剪拒绝；
- `MALFORMED_NEW_TANK`：见分配报告。

## 5. 与 D03 / 故障恢复的兼容

- 首提交 `expectedRevision=null` 的 D03 路径未改动；
- 槽写失败仍可通过前态下限恢复（CP-08 slot）；
- 历史写/清标失败仍重写确认并做下一 revision 检查点（CP-08 history/clear）；
- 真实 R1 的 D04 检查点（rev13→14）与 R4-D04-T02 恢复保持通过（见测试报告）。
