# IF-008 → 前端（Gemini 前端执行者）交接

- 范围：正式 `ApplicationApi` / `ReadApi` 公开消费方式。
- 前置：BE-008 候选提交（见 IMPLEMENTATION_REPORT 的最终 SHA）。
- 本交接不代表真实存档/广告/微信真机已经验收。

## 1. 正式 import 路径

```ts
// Node / 测试
import {
  createGameApplication, type GameApplicationOptions, type AdCoordinator, type DeleteEvidencePort,
} from '@idle-fishing/game-application';
import { createProductionFishingEngine, initializeState } from '@idle-fishing/game-core/engine';

// Cocos（构建产物声明消费；运行时不得出现裸包名）
import { createGameApplication } from '.../packages/game-application/dist/cocos/index.mjs';
import { createProductionFishingEngine } from '.../packages/game-core/dist/cocos/engine/index.mjs';
```

业务类型一律来自 `@idle-fishing/contracts`；禁止复制或自建业务类型。

## 2. 装配（必需依赖，缺一不可）

```ts
const app = createGameApplication({
  versions,                 // 已激活当前包、并注册全部存档引用版本的 VersionResolver
  engine: createProductionFishingEngine(), // 唯一正式引擎；不得注入测试结算器
  save,                     // SaveRepository（IF-009 提供真实三槽实现）
  clock,                    // ClockProvider（设备 UTC 毫秒 + 前台单调）
  identity,                 // IdentityProvider（本地非账号 ID 与 32 位种子）
  storageDomain: 'local.main', // 删除挑战绑定域
  ad,                       // 可选 AdCoordinator（IF-010 提供）
  deleteEvidence,           // 可选 DeleteEvidencePort（IF-009 提供）
  lifecycle,                // 可选 LifecycleProvider（微信 onShow/onHide）
  telemetry,                // 可选诊断
});
const init = await app.initialize();
```

约束：
- 缺少 `versions/engine/save/clock/identity/storageDomain` 时构造函数直接抛错；不存在默认成功保存器或默认广告能力。
- 应用层不会读取 `Date.now`、不分配 seq、不直接改 `GameState`。
- `initialize()` 共享正在进行的 Promise；完成后再次调用是**幂等状态读取**（R1-01/R2-02）：健康 RUNNING/BACKGROUND/OFFLINE_SETTLING 直接返回当前状态与真实 revision，不重新读取存档、不覆盖已发布进度、不重置时钟锚点、不重复通知；`DELETED` 重复调用仍只报告 `DELETED`；首提交未确认时保持 `ERROR` 并等待 `recoverSave`；**无活动存档的 FROZEN/CORRUPT/UNSUPPORTED/IO 冻结**同样保持 `ERROR/FROZEN`，不重新 load、不采纳旧快照、不新建世代，恢复仅经 `recoverSave`。前端用 `read.persistence()` 读取完整冻结诊断（reason/confirmedFloor/backupRevision/corruptMarkerPreview）。

## 3. 运行状态（RunState）

`INITIALIZING / MIGRATING / OFFLINE_SETTLING / RUNNING / BACKGROUND / RECOVERING / DELETED / ERROR`

- 只有 `RUNNING` 且 `read.persistence().status === 'READY'` 时 `dispatch/tick` 才被接受。
- `onHide()` 推进到当前后创建离线会话并以 `BACKGROUND` 发布；`onShow()` 锁定离线目标并进入 `OFFLINE_SETTLING`。
- **本轮离线补算、报告生成与检查点恢复属于 IF-009**：`OFFLINE_SETTLING` 会如实保持门禁（业务命令返回 `NOT_RUNNING`），不会假装恢复成功。
- `DELETED` 后必须由玩家显式 `startNewGame()`；`initialize()` 不会自动建档。

## 4. 命令序号与幂等

```ts
const meta = app.read.commandMetadata(); // { revision, nextSeq, runState }
const reply = await app.dispatch({
  seq: meta.nextSeq,             // Nat 字符串，首条 "1"，严格递增
  expectedRevision: meta.revision,
  command: { type: 'START_FISHING' },
});
```

协议要点（详见 doc 17 §1/§12）：
- `seq < last` → `STALE_COMMAND`；`seq === last` 且 requestHash 相同 → 返回**已保存的原始回执**（不推进时间、不重扣）；hash 不同 → `COMMAND_CONFLICT`；跳号 → `INVALID_ARGUMENT`。
- `expectedRevision !== 当前业务 revision` → `STALE_REVISION`，**不消费 seq**；重新读 `commandMetadata()` 后重发。
- 命令自身成功但需推进时间的，先按合法时钟推进再执行；业务拒绝保留推进结果并消费 seq；失败回执同样被持久化并可幂等重放。
- `reply.goldDelta` 只含该命令直接造成的净金币变化（含命令内自动补货与命令连锁奖励，不含时间推进收益）。
- `reply.baitOverflow` 是玩家命令触发的鱼饵溢出提示；消费后 UI 只读展示，不得再次入账。

## 5. 订阅与通知

```ts
const unsubscribe = app.subscribe((update) => {
  // update = { revision, runState, persistence, reasons, notices? }
});
unsubscribe(); // 幂等；组件销毁必须调用
```

- `reasons`: `STATE_CHANGED` / `RUN_STATE_CHANGED` / `PERSISTENCE_CHANGED` / `NOTICE_PUBLISHED`。
- `runState` 或 `persistence` 变化时即使业务 `revision` 不变也会通知；`revision` 永远是真实业务 revision，不会虚增。
- 在线自动挂机 `BAIT_REWARD_OVERFLOW` 仅在提交成功后经 `update.notices` 到达；回执与订阅不会重复通知同一奖励。
- 监听器互相隔离；回调中如需发命令必须调用 `dispatch()`（自动异步入队），不得同步重入。
- UI 收到通知后统一重读 `ReadApi` 投影，不要自己推导业务数值。

## 6. ReadApi（全部方法）

```ts
app.read.persistence();      // PersistenceView（只读诊断）
app.read.commandMetadata();  // { revision, nextSeq, runState }
app.read.player();           // 等级/XP/属性/金币/离线额度/重置报价
app.read.fishing();          // phase/pausedFrom/pauseReason/selection/preferred/progress/enabled/encounterKey
app.read.policies();         // 当前策略副本
app.read.inventory();        // 拥有竿线拟饵、饵库存、仓库tier/容量/数量、pending
app.read.fish(req);          // 分页持有鱼（owner/species/rarity/grade/color 筛选）
app.read.fishArchive(id);    // archiveId 或规范 fishId 映射
app.read.regions();          // 地区/位置/准入原因
app.read.offers();           // 商店（owned/eligible/canAfford）
app.read.encyclopedia(req);  // 图鉴（未发现仅名称/剪影习性）
app.read.records(req);       // 纪录（不公开 rewardBaselineG/里程碑）
app.read.recordHistory(req); // 指定 scope 的真实历史
app.read.achievements();     // 普通或已完成隐藏成就（简单阈值才给 progress）
app.read.discoveries();      // 已取得发现（id/logKey/at）
app.read.tanks();            // 鱼缸占用（与 MOVE_FISH 同一空间算法）
app.read.tankCatalog();      // 鱼缸目录公开字段
app.read.reports(req);       // 已完成离线报告（只读，不重算收益）
app.read.statistics();       // 生涯聚合
app.read.adOptions();        // 广告可执行资格预览（= 运行态 + 平台能力 + 业务资格；不占额度、不发奖）
app.read.adStatus();         // 当前请求状态（不返凭证）
app.read.admission(selection); // 正式 M02 公开准入
app.read.equipmentCatalog(); // 装备目录（隐藏未获得特殊竿不展示）
```

查询为同步纯读取：不读时钟、不消费随机、不存档、不改 revision；返回对象均为独立白名单副本。

## 7. 分页

```ts
const page = app.read.fish({ limit: 20, sort: 'PRICE_DESC' });
if (!page.ok) return showError(page.error);
page.data = { items, nextCursor?, revision, total };
```

- `limit ∈ [1, config.inventory.maxPageSize]`（当前测试内容为 50）。
- 翻页时把上一页 `nextCursor` 原样传回；过滤/排序/查询类型/revision 任一变化都会拒绝：`INVALID_ARGUMENT`（过滤/排序/编码）或 `STALE_REVISION`（revision 已变化，必须回第一页）。
- 游标是不透明 base64url JSON，禁止自行解析、拼接或跨查询复用。

## 8. 错误码（前端处理口径）

- 参数/权限：`INVALID_ARGUMENT/NOT_FOUND/LOCKED/NOT_OWNED/ALREADY_OWNED/NO_CHANGE/UNSUPPORTED_FEATURE`。
- 资产/准入：`INSUFFICIENT_GOLD/INSUFFICIENT_POINTS/INVALID_SELECTION/LINE_TOO_SHORT/CAST_TOO_FAR/DEPTH_TOO_DEEP/NO_BAIT/STOCK_LIMIT/WAREHOUSE_FULL/FISH_PROTECTED/PENDING_FISH/TANK_INCOMPATIBLE/TANK_FULL/NO_TANK_SLOT/NOT_NEXT_TIER`。
- 指令：`NOT_RUNNING/BUSY/STALE_REVISION/STALE_COMMAND/COMMAND_CONFLICT`（`BUSY` 可稍后重试；`STALE_REVISION` 重新读 revision 换新 seq）。
- 广告：`AD_UNAVAILABLE/AD_LIMIT/AD_EXPIRED/AD_IN_PROGRESS/ALREADY_CLAIMED`（IF-010 落地真实发奖后按 19 处理）。
- 技术：`CLOCK_ERROR/CONFIG_INVALID/VERSION_UNSUPPORTED/SAVE_CORRUPT/SAVE_IO/SAVE_UNCERTAIN/MIGRATION_FAILED/NUMERIC_LIMIT/EVENT_LIMIT/INVARIANT_VIOLATION`（冻结时展示恢复界面，不再重试资产命令）。
- 确认：`CONFIRM_REQUIRED`（出售保护鱼需 `confirmProtected=true`；删除需重新 `requestDelete()`）。

`detail` 仅用于诊断，不作为 UI 文案。

## 9. 隐藏信息与防泄漏

- 未发现隐藏鱼/地区完全不出现；普通未发现鱼只给 `nameKey`、剪影与允许的 `hintKeys`，`stats` 缺省。
- 未知 ID 与未披露隐藏 ID 在查询与准入中统一返回 `NOT_FOUND`，不可用于枚举。
- 对抗中只暴露 `phase/progress/encounterKey`；不返回 `PlannedFish`、`FightPlan`、概率、隐藏保底。

## 10. 可实际消费的测试应用装配示例

`tests/backend/be-008/fixtures.ts` 提供 RELEASE 校验测试配置与可控测试端口（`MemorySave` / `FakeClock` / `FakeIdentity` / `FakeEvidence` / `FakeAdCoordinator`）。测试内容不得进入正式配置。

```ts
const app = createGameApplication({
  versions: myVersionResolver, engine: createProductionFishingEngine(),
  save: testSave, clock: testClock, identity: testIdentity,
  storageDomain: 'test.domain', ad: testAd, deleteEvidence: testEvidence,
});
await app.initialize();
```

## 11. 尚未完成的门禁（不得在前端假装通过）

- 真实三槽存档/扫描/恢复/迁移/删除物理证据：IF-009。
- 离线补算与报告生成（APP-T03 检查点）：IF-009。
- 真实广告请求/回调/发奖：IF-010；`BEGIN_AD` 与 `adOptions` 使用**同一份**同步业务资格（SPEED 倍率/配额、EXTENSION 剩余空间/配额、RESET 已分配点/配额、GOLD 存在/未领/未过期/正奖励、BAIT 解锁/渠道/库存/共享配额）。不满足时两者返回相同原因且不会调用协调器；无协调器/`isAvailable(target)=false` 时为 `AD_UNAVAILABLE`。
- `adOptions().available` 只有在 `RUNNING + READY`、平台能力可用、无活动请求且业务资格满足时才为 `true`；不可执行原因依次为 `NOT_RUNNING / AD_UNAVAILABLE / AD_IN_PROGRESS / AD_LIMIT / STOCK_LIMIT`。`rewardPreview` 可在不可用时保留；已关闭/零奖励报告不展示。
- 健康实例调用 `recoverSave()` 返回 `{outcome:'FAILED', reason:'CONCURRENT_RECOVERY_STATE_CHANGED'}`（不改变业务状态）；仅在 `persistence=FROZEN` 时走真实恢复。`CONFIRM_CORRUPT_MARKER` 必须携带最近一次合法预览的凭证，否则 `CORRUPT_MARKER_NO_VALID_SAVE`。
- 微信真机、性能与正式内容：后续工作包。
- `engineVersion` 保持 `engine.v0.3`，`schemaVersion` 保持 `1`。

## 12. 接管补充

- 构建可执行 npm run verify:be008，也可从干净检出依次执行 build:contracts、build:config、build:cocos、build:application、build:cocos:application。Cocos 消费保留三个 workspace 的 dist/cocos 相对结构，正式类型继续来自 contracts。
- 挂起的写入仍可调用 ReadApi，视图保持在上一个已发布的一致快照，未确认金币、鱼获、经验和命令序号不会提前出现。
- 已运行的同次时间结算可能先发布一条已确认更新。命令回执按自身资产变化计算，同刻下一竿随后才启动。
- 普通业务拒绝可幂等重放。奖励预算和其他技术性失败结束本次候选，不消费新 seq。看到 FROZEN 后应重新读取持久化诊断。
- 公开隐藏地区、未获得特殊竿的 ID 探测与未知 ID 同结果。游标必须原样传入，同 revision 下仍要求匹配到分页结果中的完整排序键。
- 可运行的测试装配入口为 tests/backend/be-008/fixtures.ts 的 appHarness(commandConfig())，正式初始化及交易示例见 dist-consumer.mjs。此装配只用于受控验收。
