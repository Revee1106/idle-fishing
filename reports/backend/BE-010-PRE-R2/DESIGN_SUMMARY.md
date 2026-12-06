# BE-010-PRE-R2 · 设计收口摘要

- 任务：BE-010-PRE-R2（最终定点设计收口）
- 执行者：DeepSeek
- 整改起点：`be9123b35a7fe23174e1231b00cf9927a4ffc19e`
- 分支：`dev/be-010`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`（未改动）
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`

## 1. 最终状态

**`BE-010_PRE_R2_CONTRACT_BLOCKED`**

原因：PRE-R2-01 要求使用**平台在回调交付瞬间采样的接收时刻**，而现有公共 `AdProvider.show` 只返回状态字符串，无法区分 Promise 结算与 `.then` 执行，也无法提供接收时间证据。最小契约调整见 `FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` §7 与 `FINAL_DESIGN_DISPOSITION.md` §3。

其余五项已给出设计与源码依据；PRE-R2-05 可直接关闭。

## 2. 六项收口结果

| 编号 | 结果 | 状态 |
|---|---|---|
| PRE-R2-01 统一有效期及可信时间 | 逻辑 `expiresAt`；平台接收时刻 + 锚点/离线精确映射；禁止夹取/cursorAtProcessing | **CONTRACT_BLOCKED** |
| PRE-R2-02 超时终态与应用仲裁 | `AdArbiter`；正常超时 vs 看门狗；全路径职责；核心退出广告终态 | DESIGNED（依赖 R2-01） |
| PRE-R2-03 活动请求与 BAIT 预留 | 活动三态持续预留；终态释放；REWARDED 同事务兑现；示例覆盖 | DESIGNED |
| PRE-R2-04 确定性奖励验证 | 唯一 `T_ad`；应用/仓库共用；确认物理前态重算精确比较 | DESIGNED |
| PRE-R2-05 EXTENSION 公式 | `min(maxOfflineMs - permanentNow, oldExtension + duration)` | **CLOSED** |
| PRE-R2-06 恢复/版本顺序 | 旧配置恢复→广告收尾→新配置迁移→开放命令 | DESIGNED |

## 3. 正式时间模型（摘要）

- `createdAt/expiresAt` 为逻辑业务时间；SDK 延迟启动只消耗窗口。
- 可信接收时刻来自平台回调交付瞬间的 `receivedAtMonotonicMs/receivedAtWallMs`。
- 前台：锚点世代精确映射；后台：离线会话 `startedAt/startWall/allowance` 精确映射，且墙钟/单调差在容差内。
- `completedAt = receiptLogical` 精确值；禁止 min/max/clamp、禁止 `cursorAtProcessing`。
- 无法建立唯一精确映射 → `AD_TIME_UNVERIFIED`；`expiresAt` 包含，超时从 `expiresAt+1`。
- 八类时间轴对照见 `FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` §4。

## 4. 超时仲裁（摘要）

- 核心 `expireRights/nextRightsAt` 退出广告终态；应用 `AdArbiter` 统一负责。
- 正常超时与看门狗分离；看门狗有限上限、不延长领奖、时钟异常有诊断、不无限阻塞。
- 全部 ApplicationApi 推进路径覆盖；核心直接调用不再负责广告终态。
- 不撤销已确认终态；FIFO 不重排。
- BE-006 边界断言迁移单独列明，待批准，本轮不改。

## 5. 预留与验证（摘要）

- `CREATED/SHOWING/COMPLETED` 持续预留；`FAILED/CANCELLED` 终态释放；`REWARDED` 同事务兑现并释放。
- 移除冻结 `baitReservation` 的 pending 过期释放分支（BE-010 实现阶段）。
- 示例：上限 10、库存 7、预留 2；普通奖励 3/5 只实发 1；广告兑现 2；最终 10。
- 唯一 `T_ad` 由应用与仓库共用；仓库以 `scan.complete[0].state` 重算精确比较；普通提交与恢复等价。
- 发奖前先提交普通推进；不混入未确认变化；不用内存候选替代物理前态。

## 6. 恢复顺序（摘要）

- 当前 `application.ts:996-1000` 提前 `MIGRATION_FAILED`；R2 改为：
  旧配置 load/recover → 时钟校验 → 旧配置补算 → 广告收尾 → 新配置迁移 → 开放命令。
- COMPLETED 旧配置缺失 → `VERSION_UNSUPPORTED` 冻结；发奖失败保持 COMPLETED。
- 不改三槽协议与恢复边界；不追溯收益。

## 7. D-17/D-18/D-19

- R1 的 `DESIGN_ADOPTED` **撤销**；三项均未获批准。
- R2 给出待审核设计：D-17 见 PRE-R2-02；D-18 见 PRE-R2-03；D-19 被 R2-01 的精确映射取代。
- 不得在任何文档中标记为已批准。

## 8. 剩余限制

- 公共契约需最小调整（`AdPlaybackResult` 接收时刻）；批准前 PRE-R2-01 不可实现。
- 看门狗 grace 建议内部常量；配置化需单独批准。
- BE-006 历史断言迁移需批准。
- 真实微信广告 SDK 回调时间戳/单调时钟跨前后台连续性/真机/24h 性能/数据清除保持 `NOT_RUN`。
- 本轮未修改生产代码、契约、持久化格式、版本、配置、历史测试、前端；未合并 main、未创建 tag。

## 9. 交付物

`reports/backend/BE-010-PRE-R2/`：

`DESIGN_REVIEW_RESPONSE.md`、`FINAL_CALLBACK_AND_TIMEOUT_SPEC.md`、`REWARD_RESERVATION_AND_VERIFICATION_SPEC.md`、`RECOVERY_AND_VERSION_ORDER.md`、`FINAL_DESIGN_DISPOSITION.md`、`ACCEPTANCE_DELTA_MATRIX.md`、`DESIGN_SUMMARY.md`。

原 PRE 与 R1 历史材料保留；每份 R2 文档明确列出所取代的 R1/PRE 段落。

## 10. 下一步

负责人裁决最小公共契约调整（`AdPlaybackResult`）及 BE-006 断言迁移；批准后可转为 `BE-010_PRE_R2_DESIGN_READY_FOR_REVIEW`，再进入设计冻结与实现授权。
