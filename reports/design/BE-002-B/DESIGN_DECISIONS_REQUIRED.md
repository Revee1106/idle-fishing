# 剩余裁决与版本兼容建议

**建议先确认发行事实，再签署统一 engineVersion 决定。** 六项算法选型均已裁决。是否仍可用原引擎标识取决于它曾向谁承诺何种行为，以及是否还有按旧行为恢复的状态。**负责人当前推荐方向为方案 A**，但仅在书面确认不存在需要兼容的已发行历史配置包、真实用户存档及旧引擎状态后成立；该确认尚未取得，`UNKNOWN` 不得改写为「不存在」。

## 仓库能证实的事实

| 对象 | 在固定 HEAD 的证据 | 可以据此确定的范围 |
|---|---|---|
| 配置版本 | manifest.ts 的 SUPPORTED_SCHEMA_VERSIONS=[1]，正式 legacyRulesetVersion 映射为空；manifest 和 config 的 schemaVersion/configVersion/engineVersion 要一致。resolver 以三元组登记，拒绝同三元组不同 contentHash | 已有版本标识、包身份及校验机制；register 会用当前 validateConfig 重新校验历史候选。只留文件或更换 configVersion，无法单独恢复旧算法 |
| 设计方配置目录 | 固定树的 config/rules、config/content、config/scenarios 均仅跟踪 .gitkeep。git 标签为 baseline/s0-gate01、baseline/s1-gate01、baseline/v0.3-contract | 当前工作树无可逐个认证的正式内容包。阶段基线与契约标签不能作为商店或微信发行记录 |
| BE-001 fixture | makeConfig 默认 (1, cfg.v0.3.0, engine.v0.3)，默认 experiment=true。测试可设置 experiment=false、重算摘要，以 RELEASE 入口验证；另有 cfg.a、cfg.b 等版本组合 | engine.v0.3 是已观察到的测试标识。RELEASE 测试模式验证真实 API，不能证明这些包已发行 |
| 客户端及存档样本 | spike_fixture.json 标记 experimentalFixture，版本 0.0.0-spike；spike/migration.ts、BootEntry 和历史联调保存了 schema 1→2 的技术验证。MockApplicationApi 含 cfg.test.1 | Spike 存档的 schema 序号独立于正式配置 schema=1。真实设备曾参与 S0 验证，但这些样本不足以证明真实用户存档数量 |
| 发行环境 | 本仓库缺发行制品清单、线上加载版本/旧引擎名册和用户存档清单 | 已发布且须兼容的包、线上旧运行时、真实存档和可恢复 Attempt 均为 **UNKNOWN**。正式发行 engineVersion/configVersion 也为 **UNKNOWN** |

[正式 manifest](../../../packages/game-config/src/manifest.ts) · [版本登记与激活](../../../packages/game-config/src/version-resolver.ts) · [测试包构造](../../../tests/backend/be-001/config-fixtures.ts) · [Spike fixture](../../../apps/game-client/assets/resources/data/spike_fixture.json) · [项目阶段决议](../../../DECISIONS.md)

## 变更会影响哪些旧结果

- D01 会纠正两种方向的跨度误判，原有效包可能无法重新登记。D02 改为完整工作、D04 拒绝不确定上界、D06 拒绝不可量化工作和过大广告倍率，也都可能收紧入口。
- 即使同一个包继续通过，D03 的 ratio 和 D04 的曲线端点/段内结果可改变**尚未生成**的工作、风险与后续节点。D05 线性索引可能较旧浮点表达式相差一克；此分支没有正式 M05，外部发行历史仍须确认。D06 保留 core 初次量化及时间函数；收紧配置装载本身也可能中断旧尝试。
- doc 19 要求保留 RNG 流名和算法，改变算法须新 engineVersion 及兼容迁移。本设计未改变 RNG 派生、次序和消费数。相同随机流不足以证明相同回放，数值规则也要能按锁定版本执行。旧版离线有效区间先按旧规则补算；旧 attempt 和 prepare 继续读 cast.version。保存 required/done、节点、鱼重/色和已抽计划、流状态、游标、回执。已生效广告倍率锁定到期，新同类奖励只追加时长，不乘新倍率。[doc 19 随机与版本切换](../../../docs/interfaces/19-平台适配存档广告与版本接口.md)

## 两种发行事实下的执行方案

**A · 负责人确认没有必须兼容的正式历史。** 取得发行渠道/内测可升级范围、包与引擎清单、存档保留承诺的确认。若确定只有可重建的开发 fixture，且变更由负责人认定为落实既有契约、无已承诺的旧算法语义，可保留当前开发用 engineVersion，按同一套新规则统一整改并重建测试基线；仅测试包重封摘要。无需提前建设多引擎运行体系。若有冻结算法本身改变，仍按 doc 19 升级。schemaVersion 由结构变更决定，configVersion 由实际包内容身份决定，二者均不能替代引擎规则身份。

**B · 存在正式历史包或需恢复的存档。** 按渠道取回每个三元组、contentHash、当时的校验器与引擎、已发布包、脱敏代表存档和可恢复的离线/广告/尝试样本。逐包对比新旧入口、同种子未生成的事件与已锁快照。只要需要同一旧标识继续解释旧算法，而新算法会改变回放、旧包无法按原规则加载，或属 doc 19 明确的算法变更，就必须为新规则分配新 engineVersion，并按旧标识保留旧校验及执行或经过批准的等价迁移。两套规则不可使用同一三元组冒名登记。若主张沿用旧标识，须逐包证明兼容、无锁定状态或回放差异，并取得负责人签署。

旧包按版本化入口校验，旧引擎执行锁定区间/未结束尝试；切换边界原子提交，只有后续新尝试使用新规则。若走迁移，须逐版校验并测试中断重试，新物理槽成功提交前保留旧槽；缺旧包或旧引擎返回 VERSION_UNSUPPORTED，缺迁移链或迁移失败返回 MIGRATION_FAILED。失败保持源档，不静默重抽、不重算已保存工作/节点、不清档。取不到旧包或样本是阻塞兼容放行的证据缺口，不是选择 A 的依据。

## 裁决登记

| 时点 | 剩余动作 | 责任与可核验的输出 |
|---|---|---|
| 已裁决，只需落实 | D01 认证及预算、D02 A、D03 A、D04 A/R2 与 WorkBound、D05 C、D06 A 与广告预检，均按统一规范落实 | 后端以已批准算法和 G1 基线提交生产证据。原 WIP 中的备选不再投票 |
| 统一生产整改前 | 确认各渠道/内测是否承诺升级，历史包、用户档、旧引擎、活跃 Attempt/prepare 及广告是否存在；据 A/B 选择引擎标识、旧包保留期及兼容路径（当前推荐方案 A，前提未确认） | 发行负责人出具清单或明确无义务的记录；设计负责人签署版本决策。本轮未升级 |
| 已裁决（D01 诊断，2026-12-02 评审） | 沿用 `CFG03_RESOLUTION`、现有 `shapeAlpha` 指针与 `ERROR` 严重性；稳定标识 `FIRST_BELOW`/`LAST_BELOW`/`BUDGET_EXHAUSTED`；内部保留 `ACCEPT`/`REJECT`/`UNRESOLVED`；`UNRESOLVED` fail-closed；不新增专用公共错误码 | 生产按此落实，无需重新评估数学判据。[原始 D2](company/B-D01/DECISIONS_REQUIRED.md) |
| 后续业务模块 | M06 对 progress 百万分数的舍入及按比例拆分整数尾差明确可执行约定，同时满足 floor 节点及工作守恒；补齐 M03/FSM 实际结束和事务证据 | 由 M06/FSM 设计/实现阶段登记规则与黄金向量，不能用未选的时间模型 B 推断 |
| 目标端实测后 | 非线性最终重量有差异时按向量登记输入位模式、诊断层、最终值、引擎/设备及配置可达性 | 设计负责人对差异逐项决定整改或可接受范围；裁决前禁止自动通过。结构、RNG、BigInt、线性精确门禁不可用该流程豁免 |
| 发行前硬门禁 | 真实发行包、旧档与版本切换、目标设备报告、正式 24h/单片预算、连续/切片一致性及 ISS 证据 | 按[门禁矩阵](ACCEPTANCE_VECTORS.md)归档产物，发布负责人核对后放行。当前正式业务与设备验收 NOT_RUN |
