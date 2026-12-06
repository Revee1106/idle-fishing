# BE-010-PRE-R2 · 最终设计处置

- 整改起点：`be9123b35a7fe23174e1231b00cf9927a4ffc19e`
- 分支：`dev/be-010`
- 本轮范围：仅六项定点设计修订；不重开完整 PRE，不改生产代码/契约/配置/测试。
- **D-03、D-05 产品规则保持已批准**；D-01/D-04/D-06～D-16 保持原决议。

## 1. 六项关闭矩阵

| 编号 | 问题 | R2 结论 | 状态 | 依据/缺口 |
|---|---|---|---|---|
| **PRE-R2-01** | 统一广告有效期及可信时间 | 逻辑 `expiresAt`；平台接收时刻 + 锚点/离线精确映射；禁止夹取与 cursorAtProcessing | **CONTRACT_BLOCKED** | 现有 `AdProvider.show` 只返回状态字符串，无法提供平台接收时刻；见 §3 |
| **PRE-R2-02** | 超时终态与应用仲裁 | 应用 `AdArbiter`；正常超时 vs 看门狗；全路径职责表；核心退出广告终态 | **DESIGNED（依赖 R2-01 契约）** | `FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` §6 |
| **PRE-R2-03** | 活动请求与 BAIT 预留 | 活动三态持续预留；终态释放；REWARDED 同事务兑现 | **DESIGNED** | `REWARD_RESERVATION_AND_VERIFICATION_SPEC.md` §1 |
| **PRE-R2-04** | 确定性奖励验证 | 唯一 `T_ad`；应用/仓库共用；确认物理前态重算精确比较 | **DESIGNED** | 同文 §2 |
| **PRE-R2-05** | EXTENSION 公式 | `min(maxOfflineMs - permanentNow, oldExtension + duration)`；修正重复扣减 | **CLOSED** | 同文 §3；AD-T04 保留 |
| **PRE-R2-06** | 恢复/收尾/迁移顺序 | 旧配置恢复→广告收尾→新配置迁移→开放命令 | **DESIGNED** | `RECOVERY_AND_VERSION_ORDER.md` |

## 2. D-17/D-18/D-19 状态

| 编号 | R1 状态 | R2 状态 |
|---|---|---|
| D-17 广告超时归属 | R1 曾标 `DESIGN_ADOPTED` | **撤销**；现为待审核设计（PRE-R2-02），依赖 R2-01 契约 |
| D-18 SHOWING 预留边界 | R1 曾标 `DESIGN_ADOPTED` | **撤销**；R2 改为"活动三态持续预留"（PRE-R2-03），待审核 |
| D-19 后台 completedAt 表示 | R1 曾标 `DESIGN_ADOPTED` | **撤销**；R2 改为精确映射，禁止夹取（PRE-R2-01），待审核 |

> 上述三项**未获负责人批准**，不得在任何文档中标记为已批准。

## 3. CONTRACT_BLOCKED 与最小调整

### 3.1 缺口

`packages/contracts/src/index.ts:242` 的 `AdProvider.show` 仅返回 `'COMPLETED'|'CANCELLED'|'FAILED'`：

- 无法区分 Promise 结算与 `.then` 执行；
- 无法提供平台实际接收时刻；
- 应用自行采样不满足"仅使用可信接收时间"的正式要求。

### 3.2 最小契约调整（待设计方批准）

```ts
export interface AdPlaybackResult {
  result: 'COMPLETED' | 'CANCELLED' | 'FAILED';
  receivedAtMonotonicMs?: Ms;  // 平台交付瞬间；与 ClockProvider.monotonicNowMs 同域
  receivedAtWallMs?: Ms;       // 平台交付瞬间；经 BE-009 highWater/容差
  errorCode?: Id;
}
export interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget): Promise<AdPlaybackResult>;
}
```

- 至少提供其一；推荐两者以便交叉校验。
- 不改变 `schemaVersion`/`engineVersion`；属公共契约变更。
- 批准前不得声称 PRE-R2-01 可实现。

### 3.3 其他新增项

| 项 | 必要性 | 状态 |
|---|---|---|
| `watchdogGraceMs` 内部常量 | 有限看门狗 | 建议内部常量；配置化需单独批准 |
| `AdArbiter` 内部模块 | 超时仲裁 | 设计已给出，未实现 |
| BE-006 `boundary.test.ts:132-145` 断言迁移 | 核心退出广告超时 | **待批准，本轮不改** |
| `AD_TIME_UNVERIFIED/AD_ABANDONED/AD_WATCHDOG_CLOCK_ERROR` | 诊断 | 内部 `Id`，不扩展公共 `ErrorCode` |

## 4. 最终状态

**`BE-010_PRE_R2_CONTRACT_BLOCKED`**

- 六项设计均有源码依据与可实现性论证；
- PRE-R2-05 关闭；其余待审核；
- 唯一硬缺口为 PRE-R2-01 的平台接收时间证据，需最小公共契约调整；
- 解决契约缺口后可转为 `BE-010_PRE_R2_DESIGN_READY_FOR_REVIEW`。

## 5. 不改变

- D-03 后台不失败、可信证据发奖、禁止夹取/追溯；D-05 活动窗口阻断全部玩家新写、不暂停挂机、重放不算新写。
- 不重新讨论广告收益数值，不重设计五类权益。
- 不改 BE-009 三槽协议、D03/D04/C04、对象身份与流水保留。
- 本轮不改生产代码/契约/配置/测试/前端，不合并 main、不创建 tag。
