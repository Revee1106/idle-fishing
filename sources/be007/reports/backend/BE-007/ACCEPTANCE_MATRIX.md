# BE-007 验收矩阵

- 运行环境：Windows x64，Node v24.20.0，npm 11.4.2，TypeScript 5.9.3。
- 初始候选 33/33。R1 修复及正式回归见 [整改报告](R1_REMEDIATION.md)。
- 所有测试使用正式 `settleAttempt` 与 `createProductionFishingEngine`，未注入测试结算器。

## 1. 结算、收藏与纪录（A）

| 验收 | 结果 | 实测口径与证据 |
|---|---|---|
| 正式 settleAttempt / 终止事实校验 | PASS | 成功/失败/空竿/替代四类终止事实；缺计划、首失败节点不符、物理必败冒充成功、CANCELLED/缺 outcome 均拒绝（`settle-core.test.ts`、`boundary.test.ts`） |
| AttemptId 幂等与终止水位 | PASS | 重复 `seq <= lastTerminalAttemptSeq` 返回 STALE_COMMAND；未知 ID NOT_FOUND；输入不变；裁剪后仍拒绝（`settle-core.test.ts`、`records.test.ts` TX-T09） |
| 结算前事实快照 | PASS | flags 由结算前统计/纪录判定；事件资格使用同一快照（成功/平纪录测试） |
| CatchArchive / FishInstance / CatchFlags | PASS | 档案含捕获前后环境、锁定 cast、rarityAtCatch、flags；持有实例字段一致 |
| 全局及地区鱼种统计 | PASS | count/weightG/firstFishId/firstAt/min/max/colors/regions/positions/baits/dayPhases/weatherIds 更新 |
| 五类纪录 scope 与真实历史 | PASS | 首次 MIN/MAX 双历史、严格刷新追加、平纪录只加 ties、历史引用实际档案 |
| M07 经验接入 | PASS | SUCCESS 使用 xpSettlement；FAILURE 使用真实首失败节点；物理必败 0 XP；XP 经 grantXp 逐级升级 |
| 普通纪录奖励基准 | PASS | 首捕建立 baseline；未跨阈值仅刷新实际纪录不发纪录 XP；跨阈值才更新 baseline |
| 首次及重量里程碑 | PASS | 首次鱼种/地区/特殊色；LARGE/GIANT/RECORD 逐档补齐；一次性键不重复 |

## 2. 事件、保底与奖励（B）

| 验收 | 结果 | 实测口径与证据 |
|---|---|---|
| REPLACEMENT 真实奖励 | PASS | 锁定事件结算发奖一次；永久 claimKey；不再消耗鱼种/个体/捕获随机流 |
| EXTRA/DISCOVERY 事件 | PASS | 有效尝试才触发；空竿、物理必败、取消不触发；每个候选一次 personal-event U |
| 统一结算前资格快照 | PASS | 前一候选命中不改变同批其他候选资格；claim 预筛使用快照 |
| 概率封顶与正式随机流 | PASS | 总和超过 extraCap 同比缩放；固定 U 下命中集合与缩放后概率一致；消耗次数精确 |
| 软保底 | PASS | 默认仅成功；合法非成功需白名单和明确 OUTCOME；每 pityId 最多一次，目标取得归零（EVENT-T02） |
| RewardDef 全部类型 | PASS | GOLD/XP/BAIT/EQUIPMENT/DISCOVERY/COSMETIC 全部实测 |
| 鱼饵容量与广告预留 | PASS | 上限−库存−预留；实发/溢出通知；实发 0 仍消费一次性键（TX-T19） |
| 重复装备转换 | PASS | duplicateRewardId 转换；所有权不重复；转换链有环时 EVENT_LIMIT |
| 一次性奖励键 | PASS | `['event',claim]`、`['firstSpecies',id]` 等永久去重 |
| FIFO 奖励队列 | PASS | FIFO 保存每个事件的中间事实；100→150 的金币 EQ、逐级升级及 XP/金币成就链实测 |
| XP 发放与逐级升级 | PASS | 多级扣除精确需求，unspent/totalPointsGranted 同步。所有 XP 来源共享同一结算升级预算，累计超限整笔返回 NUMERIC_LIMIT。R2-01A～F 验证边界、FIFO 轨迹、正式 advanceUntil 回滚与独立结算预算。 [R2](R2_REMEDIATION.md) |
| 成就、发现、阶段成就 | PASS | 阶段不跳级；发现写日志、解锁地区/位置；隐藏/重复不发 |
| 奖励环及 maxEventSteps | PASS | 越界整笔 EVENT_LIMIT，输入不变（`events.test.ts`） |

## 3. 鱼获归属、经济与联合验收（C）

| 验收 | 结果 | 实测口径与证据 |
|---|---|---|
| retain/sell 规则 | PASS | manualLocked/retain 优先；显式 sell 直接出售；改保留规则不追溯 |
| STOP / SELL_NEW / SMART_SELL | PASS | 全矩阵含受保护/未保护、有/无旧候选 |
| 新旧鱼统一排序 | PASS | 当前售价 BigInt 升序→捕获时间→UTF-16 ID；TX-T16/T17 |
| PENDING 唯一性与暂停 | PASS | 唯一 PENDING；PAUSED/PREPARING/PENDING_FISH；mustCommit=true；第二 pending 拒绝 |
| 当前版本售价 | PASS | 锁定旧 cast + 当前版本定价，售价取当前 baseGold |
| BigInt 金币流水 | PASS | balanceAfter/goldIn/goldOut/autoSale origin+fishId；裁剪后余额基准仍正确 |
| 离线收入、耗饵及奖励归属 | PASS | TX-T13：新鱼即时自动售计入 newFishAutoSaleGold；旧鱼清仓不计；goldIn/XP/等级/发现/成就归会话 |
| 历史流水与结算裁剪 | PASS | maxLedgerEntries / maxRecentSettlements；终止水位不受裁剪影响 |
| mustCommit | PASS | 首次/纪录/特殊色/一次性奖励/发现/成就/特殊竿/PENDING 为 true；普通平纪录成功为 false |
| PREPARING | PASS | 结算只返回完整 PREPARING 或 PAUSED；准备完成才允许下一轮扣饵 |
| 正式状态机 + 真实结算 | PASS | `engine-chain.test.ts`：CASTING→WAITING→FIGHTING→PREPARING→下一轮 CASTING |
| 八小时 CONS | PASS | CONS-T01 一次/分钟/随机/预算 1 分片一致；CONS-T02 在线/离线一致（432 次捕获） |
| 全部联合回归 | PASS | 见 `TEST_REPORT.md` |

## 4. 归档用例编号对照

| 编号 | 状态 | 覆盖说明 |
|---|---|---|
| TX-T01 | PASS | 满仓 STOP + 受保护新鱼 → 唯一 PENDING，奖励一次 |
| TX-T02 | PASS | SMART + 受保护新鱼 → 稳定 ID 最小旧鱼出售，新鱼入库 |
| TX-T03 | PASS | retain 与 sell 同匹配 → retain 优先，不追溯出售 |
| TX-T04 | PASS（结算侧） | PENDING 移入鱼缸后 RESUME 不二次发奖；`MOVE_FISH` 命令本体属 IF-008 |
| TX-T05/T06 | PASS（正式结算） | 实际自动售 100；购 4 扣 80 再扣 1；deadline 同刻只结算，不补货或开始新尝试 |
| TX-T07/T08 | PASS（BE-006 继承） | FREE 回退、结构不适配由 `verify:be006` 复跑验证 |
| TX-T09 | PASS | 重复结算与裁剪后重复请求均被终止水位拒绝 |
| TX-T10 | PASS（正式结算） | 成就发 XP 升级，等级成就发金币，下一轮实际补货、扣饵并开杆 |
| TX-T11 | PASS | maxEventSteps/转换环整笔 EVENT_LIMIT |
| TX-T12 | PASS | 平纪录只 ties+1；+1g 写实际纪录但不达 XP 门槛 |
| TX-T13 | PASS | 离线扣饵归属前时段；新鱼即时售归本报告；旧鱼清仓不计 |
| TX-T14 | PASS（正式结算） | 第 6h 实际升到 12h 永久档，本会话原 8h deadline 保持 |
| TX-T15 | PASS（正式结算） | 14h 向量由满仓 PENDING 实际触发：3h 做工、5h 暂停、6h 额度外 |
| TX-T16 | PASS | 新鱼 2/旧鱼 10 与 10/2 两种价格顺序 |
| TX-T17 | PASS | 先较早、同刻按稳定 ID |
| TX-T18 | PASS | 手锁/retain/未保护旧鱼矩阵与无候选 PENDING |
| TX-T19 | PASS（结算侧） | 上限 10、已有 7、预留 2、奖励 5 → 实发 1/溢出 4；真实广告成功/取消属 IF-010 |
| EVENT-T01 | PASS | 封顶缩放、每候选一次 U、多个命中、替代互斥 |
| EVENT-T02 | PASS | 软保底累计/关闭/物理必败不累计 |
| CONS-T01 | PASS | 8h、432 次捕获，547/1325/8913 分片一致 |
| CONS-T02 | PASS | 8h 在线/离线结算状态一致，会话归因单独断言 |
| R1 综合 CONS | PASS | 119 次成功，真实个人事件、保底 1→2→0、两项成就、57 特殊色、111 新鱼售出、6 旧鱼清仓和 30 次补货；五种模式完整业务状态一致 |

## 5. 产物与消费

| 验收 | 结果 | 证据 |
|---|---|---|
| NodeNext 声明消费 | PASS | `tsc -p tests/backend/be-007/tsconfig.node-consumer.json` |
| Cocos Bundler 声明消费 | PASS | `tsc -p tests/backend/be-007/tsconfig.cocos-consumer.json` |
| Node dist 正式闭环 | PASS | `node tests/backend/be-007/dist-consumer.mjs` |
| Node 加载 Cocos ESM | PASS | 同上，`cocosEsmLoadedByNode: PASS` |
| 结算 RNG 契约 | PASS | 替代不消耗捕获流；EXTRA 精确消耗 personal-event |
