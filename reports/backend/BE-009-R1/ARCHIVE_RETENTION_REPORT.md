# BE-009-R1 重要事件档案与安全裁剪报告

对照裁决：BE-009-D01 §4（C03）。专项测试：`tests/backend/be-009/important-archive.test.ts`、`tests/backend/be-009/retention.test.ts`（SAVE-T08）。

## 1. 正式规则落实

| 正式规则 | 实现方式 | 证据 |
|---|---|---|
| 首次鱼种 / 地区鱼种首次 / 首次特殊体色 / 所有实际纪录历史引用永久保留 | 既有 `flags` 与 `recordHistory` 保留集不变 | SAVE-T08、ARCHIVE-T01/T09 |
| 重要发现关联档案永久保留 | 既有 `discoveryLog[id].archiveId` 权威引用；事件来源再记录其稳定 `EventDef.id` | ARCHIVE-T04 |
| 重要个人随机事件关联档案永久保留 | `CatchArchive.importantEventIds` 非空即永久保留 | ARCHIVE-T01/T03/T06 |
| 当前持有鱼保留完整档案 | `state.fish[].archiveId` 保留集 | SAVE-T08 |
| 离线会话 / 保留报告 / 其他合法引用存在时不得裁剪 | 离线 `acc.highlightArchiveIds`、报告 `highlightArchiveIds`、AUTO_SALE 流水、命令回执、纪录/统计引用 | SAVE-T08 |
| 普通已售且无保护、无引用可裁剪 | 仅当 `importantEventIds` 为**已确认空数组**且无其他引用/标志时删除 | SAVE-T08、ARCHIVE-T09 |

## 2. 重要事件事实判定

只有结算事务中真实发生的事实会写入关联：

1. **一次性个人特殊事件**：配置事件带 `claimKey`，且本次事务新建了 `['event', claimKey]` 一次性键（`RewardProcessor.queueEventReward`）。已领取而未重新生效的奖励不会再次记录。
2. **解锁隐藏地区 / 隐藏钓位 / 重要探索发现**：`unlockDiscovery` 真实返回成功时，事件来源（`source.kind === 'EVENT'`）记录事件 ID；同时保留 `discoveryLog` 的权威档案引用。
3. **实际获得特殊钓竿**：`grantEquipment` 真实授予 `isSpecial` 钓竿且来源为事件时记录事件 ID；已拥有后的重复转换金币不记录。

不构成永久保护的事实：

- 普通天气 / 普通环境事件（不产生捕获档案）。
- 无 `claimKey` 的可重复金币 / 鱼饵事件。
- 已领取的一次性奖励、未命中事件、失败事务、未实际获得的特殊装备。
- `REPLACEMENT` / `FAILURE` / `EMPTY` 不创建捕获档案，也不写关联。

## 3. 持久化语义

```ts
interface CatchArchive {
  // ...
  importantEventIds?: Id[];
}
```

| 取值 | 语义 | 裁剪行为 |
|---|---|---|
| 字段缺失 | 旧档案关联未知（UNKNOWN） | 保守保留 |
| `[]` | 已确认无重要事件关联 | 无其他引用时可裁剪 |
| 非空数组 | 真实重要事件关联 | 永久保留 |

- 新成功捕获档案在完整结算事务内写入确定结果（含空数组）。
- 事件 ID 去重并按 UTF-16 稳定排序；`settle.ts` 在 `runCascade` 之后、`trimSettlements` 之前写入。
- 关联写入与捕获、事件、奖励、归属、统计同一候选事务；不依赖 `recentSettlements` 或流水长期存在。
- 未修改重量、体色、时间等既有不可变捕获事实。
- RNG、奖励计算、一次性键和结算顺序未改变。
- `PublicCatchArchive` 不包含该字段（ARCHIVE-T11）。

## 4. 历史兼容

- `schemaVersion` 保持 `1`，未提升 `engineVersion`，未新增迁移链。
- 旧存档字段缺失时保持 UNKNOWN；`validateSaveState` 通过。
- ARCHIVE-T08 使用真实仓库完成“缺字段旧档 → 加载 → 再保存 → 重新加载”的回归，字段保持缺失，普通档案仍被保守保留。
- 未批量填充空数组，未根据当前配置推断历史，未因结算记录裁剪而推断无事件。
- 版本切换（ARCHIVE-T10）保留关联与不可变捕获事实，裁剪规则不变。

## 5. 非法字段校验

- 非数组、空字符串 ID、重复 ID 均被存档验证拒绝（ARCHIVE-T07）。
- 校验位于 `validateAssets` 的捕获档案检查；不要求事件 ID 必须能在当前配置解析，避免历史内容删除导致存档失效。

## 6. 长期裁剪回归

ARCHIVE-T09 在含 `EXTRA` 事件的合法配置下连续结算 10 次：

- 仓库容量 1、`SELL_NEW`、`maxRecentSettlements=2`、`maxLedgerEntries=2`。
- 第 1 次捕获建立首次档案并触发一次性事件；第 4 次捕获触发另一个一次性事件。
- 结果：第 2、3 号普通档案被裁剪；第 4 号档案在对应结算与 AUTO_SALE 流水均被裁剪后仍保留，关联仍为 `['event.extra.late']`；第 1 号档案保留。
- 档案总数保持有界（≤6），证明普通档案不会仅因配置存在 `EXTRA` 事件而无限累积。
- 永久重要档案本身的增长属于已批准收藏规则，本报告不设上限、不删除。

## 7. 遗留设计问题

**BE009-R1-Q01（最小设计问题，未阻塞本轮授权范围）**：成就奖励可配置 `EQUIPMENT`（含特殊钓竿）。若特殊钓竿由成就奖励实际获得，其正式来源没有 `EventDef.id` 可准确表达；按裁决不得以 `achievementId` / `rewardId` 冒充 `eventId`。本轮未在正式内容或测试夹具中构造该组合，事件来源的特殊竿已正确关联。若正式内容需要“成就奖励特殊竿”的捕获档案永久保护，请设计方补充权威引用方式。

## 8. 证据

- [TEST_REPORT.md](TEST_REPORT.md)
- [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)
- `evidence/verify-be009.txt`（专项 69 项）
- `tests/backend/be-009/important-archive.test.ts`
- `tests/backend/be-009/retention.test.ts`
