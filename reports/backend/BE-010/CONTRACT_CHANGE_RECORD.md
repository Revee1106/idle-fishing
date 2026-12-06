# BE-010 · 公共契约变更记录

- 变更范围：仅 `AdProvider`、`AdPlaybackResult`、`AdResultReceiver`。
- 同步文件：`packages/contracts/src/index.ts`、`docs/interfaces/contracts.ts`（逐字节一致）。
- 完整 diff：`evidence/contract.diff`。

## 1. 变更前

```ts
export interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget): Promise<'COMPLETED' | 'CANCELLED' | 'FAILED'>;
}
```

## 2. 变更后

```ts
export interface AdPlaybackResult {
  result: 'COMPLETED' | 'CANCELLED' | 'FAILED';
  receivedAtMonotonicMs?: Ms;
  receivedAtWallMs?: Ms;
  errorCode?: Id;
}
export type AdResultReceiver = (result: AdPlaybackResult) => void;
export interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget, onResult: AdResultReceiver): void;
}
```

## 3. 语义

- `show` 启动播放后**立即返回**，不等待完整播放；平台异步执行由适配器负责。
- 平台回调进入适配器时，在同一时钟域采样 `receivedAtMonotonicMs/receivedAtWallMs`，同步调用 `onResult`。
- 应用在 `onResult` 中只登记不可变证据并入队；**不修改 GameState、不写存档、不发资产**。
- 同一请求可收到重复通知，但只允许一个正式结果生效。
- 同步异常/启动失败进入明确失败路径，不产生未处理异常。

## 4. 兼容与影响

| 项 | 影响 |
|---|---|
| `schemaVersion` / `engineVersion` | **不变** |
| 存档格式 | **不变** |
| 其他公共业务接口 | **不变** |
| 内部端口 | `AdCoordinator.beginAd` 退役；`GameApplicationOptions.ad` 改为 `AdBoundary`（`AdProvider` 别名） |
| BE-008 夹具/消费者 | `FakeAdCoordinator` → `FakeAdProvider`；`AdCoordinator` → `AdBoundary` |
| 前端 | 需按 `FRONTEND_CONTRACT_HANDOFF.md` 适配；FE-003 继续使用冻结 BE-009 运行时，不改其分支 |

## 5. 最小性

仅新增接收证据字段与同步接收器；不新增广告类型、不改收益数值、不提升 schema/engine 版本。若后续实现需要不同签名，按任务要求提交最小替代方案，不得自行扩大。
