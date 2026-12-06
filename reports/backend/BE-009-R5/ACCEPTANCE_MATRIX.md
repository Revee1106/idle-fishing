# BE-009-R5 验收矩阵

- 任务：BE-009-R5；固定起点 `22105606cc9fa717fa3cbd1b62b5e7db31d5a21a`
- 全部证据位于 [evidence/](evidence/)；测试入口与计数见 [TEST_REPORT.md](TEST_REPORT.md)

## 1. R5-01 验收（D04 因果识别）

| 验收项 | 结果 | 证据 |
|---|---|---|
| 复用本轮独立反例：三项非法删除 + 中间缺口末笔错误（原 4 项失败） | **9/9 通过**（整改前 5/9，红色日志已归档） | [红](evidence/r5-independent-probes-red.log) / [绿](evidence/r5-independent-probes-green.log) |
| 真实 R1 12 次购饵，五个夹具文件逐字节重现 | 用冻结写入器 `7dbb21b` 重新生成，五文件 SHA-256 与夹具完全一致 | [重生成日志](evidence/r1-regeneration.log) |
| rev13→rev14，金币 9880、命令水位 12 不变 | 通过；五个调试字段逐项深等 | R4-D04-T01（210 项套件内）· [真实 R1 现场](evidence/real-r1-save.log) |
| 兼容后继续购买、钓鱼、保存和重开 | rev15 购买，rev22 结算报告，重开 RUNNING | [真实 R1 现场](evidence/real-r1-save.log) |
| 无缺失尾部但末笔余额错误 | CORRUPT，字节不变 | D04-R5-05 |
| 只有中间缺口且末笔余额错误 | CORRUPT，字节不变（limit 2 / limit 3 两种形状） | D04-R5-03 / D04-R5-04 |
| 尾部缺口能够解释的真实 R1 样本 | 真实夹具与受控 limit 4 样本均升级并清空不一致片段 | R4-D04-T01；D04-R5-06 |
| 多种异常同时存在，其中至少一种无法解释 | 拒绝：重排 + 中间缺失无法解释末笔（D04-R5-03）；重排 + 零差中间缺失无法解释末笔（D04-R5-04）；真实尾 + 手工反转顺序（D04-R5-07） | evidence/r5-d04-causality.log |
| 原不同毫秒损坏及其他 R4 负向样本 | R4-D04-T03/T04/T05/T06/T07、LEGACY-R3-04b/09 全部保持 | 210 项套件 |
| 必要档案引用保护 | LEGACY-R3-10 保持：清除唯一 AUTO_SALE 引用被拒 | 210 项套件 |
| 兼容事务故障与恢复 | LEGACY-R3-06（槽/历史/清标失败）、R4-D04-T02（检查点失败与恢复）保持 | 210 项套件 |
| 拒绝场景保持原文件、可信历史与物理 revision 不变且不开放业务 | 每个负向样本断言 `sameFiles=true` / 字节快照一致；失败后 load 仍为 CORRUPT/FROZEN | 独立探针与因果测试逐项断言 |
| 四种异常分别识别 | 同毫秒排序（D04-R5-01）、中间断链（D04-R5-02）、末笔不一致（D04-R5-03/04/05）、组合（03/04/07） | evidence/r5-d04-causality.log |
| 不伪造缺失流水、不反推金额、不修改永久事实、不提升版本 | 兼容仅调整流水明细；逐字段深等覆盖其余状态；schema/engine 未变 | [LEGACY_SAVE_COMPATIBILITY_REPORT.md](LEGACY_SAVE_COMPATIBILITY_REPORT.md) |

## 2. R5-02 验收（精确保留不变量）

| 验收项 | 结果 | 证据 |
|---|---|---|
| 复用三项非法删除探针 | FAILED（`ledger retention count`），文件字节不变 | [绿日志](evidence/r5-independent-probes-green.log) |
| B/N/C 正向矩阵（B:0/1/2/3，N:0/1/2/3/>C，C:1/2/3/10） | 14 组正向全部通过，保留窗口 = `min(B+N,C)` | [矩阵日志](evidence/r5-retention-matrix.log) |
| 容量充足，无新增，删除合法旧前缀 | 拒绝 `ledger retention count` | 矩阵 + [拒绝原因](evidence/retention-rejections.log) |
| 容量充足，有新增，提前删除旧流水 | 拒绝 `ledger retention count` | 矩阵 + 拒绝原因 |
| 容量充足，遗漏本次新增 | 拒绝 `ledger retention count` | 矩阵 + 拒绝原因 |
| 新序列非连续后缀 | 拒绝 `new ledger entry sequence` | 矩阵 + 拒绝原因 |
| 容量不足，正确裁剪 | 通过（C=1/2，单事务超过容量） | 矩阵正向 |
| 容量不足，过度裁剪 | 拒绝 `ledger retention count` | 矩阵 + 拒绝原因 |
| 已有旧流水，新增超过容量 | 通过（旧前缀全部裁掉）与拒绝（保留超窗旧条目）两种样本 | 矩阵 |
| 合法配置缩容 3→1 | rev+1，仅留末笔，金币/统计/水位不变 | 独立探针 CONFIG_SHRINK |
| 合法配置扩容 1→3 + 新结算 | 留存 −10、11、13，金币 114，重开一致 | R5-LEDGER-APP |
| 零收益检查点 | 文件仓库 COMMITTED rev2，流水逐字段不变 | R5-LEDGER-FILE |
| 非金币对象分配与金币流水同事务 | BUY_TANK：N 扣除坦克序号，COMMITTED | R5-LEDGER-APP |
| 无法确定新增数量 | 序号跨度 +1,000,001 → FAILED `ledger sequence range`，文件不变 | 矩阵 + 拒绝原因 |
| 旧留存逐字段不可变、新留存身份/序号/追加顺序 | 全部保持（改写、错序、非法身份拒绝） | 210 项套件（FR-006、R4-LEDGER-05） |
| commit、pending 恢复、迁移使用一致原则 | 提交与恢复共用 `checkLedgerTransition` + 候选版本容量；迁移预检仅结构与水位、实际采纳经 commit 执行 | [LEDGER_INVARIANT_REPORT.md](LEDGER_INVARIANT_REPORT.md) §3、§5 |
| pending 候选恢复应用同一不变量 | 非法保留候选恢复 FAILED，文件与物理 revision 不变 | 矩阵 R5-LEDGER-FILE |
| 真实 ApplicationApi + 引擎 + 文件仓库：容量 1/2/3，+11/+13，金币 100→124 | 全部 COMMITTED，重开 124；单位矩阵与文件循环另以 100→174 验证 | R4-LEDGER-01（210 项套件）；[独立探针](evidence/r5-independent-probes-green.log) |
| 自动出售（容量 1/100，多检查点） | 2/2 通过：10 次提交、85 次检查点，累计 1285，重开一致 | [业务日志](evidence/business-ledger.log) |
| 奖励级联（重复鱼竿 +11/+13，容量 1） | 金币 124，仅保留 +13 | 业务日志 |
| 多个离线检查点 | 同上 85 次检查点 | 业务日志 |
| 真实保存和重开 | 全部场景重开一致 | 各日志 |

## 3. 提交前门禁

| 要求 | 结果 |
|---|---|
| 完整矩阵而非仅四项失败探针 | 新增 R5 测试 47 项（9 探针 + 9 因果 + 29 矩阵），日志完整归档 |
| 报告说明规则、正/负向覆盖、拒绝原因、证据边界、路径一致性 | 本目录五份专项报告 |
| R4 独立新增探针 5/9 → 9/9 | 红绿日志 |
| 原 BE-009 163 项 | 210 项套件包含原 163 项，全部通过 |
| 历史回归 813 项 | 807 + 曲线 6 = 813，全部通过 |
| R3 独立边界 3/3 | [日志](evidence/independent-boundaries-r3.log) |
| R2 独立边界 16/16 | [日志](evidence/independent-r2-boundaries.log) |
| D02 正式新语义 9/9 | special-rod-archive.test.ts（210 项套件内） |
| 原 19 项历史探针及真实历史结果 | 18/19，唯一失配 R-A10 为已批准的 D02 语义反转，与历史记录一致 | [日志](evidence/original-19-probes.log) |
| SAVE-T06 | offline-consistency.test.ts（210 项套件内） |
| Node/Cocos ESM 实际消费 | 两个产物均在 Node 中提交并重开 PASS | [verify 日志](evidence/verify-be009.log) 末两行 |
| 新增 R5 测试独立统计 | 47 项（9+9+29） |
| 不修改历史断言迁就错误行为 | 未修改任何既有断言；仅新增文件 |
