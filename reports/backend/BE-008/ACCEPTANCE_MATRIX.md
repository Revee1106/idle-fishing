# BE-008 验收矩阵

状态口径：PASS = 已真实执行并通过；GATED = 本轮按任务范围如实保留门禁（未实现真实能力，不冒充通过）；N/A = 不属本轮。

测试文件目录：`tests/backend/be-008/`。全部用例使用 RELEASE 校验的测试夹具；应用协调用例使用可控测试端口（内存 SaveRepository / 虚拟时钟 / 固定身份 / 可控广告协调器 / 可控删除证据）。

## 1. CMD-T（doc 20 §3 + 任务 §23）

| ID | 用例 | 覆盖断言 | 测试位置 | 结果 |
|---|---|---|---|---|
| CMD-T01 | WAITING 非法换装 | 拒绝；原 AttemptId/已扣饵/需求/RNG/工作保留；输入不变 | commands-fishing `CMD-T01…` | PASS |
| CMD-T02 | FIGHTING 合法换饵 | 旧尝试 CANCELLED；新尝试只扣新饵；旧鱼不入库；无 XP/保底；`lastSelectionByRegion` | commands-fishing `CMD-T02/CMD04/CMD05…` | PASS |
| CMD-T03 | 对抗中加点 | 当前 cast/plan 不变；下次抛竿使用新属性 | commands-economy `CMD-T03…` | PASS |
| CMD-T04 | 重置分支 | 无点 NO_CHANGE；金币不足拒绝；两次金币重置费用 1000→2000 且逐次扣款；一次免费重置不扣金币；AD 方法拒绝 | commands-economy `CMD-T04…`（2 例） | PASS |
| CMD-T05 | BUY 永久竿 | quantity=2 拒绝；重复 ALREADY_OWNED；余额不足；成功只扣一次且不自动装备 | commands-economy `CMD-T05…` | PASS |
| CMD-T06 | 耗饵超容量 | 整单 STOCK_LIMIT 不部分购买；广告预留下可用容量正确；合法购买成功 | commands-economy `CMD-T06…` | PASS |
| CMD-T07 | 付费地区资格 | 达成条件不自动扣款/不切换；手动解锁一次扣 50；重复 ALREADY_OWNED | commands-economy `CMD-T07…` | PASS |
| CMD-T08 | 批售保护原子性 | 含锁定鱼 confirm=false 整批拒绝；确认后按稳定 ID 各售一次；档案保留 | commands-catches `CMD-T08…` | PASS |
| CMD-T09 | 鱼缸取鱼至满仓 | WAREHOUSE_FULL；原归属不变；不自动卖旧鱼 | commands-catches `CMD-T09/T10…` | PASS |
| CMD-T10 | MOVE 兼容/空间/合法 | 水域不兼容、重量超限、空间满拒绝；合法移动唯一归属；无 XP/档案变化 | commands-catches（3 例） | PASS |
| CMD-T11 | 仓库扩容 | 跳档/降级/重复/余额不足拒绝；合法下一档容量与已持有鱼保留 | commands-economy `CMD-T11…` | PASS |
| CMD-T12 | 同 seq/hash 重试 | 原回执（不扣第二次）；同 seq 异 hash COMMAND_CONFLICT；旧 seq STALE_COMMAND；保存调用不增加 | app-protocol `CMD-T12…` | PASS |
| CMD-T13 | 旧 revision 购买 | STALE_REVISION；不消费 seq；不扣金币；重读后成功 | app-protocol `CMD-T13…` | PASS |
| CMD-T20 | 初始提交前后 | 就绪前 NOT_RUNNING 零资产；首提交后可读；默认 IDLE/未启用/默认策略；手动 START 才作钓 | app-protocol `CMD-T20…` | PASS |
| CMD-T21 | 鱼缸升级全价 | 余额 99 拒绝且归属不变；余额 100 扣 100；tankId/slot/鱼保留 | commands-catches `CMD-T21…` | PASS |
| CMD-T22 | 删除后 initialize/startNewGame | initialize 返回 DELETED 不建档；startNewGame 新 epoch/首提交/`physicalRevision="1"` | app-protocol `CMD-T22…` | PASS |
| CMD-T23 | 并发 startNewGame | 并发 BUSY；完成后 NO_CHANGE/SAVE_ALREADY_ACTIVE；仅一个新世代 | app-protocol `CMD-T23…` | PASS |
| CMD-T24 | 各门禁下 startNewGame | 冻结/损坏/不支持/初始提交不确定/INITIALIZING/BACKGROUND/OFFLINE_SETTLING 全拒绝 | app-protocol `CMD-T24…` | PASS |

## 2. TX-T04

| ID | 用例 | 覆盖断言 | 测试位置 | 结果 |
|---|---|---|---|---|
| TX-T04a | PENDING 移入合法鱼缸后 RESUME | 一条实际鱼；XP/图鉴/纪录无二次奖励；恢复 PREPARING | commands-catches `TX-T04…` | PASS |
| TX-T04b | PENDING 出售后 RESUME | 金币入账；保持暂停；无二次捕获奖励 | commands-catches `CMD15 selling the pending…` | PASS |

## 3. Q-T（doc 20 + 任务 §24）

| ID | 用例 | 覆盖断言 | 测试位置 | 结果 |
|---|---|---|---|---|
| Q-T01 | 连续 100 次查询 | 权威状态/资产/revision 深度相等；返回副本可变异但回读不变（RNG 间接由整状态深度相等覆盖） | queries `Q-T01…` | PASS |
| Q-T02 | 隐藏鱼/锁定巨物/失败 | 不披露 ID/重量/档/概率/保底；未发现隐藏鱼无图鉴；失败后仍无成功图鉴 | queries `Q-T02…`（2 例） | PASS |
| Q-T03 | 分页 limit=2 | 多页稳定无重复遗漏；过滤/排序/编码/limit 拒绝；旧 revision STALE_REVISION；BigInt 售价与并列排序 | queries `Q-T03…`（3 例） | PASS |
| Q-T04 | 档案裁剪边界 | 有引用档案永久可读；裁剪后普通已售档案 NOT_FOUND；真实裁剪机制留 IF-009 | queries `Q-T04…` | PASS（机制 GATED→IF-009） |

## 4. APP-T（任务 §24）

| ID | 用例 | 覆盖断言 | 测试位置 | 结果 |
|---|---|---|---|---|
| APP-T01 | 运行态/持久化通知 | `RUNNING/BACKGROUND/OFFLINE_SETTLING/FROZEN→READY/DELETED` 更新携带真实 revision；FROZEN 更新不虚增 | app-lifecycle `APP-T01…` | PASS（OFFLINE_SETTLING→RUNNING GATED→IF-009） |
| APP-T02 | 溢出与提交门禁 | 在线自动溢出仅在 commit 成功后经 `ApplicationUpdate.notices`；命令溢出随回执；订阅不重复；FAILED/UNCERTAIN 不发成功提示 | app-lifecycle `APP-T02…`（2 例） | PASS |
| APP-T03 | 离线溢出汇总 | `OfflineReport.acc.baitOverflow` 精确展示、不重算不发奖；真实检查点恢复 GATED→IF-009 | app-lifecycle `APP-T03…` | PASS（恢复 GATED） |
| APP-T04 | 订阅协议 | 幂等退订；异常隔离；退订后（模拟销毁）无推送；回调 dispatch 异步入队无同步重入 | app-lifecycle `APP-T04…` | PASS |

## 5. 任务 §25 关键联合测试

| 项 | 测试位置 | 结果 |
|---|---|---|
| 完整 EngineApi 类型约束 | joint `the full EngineApi…` + node-consumer/cocos-consumer | PASS |
| 完整 ApplicationApi/ReadApi 正式签名 | 同上 + consumers | PASS |
| 真实结算、真实购买、真实移动及继续钓鱼闭环 | joint `a real settlement…` | PASS |
| 同刻捕获与玩家停止/换装的正确顺序 | joint `a same-instant catch…` | PASS |
| 非法换装保留原等待工作及 RNG | commands-fishing CMD-T01 | PASS |
| 旧 seq 及旧 revision 零重复收益 | app-protocol T12/T13 + joint 末例 | PASS |
| 失败回执幂等 | app-protocol `a failure receipt…` | PASS |
| 正常业务拒绝保留之前时间推进收益 | joint `a normal business rejection…` | PASS |
| 命令 goldDelta 不混入推进收益 | joint `CommandReply.goldDelta…` | PASS |
| 并发命令严格 FIFO | app-protocol `concurrent commands…` | PASS |
| 旧世代排队命令拒绝 | app-protocol `an old-generation…` | PASS |
| 提交失败/不确定冻结 | app-protocol（FAILED/UNCERTAIN）+ joint | PASS |
| 查询及回执深度引用隔离 | queries Q-T01 + joint `a replayed receipt…` | PASS |
| 多监听器相互隔离 | app-lifecycle APP-T04 | PASS |
| 手动出售与自动出售离线广告口径分离 | joint `manual sales never count…` | PASS |
| 非捕获成就不能冒用旧捕获事实 | joint `a non-capture achievement…` | PASS |
| 多来源 XP 共享单事务累计升级保护 | joint `multiple XP reward sources…` | PASS |
| 命令奖励失败整笔回滚 | joint `multiple XP…`（NUMERIC_LIMIT 回滚） | PASS |
| 水族馆极大 Nat 空间累计 | joint `the aquarium accumulates huge Nat…` | PASS |
| 未披露内容直接 ID 探测及分页泄漏 | joint `undisclosed ids…` + queries Q-T02 | PASS |
| 完整不可变输入 | joint `every command leaves its input…` | PASS |

## 6. 任务 §23 其他明确项

| 项 | 覆盖 | 结果 |
|---|---|---|
| 非法换装不取消 | commands-fishing CMD-T01 | PASS |
| 合法换装只扣新饵 | commands-fishing CMD-T02 | PASS |
| 对抗中属性分配不改变旧 cast | commands-economy CMD-T03 | PASS |
| 金币重置递增及重复命令防扣 | commands-economy CMD-T04 + app-protocol T12 | PASS |
| 永久装备购买数量限制 | commands-economy CMD-T05 | PASS |
| 库存广告预留 | commands-economy CMD-T06 | PASS |
| 付费地区只手动解锁 | commands-economy CMD-T07 | PASS |
| 保护鱼批售原子性 | commands-catches CMD-T08 | PASS |
| 满仓不允许手动移动 | commands-catches CMD-T09 | PASS |
| 水族馆兼容及空间 | commands-catches CMD-T10/CMD18 + joint huge Nat | PASS |
| 扩容不能跳档 | commands-economy CMD-T11/CMD13 | PASS |
| 同 seq/hash 原回执 | app-protocol CMD-T12 | PASS |
| 同 seq 异 hash 冲突 | app-protocol CMD-T12 | PASS |
| 旧 revision 不消费 seq | app-protocol CMD-T13 | PASS |
| TX-T04 真实 MOVE/SELL PENDING + RESUME 不重复奖励 | commands-catches 2 例 | PASS |
| CMD-T20/T22-24 应用门禁与协调端口 | app-protocol 4 组用例 | PASS |
| CMD-T04 广告重置分支 | 命令拒绝 AD 方法；真实广告重置 GATED→IF-010 | GATED |
| CMD19 BEGIN_AD | 无协调器拒绝且不伪造；有协调器只交接、不改资产；活动请求/配额/回调 GATED→IF-010 | PASS（协议）/GATED（真实广告） |

## 7. 任务 §26 构建与消费

| 项 | 命令 | 结果 |
|---|---|---|
| 源码类型检查 | `tsc -p tests/backend/be-008/tsconfig.source.json` | PASS |
| NodeNext 声明消费 | `tsc -p tests/backend/be-008/tsconfig.node-consumer.json` | PASS |
| Cocos Bundler 声明消费 | `tsc -p tests/backend/be-008/tsconfig.cocos-consumer.json` | PASS |
| Node dist | dist-consumer `nodeDist=PASS` | PASS |
| Node 加载 Cocos ESM 的业务链 | dist-consumer `cocosEsmLoadedByNode=PASS`（deepEqual） | PASS |
| 完整业务源码单一维护 | 无源码复制；Cocos 仅产物改写 | PASS |

## 8. 任务 §27 完整联合回归

| 命令 | 结果 |
|---|---|
| `npm run verify:be001` | PASS（199/199） |
| `npm run verify:be002` | PASS（155/155 + Node CLI/便携验收） |
| `npm run verify:be003` | PASS（40/40） |
| `npm run verify:be004` | PASS（64/64 + 正式 M05 sidecar） |
| `npm run verify:be005` | PASS（25/25） |
| `npm run verify:be006` | PASS（45/45） |
| `npm run verify:be007` | PASS（60/60，保留 432/119 次捕获 CONS 与 R2 六项升级保护） |
| `npm run verify:be008` | PASS（137/137 + 双产物消费链；含 R1 17 项与 R2 12 项） |
| `npm run verify` | PASS（BE-000 82/82） |
| `npm run typecheck` / `build:cocos` / `typecheck:cocos` | PASS |
| `node --test tests/integration/curve-consistency.test.ts` | PASS（双包 6/6） |

## 9. 明确未覆盖（如实保留）

- SAVE-T06、SAVE-T09—T15 的真实物理证据、LIFE/CLOCK/VER 完整门禁：IF-009（本轮仅以可控端口验证协调行为）。
- AD-T01—T08 真实广告事务：IF-010。
- 微信真机、性能、正式内容：后续工作包。
- 结论只证明 Node/Cocos-ESM 下的正式应用协议与既有冻结回归；不冒充微信平台验收。

## 10. 接管后补充验收

| 用例 | 状态 | 实际证据 |
|---|---|---|
| TA-01/02 | PASS | 买装备与首次捕获的提交挂起时，ReadApi 仍展示原余额、鱼获、经验及序号。确认后才采纳，不确定保持冻结 |
| TA-03/09 | PASS | 调用者变更原信封不影响已入队命令，同次 dispatch 先确认真实捕获，随后业务拒绝可幂等重放 |
| TA-04/08/14 | PASS | 逆向墙钟不锁非法离线目标，换装不绕过时钟或存储暂停，实验配置在 RELEASE 首次存储访问前被拒绝 |
| TA-05/06/12 | PASS | 未披露地区、特殊竿和策略物种与未知 ID 同结果。游标须为规范编码且排序键匹配 |
| TA-07/13 | PASS | 实际分笔金币事实触发中间 EQ 资格。在准备结束同刻先完成玩家购买并再开下一竿 |
| TA-10/11/15 | PASS | 删除结果不确定冻结，陈旧证据不能签发挑战。命令经验预算超限时无提交、无回执序号消费、无资产变化 |

原有 93 项历史测试保留。 [接管用例完整日志](evidence/final/targeted-final.txt) · [全量回归](TEST_REPORT.md)

## 11. R1 定点整改验收（2026-12-04）

红测证据：[red-before-fix.txt](evidence-r1/red-before-fix.txt)。绿测与回归：[green-after-fix.txt](evidence-r1/green-after-fix.txt) · [full-regression.txt](evidence-r1/full-regression.txt)。详见 [R1_REMEDIATION.md](R1_REMEDIATION.md)。

### R1-01 重复初始化/恢复入口不回退正常业务进度

| ID | 用例 | 必须断言 | 结果 |
|---|---|---|---|
| R1-01A | 健康 RUNNING/READY 重复 `initialize()` | 返回实时状态；不 load、不 adopt、不新建世代、不重置锚点、不发通知；并发仍共享单任务 | PASS |
| R1-01B | 已发布未落盘普通进度后重复 `initialize()` | phase/progress/fishingMs/金币/revision 保留；后续时钟继续累计 | PASS |
| R1-01C | 健康实例误调 `recoverSave(STANDARD)` | `FAILED/CONCURRENT_RECOVERY_STATE_CHANGED`；不调用仓库、不改状态、不发通知 | PASS |
| R1-01D | 真实冻结（`SAVE_IO`）合法恢复 | `RECOVERED_VALID` 后 READY/RUNNING，命令恢复执行 | PASS |
| R1-01E | 首提交不确定后重复 `initialize()` | 保持 ERROR；不 reload、不新建世代；`recoverSave` 携带同世代 `initialCommitState` 成功 | PASS |
| R1-01F | DELETED 后 `initialize()` | 仍返回 DELETED；不读取旧 VALID 槽、不复活世代 | PASS |
| R1-01G | 并发 `initialize()` | 共享同一 Promise、单次 load、相同结果 | PASS |

### R1-02 公开写入口隐藏 ID 探测

| ID | 用例 | 必须断言 | 结果 |
|---|---|---|---|
| R1-02A | 隐藏地区 / 隐藏位置 / 未获得特殊竿 vs 未知 ID（CHANGE_SELECTION、CHANGE_REGION、UNLOCK_REGION） | 完整公开结果 deepEqual、统一 NOT_FOUND，无 detail/field 差异 | PASS |
| R1-02B | 失败隐藏探测 | 不取消尝试、不扣饵、不改 RNG；原等待继续推进 | PASS |
| R1-02C | 已发现地区 / 已获得特殊竿 | 正常换区/装备；普通未拥有装备仍 `NOT_OWNED` | PASS |
| 既有 | TA-12 策略隐藏鱼、Q-T02 查询防泄漏 | 保持通过 | PASS |

### R1-03 广告可用性投影

| ID | 用例 | 必须断言 | 结果 |
|---|---|---|---|
| R1-03A | 无 AdCoordinator | 所有目标 `available=false`，`BEGIN_AD` 返回 `AD_UNAVAILABLE` | PASS |
| R1-03B | 显式不可用能力协调器 | 查询与命令一致 `AD_UNAVAILABLE`；`beginAd` 未被调用 | PASS |
| R1-03C | 合法测试能力 | SPEED/EXTENSION 可用、RESET 无点数 `AD_UNAVAILABLE`、`BEGIN_AD` 协议交接 | PASS |
| R1-03D | BACKGROUND / OFFLINE_SETTLING / FROZEN | 不显示可执行广告（`NOT_RUNNING`） | PASS |
| R1-03E | 业务资格不足 | 保持真实原因（无点数 `AD_UNAVAILABLE`、配额满 `AD_LIMIT`） | PASS |
| R1-03F | 未解锁/不可正常取得的高级饵 | 预览与命令 `AD_UNAVAILABLE`；`beginAd` 前拒绝；合法饵只验证协议 | PASS |
| R1-03G | 库存满 / 配额满 / 活动请求 | `STOCK_LIMIT` / `AD_LIMIT` / `AD_IN_PROGRESS` | PASS |
| R1-03H | 连续 100 次 ad 查询 | 权威状态深度相等；无资产/配额/RNG/保存变化 | PASS |

R1 后 BE-008 测试总数：125/125（原 108 项业务断言全部保留，新增 R1 17 项）。

## 12. R2 最终定点整改验收（2026-12-04）

红测：[red-before-fix.txt](evidence-r2/red-before-fix.txt)。绿测与回归：[green-after-fix.txt](evidence-r2/green-after-fix.txt) · [full-regression.txt](evidence-r2/full-regression.txt)。详见 [R2_REMEDIATION.md](R2_REMEDIATION.md)。

### R2-01 广告查询与命令共用完整业务资格

| ID | 用例 | 必须断言 | 结果 |
|---|---|---|---|
| R2-01A | RESET 无已分配点 | 查询 `AD_UNAVAILABLE`；命令同 code；`beginAd` 0 次 | PASS |
| R2-01B | SPEED 当日配额满 | 查询/命令 `AD_LIMIT`；`beginAd` 0 次 | PASS |
| R2-01C | EXTENSION 无剩余空间 | 查询/命令 `AD_UNAVAILABLE`；`beginAd` 0 次 | PASS |
| R2-01D | BAIT 共享日配额满 | 查询/命令 `AD_LIMIT`；`beginAd` 0 次 | PASS |
| R2-01E | GOLD 锁定奖励为 0 | 不展示且命令 `AD_UNAVAILABLE`；`beginAd` 0 次 | PASS |
| R2-01F | GOLD 已领取/过期/不存在 | `ALREADY_CLAIMED`/`AD_EXPIRED`/`NOT_FOUND` | PASS |
| R2-01G | 五类合法目标 | 预览可用；协议交接各返回独立 `adRequestId`；revision 不变 | PASS |
| R2-01H | 业务拒绝回执协议 | seq 消费、幂等重放、revision 不变、无伪造请求 | PASS |
| R2-01I | 活动广告请求 | 查询/命令 `AD_IN_PROGRESS`；`beginAd` 0 次 | PASS |
| 既有 | R1-03A—H、平台能力与时序门禁 | 全部保留通过 | PASS |

### R2-02 无活动状态的 FROZEN 初始化门禁

| ID | 用例 | 必须断言 | 结果 |
|---|---|---|---|
| R2-02A/B | 无状态 FROZEN 后重复 initialize（load 改 VALID/EMPTY） | 保持 ERROR/FROZEN；不 reload、不 adopt、不建档、无通知 | PASS |
| R2-02C | CORRUPT / UNSUPPORTED / 首次 load IO 失败 | 重复 initialize 全部保持冻结 | PASS |
| R2-02D | 冻结诊断保真 | `reason/confirmedFloor/backupRevision/corruptMarkerPreview` 深度不变；错误 confirm token 不入仓库 | PASS |
| R2-02E | 合法 recoverSave | 正确 token 透传 `CONFIRM_CORRUPT_MARKER`；STANDARD `RECOVERED_VALID` 后恢复读写 | PASS |
| 既有 | R1-01A—G、CMD-T22/T23 | 健康实例与首提交/DELETED 行为全部保留 | PASS |

R2 后 BE-008 测试总数：137/137（原 125 项业务断言全部保留，新增 R2 12 项）。
