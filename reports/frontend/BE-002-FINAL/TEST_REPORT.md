# BE-002 FINAL-02 测试与比较报告（TEST_REPORT）

## 1. 构建与产物核验结果

| 检查项 | 命令 | 退出码 | 结果摘要 | 证据 |
|---|---|---:|---|---|
| 依赖安装与 Workspace Junction 核验 | `npm ci` + `node_modules\@idle-fishing` 检查 | 0 | 3 个 workspace junction 全部指向 `E:\idle-fishing-frontend\packages\*` | [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) |
| 正式产物构建与 69/69 SHA-256 核验 | `npm run build:contracts && npm run build:cocos && node tests/backend/be-002/portable/build.mjs` + `sync-be002-artifacts.mjs` | 0 | 69/69 文件哈希与 FINAL-01 清单完全一致；隔离同步 51 个正式文件（排除 18 个 legacy `spike/` 文件） | [be002-sync-manifest.json](evidence/be002-sync-manifest.json) |
| Cocos Web 构建 | `node apps/game-client/scripts/build-be002-cocos.mjs web-mobile` | 0（Cocos 原始码 36） | 25 文件，2210.95 KB；BigInt 字面量与调用完整保留；0 `Missing class`；0 spike 标记 | [build-web-mobile.log](evidence/web/build-web-mobile.log) · [build-identity.json](evidence/web/build-identity.json) |
| Cocos 微信小游戏构建 | `node apps/game-client/scripts/build-be002-cocos.mjs wechatgame` | 0（Cocos 原始码 36） | 30 文件，2122.28 KB；BigInt 字面量与调用完整保留；0 `Missing class`；0 spike 标记 | [build-wechatgame.log](evidence/wechat-devtools/build-wechatgame.log) · [build-identity.json](evidence/wechat-devtools/build-identity.json) |
| 微信小游戏包静态审计 | `node tests/frontend/be-002-final/audit-be002-wechat-build.mjs` | 0 | **14/14 PASS**（`game.js`/`game.json`/`project.config.json`/`src/settings.json`/`assets/main/index.js`、`enhance=true`、BigInt 原样保留、0 polyfill、0 spike） | [wechat-build-audit.json](evidence/wechat-devtools/wechat-build-audit.json) |
| 既有前端单测回归 | `npm --prefix apps/game-client run test:frontend` | 0 | **36/36 PASS**，零回归 | 运行于本轮终端验证 |

## 2. 目标端 A：Cocos Web 实测详情

- **实际浏览器**：Chrome `158.0.8127.37` / V8 `15.8.62.31` / Windows 10 x64（`C:\Program Files\Google\Chrome\Application\chrome.exe`）
- **runtimeLabel**：`Cocos 3.8.8 web-mobile / Win32 / Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`
- **构建包身份**：`buildId = be002-web-mobile-20261203025150`，`bundleIdentitySha256 = 76c14c7c1c9871d50328938cdaf292dc88b1a6c83bae211410ea4e670bbb1593`
- **控制台与错误**：`consoleErrorCount = 0`，`uncaughtExceptionCount = 0`，`error-log.json = []`（见 [console.log](evidence/web/console.log)）
- **页面截图**：[web-boot.png](evidence/web/web-boot.png) · [web-correctness-done.png](evidence/web/web-correctness-done.png) · [web-perf-done.png](evidence/web/web-perf-done.png)

### 2.1 正确性验收与官方比较

- 原始报告：[target-raw.json](evidence/web/target-raw.json)（完整未截断 UTF-8，`399,277` 字节，SHA-256 `5b729414ed5569b36b9f9f945322075e28dccf5124cede5075f6085fe522de57`）
- 官方比较命令：
  `node tests/backend/be-002/portable/run-node.mjs compare reports/frontend/BE-002-FINAL/evidence/web/target-raw.json reports/frontend/BE-002-FINAL/evidence/web/target-gates.json`
- **实际退出码**：`0`（`PASS`）
- **官方门禁细项**（详见 [target-gates.json](evidence/web/target-gates.json) 与 [official-compare.log](evidence/web/official-compare.log)）：
  - `foundation`（RNG-01/02/03、UTF-8、U53、Nat）：`PASS`（`issues = []`）
  - `d05` v3：
    - `schemaValid=true`、`baselineValid=true`、`structureValid=true`
    - `rngExactMatch=true`（6 条 RNG 向量全精确匹配）
    - `alpha1Exact`: `7/7 PASS`
    - `goldens`: `12/12 PASS`（目标端真实执行）
    - `bigIntAvailable=true`
    - `sampleSelectedExactMatch=true`（52 条抽样向量 0 最终差异）
    - `diagnosticDifferences`: `powBitDiffs=[]`、`rawIndexDiffs=[]`、`clampedIndexDiffs=[]`（连纯诊断层也 0 位差异）
    - `hardGatesPassed=true`、`overallStatus=PASS`
  - `coreMath` v2：`valid=true`，228/228 项全通过（`ratio=44`, `ratioInvalid=6`, `curve=66`, `curveInvalid=4`, `quant=28`, `work=4`, `actionRate=10`, `completion=29`, `integrations=29`, `schedules=4`, `scheduleSlices=4`）
  - `environment`：`2/2` RELEASE 用例全通过（`ENV-RELEASE-LIFECYCLE`、`ENV-MULTI-VERSION-TIES` 全部轨迹与恢复状态精确一致）

### 2.2 补充跨端精确全状态比较（对比 FINAL-01 冻结 Node 基线）

详见 [supplementary-comparison.json](evidence/web/supplementary-comparison.json)：
1. `foundation.rng02`：连续 1000 抽、恢复 1000 抽及结束四词逐项 `Object.is` 精确比对 -> **`EXACT_MATCH`（0 diff）**。
2. `foundation.rng03`：环境流名、初始/观测 wait 四词及前后各 5 次抽样逐项 `Object.is` 精确比对 -> **`EXACT_MATCH`（0 diff）**。
3. 24 小时环境专项 5 次采样（`one` 与 `split` 的 `state`、全部 RNG 四词、`projections`、`metrics`、`slices`）剔除 `runtimeLabel`/`timer`/实际耗时后与 FINAL-01 冻结 Node 性能报告逐项精确比对 -> **`EXACT_MATCH`（0 diff）**。

### 2.3 24 小时环境专项性能（仅环境模块，非完整捕鱼 G3-03）

原始性能文件：[environment-performance.json](evidence/web/environment-performance.json)（`47,174` 字节，SHA-256 `e052e38c0a101aa262de02a05cd53bf650eda08161746ae2cd162010b2040dec`）

- 冻结负载：24h（86,400,000 ms）、3 地区、6 周期事件、`rootSeed=1314159`、48 节点切片预算、2 次预热、5 次正式采样。
- 实际计时 API：`performance.now (DOMHighResTimeStamp ms)`（校准比 `0.996`）。
- 操作计数（每次采样连续与分片完全一致，且与 Node 冻结计数精确一致）：
  - 日相边界 `24`、天气切换 `2640`、事件检查 `8886`、事件开始 `1520`、事件到期 `1518`、切片数 `266`。
- 连续与分片一致性：`matchesContinuous = true`，`issues = []`。

| 采样序号 | 连续推进（ms） | 分片总耗时（ms） | 最大单片耗时（ms） | 切片数 |
|---:|---:|---:|---:|---:|
| Sample 1 | 76.50 | 104.90 | 5.40 | 266 |
| Sample 2 | 66.60 | 97.60 | 5.70 | 266 |
| Sample 3 | 64.60 | 93.90 | 3.60 | 266 |
| Sample 4 | 50.30 | 83.80 | 1.10 | 266 |
| Sample 5 | 57.50 | 88.80 | 1.50 | 266 |
| **汇总区间** | **50.30–76.50 ms** | **83.80–104.90 ms** | **1.10–5.70 ms（最大 5.70 ms）** | **266** |

> 观察记录：连续推进（50.30–76.50 ms）远低于 200 ms 目标观察值及 500 ms 硬上限参考；最大单片耗时（前两次采样 5.40 / 5.70 ms，后三次稳定在 1.10–3.60 ms）高于 4 ms 观察目标、低于 8 ms 参考硬上限（与 FINAL-01 Node 最大单片 5.54 ms 处于同一量级）。本测量仅为环境专项，不宣称 G3-03 完整捕鱼性能 PASS。

## 3. 目标端 B/C/D 状态

- **目标端 B（微信开发者工具）**：Cocos `wechatgame` 构建与静态审计已通过（14/14 PASS）；因本机微信开发者工具 CLI 服务端口处于关闭状态（见 [wechat-cli-check.log](evidence/wechat-devtools/wechat-cli-check.log)）且需要用户登录/导入运行，运行时实测当前为 `NOT_RUN`（`WAITING_FOR_DEVICE`）。
- **目标端 C（Android 真机）**：`NOT_RUN`（需用户扫码预览真实 `be002-wechatgame` 构建包并导出报告）。
- **目标端 D（iOS 真机）**：`NOT_RUN`（需用户扫码预览真实 `be002-wechatgame` 构建包并导出报告）。

详见 [DEVICE_ACTIONS.md](DEVICE_ACTIONS.md)。
