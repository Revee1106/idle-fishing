# BE-009-R6 设计处置

- 任务：BE-009-R6（R6-01 / R6-02 / R6-03 定向整改）
- 整改起点：`686c7da15ef7cdec9e02bf98862927c3760999d3`
- 设计门禁：`OBJECT_IDENTITY_AND_TRANSITION_SPEC.md`（先于代码修改落盘）
- 结论：三项缺陷均能在既有正式字段与已批准兼容边界内完成最小整改。
  未修改公共契约、持久化格式、版本、正式数值或历史兼容政策，**无 `CONTRACT_BLOCKED`**。
  最终状态 `BE-009_R6_READY_FOR_REVIEW`。

## 1. 审核问题映射

| R5 复审编号 | R6 编号 | 根因 | 处置 |
|---|---|---|---|
| R5-QA-01（P1）D04 确认 `gold:id == nextObjectSeq` | R6-01 | 兼容识别只校验流水格式与余额关系，未校验留存序号必须早于其自身水位；`nextObjectSeq` 被错误当作“可用” | 新增统一对象身份规则，前置/后置于兼容识别，并用于所有采纳入口 |
| R5-QA-02（P1）pending 借 legacy 标记额外删流水 | R6-02 | `ledgerCompat = previous.legacy || highest.legacy` 跳过整个流水事务校验；例外未绑定到确定源状态与确定变换 | 移除宽泛开关；兼容检查点必须等于由原始物理 payload 重算的唯一结果；目标文件不可验证时冻结 |
| R5-QA-03（P2）普通提交接受无法归属的新坦克 | R6-03 | 非金币归属只识别合法前缀，非法新对象被忽略并折算成“已裁剪金币” | 逐序号归属 `S = N + T + O`；新坦克/会话必须合法身份、位于事务区间、无冲突；既有对象不得消失/改名 |

## 2. R6-01 · 对象身份

- 共享水位 `nextObjectSeq` 的全部分配路径：`recordGold`、`recordPurchase`（金币）、
  `cmdBuyTank`（坦克）、`openOffline`（离线会话）。报告不分配，只引用会话序号。
- 新增 `validateObjectIdentity`：金币、坦克、离线会话的身份格式与 `< nextObjectSeq`；
  三类对象序号互不重复；报告引用会话不视为第二次分配；裁剪缺口合法。
- 新增 `validateSaveStateWithIdentity = strict + identity`，用于正常 load、Schema/配置迁移、
  commit 候选、D04 兼容前后置验证与 pending 采纳。
- `validateSaveState` 保持原有结构/业务语义（审核方 R5 探针的前置断言不受影响）；
  所有**实际采纳入口**均使用带身份的严格校验。
- 初始档无流水/坦克/会话，不套用水位格式，不被误拒。
- 不通过推进水位、重编号、删除对象或伪造分配记录修复反例；非法状态冻结（`CORRUPT`），
  文件、可信历史与物理 revision 不变。

## 3. R6-02 · 兼容授权

- `TransitionValidationOptions.ledgerCompat` 删除；普通 commit 与普通 pending 恢复始终执行
  完整 `checkLedgerTransition`（含 R5 精确保留公式）。
- pending 兼容检查点：
  1. 从**前一次确认槽的原始物理 payload** 重新执行 `validateSaveStateCompat`，得到唯一允许结果；
  2. 要求 `highest.state` 与允许结果逐字段相等；
  3. 前后任一槽带 legacy 标记但不满足上述证明 → 冻结（`CONCURRENT_RECOVERY_STATE_CHANGED`）。
- legacy 相关事务的标记目标槽若存在但无法验证为标记候选（并非未写入的空槽或未动过的旧槽），
  冻结而不是用前态下限检查点推进历史。
- 保留 D03 首提交恢复、确认下限、槽写/历史写/清标失败后的既有恢复语义。

## 4. R6-03 · 分配归属

- `checkLedgerTransition` 对每个新坦克：
  - 键 === `id` === `<epoch>:tank:<seq>`，`seq ∈ [beforeNext, afterNext)`；
  - 不与新金币/新会话冲突；
  - 既有坦克不得消失、不得改 `id`/`slot`（升级只改 `typeId`）。
- 新离线会话：合法身份、位于事务区间、不得替换既有会话。
- 新报告只能引用本事务被关闭的 `before.offline.id`，不计入分配。
- 区间内排除已归属非金币对象后的序号才是被裁剪金币；`S = N + T + O` 恒成立。
- 已存在合法初始对象与升级对象不计入新增。

## 5. 统一入口

见规范 §9 与 [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) §4。逐条路径均已分类为
“验证存量状态 / 验证相邻事务 / 验证已授权兼容变换”，不存在应验证却被宽泛例外跳过的规则。

## 6. 契约与版本

- `packages/contracts`、`docs/interfaces` 无修改；`schemaVersion=1`、`engineVersion` 不变；
  无新迁移链、无新持久化标记。
- D01～D04、D03、FR-002、FR-006、Worker 锁、删除授权、三槽协议均保持不变。
- 未修改正式业务规则、收益/资产公式、前端与根构建配置。
