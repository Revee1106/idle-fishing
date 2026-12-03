# BE-002 FINAL-02 跨运行时实测矩阵（RUNTIME_MATRIX）

- **FINAL-01 交付候选 SHA**：`b820d85c1b1b7d800cb8d0534ae088555aaba9c5`
- **冻结后端生产源码 SHA**：`6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`
- **消费正式产物清单 SHA-256**（51 文件，69/69 与 FINAL-01 一致）：`d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`

## 1. 目标运行时总览

| 目标端 | 构建状态与包身份 | 正确性官方比较 | 补充精确状态比较（RNG-02/03 & 24h Perf） | 24h 环境专项性能 | 最终状态 | 证据路径 |
|---|---|---|---|---|---|---|
| Node（FINAL-01 冻结基线） | Node v24.20.0 / V8 13.6.233.17-node.53 / Cocos ESM | `PASS`（退出码 `0`） | 基线参考源 | 连续 `70.52–149.29 ms`；分片 `97.48–143.31 ms`；最大单片 `5.54 ms`（266 片） | 已由 FINAL-01 归档 | `reports/backend/BE-002-FINAL/evidence/portable-node/` |
| **目标端 A：Cocos Web** | Cocos 3.8.8 `web-mobile` 成功（`be002-web-mobile-20261203025150`，Bundle SHA-256 `76c14c7c...bbb1593`） | **`PASS`（退出码 `0`）**，0 诊断差异，228/228 coreMath，2/2 env | **`EXACT_MATCH`**（`rng02` 0 diff，`rng03` 0 diff，`perf` 5 采样全状态 0 diff） | Chrome 158.0.8127.37 / V8 15.8.62.31（`performance.now`）：连续 `50.30–76.50 ms`；分片 `83.80–104.90 ms`；最大单片 `5.70 ms`（266 片） | **实测通过（待负责人 FINAL-03 裁决）** | [evidence/web/](evidence/web/) |
| **目标端 B：微信开发者工具** | Cocos 3.8.8 `wechatgame` 构建与静态审计 **14/14 PASS**（`be002-wechatgame-20261203025712`，Bundle SHA-256 `d1da0eea...99debe20`，BigInt 原样保留） | `NOT_RUN`（等待用户开启工具/导入运行） | `NOT_RUN` | `NOT_RUN` | **`WAITING_FOR_DEVICE`**（工具 CLI 服务端口关闭，需用户操作） | [evidence/wechat-devtools/](evidence/wechat-devtools/) |
| **目标端 C：Android 真机** | 复用已通过审计的同一 `be002-wechatgame` 构建包（`d1da0eea...99debe20`） | `NOT_RUN`（等待用户扫码预览实测） | `NOT_RUN` | `NOT_RUN` | **`NOT_RUN`**（等待用户设备操作） | [evidence/android/](evidence/android/) |
| **目标端 D：iOS 真机** | 复用已通过审计的同一 `be002-wechatgame` 构建包（`d1da0eea...99debe20`） | `NOT_RUN`（等待用户扫码预览实测） | `NOT_RUN` | `NOT_RUN` | **`NOT_RUN`**（等待用户设备操作） | [evidence/ios/](evidence/ios/) |

## 2. 门禁口径声明（按规范不得越权宣称）

- 本轮 **不宣称** `BE-002 FINAL PASS`、`IF-002 整体 PASS`、正式 M05/M06 完成、`G2-01/02 PASS`、完整 FSM/结算/存档事务 PASS、完整 `ENV-T01/T02` PASS、完整 `CONS-T01/T02`/`SAVE-T06` PASS、`G3-03` 完整 24h 捕鱼性能 PASS 或 `G3-04` 正式发行/版本兼容 PASS。
- `G3-01` / `G3-02` 子项当前状态：
  - Node（Cocos ESM）：FINAL-01 已验证通过。
  - Cocos Web（Chrome 158 / V8 15.8）：本轮实测 `PASS`（官方退出码 0 + 补充精确状态 `EXACT_MATCH` + 0 控制台报错）。
  - 微信开发者工具 / Android 真机 / iOS 真机：待用户完成设备操作后补齐并由负责人 FINAL-03 最终裁决。
- `ISS-006` 保持 `DEFERRED_NON_BLOCKING`；`ISS-007` / `ISS-008` / `ISS-009` 保持 `OPEN`。
- `engineVersion = engine.v0.3`，`schemaVersion = 1`（未升级）。
