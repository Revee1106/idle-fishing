# BE-010-PRE · 设计裁决登记（R2 修订）

> **最终状态（BE-010-PRE-R2）**：D-01～D-16 已批准/确认；D-17/D-18/D-19 的 R1 `DESIGN_ADOPTED` 已撤销，R2 作为待审核设计。R2 最终为 `BE-010_PRE_R2_CONTRACT_BLOCKED`。权威：`../BE-010-PRE-R2/FINAL_DESIGN_DISPOSITION.md`。

## 1. 已批准/确认（不变）

D-01、D-02、D-03、D-04、D-05、D-06、D-07、D-08、D-09、D-10、D-11、D-12、D-13、D-14、D-15、D-16 按既有正式决议保持不变。

## 2. 待审核设计（未批准）

| 编号 | R2 设计 | 状态 |
|---|---|---|
| D-17 / PRE-R2-02 | 应用 `AdArbiter` 接管广告超时；核心退出广告终态 | 待审核；依赖 PRE-R2-01 契约 |
| D-18 / PRE-R2-03 | 活动三态持续 BAIT 预留；终态释放；REWARDED 同事务兑现 | 待审核 |
| D-19 / PRE-R2-01 | 平台接收时刻 + 锚点/离线精确映射；禁止夹取 | 待审核；**CONTRACT_BLOCKED** |

## 3. 最小契约缺口

现有 `AdProvider.show` 只返回状态字符串，无法提供平台接收时刻；需最小公共契约调整（`AdPlaybackResult` + `receivedAtMonotonicMs/receivedAtWallMs`）。批准前不得视为可实现。

## 4. 结论

- 最终状态：`BE-010_PRE_R2_CONTRACT_BLOCKED`。
- 解决契约缺口后可转为 `BE-010_PRE_R2_DESIGN_READY_FOR_REVIEW`。
- 未获正式设计冻结及实现授权前，不得进入 BE-010 编码。
