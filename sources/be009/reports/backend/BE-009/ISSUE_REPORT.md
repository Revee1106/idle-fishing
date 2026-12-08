# BE-009 问题与门禁

| 编号 | 状态 | 证据与裁决点 |
|---|---|---|
| BE009-C01 | CONTRACT_BLOCKED | 任务 F4 要求 `initialize/onShow` 均正式返回 `reportIds`。`packages/contracts/src/index.ts` 与 `docs/interfaces/contracts.ts` 均定义 `onShow(): Promise<Result<void>>`。实现使用既有签名，`initialize` 返回本次提交的 ID，`onShow` 通过订阅及 `read.reports` 消费已确认报告。需设计方裁决是否更改返回类型及消费约定。 |
| BE009-C02 | CONTRACT_BLOCKED | `RecoveryResult` 的 `FAILED.reason` 仅可取 `SaveFailure`，其中没有 `CLOCK_ERROR`。正式组装在仓库写入前拒绝回拨，失败映射为既有 `CONCURRENT_RECOVERY_STATE_CHANGED`。`initialize/onShow` 可返回正式 `CLOCK_ERROR`。若恢复入口需要专属结构化时钟错误，需设计方授权扩展。 |
| BE009-C03 | CONTRACT_BLOCKED | `CatchArchive` 独立于 `AttemptSettlement.eventIds`，后者裁剪后，无法证明某些曾可能触发额外事件的普通历史档案可删除。实现保留这些档案。需定义重要事件及长期捕获引用，才能扩大裁剪。 |
| BE009-C04 | BLOCKED | 世代标记不可解析且身份无可信证明时，受控删除拒绝发出新世代授权。完整故障域可展示证据，不能证明单调墓碑世代时仍冻结。 |
| BE009-P01 | NOT_RUN | 浏览器真实多标签页、微信开发者工具、微信真机锁和持久化、真机内存、低端机和正式发行 24h 性能待实测。Node 目录锁只覆盖同进程，退出重开验证使用第二个实际进程。 |
| BE009-P02 | OPEN | 整个介质拒绝写入时无法向介质新添持久化证据。写前标记未确认时同步冻结，尽力核实或补记。已确认旧档仍按可读证据处理，持续文件故障保持阻断。 |

H01 正式组装使用锁内读取的持久世代，覆盖重开及删除再建。H02 已实现可完整观测的 READY/FROZEN/CORRUPT/UNSUPPORTED 证据挑战，损坏权威本身的边界见 C04。H03 已接上启动、恢复与前台的独立时钟门禁，结构化错误限制见 C02。H04/H05 留给 IF-010，H06 沿用 BE-008 的类型检查范围。ISS-006 为 DEFERRED_NON_BLOCKING，ISS-007/008/009 仍开放。
