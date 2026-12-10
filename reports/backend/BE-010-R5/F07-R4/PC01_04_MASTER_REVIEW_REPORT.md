# BE-010-R5-A2-F07-R4 · PC-01～PC-04 主控复核报告

- **报告性质**：GPT-6.2 项目主控复核；不是独立审核报告，不构成负责人 FINAL_PASS、设计冻结、代码冻结或生产实施授权。
- **任务**：`BE-010-R5-A2-F07-R4`。
- **复核日期**：2026-12-10（Asia/Taipei；精确时分 UNKNOWN）。
- **固定原始候选**：`70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe`。
- **本轮整改交付候选**：`f61fcd72823d2a1fc83dc2a9cd5b954a7e74be4e`，父提交 `7198d86a9f303a11deb2e60385100cf7f0f4d5f8`。
- **远端**：`dev/be-010 @ f61fcd72823d2a1fc83dc2a9cd5b954a7e74be4e`；复核时 `main @ e91c378c6051a9a2974a8b537e51598c281bdb0d`。
- **执行者/角色**：本轮设计整改由负责人指定的 DeepSeek 4.1 Flash 1017 执行（宿主 QoderCN/Qoder Desktop；真实路由、会话 ID、额度 UNKNOWN）；GPT-6.2 担任主控复核者。
- **独立审核者**：`UNASSIGNED`，必须由负责人另行直接任命。

## 1. 正式治理上下文

本次从实际远端 main 的 `PROJECT_CONTEXT.md`、`AGENTS.md` 恢复，并核对正式治理记录：

- PM-001 / PM-001-A：正式冻结；保留 4 项 P3 观察及 22 项历史证据缺口。
- PM-002：`PM-002_FINAL_PASS / FROZEN`；治理协议 `GOVERNANCE_PROTOCOL.md` 的 §5 跨会话/跨模型确认门禁继续生效。
- PM-003：负责人已正式裁决 `PM-003_FINAL_PASS`；保留其全部观察、历史证据缺口及 NOT_RUN。
- 本轮 F07-R3 负责人裁决 `BE-010_F07_R3_REWORK_REQUIRED` 不因 F07-R4 模型整改交付而自动撤销。原 6 P1、6 P2、2 OBS、NOT_RUN 与历史证据限制继续保留。

本报告只裁决本次 PC-01～PC-04 整改候选是否达到后续独立审核门槛，不改写 PM 治理规则或既有负责人裁决。

## 2. 远端交付身份与证据完整性

主控复核确认：

- `dev/be-010` 当前 HEAD 与交付 SHA `f61fcd72823d2a1fc83dc2a9cd5b954a7e74be4e` 一致；其直接父提交为 `7198d86a9f303a11deb2e60385100cf7f0f4d5f8`。
- 固定原始候选 `70aff75...` 仍在交付提交祖先链。
- 本次交付为 27 个文件，报告变更规模 +14,142 / -164；变更路径位于 `reports/backend/BE-010-R5/F07-R4/`，未跨入生产源码、公共契约、原测试、配置、前端或 main。
- 原始证据摘要清单列出 11 个文件；主控逐一从 GitHub 读回并独立计算 SHA-256，结果 **11/11 MATCH**。
- 原始 `evidence/` 历史证据目录未出现在本轮变更路径中；旧候选和历史证据对象仍可沿父链读取。
- main 保持 `e91c378c6051a9a2974a8b537e51598c281bdb0d`；未合并 main、未创建 tag。

交付身份、白名单路径和 11 项证据摘要核验通过；这不等于模型语义审核通过。

## 3. PC-01～PC-04 主控复核

| 项目 | 主控结论 | 说明 |
|---|---|---|
| PC-01 环境与证据身份 | **CLOSED** | shell Node v24.20.0、宿主横幅 v24.22.1 区分正确；命令、时间、退出码、环境记录及 11/11 证据摘要一致。 |
| PC-02 生命周期交错覆盖 | **覆盖子项 CLOSED** | formal/custom 轨迹真实包含 HIDE→SHOW→HIDE→SHOW，满足事件数量与微步骤展开要求；但这些轨迹同时暴露 MR-P1-01，不能据此认定整个模型语义无缺陷。 |
| PC-03 去重可靠性 | **PARTIAL / REWORK_REQUIRED** | ModelState 主要字段与 steps/crashes/migrateUsed 已进入 stateKey v2；路径覆盖状态及节点预算证明仍有缺口，见 MR-P2-01、MR-P2-02。 |
| PC-04 独立 oracle | **PARTIAL** | T08 双写错重算及 T03/T13 强化证据成立；T14 的 showTasks 非对称作为 OBS-03 保留，且 OPEN_DECISIONS 文件尚未同步；T01 缺少针对缺失 pendingReceipt 的专门负控制。 |

### MR-P1-01 · REW-01 保留责任但未合并离线结算覆盖

这是阻断送审的 P1。

在 `IL-01` 和 `REW-01` 轨迹中，最终报告覆盖的区间大于实际 `OFFLINE_REPORT` 推进区间：

| 场景 | 最终报告区间 | OFFLINE_REPORT ledger | WORLD_ONLY ledger |
|---|---|---|---|
| IL-01 | [2200, 6450] | [2200, 4230] | [4230, 6450] |
| REW-01 | [2000, 6400] | [2000, 2700] | [2700, 2900] + [2900, 6400] |

代码根因位于 `model/src/r4-model.ts` 的 restore `LOCK`：只有 `offline.target === undefined` 时才设置目标。第一次 SHOW 已锁定 target，随后 HIDE2 复用 session；第二次 SHOW 恢复时 target 未更新。于是第二段后台区间虽然被包含在最终报告的 startedAt/endedAt 中，却没有被记入 OFFLINE_REPORT 推进。

因此，当前 REW-01 只证明隐藏态 FINAL 不再立即丢失责任会话；它**没有证明第二段后台区间已完成离线结算**。最终报告起止时间不能替代离线结算覆盖证明。

整改要求：

1. 明确同一未完成 restore 被 HIDE 中断、随后 SHOW 恢复时，offline target 的更新规则；必须遵循既有“未完成 SHOW1 → HIDE2 复用并合并”的设计，不得修改冻结契约。
2. 对 target 的推进采用单调且不超过 deadline 的规则，避免重复结算或回退。
3. 增加断言：合并报告所覆盖的后台区间必须由 OFFLINE_REPORT ledger/等价结算证据覆盖；仅 SHOW 后的真实前台推进才可记为 WORLD_ONLY。
4. 为 IL-01、REW-01 增加“旧行为拒绝 + 合法合并结算通过”的相邻对照，并重新运行全部模型回归。

### MR-P2-01 · stateKey 未纳入路径覆盖自动机

`stateKeyV2` 包含大部分业务状态、节点 steps/crashes/migrateUsed 及 m/w，但没有包含用于深样本资格判定的 `flipSeq`、`nonFlipExt` 等路径状态。枚举器的去重发生在深样本判定之前；相同业务状态但不同 H/S 翻转历史的路径可能被合并。

当前已找到的 HSHS 深样本是真实存在性证据，不是伪样本；问题在于去重正确性证明没有覆盖路径相关的覆盖义务。

整改要求：将深样本判定所需的覆盖自动机状态（至少 HSHS 匹配进度、其他外部事件计数、必要的深度状态）纳入去重键，或提供等价的独立覆盖保留机制及反例证明。不得以“已有样本”替代路径等价性证明。

### MR-P2-02 · DP-09/DP-10 节点预算证明不是可执行键差异测试

`dedup-proof.ts` 的通用 `newKey` 接受 `ModelState`，不含 Node 的 steps/crashes/migrateUsed；DP-09/DP-10 的 `newKeyDistinct=true` 等结果是手工写入的证明记录，并未调用生产枚举器实际使用的 Node stateKey 计算。

虽然 `enumerator.ts` 的 `stateKeyV2` 源码确实加入了这些字段，但证明文件没有对实际键函数进行可执行断言。

整改要求：导出或抽取与枚举器相同的 Node key 函数；构造业务状态完全相同、仅节点预算/一次性额度不同的 Node 对，实际断言 v1 碰撞、v2 区分，并验证候选事件集/剩余预算差异。

### MR-P2-03 · §5.4 跨业务日/GOLD 必验边界未覆盖

`TASK-F07-R4.md §5.4` 明确要求跨业务日/GOLD 边界。当前 `quotaDay` 固定为 0，该边界没有模型场景或边界探针；报告虽如实标注 `MODEL_PARTIAL`，却仍将 G07 自评为 PASS。

整改要求：补齐最小的设计级 quotaDay/跨业务日资格模型和边界对照；如认为必须将其留给 R5-B，须先由负责人明确批准调整本轮验收范围，不得自行降低 §5.4 下限。

### MR-P2-04 · REW-01 / OBS 文档没有形成一致的权威描述

- `STATE_TRANSITION_SPEC.md §4.4` 仍描述 FINAL 在隐藏态生成报告并删除 offline，与 REW-01 新行为冲突。
- `OPEN_DECISIONS_AND_LIMITS.md` 仍只列 OBS-01/02，未同步 OBS-03 与 OBS-REW-01。
- OBS-03 的直接 MIGRATE 与 restore 管线 MIGRATE 对 queued SHOW 的非对称已在报告中披露，但仍须进入权威未决清单，不能静默关闭或擅改冻结迁移门控。

整改要求：更新 F07-R4 白名单内的详细状态规范及未决事项清单；REW-01 必须注明为待设计复核的候选语义，不得标记为冻结规则。

### MR-P2-05 · T01 缺失 pendingReceipt 的负控制证据不足

当前 oracle 在 completedAt 首次置位的 transition 检查中验证前态 pendingReceipt，但现有 T01 负向探针主要验证窗口越界；没有独立负控制专门证明“completedAt 首次置位但前态没有 pendingReceipt”会被拒绝。

整改要求：补充该负控制及非 PROVEN/CURSOR 出生对照，实际运行并证明 oracle 拒绝；不得把已消费后 receipt 清除的合法终态误判为非法。

## 4. R4-G01～G10 主控裁决

| Gate | 主控裁决 | 原因 |
|---|---|---|
| G01 基线权限 | PASS | 授权、接手、候选父链及保护路径符合要求。 |
| G02 缺陷追踪 | REWORK_REQUIRED | REW-01 合并结算仍有 P1。 |
| G03 契约 | PASS（保留 OBS） | 未发现生产契约、错误码、容差或存档格式被修改。 |
| G04 状态/坐标 | REWORK_REQUIRED | REW-01 语义未完整反映在状态规范，且结算覆盖不一致。 |
| G05 模型 | REWORK_REQUIRED | 定向场景通过，但 REW-01 的报告区间与 OFFLINE_REPORT ledger 不一致。 |
| G06 不变量/负控制 | PARTIAL | T08/T03/T13 强化成立；T01 缺失证据负控制待补；OBS-03 保留。 |
| G07 组合覆盖 | BLOCKED | GOLD 跨业务日必验边界未建模；不能因标记 MODEL_PARTIAL 就自评全 Gate PASS。 |
| G08 历史/回归 | PASS（范围受限） | 历史证据未覆盖改写；生产运行时仍 NOT_RUN。 |
| G09 文档与风险 | REWORK_REQUIRED | STATE_TRANSITION_SPEC 与 OPEN_DECISIONS 未同步新增语义/OBS。 |
| G10 远端交付 | PASS | 交付 SHA、白名单路径及 11/11 证据摘要读回通过。 |

## 5. 保留事项与最终状态

- **当前主控状态**：`BE-010_F07_R4_REWORK_REQUIRED`。
- PC-01 CLOSED；PC-02 的交错覆盖子项 CLOSED；PC-03、PC-04 尚未完全关闭。
- 不宣布 `BE-010_F07_R4_DESIGN_READY_FOR_REVIEW`，不宣布独立审核 PASS，不宣布 FINAL_PASS。
- 保留 OBS-01、OBS-02、OBS-03、OBS-REW-01；OBS-02 仍需负责人裁决。OBS-03 的迁移队列非对称不得由本轮擅自改变冻结门控。
- 保留 `MODEL_PARTIAL`（跨业务日/GOLD）及所有生产运行时 `NOT_RUN`：R5-B、direct/provider 真实入口、微信 SDK、真机、24h 性能、平台数据清除。
- F07-R3 原正式裁决及其 6 P1、6 P2、2 OBS、历史证据缺口均不因本轮交付或主控复核而关闭。
- 独立审核者仍为 `UNASSIGNED`；后续必须由负责人直接任命未实质参与本候选设计/实现的审核者，并固定新的审核候选 SHA。
- 未启动 R5-B、未冻结设计或代码、未合并 main、未创建 tag。

## 6. 后续工作建议

在现有 PC-01～PC-04 定点整改授权边界内，建议仍由 DeepSeek 4.1 Flash 1017 处理上述模型/证据/文档修订，GPT-6.2 继续主控复核。任何涉及修改冻结契约、产品规则或扩大文件白名单的事项必须停止并另行取得负责人授权。

本报告归档后 `dev/be-010` HEAD 将前进；下一次 DeepSeek 接手必须重新核对实际远端 SHA、本地工作区与文件所有权。按 PM-002 §5，负责人须针对归档后的最新 SHA 确认未同步撤销、缩权、角色/授权变更及影响任务的关键决定（NONE 或逐项列明）。在该确认与接手门禁完成前，不启动下一轮写入。

**停止声明**：本报告仅完成主控复核和任务状态裁决；未修改模型、测试、冻结设计、公共契约、生产代码或历史证据；未启动独立审核、R5-B、冻结、main 合并或 tag。
