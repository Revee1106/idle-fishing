# DESIGN-001 · v0.3 正式接口契约（已冻结）

**交付状态：DESIGN-001 最终审查 PASS，v0.3 正式冻结。** 起点为 `baseline/s0-gate01^{commit}` 和远程 main 共同指向的 `59ab7208d650049debf935451416f02d49bb0a7f`。最终设计候选 SHA 为 `b3b1e8d755b4149929449ff717f57409d24d3b72`（分支 `design/v0.3-contract-freeze`，唯一父提交 `7690bccaa6d5f40adf5ac3b4fc682b76cd7a9822`）。E01～E13 及补充决策已冻结；BE-001、FE-001 具备安排任务条件，尚未启动；GATE-01 保持 CONDITIONAL_PASS，T09 真实激励广告保持批准延后 BLOCKED。

## 决策与文档变更

E01～E13 的逐项决定、v0.2 来源编号和已批准口径见 [决策矩阵](../../../docs/interfaces/15-接口总则与开发交接.md)。本轮主要处理两处会改变实现结果的旧规格：

- v0.2 文档 12 的容量溢出表和 draft E04 都偏向已有旧鱼。现行 E04 在进入 SMART_SELL 溢出分支后，从全部合法候选中按当前售价、捕获时刻、稳定 ID 选一条。未受保护的新鱼可能排第一，受保护的新鱼绝不入选。v0.2 明确的普通处置顺序仍适用：先保护、再直接出售规则、需入库才触发容量溢出。售新鱼与清理旧鱼的离线广告收入分别记账。
- draft 19 和 SAVE-T02 允许损坏最高槽后直接返回低槽，有机会把已确认的 rev2 回退到 rev1。候选按同世代可信下限及事务标记冻结写入，保留只读备份；只有明确授权并持久确认的删除与换代能开启新的版本序列。

| 文件 | 主要变更 |
|---|---|
| 接口 15、DECISIONS.md | 决策矩阵、与历史基线的优先级、公共契约所有权 |
| 接口 16 | 四种配置校验场景、Schema 与语义分层、完整诊断、版本三元组及不可变快照 |
| 接口 17、18 | 首提交业务门禁、初始策略、SMART 候选与保护、鱼缸全价、普通饵实发与溢出、广告预留和离线收入 |
| 接口 19 | 单写者、三槽与历史/标记的共同恢复、销毁边界、删除绑定与世代隔离、时钟及 XP 切换 |
| 接口 20 | 保留原测试 ID，替换与已批准规则冲突的预期，增设配置映射及新场景 |
| contracts.ts | 结构化失败与恢复结果、持久化只读投影、删除绑定、配置场景与深层只读类型、自动售鱼来源及饵溢出通知 |
| DEVELOPMENT_PLAN.md、DEVELOPMENT_STATUS.md | 登记候选状态及待下达任务 |
| DESIGN-001 交付目录 | 本报告及 [BE-001 建议书](BE-001.md)、[FE-001 建议书](FE-001.md) |

## S0 安全不变量继承

比对 REWORK-08 候选 `ff6941f013fefd385c904920d69c1b12d43742c6` 的 BootEntry、SingleWriterSaveCoordinator、三槽协议及 REWORK-08 Astra FINAL 证据。最终审核归档为 `a039ade9472a9097ba24c3871f85035f5203f65c`，GATE-01 决策归档为 `bf7b21950dd7259ff3b37c75dbf2af1c15e16ec3`。GATE-01 为 CONDITIONAL_PASS，12 PASS、1 批准延后、0 FAIL。

| S0 已验证的不变量 | 正式接口可观察行为 | 复验规格 |
|---|---|---|
| 同一域仅一位写者 | 跨协调器独占写权；锁内复核版本及 epoch；无可靠锁保持冻结 | LIFE-T04、SAVE-T01 |
| 持久化事务标记 | 写前记录事务；回读→确认历史→清标。刷新继承未决标记 | SAVE-T04、T05、T11 |
| 已确认版本单调 | 取同世代可信下限；未确认目标不抬高门槛；低槽仅只读 | SAVE-T02、T09 |
| 历史不明、槽位或元数据不可读 | FROZEN/CORRUPT，禁止以 EMPTY 初始化；损坏事务标记受控恢复也须重新核实下限 | SAVE-T02、T03、T09 |
| 实际写能力 | 持续故障保留冻结，恢复以正式槽真实回读和历史确认为准；已有档检查点零收益、零时间推进 | SAVE-T11 |
| 首次待存状态 | 同页提交真实原载荷；刷新丢失后保持冻结并提示 INITIAL_COMMIT_STATE_UNAVAILABLE | SAVE-T10、CMD-T20 |
| 所有者生命周期 | 排队或首次实际修改前销毁零副作用；已开始安全收尾、准确分类且不重激活 | LIFE-T04 |
| 不确定提交 | UNCERTAIN 后禁止资产写，核实回执再恢复，故障不能伪报 COMMITTED | SAVE-T04～T06、T11 |
| 正式删除的扩展 | 实例、域、世代、物理版本、窗口与状态指纹绑定。先确认墓碑再清理；明确新建才允许不同 epoch 从 1 起步 | SAVE-T07、T12 |

## 新旧验收规格对照

| 原用例或缺口 | 候选规格 |
|---|---|
| TX-T01～T03、T13，原 T02 默认卖旧鱼 | T02 保留同价同刻稳定 ID，明确新鱼受保护；TX-T16～T18 增加新/旧均可最便宜、保护组合、改规则及离线广告归属 |
| 一次性奖励、AD-T07 | TX-T19 增加部分或全量溢出、已预留容量和重启去重；AD-T07 保留 |
| 原首次初始化、鱼缸升级、版本迁移 | CMD-T20、T21、VER-T05 分别验证首提交通行、全价升级及新版剩余 XP |
| SAVE-T02、T04、T07 | 修订前两项不安全预期，保留 T07；新增 SAVE-T09～T12 覆盖下限、跨刷新、真实写入与删除换代 |
| 生命周期、时钟 | LIFE-T04、CLOCK-T03 覆盖异步边界、写权及配置容差 |
| CFG-01/02 只覆盖综合反例 | 二者保留；CFG01～CFG10 分别对应 CFG-T01～T10，T11/T12 跨场景验证诊断与版本解析 |

## 最终定点修订对照（基于候选 `7690bccaa6d5f40adf5ac3b4fc682b76cd7a9822`）

按产品及设计负责人审查结论，本轮仅补齐 4 处接口规格及公共契约工程化衔接，不改 E01～E13 玩法规则、不改 `docs/baseline-v0.2/`、不改 S0 业务代码：

| 审查项 | 修改要点 | 受影响文档与新增验收 ID |
|---|---|---|
| **P1-01** 损坏事务标记确认绑定 | 继承 S0 `ControlledCorruptMarkerRecoveryConfirmation` 安全语义，新增 `CorruptMarkerRecoveryBinding`（绑定 `domain`、`identity`、`expectedCorruptMarkerSha256`、`expectedValidRevision`、`expectedSlotsSnapshotSha256`）、结构化凭证 `token`、判别联合 `CorruptMarkerRecoveryPreview`、`RecoverSaveRequest` 与 `RepositoryRecoverOptions`；明确预览→用户确认→锁内重读与校验；状态漂移或凭证失效返回 `CONCURRENT_RECOVERY_STATE_CHANGED`，禁止清标/开写，绝不把旧确认授权给另一份合法存档。 | `contracts.ts`、接口 17/19/20、`FE-001.md`；新增 `SAVE-T13`、`SAVE-T14` |
| **P2-01** 明确新建存档入口 | `RunState` 新增 `'DELETED'`；`ApplicationApi` 新增 `startNewGame(): Promise<Result<StartNewGameReply>>`；空域初始化沿用 `initialize()`，确认删除后 `DELETED` 不自动建档；`startNewGame` 仅在 `runState === 'DELETED' && persistence.status === 'DELETED'` 合法，锁内复核世代、分配唯一 `saveEpoch`、真实首提交/回读/历史确认/清标后才进入 `RUNNING`；重复调用返回 `BUSY`/`NO_CHANGE` 不创多世代，禁止绕过冻结/版本回退/首次待存状态丢失。 | `contracts.ts`、接口 17/18/19/20、`FE-001.md`；新增 `CMD-T22`、`CMD-T23`、`CMD-T24`、`SAVE-T15` |
| **P2-02** 应用通知传递路径 | 采用最小结构化通知契约 `ApplicationUpdate` / `ApplicationNotice`（`subscribe(listener:(update:ApplicationUpdate)=>void)`），不建通用事件总线/邮件/独立领奖系统；业务 `revision` 不变而 `runState`/`persistence` 变化时直接通知且禁止虚增 `revision`；在线自动挂机 `BAIT_REWARD_OVERFLOW` 经 `ApplicationUpdate.notices` 传递（需持久化确认的奖励提交成功后才发布），命令提示随 `CommandReply` 返回，离线溢出汇总于 `OfflineAccumulator.baitOverflow` / `OfflineReport.acc.baitOverflow`（检查点恢复不重复累计），UI 消费不触发二次发奖，退订幂等/异常隔离/销毁约束不变。 | `contracts.ts`、接口 15/17/18/19/20、`FE-001.md`；新增 `APP-T01`、`APP-T02`、`APP-T03`、`APP-T04` |
| **P2-03** 配置包清单及哈希契约 | 新增 `ConfigCollectionKey`（22 集合）、`ConfigCollectionDigest`、`ConfigManifest`、`ConfigPackInput`、`ConfigRawInput`（`JSON_TEXT` / `PARSED_PACK`）、`ValidatedConfigPack` 及 `VersionResolver.getManifest`；规范 JSON（对象键 UTF-16 稳定排序、数组保序）UTF-8 SHA-256 校验集合摘要与排除自引用 `contentHash` 后的整体哈希；同版本三元组哈希唯一；旧 `legacyRulesetVersion` 显式映射 `engineVersion`；`JSON_TEXT` 转为普通对象前拒绝重复键，`PARSED_PACK` 不宣称检测已丢失重复键；`RELEASE` 当前包及全部历史兼容包均禁实验；业务日时区延续 E10 固定 UTC+8（`480`）。 | `contracts.ts`、接口 16/19/20、`BE-001.md`；新增 `CFG-T13`、`CFG-T14`、`CFG-T15` |
| 公共契约工程化责任 | 设计方拥有公共契约语义及修改权；授权 BE-001 单一执行人机械映射冻结的 `contracts.ts` 至 `packages/contracts/` 并固定提交供 FE-001 消费（禁止借工程化改变类型含义或业务规则）；FE-001 不依赖正式导出的容器/布局/导航可并行，禁止复制或修改契约；共享根配置/锁文件须先指定唯一责任方。 | 接口 15、`BE-001.md`、`FE-001.md` |

## 校验结果与待定项

- TypeScript 5.9.3，`tsc --strict --noEmit --target ES2020 --module ESNext docs/interfaces/contracts.ts`，退出码 `0`。另执行独立严格类型消费者测试，覆盖全部 4 处修订的正向类型与 `11` 项 `@ts-expect-error` 反向类型断言（含 `CONFIRM_CORRUPT_MARKER` 缺凭证/混用、`StartNewGameReply` 状态、`subscribe` 旧签名/`BAIT_OVERFLOW` 缺字段、`ConfigRawInput` 未包装及 `DeepReadonly` 不可变性），退出码 `0`。
- 核对 20 中原有全部 `137` 个测试 ID 全数保留（0 移除），新增 `13` 个验收 ID（`CFG-T13～T15`、`CMD-T22～T24`、`SAVE-T13～T15`、`APP-T01～T04`），总计 `150` 个唯一测试 ID、`0` 重号。受限差异仅限设计文档、规格类型与 DESIGN-001 交付文件；`docs/baseline-v0.2/` 的 Git tree 保持 `9ff942cf2449e06e668987769f81819afd1241ea`，S0 业务源码零修改。
- **正式数值**仍待模拟与体验验证：属性与装备曲线、成长需求与奖励量、鱼价及扩容/重置价格、物理和时间模型参数、经济平衡和长期效率。已批准的硬范围与整数规则继续约束调参。
- **生态与内容**仍待设计方交付：完整鱼种、体色、重量分布、区域和位置种群、天气/事件权重、装备鱼饵、奖励与成就配置及兼容版本包。
- **广告与性能**仍待验证：各权益实际收益、倍率与封顶、供饵配置及体验；T09 真实激励广告待商业化与发布前补验。S0 单机实验性能仅作暂定预算；完整负载、多设备与内存指标仍待实测。

正式 schema、校验器和应用壳将按另行批准的任务书开发。DESIGN-001 最终审查已 PASS，本契约正式冻结；BE-001、FE-001 尚未启动，正式数值、完整生态及多设备性能仍待验证。
