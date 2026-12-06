# BE-010-PRE-R2 · 恢复、广告收尾与版本迁移顺序

- 取代：
  - `BE-010-PRE-R1/AD_RECOVERY_MATRIX.md` V-01/V-03/V-05（活动广告与版本迁移的旧顺序）。
  - `BE-010-PRE/AD_RECOVERY_MATRIX.md` §4 相关条目。
- 对应：PRE-R2-06。
- 状态：待审核设计；不改变 BE-009 三槽协议与恢复边界。

---

## 1. 当前冻结代码事实

| 位置 | 行为 | 问题 |
|---|---|---|
| `application.ts:978-993` | `restoreForeground` 先取 `configForState()`（旧配置）并校验时钟 | 旧配置恢复方向正确 |
| `application.ts:994-1000` | 若 `!sameVersion(config, active) && activeAdPending(state)` → `ERROR` + `freezePersistence('MIGRATION_FAILED')` | **活动广告 + 配置变化提前失败**，广告未收尾即阻断恢复 |
| `application.ts:1008` / `:1062` | `upgradeSaveConfiguration(active)` | 在广告收尾前调用（部分路径） |
| `save-migration.ts:97-100` | `activeAdPending` = `CREATED/SHOWING/COMPLETED` | 迁移正确拒绝未收尾广告 |
| `save-migration.ts:111` | `migrateConfiguration` 遇 `activeAdPending` → `MIGRATION_FAILED` | 广告收尾后应可迁移 |

目标：**先用旧版本完成恢复/补算/广告收尾，再做版本迁移**，避免互相阻断。

---

## 2. 正式恢复顺序（唯一权威）

```
1. load/recover（BE-009 三槽；不改变协议）
2. 严格时钟校验（highWater/tolerance；失败 CLOCK_ERROR）
3. 用旧配置 configForState() 完成离线补算/恢复
   - OFFLINE 推进至锁定 target
   - WORLD_ONLY 推进至恢复墙钟
4. 广告收尾（旧配置）
   4a. COMPLETED → T_ad 发奖（旧配置）
       成功：REWARDED
       失败：保持 COMPLETED + 冻结（不降级 FAILED、不用新配置重算）
       旧配置缺失：VERSION_UNSUPPORTED 冻结
   4b. CREATED/SHOWING → 依据 R2 可信时间证据
       有效完成：COMPLETED → REWARDED
       无法证明：FAILED（合法终止，不重播）
   4c. 若收尾后仍 activeAdPending → 冻结（防御）
5. 广告收尾完成后，执行 upgradeSaveConfiguration(active)（版本迁移）
6. 迁移完成 → RUNNING/READY，开放普通玩家命令
```

- 开放命令前必须完成步骤 4；D-05 活动窗口在收尾前持续阻断玩家新写。
- 不追溯修改已结算收益；权益自实际发奖时刻生效。
- 不改变三槽协议、D03 首提交、D04 兼容检查点、C04 边界。

---

## 3. 配置选择规则

| 阶段 | 使用配置 | 理由 |
|---|---|---|
| 离线补算 | `configForState()`（旧配置） | 19 §9：旧区间按旧规则 |
| COMPLETED 发奖 | `request.configVersion` / 旧配置 | 锁定权益；不得用新配置重算 |
| CREATED/SHOWING 判定 | `request.configVersion` / 旧配置 | 请求锁定字段 |
| 版本迁移 | `activeConfiguration()`（新配置） | 广告收尾后 |
| 缺失旧配置 | 冻结 `VERSION_UNSUPPORTED` | 不静默用新配置 |

---

## 4. 各场景裁决

| # | 场景 | 结果 |
|---|---|---|
| RV-01 | 活动广告 + 新配置已发布 | 先旧配置恢复/收尾，再迁移；不再提前 `MIGRATION_FAILED` |
| RV-02 | COMPLETED + 旧配置可解 | 旧配置发奖一次 → 再迁移 |
| RV-03 | COMPLETED + 旧配置缺失 | `VERSION_UNSUPPORTED` 冻结；不丢档、不用新配置 |
| RV-04 | COMPLETED 发奖提交失败/不确定 | 保持 COMPLETED；按三槽恢复；收尾成功后才迁移 |
| RV-05 | CREATED/SHOWING + 无法证明完成 | `FAILED` 合法终止；释放预留；再迁移 |
| RV-06 | CREATED/SHOWING + 可信有效完成 | `COMPLETED→REWARDED`（旧配置）→ 再迁移 |
| RV-07 | 离线补算跨广告期限 | 按 R2 时间证据判定；收尾后迁移 |
| RV-08 | 迁移本身失败 | 保持旧档/冻结；不重算广告权益 |
| RV-09 | 删除/新世代 | 旧请求随旧世代隔离；不参与新世代迁移 |

---

## 5. 代码调整点（BE-010 实现阶段）

1. `restoreForeground`：
   - 保留 `configForState()` 旧配置用于补算/收尾。
   - **移除/替换** `:996-1000` 的提前 `MIGRATION_FAILED` 检查为"收尾后仍 pending 才冻结"。
   - 将 `:1008` / `:1062` 的 `upgradeSaveConfiguration` 移动到广告收尾之后。
2. `initialize()` 路径同理：先恢复/收尾，再升级配置；`activeAdPending` 仅在收尾后仍存在时阻断。
3. `save-migration.migrateConfiguration` 的 `activeAdPending` 守卫保留（收尾后应已终态）。
4. 广告收尾调用 R2 `T_ad`（旧配置）与 `AdArbiter`（可信时间）。
5. 不修改 `save-repository` 三槽/事务/历史逻辑。

## 6. 测试增量

| ID | 场景 |
|---|---|
| RG-01 | 活动 COMPLETED + 配置变化：先发奖后迁移 |
| RG-02 | 活动 SHOWING + 配置变化：先失败/完成收尾后迁移 |
| RG-03 | COMPLETED 旧配置缺失：冻结，不迁移 |
| RG-04 | 收尾发奖不确定：保持 COMPLETED，恢复后一次发奖 |
| RG-05 | 收尾前不开放玩家命令 |
| RG-06 | 收尾后迁移成功，三槽/历史/身份不变 |

## 7. 结论

- 版本迁移顺序改为"旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放命令"。
- 解决当前 `restoreForeground` 提前 `MIGRATION_FAILED` 的阻断。
- 不改变 BE-009 三槽协议与恢复边界；不追溯收益。
