# BE-010 · 前端契约交接

- 适用：本分支合入/冻结后，前端开始广告端口适配。
- 本轮未接入真实微信广告 SDK；未修改 FE-003 分支或前端工作区。

## 1. 原端口 → 新端口

```ts
// 旧（BE-008 内部端口，已退役）
interface AdCoordinator {
  isAvailable?(target: AdTarget): boolean;
  beginAd(target: AdTarget): Promise<Result<{ adRequestId: Id }>>;
}

// 新（公共 AdProvider）
interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget, onResult: AdResultReceiver): void;
}
interface AdPlaybackResult {
  result: 'COMPLETED' | 'CANCELLED' | 'FAILED';
  receivedAtMonotonicMs?: Ms;
  receivedAtWallMs?: Ms;
  errorCode?: Id;
}
type AdResultReceiver = (result: AdPlaybackResult) => void;
```

- 请求 ID 由**应用**分配（`epoch:ad:nextSeq`），平台不再分配。
- `show` 启动播放后立即返回；平台适配器负责 SDK 异步执行。

## 2. 同步结果交付

平台回调进入适配器时：

1. 在同一时钟域采样真实接收证据（单调优先，墙钟辅证）。
2. **同步**调用 `onResult(result)`。
3. 应用立即登记不可变证据并入队；此阶段不改 GameState/不写存档/不发资产。
4. 正式处理在 FIFO 队尾执行。

## 3. 时钟要求

- `receivedAtMonotonicMs` 应与 `ClockProvider.monotonicNowMs` 同一时钟域；用于前台精确映射。
- `receivedAtWallMs` 用于后台离线区间映射，需遵守 BE-009 highWater/容差。
- 无法提供证据时可以不填；应用将失败为 `AD_TIME_UNVERIFIED`，**不会**无证据发奖。
- 禁止用 `.then` 执行时刻或 SDK 内部未交付事件冒充接收时刻。

## 4. 结果语义

- `COMPLETED`：仅明确完整观看；必须带可信接收证据才可能发奖。
- `CANCELLED`：提前关闭；不扣资产/配额。
- `FAILED`：错误/失败；可带 `errorCode`。
- 同一请求可重复通知，但只有第一个正式结果生效；应用忽略后续/非当前/跨世代结果。
- 请求终态由应用提交后经 `subscribe` + `read.adStatus()/read.reports()` 可观测；前端不得直接发奖。

## 5. 接入方式

```ts
const app = createPersistentGameApplication({
  versions, engine, storage, storageDomain, identity, clock,
  ad: wechatAdProvider, // 实现 AdProvider
});
```

- 前端通过 `subscribe(update)` 与只读查询刷新；不在回调中同步重入写状态。
- 广告播放期间普通玩家写命令返回 `AD_IN_PROGRESS`；自动钓鱼/出售/补货、只读、生命周期继续。
- 前端不得自行上报观看完成或奖励数值。

## 6. 集成时点与平台待验证

- 集成时点：本分支正式设计冻结/合入后；FE-003 当前继续使用冻结 BE-009 运行时。
- 真实微信 SDK 的回调时间戳、单调时钟跨前后台连续性、真机文件系统、广告 SDK 实际行为均 **NOT_RUN**，必须真机验证。
