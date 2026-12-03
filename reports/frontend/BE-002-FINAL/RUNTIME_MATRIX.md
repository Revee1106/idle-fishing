# BE-002 FINAL-02 跨运行时实测矩阵（RUNTIME_MATRIX）

- **FINAL-01 交付候选 SHA**：`b820d85c1b1b7d800cb8d0534ae088555aaba9c5`
- **冻结后端生产源码 SHA**：`6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`
- **消费正式产物清单 SHA-256**（51 文件，69/69 与 FINAL-01 完全一致）：`d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`

## 1. 目标运行时总览

| 目标端 | 运行环境与包身份 | 正确性官方比较 | 补充精确状态比较（RNG-02/03 & 24h Perf） | 24h 环境专项性能 | 最终状态 | 证据路径 |
|---|---|---|---|---|---|---|
| Node（FINAL-01 冻结基线） | Node `v24.20.0` / V8 `13.6.233.17-node.53` / Win x64 / Cocos ESM | `PASS`（退出码 `0`） | 基线参考源 | 连续 `70.52–149.29 ms`；分片 `97.48–143.31 ms`；最大单片 `5.54 ms`（266 片） | 已由 FINAL-01 归档 | `reports/backend/BE-002-FINAL/evidence/portable-node/` |
| **目标端 A：Cocos Web** | Cocos `3.8.8` `web-mobile` / Chrome `158.0.8127.37` / V8 `15.8.62.31`（`be002-web-mobile-20261203025150`，SHA-256 `76c14c7c...bbb1593`） | **`PASS`（退出码 `0`）**，0 最终差异，0 诊断位差异，228/228 coreMath，2/2 env | **`EXACT_MATCH`**（`rng02` 0 diff、`rng03` 0 diff、`perf` 5 采样全状态 0 diff） | `performance.now`（ms）：连续 `50.30–76.50 ms`；分片 `83.80–104.90 ms`；最大单片 `5.70 ms`（266 片） | **实测通过（待 FINAL-03 裁决）** | [evidence/web/](evidence/web/) |
| **目标端 B：微信开发者工具** | Cocos `3.8.8` `wechatgame` / 微信开发者工具 `2.01.2510280` / 基础库 `3.18.1` / `iPhone 12/13 (Pro)` 模拟（`be002-wechatgame-20261203025712`，AppID `wxe5a726b21f022962`，SHA-256 `79622eee...8c5f86f6c`） | **`REVIEW_REQUIRED`（退出码 `2`）**；全部硬门禁通过（RNG 6/6、alpha=1 7/7、黄金 12/12、coreMath 228/228、env 2/2、BigInt=true）；**4 条非线性最终差异**（`CR_SMP_007/013/031/050`）+ 1 条纯诊断差异（`CR_SMP_030`） | **`EXACT_MATCH`**（`rng02` 0 diff、`rng03` 0 diff、`perf` 5 采样全状态 0 diff） | `wx.getPerformance().now()`（校准 ms，ratio=1.003）：连续 `92.00–218.20 ms`；分片 `173.30–326.40 ms`；最大单片 `10.20 ms`（266 片） | **实测完成，交负责人 FINAL-03 裁决** | [evidence/wechat-devtools/](evidence/wechat-devtools/) |
| **目标端 C：Android / HarmonyOS 真机** | Cocos `3.8.8` `wechatgame` / `HUAWEI PLA-AL10`（真实系统 **HarmonyOS 4.3.0**，微信侧 Android 12 / API 31 兼容层，`arm64-v8a`）/ 微信 `8.0.80` / 基础库 `3.18.2 [1685]`（`be002-wechatgame-20261203055728`，SHA-256 `68d4a135...294905`，正式核心 69/69 同源一致） | **`REVIEW_REQUIRED`（退出码 `2`）**；全部硬门禁通过（RNG 6/6、alpha=1 7/7、黄金 12/12、coreMath 228/228、env 2/2、BigInt=true、`hasTextEncoder=false` 下 UTF-8 仍精确通过）；**1 条非线性最终差异**（`CR_SMP_049`） | **`EXACT_MATCH`**（`rng02` 0 diff、`rng03` 0 diff、`perf` 5 采样全状态 0 diff） | `wx.getPerformance().now() / 1000`（校准 us->ms，ratio=996.70）：连续 **`25.74–27.07 ms`**；分片 **`33.84–35.50 ms`**；最大单片 **`0.56 ms`**（266 片） | **实测完成，交负责人 FINAL-03 裁决**（注：HarmonyOS 4.3.0 Android 兼容运行，不自动等同于全部原生 Android 机型） | [evidence/android/](evidence/android/) |
| **目标端 D：iOS 真机** | 无可用物理 iPhone / iPad 设备 | `NOT_RUN` | `NOT_RUN` | `NOT_RUN` | **`NOT_RUN`**（用户确认无物理 iOS 设备，严禁以 Safari / 模拟器替代） | [evidence/ios/](evidence/ios/) |

## 2. 门禁口径声明（按规范严禁提前宣称）

- 本轮 **不宣称**：`BE-002 FINAL PASS`、`IF-002 整体 PASS`、正式 M05/M06 完成、`G2-01/02 PASS`、完整 FSM/结算/存档事务 PASS、完整 `ENV-T01/T02` PASS、完整 `CONS-T01/T02`/`SAVE-T06` PASS、`G3-03` 完整 24h 捕鱼性能 PASS 或 `G3-04` 正式发行/版本兼容 PASS。
- `G3-01` / `G3-02` 子项如实记录：
  - Node（Cocos ESM）：FINAL-01 已验证 `PASS`。
  - Cocos Web（Chrome 158 / V8 15.8）：官方 `PASS`（退出码 `0`）+ 补充全状态 `EXACT_MATCH`。
  - 微信开发者工具（2.01.2510280 / SDK 3.18.1）：官方 `REVIEW_REQUIRED`（退出码 `2`，硬门禁全通过、4 条候选抽样非线性 `Math.pow` 差异）+ 补充全状态 `EXACT_MATCH`。
  - 真机 `HUAWEI PLA-AL10`（HarmonyOS 4.3.0 / Android 12 兼容层 / `arm64-v8a` / 微信 8.0.80 / SDK 3.18.2）：官方 `REVIEW_REQUIRED`（退出码 `2`，硬门禁全通过、1 条候选抽样非线性 `Math.pow` 差异 `CR_SMP_049`）+ 补充全状态 `EXACT_MATCH`。
  - iOS 真机：`NOT_RUN`。
  - 上述结果统一提交负责人进行 **FINAL-03 裁决**。
- `ISS-006` 保持 `DEFERRED_NON_BLOCKING`；`ISS-007` / `ISS-008` / `ISS-009` 保持 `OPEN`。
- `engineVersion = engine.v0.3`，`schemaVersion = 1`（未升级）。
