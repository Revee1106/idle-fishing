# BE-009-R3 旧档兼容报告（R3-02 / BE-009-D04）

整改起点 `fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`。真实 R1 存档由固定 R1 工作区 `E:\idle-fishing-review-be009`（`7dbb21b13ec333242cce7400554e3ebe568b568b`）的正常 `ApplicationApi` 生成，不是用当前实现拼装的相似 JSON。

## 1. 红证据：R1 合法存档在 R2 被拒绝

`evidence/r3-02-red-legacy-application.log`（整改起点运行原审核探针）：R1 应用在固定时钟下连续 12 次 `BUY offer.bait`，物理 revision 13、金币 9880、命令水位 12；R1 自身重开 VALID。R2 代码对同一目录 `initialize` 返回冻结（`SAVE_CORRUPT`，`retained gold ledger does not close at the current balance`），5 个文件不变。与 `BE009-R2-F02` 一致。

R2 复审边界探针中的 `LEDGER legal R1 writer` 亦在整改起点失败（`r3-01-red-r2-boundaries.log`）。

## 2. 失真流水与裁剪结果（真实证据）

R1 每笔买饵通过 `recordPurchase` 写入 `BAIT_BUY` 流水；当流水超过上限时按 `(at, id 字符串)` 排序裁剪。真实 12 连买的最终流水（`R3-D04 compat accounting`）：

```
originalRevision: 13, originalGold: 9880
ledger: [gold:7, delta -10, balanceAfter 9930]
        [gold:8, delta -10, balanceAfter 9920]
        [gold:9, delta -10, balanceAfter 9910]
```

- 真实创建顺序应为 1..12（同毫秒），R1 字典序裁剪保留了 7/8/9，真正的尾部 10/11/12 被丢弃。
- 留存条目自身余额连续（9930→9920→9910），但末笔 9910 ≠ 当前金币 9880，即不是“以当前余额结束的合法后缀”。
- 无法在不补造 delta/balanceAfter 的前提下恢复 10/11/12，因此按 D04 规则清除 3 条失真明细。

## 3. 兼容结果（绿证据）

`evidence/r3-02-green-legacy-application.log`：

```
originalRevision 13 -> upgradedRevision 14
originalGold 9880 -> upgradedGold 9880（保持）
removedEntries 3, upgradedLedger []（严格有效）
commandSeqPreserved true, goldPreserved true, strictValid true
应用 initialize: RUNNING/READY，physical revision 14
```

- 兼容检查点在仓库锁内以真实事务完成：事务标记 → 新槽 → 历史 rev14 → 清标；**提交确认后才开放业务**。
- 原始槽/历史的物理 envelope/hash 未被原地改写；新 revision 绑定新候选。
- 资产、RNG、命令回执/水位、一次性键、世代与确认下限均未变化；无收益、无重新初始化。

### 探针适配说明

原审核探针在 R2 缺陷态下断言“兼容前后文件不变”。D04 的正式要求相反：兼容必须在真实持久化事务中完成并在提交后开放业务。因此绿探针仅替换该断言为：
1. 兼容后文件必须发生变化（真实事务）；
2. 物理 revision 恰好 +1（13→14），金币/命令水位保持；
3. 升级后的状态通过严格校验。

R1 存档生成、业务状态、资产与回执断言全部保留。红证据保留原始未适配探针日志。

## 4. 场景矩阵（unit + 真实探针）

| 场景 | 用例 | 结果 |
| --- | --- | --- |
| 原始 12 连买（limit 3，R1 真实存档） | R1 应用探针 + LEGACY-R3-01 | 兼容 rev14，清除 3 条，资产保持 |
| 同毫秒 9→10 | LEGACY-R3-02（ids 8..12） | 保留可验证后缀 `gold:12`，清除 2 |
| 同毫秒 99→100 | LEGACY-R3-03（ids 98..102） | 保留 `gold:102`，清除 2 |
| 流水达到裁剪上限 | LEGACY-R3-01/02/03 | 仅在 `len == limit` 时允许丢弃前缀 |
| 排序错误但明细完整 | LEGACY-R3-04 | 重排（REORDER），不删除任何明细 |
| 合法连续旧档 | LEGACY-R3-05 | 严格通过，字节不变（无兼容写） |
| 兼容写入/历史/清标失败 | LEGACY-R3-06 ×3 | 冻结，不开放业务；重试/恢复完成 |
| 崩溃重开 | LEGACY-R3-06（新实例） | 同锁新扫描 PENDING_RECOVERY → 恢复成功 |
| 重复兼容幂等 | LEGACY-R3-01 | 第二次 load 不再写，revision 不变 |
| pending 旧候选 + 历史 hash 绑定 | LEGACY-R3-07 | 兼容候选经 tx/历史确认后检查点 rev3，严格有效 |
| 新候选断裂流水/末笔篡改 | LEGACY-R3-08 | commit FAILED，文件不变 |
| 其他非法形状（id/时间顺序/档案引用） | LEGACY-R3-09/10 | CORRUPT；被丢弃 AUTO_SALE 若为档案唯一保护则拒绝 |
| 兼容后继续购买/保存/重开 | LEGACY-R3-11 + R1 应用探针 | 真实 BUY 提交与重开通过 |

## 5. 识别边界与安全论证

只对“结构有效（除流水尾部规则外的全部规则通过）+ 流水 ID 格式/时间顺序有效 + 可按 `(at, 序号)` 重建 + 只存在可解释的裁剪/排序缺陷”的存档启用兼容：

- 重排只在完整重建后严格有效时进行（无信息损失）。
- 丢弃前缀仅当流水恰处配置上限（R1 唯一可能产生该缺陷的形态）、被丢弃前缀符合 R1 `(at, id)` 排序、且不破坏档案引用/永久事实。
- 调整后必须再次通过完整严格校验；任何其他字段变化都会失败。
- 新写入候选始终走严格校验；买饵路径统一 `trimLedger`，不再产生旧缺陷。
- 文件 SHA-256 仅用于物理自洽，不作为来源或防篡改认证；本地伪造在威胁模型之外（与任务声明一致）。未新增持久化标记/版本，因此不需要 `CONTRACT_BLOCKED`。

## 6. 结论

`BE009-R2-F02`、`FR-006`（相邻事务重写）与 D04 兼容验收全部通过；新事务严格校验保持。未修改公共契约、`schemaVersion` 或 `engineVersion`。
