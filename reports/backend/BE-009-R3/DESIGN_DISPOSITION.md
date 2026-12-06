# BE-009-R3 设计处置与 D04 补充设计归档

状态：本文件按 BE-009-R3 正式任务 §8 归档 D04 补充设计决议；D01、D02、D03 历史决议保持不变（docs/interfaces/22、23）。本轮未提升 `schemaVersion`/`engineVersion`，未修改公共契约。

## 1. D03 落实（不新增产品规则）

- 已确认首提交（事务 + 目标槽 + 可信历史三者一致）在恢复时一律执行正常零收益检查点：`revision 2`，与是否存在原内存候选无关。
- 已确认历史存在但证据不一致：冻结（`CONCURRENT_RECOVERY_STATE_CHANGED`），不得回退到未确认首次提交路径。
- 仅在尚无可信历史确认时，允许同实例真实内存候选执行合法首次提交（`revision 1`）。
- `writeCandidate` 增加确认下限保护：`previous === null` 的写入要求锁内扫描证明无历史、无更高完整槽、事务不指向已确认 revision。
- 不修改测试来允许重复使用已确认 revision 1；`SAVE-T15 clear` 的旧期望按 D03 修正为 revision 2（见 TEST_REPORT 的语义修正登记）。

## 2. BE-009-D04 补充设计：R1 同毫秒流水兼容

### 2.1 缺陷边界

R1 的 `trimLedger`（及 `recordPurchase`）在流水达到上限时按 `(at, 条目 id 字符串)` 排序后裁剪前缀，同毫秒条目会被字典序而非真实创建序号排序；保留集合可能不是真实账本的后缀，且不再以当前金币余额结束。R2 将新写入修正为按 `at` 稳定排序并增加严格连续性/末笔校验，但未提供旧档兼容路径；此差异与 `schemaVersion`/`engineVersion` 无关。

### 2.2 识别边界（只读扫描阶段）

满足全部条件才视为历史兼容读取：

1. 物理 envelope 的 magic/format/revision/epoch/payload 与 SHA-256 自洽（由既有 `decodeSlot` 校验），历史/事务/世代绑定由仓库扫描校验。
2. 结构校验（除“留存流水顺序/连续性/末笔余额”外的全部规则，含逐条流水、资产、档案、时间线、版本）通过；严格校验仅因流水尾部规则失败。
3. 流水条目 ID 全部符合 `<saveEpoch>:gold:<正整数>`，条目 `at` 单调不减。
4. 按 `(at, 对象序号)` 重建真实顺序；计算以“当前金币余额”结束的最长连续后缀。
5. 若全量重建后严格有效：仅重排（REORDER），不删除明细。
6. 若只存在部分可验证后缀：要求流水长度恰等于配置上限（R1 只在裁剪时产生该缺陷）、被丢弃前缀在原顺序中恰好是 R1 `(at, id)` 排序结果，且被丢弃的 `AUTO_SALE` 引用不是任何仍存在档案的唯一保护。
7. 调整后的候选必须再次通过完整严格校验。

### 2.3 转换后候选与原始可信证据

- 三槽扫描与 `decodeSlot` 不写盘；重排/裁剪只发生在内存候选。
- 原始槽 envelope/payload/hash 保留为物理可信证据；兼容处理生成**新 revision**（新 envelope/hash），历史/事务绑定新候选。
- 兼容事务在仓库锁内完成：写事务标记 → 写候选槽 → 写历史 → 清标；任一步失败即冻结（`PENDING_RECOVERY_REQUIRED`/`WRITE_CAPABILITY_UNAVAILABLE`），业务不开放；再次打开或恢复可完成。
- 兼容事务不产生资产收益、不重新初始化、不改变 RNG/命令水位/一次性键/世代与确认下限。

### 2.4 允许调整与不可修改

- 允许：留存流水的顺序；在无法保留合法后缀时清除失真的旧流水明细（不补造 delta/balanceAfter/原因/ID）。
- 不可修改：gold、goldIn/goldOut、库存与装备、等级/经验、捕获档案与永久引用、RNG、命令回执与幂等水位、一次性领取键、世代/确认下限、任何其他状态字段。
- 被清除明细的数量、模式与前后流水内容写入测试/探针证据（见 LEGACY_SAVE_COMPATIBILITY_REPORT）。

### 2.5 版本识别

- 历史兼容读取：结构有效且仅流水尾部规则失败，并满足 2.2 的已知缺陷签名。
- 已完成兼容的正式存档 / 新严格候选：严格校验通过（两者在磁盘上等价且均为权威）。
- 真正损坏或非法：结构无效、签名不符、或调整后仍不严格有效 → `CORRUPT`/冻结。
- 文件 SHA-256 只用于自洽与完整性，**不是**版本来源或防篡改认证；本设计不假设本地文件不可伪造，仅保证不会接受无法解释的结构或改变永久事实。若未来需要更强的来源证明，应另行批准最小持久化标记（本轮不需要，未登记 CONTRACT_BLOCKED）。

### 2.6 新事务严格规则保持

- `validateAssets` 的严格尾部规则、`validateSaveState`、`validateSaveTransition` 对新候选保持生效。
- 新增相邻事务流水约束：留存条目必须是上一账本的连续后缀且内容逐字段不变；新条目只允许追加；新条目 delta 聚合必须等于 `goldIn/goldOut` 增量。
- 新候选断裂流水、末笔余额篡改、已确认条目重写均被拒绝且文件不变。

## 3. 删除授权可信时钟下限（FR-001 补齐）

- `DeleteAuthorization` 增加可选 `trustedFloorMs`（应用确认样本与同世代 `highWater` 的最大值）与可选单调样本。
- 仓库锁内扫描后计算同世代可信槽位的 `clock.highWaterMs` 上界；最终检查要求：
  `issuedAt ≤ max(trustedFloorMs, evidenceHighWater, issuedAt) ≤ lockSample ≤ expiresAt`，且单调样本不回退。
- 可观测回拨（应用确认样本或 highWater 高、锁内样本低）→ `CONFIRM_REQUIRED`，零写；非法墙钟 → 拒绝。
- `wall == expiresAt` 合法；`wall > expiresAt` 拒绝；墓碑写入开始后的跨期安全完成；FROZEN 受控删除与 C04 边界保持。
- 正式用户删除路径仍经 `createPersistentGameApplication` 的 `clearAuthorized`；兼容仓库若结构化暴露 `clearAuthorized` 也走该入口；普通 `clear(binding)` 保留为冻结接口的兼容入口，明确不是正式平台用户路径（见 FRONTEND_HANDOFF）。

## 4. Worker 互斥支持矩阵

| 运行域 | 结论 | 依据 |
| --- | --- | --- |
| 单进程（同一 Node 进程内多实例） | 可靠 | `openNodeStore` 目录级 in-process 队列；LIFE-T04-INPROCESS |
| 同进程多 Worker | 可靠（限验证过的 Atomics 提供者） | SharedArrayBuffer/Atomics 互斥；20 轮双 Worker 竞争 0 重叠、每轮唯一 COMMITTED |
| Node `worker_threads.locks` | **UNSUPPORTED** | 本机 Node v24.20.0 原生 200 轮探针 21 次独占回调重叠；不得作为生产依赖 |
| 跨独立进程 | UNSUPPORTED / NOT_RUN | 未提供经操作系统验证的锁 |
| 真实浏览器多标签页 | NOT_RUN | Web Locks 适配存在，未做真实双标签验收 |
| 微信运行域 | UNSUPPORTED / NOT_RUN | 未接入平台锁 |

- 无锁或未知锁 → 仓库 `LOCK_UNAVAILABLE` 冻结，不开放写权；不自动回退无锁或仅实例内队列。
- 所有正式写操作由仓库 `withLock` 覆盖完整物理事务（扫描、事务标记、槽写入、历史确认、清标）。

## 5. D01/D02/D03 历史决议

- D01（C01–C04）：保持；C04 为 `ACCEPTED_BOUNDARY`。
- D02（特殊竿关联）：保持并回归通过。
- D03（已确认首提交恢复例外）：本轮落实到正确顺序与确认下限保护。
