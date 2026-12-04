# BE-009-R2 永久档案事务不变量报告（BE009-FR-002）

## 1. 问题

固定候选的正常裁剪函数正确保护已知关联，但 `validateSaveTransition` 不比较相邻档案事实。五种结构合法候选可提交：清空/替换/删除重要关联、删除永久档案、改写已锁定的捕获快照。恢复候选与迁移入口同样缺少该保护。

## 2. 实现

`packages/game-application/src/save-validation.ts` 的 `validateSaveTransition` 新增 `checkArchiveTransition`：

1. **既有档案不可变**：`before.archives[id]` 与 `after.archives[id]` 的规范 JSON 必须完全相等；覆盖捕获 ID、鱼 ID/鱼种/重量/体色/咬钩时间/环境、原抛竿快照、捕获环境、首次/纪录标记、`importantEventIds`、`acquiredSpecialRodIds`。
2. **删除资格共用裁剪规则**：档案从 after 消失时，必须满足 `archiveProtected` 为假。该判断与 `save-retention.ts` 共用同一函数：
   - before 档案的首次/纪录等标志必须全为假；
   - `importantEventIds` 与 `acquiredSpecialRodIds` 必须是已确认空数组（缺失=UNKNOWN 即保护）；
   - after 中不得再有持有鱼、纪录历史、发现日志、报告/离线高亮、纪录最值、统计首次、近期结算、自动售鱼流水或命令回执引用。
3. **新增档案必须有确定关联**：after 中新增的档案必须同时带 `importantEventIds` 与 `acquiredSpecialRodIds`（可为空数组）。
4. **永久引用结构单调**：
   - `recordHistory` 追加式保留（既有条目逐项相等）；
   - `discoveryLog` 既有条目保留且相等；
   - `records` 既有 scope 保留；
   - `stats.bySpecies` / `byRegionSpecies` 的 `firstFishId` / `firstAt` 保留。
5. **覆盖入口**：`save-repository.commit`、pending 恢复的目标事务校验、`migrateConfiguration` 的正式迁移预检均调用 `validateSaveTransition`；真实零收益检查点写入的是同一状态，不触发变更；整代删除与新建不经过相邻档案比较。

合法对照保持可用：普通鱼出售后删除无引用档案、解除临时引用后正常裁剪、正式版本迁移、零收益检查点、整代删除及新建。

## 3. 验收

| 用例 | 结果 |
|---|---|
| ARCHIVE-INV-T01（8 种非法变更：清空/替换/删字段/删档/改 cast/改档案事实/篡改两类关联） | 全部 FAILED，字节不变，重开仍为原 rev1 |
| ARCHIVE-INV-T02 首次/纪录档案连同引用一起删除 | FAILED（永久标志+单调引用） |
| ARCHIVE-INV-T03 UNKNOWN 先填空数组再删除 | FAILED |
| ARCHIVE-INV-T04 删除发现引用后继续删除档案 | FAILED（发现/声明单调） |
| ARCHIVE-INV-T05 真实普通出售后的合法裁剪 | COMMITTED |
| ARCHIVE-INV-T06 pending 恢复中的非法相邻候选 | FAILED，零写 |

原始探针 R-A10 五种非法候选由 COMMITTED 全部转为 FAILED；三个真实文件三态保留探针继续通过。

## 4. 边界

- 当前持有鱼的 owner、manualLocked 等可变字段按原契约执行；档案保护不冻结这些业务字段。
- 本不变量保护的是档案与永久引用；不改变普通金币/库存/鱼缸规则的既有校验。
- `recordHistory` 单调保护同时阻止“先删历史引用再删档案”的绕过。
