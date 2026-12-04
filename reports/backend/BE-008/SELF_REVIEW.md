# BE-008 自审报告

自审依据：AGENTS.md、docs 15—21、任务书 §3—§32、既有 BE-006/007 交接。

## 1. 所有权与修改范围

- 修改仅落在：`packages/game-application/`（新建）、`packages/game-core/src/engine/`（applyCommand 与必要共享原语）、`packages/game-core/src/models/`（aquarium/conditions/experience 最小抽取）、`packages/game-core/package.json` 未改（构建脚本沿用）、`packages/game-config/package.json`（仅新增 `build:cocos` 脚本）与 `packages/game-config/scripts/`、根 `package.json`/`package-lock.json`/`tsconfig.test.json`、`tests/backend/be-008/`、`reports/backend/BE-008/`。
- 未改：`packages/contracts/`（`git status` 无变更）、`config/`、`apps/game-client/`、历史黄金与证据、设计文档。
- 未触碰保护分支；未 amend/rebase/force push；未合并 main。

## 2. 全局不变量（I01—I12）自审

| 不变量 | 自审结论 | 证据 |
|---|---|---|
| I01 金币/库存/XP/点数非负且流水对账 | 所有金币变化走 `recordGold`（BigInt），命令后 `validateAssets` 校验余额=流水净和、XP/点账目 | joint/economy 全部用例 |
| I02 鱼归属唯一/容量/鱼缸空间/PENDING≤1 | MOVE/SELL/BUY_TANK/UPGRADE 复用同一空间与容量校验；BigInt 累计 | commands-catches、joint 巨大 Nat |
| I03 一次尝试只扣一次饵/结算一次 | START 只经 `startOnCandidate`；CHANGE/RESUME 不重扣；终水位复用引擎 | CMD-T02/T03、TX-T04 |
| I04 一次性键唯一/不复制装备/免费与广告不改 paidResets | 命令奖励复用 `RewardProcessor` 一次性键；RESET FREE 不改 paidResets | CMD-T04、joint XP 预算 |
| I05 时间游标单调/截止后不新抛竿 | 应用按注入时钟推进；`allowStartAtTarget=false`；墙钟回拨门禁 | app-protocol 时钟例、joint 同刻例 |
| I06 RNG/锁定鱼/节点可恢复 | 命令不改 attempt 的 fish/fight/RNG；CHANGE 取消不回收随机 | CMD-T01/T02 |
| I07 保护鱼不被自动出售/物理上限不被突破 | 出售保护统一 `manualLocked || retain`；未新增第二权威保护字段 | CMD-T08、CMD14 |
| I08 失败/取消不产鱼/不泄漏 | STOP 不退款不发奖；查询不暴露锁定鱼 | CMD-T01、Q-T02 |
| I09 版本引用可解/不追溯 | 全部命令使用 `versions.get(state.version)`；失败时 `VERSION_UNSUPPORTED` | app-protocol、dist-consumer |
| I10 写入串行/不确定冻结 | 单 FIFO；UNCERTAIN/FAILED 冻结并阻断后续 | app-protocol 2 例 |
| I11 无强制广告/IAP/云依赖 | BEGIN_AD 仅协调端口；无不透明网络 | 代码审阅 |
| I12 缺参报错不隐式填值 | 运行时严格校验缺失/额外字段；无默认业务数值 | joint 不可变输入、结构错误例 |

## 3. 纯函数与候选事务

- `applyCommand` 首行深拷贝输入；所有变更只在候选；异常路径直接丢弃；`joint` 对 14 种命令逐一断言输入深度相等。
- 批量命令（SELL）先全量验证存在性/价格/保护再执行；无部分成交。
- 奖励连锁任何失败（NUMERIC_LIMIT/EVENT_LIMIT/转换环）整笔回滚（joint XP 预算用例）。

## 4. 应用层安全性质

- 玩家命令成功/失败回执、序号、requestHash、业务状态同一候选提交；重放原回执不重扣、不再提交。
- `expectedRevision` 不匹配不消费 seq、不推进时间、不扣资产。
- 提交成功才发布成功更新/通知；UNKNOWN 不采纳候选。
- 旧世代排队命令不污染新世代（epoch 会话校验）。
- 监听器互不污染；监听器异常不影响提交；回调 dispatch 不同步重入。
- 查询为纯投影，全部返回独立副本；100 次查询后权威状态深度相等。

## 5. 隐藏信息

- 未发现隐藏鱼/地区/位置完全排除；普通未发现鱼仅名称/剪影/习性；记录不公开奖励基准与里程碑；对抗中仅公开 phase/progress/encounterKey；未知 ID 与未披露 ID 统一 `NOT_FOUND`。
- 前端不持有可变 `GameState`：`ReadApi` 只返回白名单副本；应用内部状态不外泄。

## 6. 诚实性检查（不得假装成功）

- 无真实 SaveRepository 时不构造可正常写资产的应用（构造函数强校验）。
- 无删除证据端口时 `requestDelete` 拒绝；不伪造 evidenceHash。
- 无广告协调器时 `BEGIN_AD` 拒绝；核心恒拒绝；不创建虚假 adRequestId。
- 离线补算未实现时 `OFFLINE_SETTLING` 如实阻断，不生成假报告、不发假奖励。
- 时钟回拨时拒绝业务写入，不补发收益。
- Node 加载 Cocos ESM 仅证明产物链一致，不声称微信/真机通过。

## 7. 历史冻结回归

- BE-006 45/45、BE-007 60/60（含 432/119 次捕获 CONS、R2 六项升级保护）在共享抽取后全过。
- BE-001/002/003/004/005/000 与双包曲线一致性回归在最终候选上执行（见 TEST_REPORT）。
- 未删除、跳过或弱化任何历史用例。

## 8. 已知不完美与待裁决（详见 ISSUE_REPORT）

- 离线恢复/报告、广告真实事务、真实存档/删除证据均按任务范围保留门禁。
- 根 `npm run typecheck` 通过独立 source tsconfig 覆盖 BE-008（避免影响 BE-002 portable 的历史 TS2742 边界）；不改历史测试源。
- `SET_POLICIES` 对“未发现隐藏 ID”的口径按“配置存在即可引用”实现，需设计方确认是否收紧。

## 9. 接管自审

- 用可挂起的保存端口观察写入进行中和不确定时的公开视图，正常命令和真实捕获均验证。
- 临界时刻的命令入口用生产状态机，真实准备结束后先买饵再作钓。正常拒绝保留已确认捕获，技术数值失败回滚未确认候选。
- 辅助应用测试端口改为报告正在观察的身份和物理 revision，生产不添加内存保存默认实现。
- 运行时只补齐 IF-008 协调，物理保存、离线检查点、微信及广告实际链路留在原门禁。 [范围及测试](TEST_REPORT.md)
