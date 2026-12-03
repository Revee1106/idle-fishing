# BE-002 FINAL-02 门禁与问题报告（ISSUE_REPORT）

## 1. 本轮实测发现与需负责人 FINAL-03 裁决项

| ID | 类别 | 状态 | 说明与影响范围 |
|---|---|---|---|
| FE-BE002-MATH-01 | 跨端非线性差异（目标端 B） | `REVIEW_REQUIRED` | 微信开发者工具（`Stable 2.01.2510280` / SDK `3.18.1`）所有硬门禁与补充全状态比较通过，但候选非线性抽样 `Math.pow` 出现 **4 条最终层 1-ULP 差异**（`CR_SMP_007`、`CR_SMP_013`、`CR_SMP_031`、`CR_SMP_050`）及 1 条纯诊断差异（`CR_SMP_030`），官方比较器退出码 `2`。交负责人 FINAL-03 裁决，未修改算法或黄金。 |
| FE-BE002-MATH-02 | 跨端非线性差异（目标端 C） | `REVIEW_REQUIRED` | 真机 `HUAWEI PLA-AL10`（HarmonyOS `4.3.0` / Android 12 API 31 兼容层 / `arm64-v8a` / 微信 `8.0.80` / SDK `3.18.2`）所有硬门禁与补充全状态比较通过，但候选非线性抽样 `Math.pow` 出现 **1 条最终层 1-ULP 差异**（`CR_SMP_049`），官方比较器退出码 `2`。交负责人 FINAL-03 裁决，未修改算法或黄金。 |
| FE-BE002-ENV-01 | 平台覆盖边界（HarmonyOS） | `OBSERVATION` | 目标端 C 实测设备为 `HUAWEI PLA-AL10`（真实系统 HarmonyOS `4.3.0`，通过 Android 12 兼容层运行微信小游戏），按规范如实记录真实系统与运行方式，**不自动等同于全部原生 Android 机型**。 |
| FE-BE002-ENV-02 | 平台覆盖缺失（iOS 真机） | `NOT_RUN` | 当前环境无可用物理 iPhone / iPad，目标端 D 严格保留 `NOT_RUN`，未以模拟器或桌面 Safari 冒充。 |
| FE-BE002-CAP-01 | 微信真机运行时能力观察 | `OBSERVATION` | 真机 `HUAWEI PLA-AL10` 微信小游戏环境 `hasTextEncoder = false`（与 Web/DevTools 不同）；后端正式核心 `random/utf8.mjs` 未依赖全局 `TextEncoder`，UTF-8 黄金向量全部精确通过。后续模块亦不得假定微信小游戏存在全局 `TextEncoder`。 |
| FE-BE002-PERF-01 | 环境专项性能观察 | `OBSERVATION` | 24h 环境专项最大单片耗时：Cocos Web 最大 `5.70 ms`（后 3 次 `1.10–3.60 ms`）、微信开发者工具最大 `10.20 ms`（连续 `92.00–218.20 ms`）、真机 `HUAWEI PLA-AL10` 最大 **`0.56 ms`**（连续 **`25.74–27.07 ms`**）。微信开发者工具模拟器存在超过 4 ms / 8 ms 观察参考值的尖峰，真机远优于目标。严格如实记录，未优化或改动后端算法。 |
| FE-BE002-IO-01 | 微信小游戏调试导出限制 | `RESOLVED_IN_HARNESS` | 实测确认微信小游戏真机未开放 `wx.shareFileMessage`、`wx.setClipboardData` 受 MP 后台隐私指引限制、微信开发者工具 2.01 已移除真机调试 1.0 且 2.0 Console 在安卓小游戏上挂载在空 `main_context`。已在隔离验收脚本中通过构建期可选注入本地测试接收 URL 解决无损 JSON 采集（默认 `null`，零硬编码 IP，零进入正式代码）。 |

## 2. 本轮未发生的技术阻塞

- 未发生 BigInt 语法转换失败、Cocos 3.8.8 编译失败、微信小游戏编译/加载失败、DataView 能力不足或核心运行时异常（Cocos Web、微信开发者工具、真机 `HUAWEI PLA-AL10` 均证实 `hasBigInt = true`、`hasDataView = true`、`hasDataViewBigUint64 = true`）。
- 三大实测目标端与 FINAL-01 冻结 Node 基线在全部正式核心能力（RNG-01/02/03、UTF-8、U53、Nat、core-math v2 228 项、2 个 RELEASE 环境用例、24h 环境专项 5 次采样完整业务状态与 RNG 四词）上均为 **0 差异（`EXACT_MATCH`）**。

## 3. 继承的既有门禁与问题状态（严禁提前关闭）

| 事项 | 当前状态 | 依据 |
|---|---|---|
| `BE-002` 整体最终验收 | `PENDING_FINAL_03` | 待负责人就两项 `REVIEW_REQUIRED` 非线性 `Math.pow` 差异及 iOS `NOT_RUN` 做出 FINAL-03 最终裁决 |
| `IF-002` 整体状态 | 未宣称整体 PASS | 待负责人最终裁决 |
| `G2-01`、`G2-02` | `NOT_RUN` | 正式 M05/M06、FSM、结算与存档事务不在本轮范围 |
| `G3-01`、`G3-02` | 子项实测已归档，待负责人裁决 | Node `PASS`、Cocos Web `PASS`、微信工具 `REVIEW_REQUIRED`、真机 PLA-AL10 `REVIEW_REQUIRED`、iOS `NOT_RUN` |
| `G3-03`（完整 24h 捕鱼性能） | `NOT_RUN` | 本轮仅为环境专项负载测量 |
| `G3-04`（正式发行与版本兼容） | `NOT_RUN` | 未执行整包发行验收 |
| 完整 `ENV-T01/T02`、`CONS-T01/T02`、`SAVE-T06` | `NOT_RUN` | 依赖后续 M04/M05/FSM 与存档事务实现 |
| `ISS-006` | `DEFERRED_NON_BLOCKING` | 按规范维持 |
| `ISS-007`、`ISS-008`、`ISS-009` | `OPEN` | 按规范维持 |
| `engineVersion` / `schemaVersion` | `engine.v0.3` / `1` | 未升级 |
