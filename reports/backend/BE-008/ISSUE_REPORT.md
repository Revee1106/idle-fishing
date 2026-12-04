# BE-008 问题报告

编号规则：BE8-ISS-xx。状态：OPEN / DEFERRED（承接工作包）/ DECIDED（本轮口径，供审核确认）。

## BE8-ISS-01：离线补算、报告生成与检查点恢复未实现（DEFERRED → IF-009）

- 描述：`onHide` 已按冻结规则创建并提交离线会话（永久额度 + 一次性扩展、`settledUntil`、acc 全零、会话 id 单调）；`onShow` 仅锁定 `target=min(wall,deadline)` 并进入 `OFFLINE_SETTLING`。`OFFLINE` 分片推进、`WORLD_ONLY` 收尾、`OfflineReport` 生成、claim 窗口与清标未实现。
- 行为：`OFFLINE_SETTLING` 下业务命令返回 `NOT_RUNNING`；查询仍只读已提交状态；不生成假报告、不补发奖励。APP-T01 的 `OFFLINE_SETTLING→RUNNING` 与 APP-T03 的真实检查点恢复因此记 GATED。
- 依据：任务 §4/§29；doc 19 §6。
- 承接：IF-009（PERSISTENCE_HANDOFF §7）。

## BE8-ISS-02：根 `typecheck` 与 BE-002 portable 的 TS2742 交互（DECIDED，构建范围）

- 现象：当根 `tsconfig.test.json` 纳入 BE-008 测试（其 fixtures 以相对路径导入 `packages/game-application/src`）后，TypeScript 同时通过 node_modules 解析 game-core，导致历史文件 `tests/backend/be-002/portable/{index,prepare-fixtures}.ts` 的既有推断签名出现 TS2742（要求引用 `node_modules/@idle-fishing/game-core/src/...`）。
- 处理：根 `typecheck` 维持冻结基线范围；BE-008 源码 + 测试由 `tests/backend/be-008/tsconfig.source.json` 在 `verify:be008` 内类型检查；未修改 BE-002 历史测试源。
- 影响：仅类型检查工程范围，无运行时语义差异。
- 待裁决：是否允许后续为 BE-002 portable 增加显式返回类型注解以恢复单一根工程（若允许，可在后续工作包消除该口径）。

## BE8-ISS-03：删除挑战的 generation 为实例级代理（DECIDED → IF-009 权威化）

- 描述：`SaveIdentity.generation` 由应用在每次 `beginEpoch` 时递增维护；`DeleteChallenge.binding` 绑定该 generation/epoch/物理 revision/evidenceHash。真实“世代标记”的锁内比对由 `SaveRepository.clear(binding)` 完成（IF-009）。
- 风险：应用实例重建后 generation 从头计数；因此真实实现必须在仓库侧以持久化世代标记为准，不能依赖应用侧代理值。

## BE8-ISS-04：`PersistenceView.FROZEN.reason` 使用冻结合法值（DECIDED）

- 描述：契约的 FROZEN reason 集合为 `SaveFailure | 'SAVE_CORRUPT' | 'VERSION_UNSUPPORTED' | 'SAVE_UNCERTAIN' | 'MIGRATION_FAILED'`，不含 `SAVE_IO`。因此 IO 类冻结使用 `IO_UNAVAILABLE`（SaveFailure），而命令/初始化返回的业务错误码仍为 `SAVE_IO`（映射见 `ports.storageErrorFor`）。

## BE8-ISS-05：玩家策略的隐藏引用

接管后按 doc 17 CMD07 过滤未披露的隐藏鱼种及仅属此类鱼的体色。玩家输入的隐藏物种和未知物种同样返回 NOT_FOUND，正式配置内部策略按原规则保留。TA-12 使用通过 RELEASE 的隐藏物种夹具验证。

## BE8-ISS-06：合法配置下“升级鱼缸生态不兼容”不可达（DECIDED，规则冻结）

- 现象：CFG10 强制升级链同水域、`maxWeightG` 与空间非降；因此合规配置中 CMD17 的 TANK_INCOMPATIBLE 分支不可达。
- 处理：保留防御实现并由 CMD18/MOVE 的同一共享校验与独立鱼缸用例覆盖；不修改冻结配置规则。

## BE8-ISS-07：`BEGIN_AD` 的应用层成功只代表协调器交接（DECIDED → IF-010）

- 现状：核心 `EngineApi.applyCommand(BEGIN_AD)` 恒 `AD_UNAVAILABLE`；应用层校验运行态/目标结构/已有活动请求后调用注入的 `AdCoordinator.beginAd(target)`，成功仅返回协调器给出的 `adRequestId` 且 `changed=false`。`ads.request` 的 CREATED/SHOWING 持久化、配额、预留、回调与发奖未在 IF-008 实现。
- 影响：真实广告链路不可用；`AD-T01—T08` 全部留 IF-010。

## BE8-ISS-08：`onShow` 目标锁定引起业务 revision +1（DECIDED，口径记录）

- 描述：`session.target` 首次锁定时属于持久化业务状态变化，应用执行 `stateRevision+1` 并与会话同一候选提交。若审核认为该字段应视为旁路元数据、不计业务 revision，可在 IF-009 统一调整（不影响回执契约）。

## BE8-ISS-09：测试配置的确定性事件门（DECIDED，仅测试）

- 描述：为让在线自动溢出用例确定触发，测试夹具将 `probability.extraCap` 置 1；事件本身的概率缩放语义与正式规则未改动。测试内容不进入正式配置。

## BE8-ISS-10：隐藏地区覆盖

TA-05 的 RELEASE 夹具加入隐藏地区，实际验证图鉴筛选与未知地区结果一致，并覆盖未获得特殊竿。CMD11 既有发布策略及隐藏解锁路径保持 doc 17 口径；正式内容中各隐藏地区或位置的专项语义继续按真实内容验收。

## BE8-ISS-11：`initialize` 重新调用会重新 `load()`（DECIDED）

- 描述：按 doc 19 §6“仅单次并发（共享正在进行的 Promise）”，应用只共享进行中的初始化；完成后再次调用会重新 `load()`（用于删除后确认 `DELETED`，CMD-T22）。不在初始化成功缓存上提供二次业务副作用。

## 接管发现及状态

TA-01～TA-15 的失败复现和修复状态见接管报告及验收矩阵。提交候选提前可见、逆向目标、隐藏 ID 探测、排序键、命令中间钱包事件、换装暂停绕过、删除不确定与陈旧证据、同刻启动、实验包激活和技术失败序号问题均已复验。

保持 ISS-006 为 DEFERRED_NON_BLOCKING，ISS-007/008/009 为 OPEN。SAVE-T06、真实存档和版本、真实生命周期、真机、完整 24 小时捕鱼性能、广告及发行门禁保持原状态。engineVersion=engine.v0.3，schemaVersion=1。
