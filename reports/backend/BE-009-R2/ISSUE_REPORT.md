# BE-009-R2 问题报告

- 固定候选（整改起点）：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 原审核结论：`BE-009_FULL_REVIEW_REWORK_REQUIRED`（P0 0 / P1 2 / P2 4 / P3 3；D02 与 Q02 单列）
- 本报告逐项记录原编号、复现、影响、契约判断、处置与证据。

## 1. P1

| 编号 | 复现/影响 | 处置 | 证据 |
|---|---|---|---|
| BE009-FR-001 | 有效期内入队的删除确认在等锁到 `expiresAt+1` 后仍写墓碑并清档 | **CLOSED**：锁内扫描/绑定核对后、首次写入前重新采样可信时钟并校验 `issuedAt ≤ now ≤ expiresAt`；应用签名不变 | DELETE-AUTH-T01～08；R-A05 通过 |
| BE009-FR-002 | 五种结构合法候选可清空/替换/删除重要关联、删除永久档案、改写捕获快照并提交 rev2 | **CLOSED**：`validateSaveTransition` 保护既有档案完整性与永久引用单调，删除资格与裁剪共用谓词；覆盖 commit / pending 恢复 / 迁移 | ARCHIVE-INV-T01～06；R-A10 五种通过 |

## 2. P2

| 编号 | 复现/影响 | 契约判断 | 处置 | 证据 |
|---|---|---|---|---|
| BE009-FR-003 | 损坏标记漂移后应用 `confirmedFloor` 变 null、`backupRevision` 消失，与仓库同扫描证据不一致 | 违反既有 `PersistenceView` 诊断语义；不需要公共契约变更 | **CLOSED**：正式仓库把同扫描诊断附在失败结果上，应用据此更新视图；证据不足时只清空不可核实值 | DIAG-T01/T02；R-A06 两组通过 |
| BE009-FR-004 | 无关世代/冲突槽的高水位决定恢复 `CLOCK_ERROR`，掩盖 CORRUPT 诊断 | 违反 D01 C02 的可信候选门禁 | **CLOSED**：先分类身份/冲突/恢复路径，仅对 VALID/FROZEN 路径做 strict highWater | DIAG-T03；R-A07 通过 |
| BE009-FR-005 | 跨实例/失效 token 返回 `CORRUPT_MARKER_NO_VALID_SAVE`，把仍有备份的档显示成无有效档 | 接口 19 §4 漂移拒授 | **CLOSED**：有本地预览但 token/绑定失效 → `CONCURRENT_RECOVERY_STATE_CHANGED`；只有无预览 → `NO_VALID_SAVE` | DIAG-T04/T05；R-A06 跨实例通过 |
| BE009-FR-006 | 末笔流水 `balanceAfter` 被篡改仍提交，账本与金币矛盾 | 违反 I01 与全量候选校验 | **CLOSED**：留存流水相邻余额连续、末笔等于当前金币；同毫秒流水按追加顺序稳定裁剪 | LEDGER-T01/T02；R-A11 通过 |

## 3. P3（非阻塞观察）

| 编号 | 复现/影响 | 处置 | 证据 |
|---|---|---|---|
| BE009-FR-007 | ARCHIVE-T08 使用 Map，且首尾档案受首次/纪录保护，不能单独证明 UNKNOWN/磁盘语义 | **CLOSED**：改为真实 Node 文件；构造已售、无首次/纪录/持有/报告/发现/流水/回执引用的普通档案，分别验证缺失/空/非空三态 | important-archive.test ARCHIVE-T08 |
| BE009-FR-008 | C01-T02 先读取报告再同进程重开，名称/注释称“未读/崩溃” | **CLOSED**：原用例改从仓库读取持久记录；新增真实子进程在首次报告查询前退出 77，父进程重开验证唯一报告与资产 | C01-T02 / C01-T02b |
| BE009-FR-009 | 干净检出直接执行四条通用命令失败（缺工作区 dist） | **CLOSED**：`typecheck`/`build:cocos`/`typecheck:cocos`/`verify` 自举必要构建；独立干净工作区 npm ci 后验证 | CLEAN_BUILD_REPORT；evidence/clean-clone-* |

## 4. D02 / D03

| 编号 | 状态 | 说明 |
|---|---|---|
| BE009-R1-Q01 / BE-009-D02 | **CLOSED** | 新增 `CatchArchive.acquiredSpecialRodIds?`，记录事件/成就/级联中真实首次授予的特殊竿；重复转换、普通竿、无捕获不记录；三态、公开投影、真实文件、版本切换、重放均有测试。旧探针的“字段缺失”断言按新设计反转，属预期变化。 |
| BE009-FR-Q02 / BE-009-D03 | **CLOSED** | 仅当事务、目标槽、epoch/revision/hash 与可信历史全部一致时，允许刷新后从磁盘候选执行 rev2 零收益检查点恢复；其余场景保持 `INITIAL_COMMIT_STATE_UNAVAILABLE`。 |

## 5. 19 项独立探针结果

探针源码与路径替换记录见 `evidence/review-probes-original.test.mjs` / `review-probes-r2.test.mjs`；原始日志见 `evidence/review-probes-r2.log`。

| 探针 | 原结果 | 当前结果 | 符合最新设计 | 证据 |
|---|---|---|---|---|
| R-A06 A→B→C 诊断 | FAIL | PASS | 是（FR-003） | 日志 |
| R-A06 刷新确认/rev2 视图 | FAIL | PASS | 是（FR-003） | 日志 |
| R-A10 三态 UNKNOWN | PASS | PASS | 是（D01/D02） | 日志 |
| R-A10 三态空数组 | PASS | PASS | 是 | 日志 |
| R-A10 三态非空 | PASS | PASS | 是 | 日志 |
| R-A10 清空重要关联 | FAIL | PASS | 是（FR-002） | 日志 |
| R-A10 替换重要关联 | FAIL | PASS | 是（FR-002） | 日志 |
| R-A10 删除关联字段 | FAIL | PASS | 是（FR-002） | 日志 |
| R-A10 删除永久档案 | FAIL | PASS | 是（FR-002） | 日志 |
| R-A10 改写捕获快照 | FAIL | PASS | 是（FR-002） | 日志 |
| R-A05 排队删除过期 | FAIL | PASS | 是（FR-001） | 日志 |
| R-A07 无关世代时钟 | FAIL | PASS | 是（FR-004） | 日志 |
| R-A11 断裂流水 | FAIL | PASS | 是（FR-006） | 日志 |
| R-A10 D02 成就特殊竿 | PASS（证缺陷） | **FAIL（预期）**：`acquiredSpecialRodIds = ['rod.special']` | 是（D02 已实现；旧断言反转） | D02-T01 |
| R-A03 清标后回执幂等 | PASS | PASS | 是 | 日志 |
| R-A02 90 次轮换/隔离 | PASS | PASS | 是 | 日志 |
| R-A03 首候选跨刷新 | FAIL（待裁决） | PASS | 是（D03） | 日志 |
| R-A08 报告子进程退出 | PASS | PASS | 是（FR-008 口径） | 日志 |
| R-A06 跨实例 token | FAIL | PASS | 是（FR-005） | 日志 |

## 6. 保留门禁与边界

- 浏览器真实多标签页、微信开发者工具/真机/真实文件/跨上下文锁：NOT_RUN。
- 真实广告 SDK：BLOCKED（批准延后）。
- 目标平台彻底清除数据能力与用户指引：NOT_RUN（发布前门禁）。
- 真机内存、正式发行 24h 性能：NOT_RUN。
- C04 完全无可信身份：`ACCEPTED_BOUNDARY`，保持严格冻结与可核实证据的受控删除。
- H04/H05 留给 BE-010；H06 原范围；ISS-006/007/008/009 原状态。
- Node 进程内锁及同 Web Locks 管理器 Worker 不作为跨独立进程或浏览器多标签页验收。
