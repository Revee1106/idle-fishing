# BE-009-R3 实现报告

- 整改起点：`fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`
- 分支：`dev/be-009`
- 状态：`BE-009_R3_READY_FOR_REVIEW`
- 公共契约：未修改；`schemaVersion`/`engineVersion` 未提升；未新增迁移链。

## 1. 范围与提交边界

仅修改后端所有权内文件：

| 文件 | 变更 |
| --- | --- |
| `packages/game-application/src/save-repository.ts` | D03 顺序与确认下限；兼容检查点；恢复时钟候选门禁；失败后同锁诊断；删除授权可信下限；兼容流水事务选项 |
| `packages/game-application/src/save-validation.ts` | 结构/严格流水校验分离；D04 识别与确定性调整；相邻事务流水保护；引用集合复用 |
| `packages/game-application/src/save-format.ts` | `decodeSlot` 接入 D04 兼容识别，VALID 槽携带内部兼容元数据 |
| `packages/game-application/src/application.ts` | 删除授权传递确认样本/高水位/单调样本；兼容仓库的 `clearAuthorized` 分派 |
| `packages/game-application/src/save-domain-lock.ts` | 锁提供者支持边界说明（Node 原生锁 UNSUPPORTED） |
| `packages/game-core/src/engine/settlement-assets.ts` | `validateAssets` 增加内部结构模式（仅历史识别使用，正式候选仍严格） |
| `packages/game-core/src/engine/start.ts` | 买饵裁剪统一使用 `trimLedger`（修复 R2 遗漏的旧比较器，保证新候选严格有效） |
| `tests/backend/be-009/*` | 新增 R3 专项与 Worker 锁测试；`application.test.ts` 的 SAVE-T15 clear 期望按 D03 收紧 |
| `reports/backend/BE-009-R3/**` | 报告、任务/设计归档、证据 |

未修改 `packages/contracts`、`docs/`、`config/`、前端、BE-010 范围或根构建配置。

## 2. 逐项实现

### R3-01 / D03（F01）

- 首提交恢复先判定可信物理历史：已确认 rev1 → 正常零收益检查点 rev2（与内存候选有无无关）。
- 已确认历史但证据冲突 → 冻结；未确认时才允许同实例内存候选 rev1。
- `writeCandidate` 内部确认下限保护，阻止任何调用路径复用已确认 revision。
- 见 `INITIAL_RECOVERY_REPORT.md`。

### R3-02 / D04（F02、F06、F08）

- 严格校验与历史兼容分离：结构校验通过且仅流水尾部失败，才进入已知缺陷识别。
- 按 `(at, 对象序号)` 重建顺序；保留以当前金币结尾的最长连续后缀；仅在流水恰达上限且 R1 排序签名成立时丢弃失真前缀；不补造任何流水字段。
- 被丢弃 `AUTO_SALE` 不得成为仍存在档案的唯一保护。
- 兼容在仓库锁内以真实事务完成（标记→槽→历史→清标），失败冻结、可重试；兼容前后业务/资产/RNG/水位/一次性键/世代/确认下限不变。
- 新事务严格规则保持，并新增“留存条目不可重写、必须为原账本后缀、新条目聚合与 goldIn/goldOut 一致”的相邻事务检查。
- 买饵路径与新写入统一 `trimLedger`，防止新候选再次产生旧缺陷。
- 见 `LEGACY_SAVE_COMPATIBILITY_REPORT.md`。

### R3-03 / FR-001（F03）

- 锁内授权下限 = max(应用确认样本、同世代 highWater、锁内证据 highWater、issuedAt)，上限 expiresAt；可选单调样本不得回退。
- 见 `DELETE_AUTHORIZATION_REPORT.md`。

### R3-04 / F07

- Node 原生 `worker_threads.locks` 实测不可靠（21/200 重叠），标记 UNSUPPORTED。
- Node 同进程多 Worker 验收改用验证过的 Atomics 锁；确定性屏障 + 重叠/双提交检测；无锁冻结，不降级。
- 见 `LOCK_RELIABILITY_REPORT.md`。

### F04 / F05

- 恢复时钟门禁只作用于实际可采纳候选；无效墙钟整体 CLOCK_ERROR。
- 已发生物理写入后的失败使用同锁新扫描诊断（真实 floor/backup）。
- 见 `INITIAL_RECOVERY_REPORT.md`。

## 3. 构建与消费

`npm run verify:be009` 全链路通过：契约/配置/Cocos/应用构建、源码 tsc、145 项测试、Node/Cocos consumer 类型检查、`dist-consumer`（Node 与 Cocos ESM 在 Node 中的真实首提交与重开）。日志：`evidence/r3-verify-be009.log`。

## 4. 未执行门禁

真实浏览器多标签页、微信开发者工具/真机/跨上下文锁、平台彻底清除、真机内存与 24h 性能、真实广告 SDK：NOT_RUN/BLOCKED，沿用既有门禁。C04 为 `ACCEPTED_BOUNDARY`。
