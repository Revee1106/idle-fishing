# BE-002 FINAL-03 最终裁决归档（FINAL_DISPOSITION）

## 1. 最终裁决

**BE-002_CONDITIONAL_PASS**

- BE-002-A/B/C 的生产实现及独立审核结果保持 **PASS**。
- 允许结束当前开发工作包。
- 该裁决**不等同于** IF-002 所有目标运行时及完整业务门禁无条件通过。本文件登记仍属 `NOT_RUN` 或待后续正式业务验收的门禁，并明确其关闭条件（见第 9 节）。

## 2. 冻结基线

| 角色 | 标识 |
|---|---|
| 生产源码（运行时冻结基线） | `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9` |
| 后端 FINAL-01 交付候选 | `b820d85c1b1b7d800cb8d0534ae088555aaba9c5` |
| 前端 FINAL-02 交付候选 | `dd0342da5ef850a6d4bcd0ba225b495fe7b03d03` |
| 前端专项证据分支 | `integration/be-002-final`（HEAD = `dd0342da5ef850a6d4bcd0ba225b495fe7b03d03`） |

运行时源码树 `packages/game-core/src` 在冻结基线与后端 FINAL-01 候选上均为同一 Git tree `57a6de233eb2cd15cfa451fb45a2dc173336fb0c`，未变化。

前端 FINAL-02 实测消费的后端正式产物为 FINAL-01 清单的 **69/69** 文件（SHA-256 消费清单摘要 `d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`），与冻结后端候选同源一致。

## 3. 逐项差异裁决

以下裁决**仅针对当前已实测向量**，差异原始数据位于前端专项证据分支 `integration/be-002-final` @ `dd0342da5ef850a6d4bcd0ba225b495fe7b03d03` 的 `reports/frontend/BE-002-FINAL/evidence/{wechat-devtools,android}/`。

| 向量 ID | 裁决 | 说明 |
|---|---|---|
| `CR_SMP_007` | `ACCEPTED_INVALID_CONFIG_DIAGNOSTIC` | 理论概率跨度非法，生产配置入口应拒绝。该向量不属于合法正式配置，其浮点差异不构成跨端一致性缺陷。 |
| `CR_SMP_013` | `ACCEPTED_INVALID_CONFIG_DIAGNOSTIC` | 理论概率跨度非法，生产配置入口应拒绝。同上。 |
| `CR_SMP_030` | `ACCEPTED_DIAGNOSTIC_ONLY` | 仅浮点诊断层不同，最终结果一致。最终 `selectedIndex / selectedWeight` 两端均为 `0 / 1`，不构成行为差异。 |
| `CR_SMP_031` | `ACCEPTED_BOUNDARY_LIMITATION_FOR_BE002` | 合法配置首桶极端边界。Node 为 **2 克**，微信开发者工具为 **1 克**，精确数学参考为 **1 克**。**该配置为合法配置，不得描述为非法配置。** 保留正式 M05、内容与跨端恢复验收要求。 |
| `CR_SMP_049` | `ACCEPTED_EXTREME_RANGE_LIMITATION_FOR_BE002` | 合法极大区间（S02）的已知边界风险。Node 与鸿蒙真机（`HUAWEI PLA-AL10`）最终重量相差 **1 克**。 |
| `CR_SMP_050` | `ACCEPTED_EXTREME_RANGE_LIMITATION_FOR_BE002` | 合法极大区间（S02）的已知边界风险。Node 与微信开发者工具最终重量相差 **1 克**。 |

### 3.1 逐项原始证据对照

- `CR_SMP_007`：`a=161, b=171, n=11`，Node `powBits=0x3fed1745d1745d17` → `selectedIndex=10`；微信工具 `0x3fed1745d1745d16` → `selectedIndex=9`（1 ULP）。证据：[wechat-devtools/target-gates.json]、[wechat-devtools/official-compare.log]。
- `CR_SMP_013`：`a=1, b=100, n=100`，Node `selectedIndex=98`；微信工具 `selectedIndex=99`（1 ULP）。证据同上。
- `CR_SMP_030`：`a=1, b=11, n=11`，`powBits`/`scaledBits` 相差 1 ULP，但两端 `selectedIndex=0`、`selectedWeight=1`，最终一致。证据同上。
- `CR_SMP_031`：`a=1, b=100, n=100, alpha=0.12535577716556084, uBits=0x3ca0000000000000, uJ=1`；Node `selectedIndex=1 / selectedWeight=2`；微信工具 `selectedIndex=0 / selectedWeight=1`；精确数学参考为 1 克。证据：[wechat-devtools/target-gates.json]。
- `CR_SMP_049`：`bucket_skip_s02`，`a=1, b=9007199254740989, n=9007199254740989, alpha=1.0000000000000002, uBits=0x3fe64f765fd8ada9`；Node `selectedWeight=6279819320405415`；真机 `selectedWeight=6279819320405416`（相差 1 克）。证据：[android/target-gates.json]、[android/official-compare.log]。
- `CR_SMP_050`：`bucket_skip_s02`，`uBits=0x3fe64f765fd8adaa`；Node `selectedWeight=6279819320405416`；微信工具 `selectedWeight=6279819320405417`（相差 1 克）。证据：[wechat-devtools/target-gates.json]。

（以上路径均相对 `integration/be-002-final` @ `dd0342da5ef850a6d4bcd0ba225b495fe7b03d03` 的 `reports/frontend/BE-002-FINAL/evidence/`。）

## 4. 裁决范围与原始记录保全

- 本裁决**仅**适用于当前已实测向量及 BE-002 阶段，**不自动批准**所有未来正式配置的跨平台抽样差异。
- 原始比较器的 `REVIEW_REQUIRED` 结论、退出码 `2` 及差异报告**必须原样保留**。
- **不得**将原始报告改写为 `PASS`；`reports/frontend/BE-002-FINAL/` 与 `reports/backend/BE-002-FINAL/` 的历史原始报告、`target-gates.json`、`official-compare.log`、`target-raw.json` 等一律不改动、不复制、不覆盖。

## 5. 后续实现约束

- 继续保留 **B-D05 方案 C**。
- **不得**修改 `Math.pow` 表达式、BigInt 精确路径、RNG、配置认证阈值或黄金数据。
- 正式 **M05** 必须执行实际鱼重抽样验收。
- 正式内容应验证合法鱼重参数下的目标运行时行为。
- 已锁定的鱼重必须作为正式整数状态保存。
- **不得**在读档后重新抽取或重新计算已锁定鱼重。
- 跨设备恢复及尚未完成的抽样过程仍需按正式业务契约验证。
- **不得**放宽已有持久化克数、资产和状态精确相等要求。

## 6. 设备与性能验收状态

| 目标运行时 | 硬门禁 | 最终状态 |
|---|---|---|
| Node / Cocos Web（Chrome 158 / V8 15.8） | 全部通过（官方 `PASS`，退出码 `0`） | **已通过**。 |
| 微信开发者工具（`Stable 2.01.2510280` / SDK `3.18.1`） | 全部硬门禁通过（RNG 6/6、alpha=1 7/7、黄金 12/12、coreMath 228/228、env 2/2、BigInt=true） | 硬门禁通过；`REVIEW_REQUIRED`（退出码 `2`）的非线性差异 `CR_SMP_007/013/030/031/050` 按本裁决登记。 |
| 真机 `HUAWEI PLA-AL10`（HarmonyOS 4.3.0 / Android 12 API 31 兼容层 / `arm64-v8a` / 微信 8.0.80 / SDK 3.18.2） | 全部硬门禁通过（含 `hasTextEncoder=false` 下 UTF-8 仍精确通过） | 硬门禁通过；`REVIEW_REQUIRED`（退出码 `2`）的非线性差异 `CR_SMP_049` 按本裁决登记。 |
| 原生 Android 真机（独立于 HarmonyOS 兼容运行） | `NOT_RUN` | **后续补测**。 |
| iOS 真机 | `NOT_RUN` | **后续补测**（不得以 Safari/模拟器冒充）。 |

- **HarmonyOS 4.3.0 的 Android 兼容运行不得冒充全部原生 Android 覆盖。**
- 24 小时环境专项：完整业务状态、RNG 四词与操作计数（24 日相边界、2640 天气切换、8886 检查、1520 开始、1518 到期、266 切片）在各端全部一致。
- 微信开发者工具最大单片 **10.20 ms** 登记为**非阻塞性能观察**；真机最大单片 **0.56 ms**。
- **不宣称**完整捕鱼业务 `G3-03 PASS`（本轮仅环境模块专项负载）。

## 7. 平台能力观察

- 微信真机没有全局 `TextEncoder`；后端正式核心 `random/utf8.mjs` 未依赖全局 `TextEncoder`，UTF-8 黄金精确通过；后续模块亦不得假定微信小游戏存在全局 `TextEncoder`。
- 微信开发者工具与真机 `wx.getPerformance().now()` 的实测单位不同（工具侧校准 `ms` ratio≈1.003，真机侧为 `us->ms` ratio≈996.70）。
- 后续正式平台适配必须统一时间单位并验证单调计时行为。
- 专项 LAN 证据接收器（`receive-device-evidence.mjs`）与构建期可选注入的导出接线（`--collector-url`，默认 `null`）**不得进入正式发行包**。

## 8. 门禁与问题状态（当前）

| 事项 | 状态 |
|---|---|
| BE-002-A/B/C 生产实现与独立审核 | **PASS**（保持） |
| BE-002 整体最终裁决 | **BE-002_CONDITIONAL_PASS**（本文件） |
| IF-002 整体目标运行时与完整业务门禁 | **未宣称整体 PASS** |
| G2-01、G2-02 | `NOT_RUN`（正式 M05/M06、节点与事务未验收） |
| G3-01、G3-02 | Node/Cocos Web `PASS`；微信工具与真机为硬门禁通过 + 已裁决非线性差异；原生 Android/iOS `NOT_RUN` |
| G3-03（完整 24h 捕鱼性能） | `NOT_RUN`（仅环境专项负载） |
| G3-04（正式发行与版本兼容） | `NOT_RUN` |
| 完整 ENV-T01/T02、CONS-T01/T02、SAVE-T06 | `NOT_RUN`（待 M04/M05/FSM 与存档事务） |
| `ISS-006` | `DEFERRED_NON_BLOCKING`（保持） |
| `ISS-007`、`ISS-008`、`ISS-009` | `OPEN`（保持） |
| `engineVersion` / `schemaVersion` | `engine.v0.3` / `1`（未升级） |

## 9. 后续验收责任与关闭条件

| 门禁 | 责任承接 | 关闭条件 |
|---|---|---|
| 正式 M05 鱼重抽样 | 后端 AI（业务实现） | 在正式内容上执行实际鱼重抽样验收，合法鱼重参数下目标运行时行为符合契约；已锁定鱼重以正式整数状态保存。 |
| `G2-01/02`（正式 M05/M06、FSM、结算、存档事务） | 后端 AI | 对应正式模块实现并验收通过。 |
| `G3-01/02` 原生 Android 真机 | 前端 AI（设备实测） + 后端复核 | 独立原生 Android 真机完成硬门禁实测并按本流程登记差异。 |
| `G3-01/02` iOS 真机 | 前端 AI（设备实测） + 后端复核 | 物理 iOS 真机完成硬门禁实测（不得以模拟器替代）。 |
| `G3-03` 完整 24h 捕鱼性能 | 前端 AI + 业务验收 | 完整捕鱼业务语境下测量并验收通过。 |
| `G3-04` 正式发行/版本兼容 | 双方 + 设计方 | 整包发行与版本兼容验收通过。 |
| 跨设备恢复与抽样闭环 | 后端 AI | 按正式业务契约验证读档后不重抽/不重算已锁定鱼重，持久化克数/资产/状态精确相等不放松。 |
| `ISS-007/008/009` | 各自负责人 | 按问题单关闭条件处理至 `CLOSED`。 |

## 10. 归档范围与零修改声明

- 本次 FINAL-03 仅在 `reports/backend/BE-002-FINAL/` 新增本文件 `FINAL_DISPOSITION.md`。
- **不复制、不修改、不覆盖**任何历史原始报告与证据。
- **不修改**生产源码、公共契约、正式配置、黄金期望、比较器及依赖：
  - 运行时源码树 `packages/game-core/src` 保持 `57a6de233eb2cd15cfa451fb45a2dc173336fb0c`；
  - `packages/game-core/src`、`packages/contracts`、`packages/game-config`、`packages/game-application`、`docs/`、`config/`、`apps/`、`package.json`、`package-lock.json` 相对冻结基线 `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9` 的 Git 差异为 **零**。
- `engineVersion` / `schemaVersion` 不变（`engine.v0.3` / `1`）。
- `ISS-006` 保持 `DEFERRED_NON_BLOCKING`；`ISS-007/008/009` 保持 `OPEN`。
- `G2/G3` 未完成项保持未完成状态。
- 本文件提交仅落在 `dev/be-002` 并正常推送；**不合并** `main`，**不合并**整个前端专项验收分支。
