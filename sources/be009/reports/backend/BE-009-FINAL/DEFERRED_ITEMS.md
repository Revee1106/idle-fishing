# BE-009 延期事项与平台边界

- 正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 本文件登记冻结时保持原状态或明确延期的事项；**不授权**本轮生产代码修改。

## 1. 既有边界

| 事项 | 状态 | 说明 |
|---|---|---|
| C04（无权威身份的极端损坏） | `ACCEPTED_BOUNDARY` | 保持既有边界，本轮未重开 |
| H06 | 保持原状态 | BE8-ISS-02 的 TS2742 类型检查工程范围维持现状；不修改历史 BE-002 源码 |
| ISS-006 / ISS-007 / ISS-008 / ISS-009 | 保持原状态 | 保持既有设计技术债状态，本轮未重开 |

## 2. 正式移交 BE-010

| 编号 | 移交内容 |
|---|---|
| H04 | `BEGIN_AD` 必须重构为"候选 AdRequest 创建 + 确认提交 → 队列外启动 SDK"；不得先调用可能产生外部播放副作用的协调器再补写命令回执 |
| H05 | 活动广告期间普通资产命令阻断；`COMPLETED` 持久化及恢复发奖；超时、库存预留释放及配额幂等 |

H04/H05 的详细要求、广告资格冻结基线与必须继承的回归门禁见 `BE-010_HANDOFF.md`。

## 3. 非阻塞观察处置（OBS-01～OBS-05）

| 编号 | 当前处置 | 后续动作 |
|---|---|---|
| OBS-01 | 已在 `FROZEN_BASELINE.md` §3 补充 legacy 目标槽不可验证时的冻结规则说明；未改写原历史规范与审核证据 | 无（文档完整性已补齐） |
| OBS-02 | `authorizedCompatCheckpoint` 直接解析 `previous.raw` 的原始 payload，未经 Schema 迁移管线。当前全仓唯一正式版本 `schemaVersion = 1`，该路径不可达 | **未来新增 `schemaVersion >= 2` 迁移链时**，必须将 Schema 迁移与 D04 兼容的交互纳入评审：确认旧代槽同时触发迁移与 D04 兼容时的授权/冻结行为；必要时调整 `authorizedCompatCheckpoint` 以经过迁移管线或明确保守冻结语义 |
| OBS-03 | `PENDING_VERSION_OVERTRIM` 等由 `recover` 外层 `catch` 映射为 `IO_UNAVAILABLE`，属 R5 起既有诊断语义偏差；事务被安全拒绝、`sameFiles=true`、revision 不变 | 留待**后续诊断体系统一处理**时细分错误分类；本轮不改 |
| OBS-04 | 保留 `save-validation.ts` 中"单次引用快照"写法（`const reports = after.reports`） | 无需立即修改；不在本轮重构 |
| OBS-05 | 接受验证函数分层：导出 `validateSaveState` 仅做结构/业务校验，对象身份由 `validateObjectIdentity` / `validateSaveStateWithIdentity` 承担；所有实际采纳入口已使用带身份版本 | **任何未来新增的实际持久化采纳入口，必须执行完整对象身份校验**（不得仅调用无身份的 `validateSaveState`） |

以上五项均不阻塞 BE-009 冻结。

## 4. 平台及发行门禁（`NOT_RUN`）

以下门禁在 BE-009 冻结时维持 `NOT_RUN`，Cocos ESM 在 Node 中的消费验证**不等于**微信开发者工具或真机验收：

- 真实浏览器多标签页写入
- 跨独立进程的平台锁
- 微信文件系统与开发者工具
- Android / iOS 真机
- 真实广告 SDK
- 平台数据彻底清除及用户指引
- 24 小时性能
- 发行阶段专项验收

## 5. 结论

`BE-009_FINAL_PASS` 表示当前后端任务在已批准范围内正式通过，**不等于**整个小游戏达到发行条件。上述平台与发行门禁须在后续工作包或发行阶段单独验收。
