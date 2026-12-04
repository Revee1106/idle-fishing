# BE-009-R1 前端接线说明（正式消费方式）

本文件补充并修正 BE-009 交接中与 BE-009-D01 冲突的表述。除本文件明确修改的内容外，[BE-009 FRONTEND_HANDOFF](../BE-009/FRONTEND_HANDOFF.md) 继续有效。

## 1. 离线报告（C01）

正式签名保持不变：

```ts
initialize(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>>;
onShow(): Promise<Result<void>>;
```

- **`onShow` 不返回 `reportIds`**；原任务 F4 与旧交接中的相关要求作废。
- 权威报告来源只有 `ReadApi.reports({ limit, cursor? })`，数据来自已确认持久化的存档，不存在第二套报告数据源或独立事件总线。
- `initialize().data.reportIds` 仍表示本次初始化过程中生成并已确认的报告；它只是便利返回值，不是唯一来源。
- `onShow` 完成离线报告事务后，通过既有 `subscribe(update)` 发布运行态/持久化/业务 revision 变化。前端收到 `RUNNING + READY` 且 `reasons` 包含 `STATE_CHANGED` 后重新查询 `read.reports()` 即可。
- 报告在确认持久化之前不会出现在 `read.reports()`，也不会发布成功通知；提交失败或不确定时不得展示报告或基础收益。
- 重复 SHOW 不会生成第二份报告；报告已持久化但 UI 未展示即崩溃时，重新启动后 `read.reports()` 仍能查询到该报告。
- 查询和重复展示报告是只读行为，不会再次发放基础收益。报告中的金币/经验/鱼获早已在离线结算时入账。

推荐消费顺序：

```ts
const shown = await app.onShow();
if (shown.ok) {
  const reports = app.read.reports({ limit: 20 });
  if (reports.ok) renderReports(reports.data.items);
}
// 或订阅后统一刷新：
app.subscribe(update => {
  if (update.runState === 'RUNNING' && update.persistence.status === 'READY') {
    void Promise.resolve().then(() => refreshFromReadApi());
  }
});
```

## 2. 恢复时钟错误（C02）

`RecoveryResult` 的失败原因新增恢复专用联合类型：

```ts
type RecoveryFailureReason = SaveFailure | 'CLOCK_ERROR';
type RecoveryResult =
  | { outcome: 'RECOVERED_VALID'; save: ... }
  | { outcome: 'FAILED'; reason: RecoveryFailureReason; corruptMarkerPreview?: CorruptMarkerRecoveryPreview }
  | { outcome: 'CANCELLED_DESTROYED'; mutationStarted: false }
  | { outcome: 'COMPLETED_AFTER_DESTROY'; mutationStarted: true; result: LoadResult };
```

前端处理要求：

- 收到 `{ outcome: 'FAILED', reason: 'CLOCK_ERROR' }` 时展示“设备时间异常/低于可信水位”的恢复提示，并引导用户校正设备时间后重试。
- `CLOCK_ERROR` 不会覆盖 `read.persistence()` 中原来的冻结诊断（原因、`confirmedFloor`、备份 revision、损坏标记预览等）。界面继续显示原诊断与恢复入口，不要清空确认凭证。
- 校正时间后可再次调用同一个 `recoverSave`；证据未变化时，原 `corruptMarkerPreview.confirmation` 仍有效。凭证被消费、过期或证据漂移时仍按原冻结协议拒绝。
- 若存储恢复实际已完成、随后时钟采样才发现异常，`read.persistence()` 会如实保持 `READY`，但运行态仍为 `ERROR`、业务写入保持门禁。此时不得展示“恢复失败、数据丢失”；应提示时钟异常并等待下次合法 `onShow`/恢复。
- `initialize()`、`onShow()` 等既有入口仍返回正式 `CLOCK_ERROR` 错误码。

## 3. 捕获档案重要事件（C03）

- `CatchArchive.importantEventIds?: Id[]` 是**内部持久化字段**，不会出现在 `PublicCatchArchive` 或任何 `ReadApi` 投影中。
- 前端无需、也不得自行推断重要事件或档案保留；展示、删除与裁剪完全由应用/引擎负责。
- 旧存档字段缺失表示历史关联未知，按保守规则保留；版本切换后规则不变。

## 4. 极端损坏边界（C04）

- 当世代标记损坏且没有可信历史、事务标记或其他正式权威证据能够证明存档身份时，系统保持冻结/损坏诊断：
  - `initialize()` 不重建，反复调用保持 `ERROR/FROZEN`；
  - `startNewGame()` 拒绝；
  - `recoverSave()` 不解除门禁；
  - `requestDelete()` 不签发有效删除授权。
- `read.persistence()` 会持续给出 `FROZEN` 诊断；前端应展示只读错误界面与受控恢复/删除入口，但不得提供“清档重开”按钮绕过冻结。
- 有可核实证据的 `FROZEN` / `CORRUPT` / `UNSUPPORTED` 仍支持受控删除（`requestDelete/confirmDelete`），不得因 C04 整体关闭删除能力。
- **发布前门禁**：目标平台“彻底清除本地游戏数据”的能力与用户操作指引必须真机实测后才能对外承诺；未经实测不得声称微信删除小游戏或清除某个缓存菜单一定可以解决问题。

## 5. 锁与平台边界

- 浏览器端可将 `navigator.locks` 传入 `createWebSaveDomainLock`；锁只在共享同一 Web Locks 管理器的标签页之间生效。
- Node 验收适配器只保证同一进程内的目录串行；它不证明跨独立进程或浏览器多标签页互斥，不能标记为真实多进程验收。
- 微信真实文件、浏览器多标签页、真机性能、广告 SDK 等门禁保持原状态（NOT_RUN / BLOCKED）。
