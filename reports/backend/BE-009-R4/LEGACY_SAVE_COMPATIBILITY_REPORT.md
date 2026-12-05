# BE-009-R4 旧档兼容报告（R4-01 / D04）

## 1. 缺陷与原始红证据

R3 复审 R3-QA-02：不同时间戳、仅末笔余额错误的三条流水被 D04 识别为可清理旧档，写入新 revision 并清空流水。原始红证据：`evidence/pre-r4-r3-independent-probes.log`（`UNRELATED_DAMAGE` → VALID/rev2）；R2 对照：`evidence/pre-r4-r2-boundary-control.log`（同案 CORRUPT）。

## 2. 识别条件（实现 D04，未改裁决）

`packages/game-application/src/save-validation.ts` 的 `validateSaveStateCompat`：

| 条件 | 作用 |
|---|---|
| 严格失败仅为流水尾部规则；结构模式全通过 | 保持其他字段不变 |
| 全部 ID 为 `<saveEpoch>:gold:<正整数>`；磁盘顺序 = R1 `(at, id 字符串)` 排序 | 只接受 R1 就地排序产物；手工反转被拒绝 |
| 前部（被丢弃可见前缀）余额内部连续 | R1 真实保留的是连续创建区间；普通余额错误被拒绝 |
| REORDER：数值顺序构成以当前金币结束的严格连续后缀；存在同毫秒组内 R1 字符串重排（≥2 条） | 只接受旧排序缺陷本身 |
| CLEAR：流水恰为配置上限；最新同毫秒组 ≥2 条；报告数 < 上限（排除被裁剪报告隐藏的非金币序号）；扣除可见坦克/离线会话后，最新组以上未计入序号只能为金色流水；R1 比较器对“留存 + 未计入尾段”重建的最后 `limit` 条恰好等于留存集合 | 将清理范围限定为 R1 字符串裁剪可解释的形态 |
| 被清除可见 `AUTO_SALE` 不得是仍存在档案的唯一保护；调整后完整严格校验 | 资产/档案/永久事实安全 |

## 3. 真实 R1 正样本与来源

- 写入器：`E:/idle-fishing-review-be009`，固定 SHA `7dbb21b13ec333242cce7400554e3ebe568b568b`（与 R1 真实历史写入基线一致）。
- 配置：`initial.gold=10000`、`inventory.maxLedgerEntries=3`、`baitStockLimit=100`。
- 操作：固定墙钟下 12 次 `BUY offer.bait` 正式 `ApplicationApi` 命令。
- 结果：物理 revision 13、金币 9880、命令水位 12、`nextObjectSeq=13`；留存 `gold:7/8/9`，余额 9930/9920/9910（末笔 ≠ 初读金币，严格校验失败）。
- 证据：`tests/backend/be-009/fixtures/r1-real-12-buy/`（五个真实文件 + `provenance.json`），生成脚本 `evidence/gen-r1-save.mjs`，来源与文件 SHA-256 在 `evidence/r1-fixture-provenance.json`；`R4-D04-T01` 逐文件核对哈希后才加载。

## 4. 正样本绿证据

| 步骤 | 结果 |
|---|---|
| `load()` | VALID；rev13 → **rev14**；流水清空；金币 9880、命令水位 12 保持；除 `ledger` 外全部字段逐项深等；调整后严格校验通过 |
| 第二次 `load()` | 仍 rev14；文件字节不再变化（幂等） |
| 应用继续业务 | `initialize` RUNNING；`BUY offer.bait` → rev15、金币 9870、命令序号 13 |
| 继续钓鱼/报告/重开 | START → HIDE → SHOW；结算、报告、保存；新实例重开 RUNNING 且金币一致 |
| 兼容检查点故障 | 注入槽写失败：冻结、原 rev13 槽字节不变；同目录 `recoverSave` → RECOVERED_VALID rev14，金币 9880、流水空、业务开放 |

真实 R1 现场复现（`evidence/real-r1-r4.log`）同样 rev13→14、续买 rev15、钓鱼保存至 rev22 并重开。

## 5. 负样本

| 用例 | 样本 | 结果 |
|---|---|---|
| R4-D04-T03 | 三条不同毫秒、仅末笔余额错误 | CORRUPT，字节不变 |
| R4-D04-T04 | 同毫秒两条、无被丢弃金币尾段、末笔错误 | CORRUPT，字节不变 |
| R4-D04-T05 | 同毫秒两条 + 未计入序号，但 R1 模拟选择不等于留存集合 | CORRUPT，字节不变 |
| R4-D04-T06 | 单条余额错误、无历史依据 | CORRUPT，字节不变 |
| LEGACY-R3-04b | 手工反转顺序（非 R1 排序） | CORRUPT，字节不变 |
| R4-D04-T07 | 真实 R1 留存条目余额被改 | FROZEN/CORRUPT（更高确认版本不可用），字节不变 |
| LEGACY-R3-10（保留） | 被清除 `AUTO_SALE` 是档案唯一保护 | 拒绝兼容 |

所有负向均零兼容写入、可信历史/物理 revision 不变、不开放业务。

## 6. R3 探针改善

R3 独立边界探针 `evidence/independent-boundaries-r3.test.mjs` 仅替换导入前缀后运行：**1/3 → 3/3**（容量 3、容量 1、不同时间戳损坏），日志 `evidence/r3-boundaries-r4.log`。

## 7. R3 用例语义修正登记

- `LEGACY-R3-04` 原以“任意手工反转”作为 REORDER 正例；R4 要求任意反转不是已知 R1 签名。已改为真实 R1 排序形状（同毫秒 9/10/11 + 更早条目，R1 裁剪后保留字符串序 10/11/9），并新增 `LEGACY-R3-04b` 断言任意反转 CORRUPT。
- `FR-006-R3-01/02` 的手工追加未推进 `nextObjectSeq`；R4 要求新增流水符合正式追加规则。已补 `nextObjectSeq`，其余断言不变。

以上不是降低预期，而是按 R4 的设计边界修正样本；非法重写/删除断言全部保留。
