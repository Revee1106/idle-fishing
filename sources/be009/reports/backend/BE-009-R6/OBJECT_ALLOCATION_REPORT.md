# BE-009-R6 对象分配报告（R6-01 / R6-03）

- 交叉引用：[OBJECT_IDENTITY_AND_TRANSITION_SPEC.md](OBJECT_IDENTITY_AND_TRANSITION_SPEC.md) §1–§5、§8
- 测试：`r6-object-identity.test.ts`（9）、`r6-allocation-attribution.test.ts`（14）
- 复核探针：`evidence/probes/d04-watermark.test.mjs`、
  `evidence/probes/pending-and-allocations.test.mjs`（`MALFORMED_NEW_TANK`）

## 1. 分配路径（源码核对）

| 路径 | 位置 | 身份 |
|---|---|---|
| `recordGold` | `packages/game-core/src/engine/gold.ts` | `<epoch>:gold:<seq>` |
| `recordPurchase` | `packages/game-core/src/engine/start.ts` | `<epoch>:gold:<seq>` |
| `cmdBuyTank` | `packages/game-core/src/engine/commands.ts` | `<epoch>:tank:<seq>` |
| `openOffline` | `packages/game-application/src/application.ts` | `<epoch>:offline:<seq>` |

报告 `id = <epoch>:report:<sessionSeq>`、`sessionId = <epoch>:offline:<sessionSeq>` 均为派生/引用，
不推进水位。`initializeState` 的初始档无流水、无坦克、无会话，`nextObjectSeq=1`。

## 2. 统一身份规则

`validateObjectIdentity`：

- 金币：格式 + `seq < nextObjectSeq` + 共享序号唯一；
- 坦克：`key === id`、格式 + `seq < nextObjectSeq` + 共享序号唯一；
- 当前会话与报告引用：`<epoch>:offline:<seq>`、`seq < nextObjectSeq`；
  报告引用其被关闭会话不构成第二次分配；
- 裁剪缺口合法，不要求历史序号连续。

`validateSaveStateWithIdentity` 应用于全部实际采纳入口（load、兼容前后置、commit、
pending、迁移、adoptLoaded）。

## 3. R6-01 红→绿（原始反例）

`evidence/probes-r5-six.log`：

| 样本 | R5 | R6 |
|---|---|---|
| `D04_VALID_GOLD_ID`（next=12，留存 9/11） | VALID rev2，购饵成功 | 保持 VALID rev2，购饵成功 |
| `D04_UNALLOCATED_GOLD_ID`（仅 next=11） | **VALID rev2**，首次购饵 `duplicate or invalid gold ledger identity` | **CORRUPT**，文件不变，历史 rev1，不开放业务 |

对象身份矩阵（`r6-object-identity.test.ts`）：

| # | 场景 | 结果 |
|---|---|---|
| ID-01 | `gold:id == nextObjectSeq`（D04 反例） | load CORRUPT，文件/历史不变；正常对照 rev2 且购饵成功 |
| ID-02 | `id > nextObjectSeq` / `id == next` | 候选校验失败，`ledger.identity` |
| ID-03 | 流水写成 `:tank:` / 错误 epoch / `gold:0` | 拒绝 |
| ID-04 | 坦克与金币同序号 | `identity.conflict` |
| ID-05 | 离线会话与金币同序号 | `identity.conflict` |
| ID-06 | 真实关闭的会话 + 报告引用 | VALID，无冲突 |
| ID-07 | 初始预置档 | VALID 并首次 COMMITTED |
| ID-08 | 留存 `9, 11`、next=12 的已裁剪缺口 | VALID rev1，不重写 |
| ID-09/10 | 真实 R1 五文件 | rev13→14，金币 9880，命令水位 12，next 13；购饵 rev15/9870/13；钓鱼与报告正常 |

## 4. R6-03 红→绿（原始反例）

`evidence/probes-r5-six.log`：

```
MALFORMED_NEW_TANK {"result":"FAILED","reason":"tanks.identity","sameFiles":true,"revision":"1","nextObjectSeq":"1","tanks":[],"ledger":[]}
```

R5 为 `COMMITTED`、rev2、保留非法坦克并把其序号折算成被裁剪金币；R6 在候选校验阶段拒绝。

分配归属矩阵（`r6-allocation-attribution.test.ts`）：

| # | 场景 | S/N/T/O | 结果 |
|---|---|---|---|
| AL-01 | 合法购买坦克 + 扣费 | 2/1/1/0 | COMMITTED，`gold:1` + `tank:2`，金币 470 |
| AL-02 | 零价坦克 | 1/0/1/0 | COMMITTED，无流水，`tank:1` |
| AL-03 | 升级既有坦克 | 0/…/0/0 | COMMITTED，坦克 id/slot 不变，仅 typeId 改变；升级扣费为新流水 |
| AL-04 | 非法新增坦克 ID（R5 原反例） | 不可归属 | FAILED `tanks.identity`，文件与 revision 不变 |
| AL-05 | 新坦克序号 < beforeNext | — | FAILED `new tank allocation range`，文件不变 |
| AL-06 | 新坦克序号 ≥ afterNext | — | 身份校验拒绝，transition 亦拒绝 |
| AL-07 | 坦克与金币同序号 | — | FAILED `tanks.identity.conflict` |
| AL-08 | 离线会话与金币同序号 | — | FAILED `offline.identity.conflict` |
| AL-09/10 | 开启/关闭离线会话 | 1/0/0/1 → 0/…/0/0 | COMMITTED；会话 id `<epoch>:offline:1`；报告派生同序号且不加分配 |
| AL-11 | 金币 + 坦克混合 | 2/1/1/0 | COMMITTED |
| AL-12 | 零收益检查点 | 0/0/0/0 | COMMITTED rev2，不新增分配 |
| AL-13 | 容量 1 正常裁剪 | 1/1/0/0 | `validateSaveTransition(..., {ledgerCapacity:1})` 通过 |
| AL-14 | 既有坦克消失 | — | FAILED `tank identity continuity`，文件不变 |
| AL-15 | 既有会话被替换为新 id | — | FAILED（`offline lock` / 连续性），文件不变 |

## 5. 归属公式

设 `S = after.next - before.next`，`T` 新合法坦克数，`O` 新合法会话数（仅 `openOffline`），
`N` 新金币流水数（含被裁剪）。实现先完整登记并校验 `T/O` 的真实对象，再把区间内其余序号视为金币，
因此恒有 `S = N + T + O`；不存在“未知新对象被忽略后折算成金币”的路径。
已存在的合法对象与升级对象不进入 `T`。

## 6. 拒绝原因与证据

- 原始反例与 6 项探针：`evidence/probes-r5-six.log`（6/6）；
- 新增 36 项 R6 专项：`evidence/verify-be009.log` / `verify-be009-official.log`（246/246）；
- 负向用例均断言 `sameFiles=true`（或写入前失败的文件哈希不变）与确认历史不推进。
