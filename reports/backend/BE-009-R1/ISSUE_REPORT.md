# BE-009-R1 问题报告

更新于 2026-12-04（台北时间）。整改分支 `dev/be-009`。本轮仅落实 BE-009-D01 授权范围。

## 1. 原问题状态

| 编号 | 原状态 | R1 状态 | 证据 |
|---|---|---|---|
| BE009-C01 离线报告消费契约 | CONTRACT_BLOCKED | **CLOSED（BE-009-D01 §2）** | `onShow(): Result<void>` 保持不变；报告以已确认持久化的 `read.reports` 为权威来源；`C01-T01～T04`；[FRONTEND_HANDOFF](FRONTEND_HANDOFF.md) §1 |
| BE009-C02 恢复时钟错误 | CONTRACT_BLOCKED | **CLOSED（BE-009-D01 §3）** | 新增 `RecoveryFailureReason`；恢复写前返回结构化 `CLOCK_ERROR`；`CLOCK-R01～R04` |
| BE009-C03 重要事件档案 | CONTRACT_BLOCKED | **CLOSED（BE-009-D01 §4）** | `CatchArchive.importantEventIds?`；SAVE-T08 正式收口；`ARCHIVE-T01～T12`；[ARCHIVE_RETENTION_REPORT](ARCHIVE_RETENTION_REPORT.md) |
| BE009-C04 极端损坏边界 | BLOCKED | **ACCEPTED_BOUNDARY（BE-009-D01 §5）** | 严格冻结；全部权威证据损坏负向实测 `C04-T01～T04`；可核实证据的受控删除保留 |

## 2. 新增设计问题

**BE009-R1-Q01 · CONTRACT_BLOCKED（最小设计问题，不影响本轮已授权验收）**

- 事实：基线 04 §3 允许成就奖励普通/特殊装备；配置校验允许 `achievements.*.rewardId → rewards → EQUIPMENT`。
- 问题：若特殊钓竿由**成就奖励**实际获得，正式来源没有 `EventDef.id` 可准确表达。按 BE-009-D01 不得以 `achievementId` / `rewardId` 冒充 `eventId`。
- 现状：事件来源的特殊竿已正确写入 `importantEventIds` 并永久保留档案；发现类奖励已有 `discoveryLog.archiveId` 权威引用。正式内容与测试夹具均未构造“成就奖励特殊竿”组合。
- 待裁决：若正式内容需要保护该组合的捕获档案，请设计方指定权威关联方式。
- 影响：不阻塞 C01～C04 与 SAVE-T08 收口；不改变现有实现行为。

## 3. 保留的平台与技术边界

| 编号 | 状态 | 说明 |
|---|---|---|
| BE009-P01 | NOT_RUN | 浏览器真实多标签页、微信开发者工具/真机锁与持久化、真机内存、低端机与正式发行 24h 性能待实测。Node 侧锁仅覆盖同一进程内的存储域串行（`node-store` 为进程内队列；Worker 测试共享同一 Web Locks 管理器），**不证明跨独立进程互斥**，不作为浏览器多标签页或真实多进程验收。 |
| BE009-P02 | OPEN | 介质整体拒绝写入时无法新增持久化证据；写前标记未确认时同步冻结并尽力核实。已确认旧档仍按可读证据处理。 |
| 发布前数据清除门禁 | NOT_RUN | 必须实测目标平台能否安全、彻底清除本地游戏数据并制定用户操作指引；未经真机验证不得声称微信删除小游戏或清除某缓存菜单一定解决问题（BE-009-D01 §5.3）。 |
| ISS-006 / ISS-007 / ISS-008 / ISS-009 | 原状态 | 未在本轮处理。 |
| H04 / H05 | 留给 BE-010 | 未启动。 |
| H06 | 保持原范围 | 类型检查范围未扩大。 |

## 4. 范围与安全声明

- 未以 C04 为由关闭异常状态删除能力；有可核实证据的 FROZEN / CORRUPT / UNSUPPORTED 仍支持受控删除（C04-T04）。
- 未人为制造红测：已实现且行为正确的安全边界保留真实负向验证证据。
- 未修改正式数值、内容配置、其他模型规则或前端/审核工作区。
- 未合并 main，未启动 BE-010。
