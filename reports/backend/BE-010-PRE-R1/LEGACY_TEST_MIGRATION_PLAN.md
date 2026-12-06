# BE-010-PRE-R1 · BE-008 旧阶段广告测试迁移计划

- 依据：D-01（采用 A）、D-07（仅批准列明迁移）。
- **本轮不修改任何测试文件**；D-07 已批准本迁移方向，本文件为 BE-010 实现阶段的执行规格。
- 原则：只迁移**确实已被 IF-010 正式语义替代**的阶段性广告断言；保留原冻结基线、原始测试、历史结果；不改写历史报告/日志。

## 1. 迁移总原则

- 旧阶段（IF-008）语义：`BEGIN_AD` 只把目标交给 `AdCoordinator.beginAd(target)`，由协调器分配 `adRequestId`，应用不持久化请求。
- 正式（IF-010）语义：应用分配 `id=epoch:ad:nextSeq`、持久化 `CREATED`、`show()` 在提交后队列外启动、单活动请求。
- 迁移只改变**断言与夹具**，不改变测试意图（资格、拒绝、幂等、目标交接）。

## 2. 精确迁移表

| # | 文件:行 | 测试编号/名称 | 原阶段断言 | 原阶段语义 | 新阶段正式预期 | 修改依据 | 保留的业务验证 | 历史结果影响 |
|---|---|---|---|---|---|---|---|---|
| M-01 | `tests/backend/be-008/fixtures.ts:464-481` | `FakeAdCoordinator` 夹具 | 实现 `AdCoordinator.beginAd`，返回 `test.ad.N` | 平台分配 id | 改为 `FakeAdProvider`：`isAvailable` + `show(requestId,target)`；记录 `showCalls`；不分配 id | D-01 / 19 §8.1 | 能力投影、拒绝路径、调用次数 | 仅夹具；迁移后用例数不变 |
| M-02 | `app-protocol.test.ts:437-446` | `BEGIN_AD hands the validated target to the injected coordinator and returns its request id` | `adRequestId === 'test.ad.1'`；coordinator 收到 target | 协调器分配 id | dispatch 成功；`state.ads.request.status='CREATED'`；`id='<epoch>:ad:1'`；`ads.nextSeq='2'`；`show` 恰好一次且参数为 `(request.id, target)`；`reply.adRequestId===request.id` | D-01 / 19 §8.1 | 目标交接、成功回执、单次播放 | 断言变更，不计入历史通过 |
| M-03 | `r1-remediation.test.ts:384-396` | `R1-03C an available test capability keeps the real business eligibility assertions` | 成功返回 `test.ad.1` | 同上 | 成功返回应用请求 id；`CREATED` 持久化；`show` 一次 | D-01 | 五类资格与预览一致性 | 同上 |
| M-04 | `r1-remediation.test.ts:370-381` | `R1-03B an explicitly unavailable coordinator rejects both previews and commands` | `ad.targets.length===0` | "未到达 beginAd" | `showCalls.length===0`；`AD_UNAVAILABLE` | D-01 | 能力不可用不调用播放 | 同上 |
| M-05 | `r1-remediation.test.ts:445-481` | `R1-03F premium bait ads require legal unlock and normal obtainability` | 未合格 `ad.targets.length===0`；合格返回 id | 同上 | 未合格 `showCalls===0`；合格 `CREATED` + `show` 一次 | D-01 / 19 §8.1 | 高级饵资格 | 同上 |
| M-06 | `r2-remediation.test.ts:48-53` | `beginAd` 辅助函数 | 调 `dispatch(BEGIN_AD)` | 无 | 保留；断言读取 `showCalls` | D-01 | 命令封装 | 辅助函数 |
| M-07 | `r2-remediation.test.ts:65-75` | `R2-01A RESET with no allocated points is rejected by both preview and command` | `ad.targets.length===0` | "未到达 beginAd" | `showCalls===0` | D-01 | 业务拒绝 | 断言变更 |
| M-08 | `r2-remediation.test.ts:77-87` | `R2-01B SPEED with a full daily quota is AD_LIMIT ...` | `ad.targets.length===0` | 同上 | `showCalls===0` | D-01 | 配额拒绝 | 同上 |
| M-09 | `r2-remediation.test.ts:107-118` | `R2-01D BAIT with a full shared daily quota is AD_LIMIT ...` | `ad.targets.length===0` | 同上 | `showCalls===0` | D-01 | 共享配额 | 同上 |
| M-10 | `r2-remediation.test.ts:120-130` | `R2-01E GOLD with a zero locked reward never reaches beginAd` | `ad.targets.length===0` | 同上 | `showCalls===0`；标题改为 `never reaches show` | D-01 | 零奖励拒绝 | 同上 |
| M-11 | `r2-remediation.test.ts:155-183` | `R2-01G all five legally qualified targets still hand off through the protocol` | 连续 5 次 BEGIN_AD 全成功，得到 5 个协调器 id | 应用无活动请求概念 | 每个目标在前一个**终态后**发起；每次 `CREATED` + 应用 id（`epoch:ad:1..5`）+ `show` 一次；总共 5 次 `show` | D-01 / D-04 / 19 §8.1 | 五类目标交接 | 断言结构变更 |
| M-12 | `app-protocol.test.ts:178,438` | 夹具实例化 | `new FakeAdCoordinator()` | — | `new FakeAdProvider()` | D-01 | — | 仅夹具 |

## 3. 不迁移（保持原样，仍有效）

| 文件:行 | 测试 | 原因 |
|---|---|---|
| `app-protocol.test.ts:418-429` | 无能力时拒绝且不伪造 request id | 正式语义仍成立（无 AdProvider → AD_UNAVAILABLE） |
| `app-protocol.test.ts:451-457` | 未知 GOLD / 非法 `reward` 字段拒绝 | 资格与结构校验不变 |
| `r2-remediation.test.ts:132-152` | R2-01F 已领/过期/未知 GOLD 原因 | 资格不变 |
| `r2-remediation.test.ts:185-215` | R2-01H 业务拒绝回执/幂等 | 正式语义一致（拒绝不创建请求；`adStatus` 保持 undefined） |
| `r2-remediation.test.ts:207-230` | R2-01I 活动请求 AD_IN_PROGRESS | 正式语义一致（且 D-04 扩展到 COMPLETED） |
| `queries.test.ts:427,456` | adOptions 原因 | 资格不变 |
| `joint.test.ts:336` | BEGIN_AD 输入不被修改（核心抛 AD_UNAVAILABLE） | 核心仍不伪造；应用层处理 |
| `commands-economy.test.ts:114` | CMD-T04 不接受 AD 重置方法 | 不变 |

## 4. 历史结果处理

- 原 BE-008 测试日志、报告、退出码保持原始记录，**不重写、不追认**。
- 迁移后的测试属于 BE-010 实现阶段的新结果，单独报告。
- 迁移不改变 BE-008 的冻结基线 `90fb179…` 与历史归档。
- 旧断言与正式依据均登记于上表，供负责人审批。

## 5. D-06 与真实旧档兼容（补充证据）

- 真实 R1 历史存档（`tests/backend/be-009/fixtures/r1-real-12-buy/save_slot_*.json`）的 `ads` 无 `request` 字段。
- BE-008 正式实现不持久化 `ads.request`（BE8-ISS-07）。
- 现有测试未构造 `REWARDED/FAILED/CANCELLED` 请求。
- 因此 D-06 新增终态字段规则**不拒绝任何真实正式存档**；仅约束未来新产生的终态请求。
- **不得**通过修改历史证据证明兼容；以上结论来自代码与夹具事实。
