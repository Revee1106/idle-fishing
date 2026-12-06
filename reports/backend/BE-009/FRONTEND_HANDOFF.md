# BE-009 前端接线说明

FE-002 当前继续消费已冻结 BE-008。下列入口供本次审查查看。

1. 使用 `loadPersistentVersions(provider, compatibility, 'RELEASE')` 装载正式配置，传给 `createPersistentGameApplication`。注入生产 EngineApi、IdentityProvider、ClockProvider、FilePort、同域可靠独占锁和统一 `storageDomain`。
2. 文件端口的只有明确不存在返回 null。其他读取失败抛错。写为完整文件替换，remove 缺失幂等。浏览器端可以将 `navigator.locks` 传给 `createWebSaveDomainLock`。缺少可靠独占能力时维持 `LOCK_UNAVAILABLE`。
3. 微信 SHOW/HIDE 通过 LifecycleProvider 或直接入口调用。前端使用单调时钟提供者和设备墙钟提供者。RecoveryOwner 随拥有界面的生命周期失效，晚到完成结果只作存储诊断，销毁界面不重新激活。
4. `initialize().data.reportIds` 含本次生成且已确认的报告。冻结的 `onShow` 返回 void，按 `subscribe` 或 `read.reports` 读取已确认报告。展示和关闭报告仅作界面行为。
5. FROZEN 展示诊断、只读证据与适当的恢复/删除入口。损坏标记预览提示用户确认整份凭证，不修改 token 或 binding。删除走 `requestDelete` 及 `confirmDelete`，DELETED 后由玩家显式 `startNewGame`。
6. Node 包位于 `packages/game-application/dist/index.js`，Cocos ESM 位于 `packages/game-application/dist/cocos/index.mjs`。Node 文件适配仅用于后端验收。微信文件、错误码、配额、锁域、杀进程及真机资源边界等待独立平台验证。

槽选择、完整状态校验、时间推进、离线额度、随机、报告奖励、账务和跨版本结算由应用及引擎负责。
