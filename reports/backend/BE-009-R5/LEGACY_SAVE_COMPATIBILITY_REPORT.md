# BE-009-R5 旧档兼容报告（D04 因果识别）

- 任务：BE-009-R5 / R5-01
- 真实 R1 基线：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 交叉引用：[DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md) §2；[ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md) §1

## 1. R1 已知裁剪机制

R1 写入器每次 `recordGold` 后，当流水超过 `maxLedgerEntries`：

1. 按 `(at, id 字符串)` 就地排序（同毫秒内为字典序，例如 `10 < 11 < 9`）；
2. 从头部保留最后 `limit` 条。

由此可产生的持久化异常只有三类（及其组合）：

- **同毫秒排序错误**：留存集合正确但磁盘顺序为字符串序，按数值重排后完整、连续、闭合。
- **中间流水余额断链**：字典序更大的近期序号（如 10）被从中间裁掉，导致相邻留存条目之间余额链断开；缺失只解释该位置。
- **留存末笔余额与当前金币不一致**：字典序最大的序号（如 10/11/12 相对 9）被裁掉，最后一次留存之后仍有不可见金币交易；缺失只在其创建位置（最后一笔之后）时才能解释差值。

## 2. 本轮收紧的因果规则

在 R4 已有校验（磁盘 R1 排序、连续前部、容量上限、最新同毫秒组 ≥2、报告未裁剪、未计入序号仅金币、R1 比较器重建选择、档案引用、严格复验）之上：

1. **创建顺序单调时间**：按序号排序后 `at` 必须非降；时间倒序冻结。
2. **断链归因**：`ordered[start−1]` 与 `ordered[start]` 之间的余额断链，必须存在严格位于两者序号之间的缺失金币序号。
3. **末笔归因**：最后留存余额 ≠ 当前金币时，缺失金币序号中必须至少一个大于最后留存序号（即被 R1 排序裁剪淘汰的后续交易）。中间缺失不自动解释末笔；缺失序号不被视为已证明金额或原因。

拒绝行为：`validateSaveStateCompat` 返回失败 → 槽位 CORRUPT → `load` 返回 `CORRUPT`，不写文件、不推进 revision、不开放业务。

## 3. 本轮反例（红→绿）

| 样本 | 形态 | 整改前 | 整改后 |
|---|---|---|---|
| DELETE_OLD_NO_APPEND | C=3，旧 +50/−30，候选删旧前缀且不新增 | COMMITTED（无依据删除） | FAILED `ledger retention count`，字节不变 |
| DELETE_OLD_WITH_APPEND_ROOM | C=3，旧 +50/−30 + 新增 +13，删旧前缀 | COMMITTED | FAILED `ledger retention count`，字节不变 |
| DELETE_NEW_WITH_ROOM | C=3，空流水新增 +11/+13，删 +11 | COMMITTED | FAILED `ledger retention count`，字节不变 |
| D04_INTERIOR_ONLY | C=2，留存 11/9（数值连续、闭合于 150），gold=151，唯一缺失 10 在 11 之前 | VALID rev2，清空流水，写入 | CORRUPT，字节不变 |

红日志：[evidence/r5-independent-probes-red.log](evidence/r5-independent-probes-red.log)（5/9，4 失败）。绿日志：[evidence/r5-independent-probes-green.log](evidence/r5-independent-probes-green.log)（9/9）。

## 4. 真实 R1 兼容路径

- 夹具：真实 R1 写入器 12 次购饵，金币 10000→9880，流水上限 3，rev13，命令水位 12，下一对象序号 13；留存 7/8/9（delta −10），缺失 10/11/12 全部位于最后一笔之后。
- 本轮用冻结写入器在 `E:/idle-fishing-review-be009-r4-r1`（`7dbb21b`）重新生成，五文件 SHA-256 与仓库夹具逐字节一致：

| 文件 | SHA-256 |
| --- | --- |
| save_generation.json | `b56b0e7f70fecc298d2022013ed30c688e81f749715f0d710a4db9454c18af0e` |
| save_history_meta.json | `f25be92cb4496a75776b103929543221343feae7146e8370408768f903ee104a` |
| save_slot_0.json | `53a3e967a2562ee4751351bc60c777fa6a54e469279242532139519ad2933fe6` |
| save_slot_1.json | `e6226f0826a8c14d754752a2c8d46a3c3c29949786f9156d6c19e92427933363` |
| save_slot_2.json | `59985c3a62a2640b67113411b9dcaacf33a0b1d074132fb0690cb7f42035150f` |

- 应用升级：rev13→rev14 零收益检查点，仅流水明细调整为一致片段（清空），金币 9880、命令水位 12、下一序号 13 及其余字段逐项不变；重复加载不再写入。
- 兼容后业务：购买 rev15（金币 9870、水位 13）；钓鱼与离线结算 rev22（3 次尝试、2 条结算、1 份报告）；重开 RUNNING，金币一致。日志：[evidence/real-r1-save.log](evidence/real-r1-save.log)。
- 兼容事务故障与恢复：槽写/历史写/清标失败 → FROZEN；恢复后资产不变（LEGACY-R3-06）；兼容检查点失败 → 恢复 VALID（R4-D04-T02）。

## 5. 负向覆盖（全部 CORRUPT / 冻结，字节不变）

| 样本 | 覆盖 | 位置 |
|---|---|---|
| 不同毫秒末笔错账 | 时间顺序与排序不符 | R4-D04-T03 |
| 同毫秒无尾段错账 | 缺失为空 | R4-D04-T04；D04-R5-05 |
| R1 选择不能解释的缺口 | 重建选择不匹配 | R4-D04-T05 |
| 单条余额错误 | 无同毫秒组 | R4-D04-T06 |
| 篡改留存条目 | 前部连续性失败 | R4-D04-T07 |
| 任意手工反转 | 磁盘顺序 ≠ R1 排序 | LEGACY-R3-04b；D04-R5-07 |
| 时间倒序 | 创建顺序 `at` 非降失败 | D04-R5-08 |
| 中间缺口 + 错误末笔 | 末笔归因失败 | D04-R5-03 / 04 |
| 可解释尾段 + 篡改明细 | 严格复验失败 | D04-R5-09 |
| 档案唯一保护引用 | 清除被拒 | LEGACY-R3-10 |

## 6. 证据边界

- 兼容依赖 D04 §2.5 已批准的现有物理证据边界（envelope/hash/epoch/revision/history/transaction 绑定 + 局部账本逻辑关系），未新增持久化来源标记、未提升版本。
- 保守冻结：缺失尾段按最新组时间重建；跨组复杂缺口、`limit=1` 同毫秒形状、多断链形状不纳入兼容。任务允许“不要求兼容所有理论异常旧档”。
- 不存在需要新持久化证据才能满足既定边界的情形，无 CONTRACT_BLOCKED。
