# BE-009-R3 前端交接

本轮未修改任何公共契约、`ApplicationApi`/`ReadApi` 签名、`PersistenceView`/`RecoveryResult` 形状或存档版本。前端可继续使用 R2 交接的集成方式。以下为行为层面的须知。

## 1. 兼容升级与 revision

- R1 产生的合法旧档（含同毫秒流水裁剪缺陷）在首次加载时，由后端在真实锁内事务中完成兼容检查点，然后才进入 `RUNNING/READY`。前端看到的是正常的 `initialize` 成功与更新后的 `physicalRevision`，无需特殊 UI。
- D03：首提交已由可信历史确认、仅清标失败的恢复，现在推进到物理 `revision 2`（此前同页会错误复用 `revision 1`）。前端仍以 `commandMetadata().revision`/物理 revision 为准，不要假设恢复后的 revision 固定为 1。
- 兼容与恢复都是零收益检查点：金币、库存、等级、档案、RNG、命令水位不变。

## 2. 删除

- 若玩家在同一次确认流程中发生了可观测的时钟回退（应用确认时刻或已接受 highWater 高于锁内采样），`confirmDelete` 返回 `CONFIRM_REQUIRED`。前端应按既有流程要求玩家重新发起删除挑战；不要自动重试同一 token（token 已消费）。
- 精确到期边界仍合法；过期或非法时钟返回 `CONFIRM_REQUIRED`/结构化错误。
- `requestDelete` / `confirmDelete` 签名不变。正式平台入口必须使用 `createPersistentGameApplication`（提供真实 `FilePort` 与经验证的 `SaveDomainLock`）。

## 3. 锁与平台装配

- 未提供可靠锁（或锁不可用）时，仓库会冻结（`LOCK_UNAVAILABLE`），不会降级为无锁写入。前端应展示冻结/重试诊断。
- 浏览器 Web Locks 仅提供适配器，真实多标签页验收仍为 NOT_RUN；微信运行域锁为 UNSUPPORTED/NOT_RUN。平台装配需在接入时提供经验证的锁提供者。
- Node `worker_threads.locks` 不作为受支持的生产锁（实测独占回调重叠）。

## 4. 测试提示

- 前端联调可使用现有开发夹具；R1 旧档兼容不需要前端构造特殊数据，真实旧目录可直接打开。
- 若前端断言恢复后的物理 revision，请按 D03 更新为 rev2（已确认首提交场景）。
- 新增/修改的公共行为均有后端测试证据（见 `ACCEPTANCE_MATRIX.md`）；真实广告、微信真机与发行性能仍为后续门禁。
