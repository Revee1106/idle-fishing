# BE-002 FINAL-02 测试与比较报告（TEST_REPORT）

## 1. 构建、产物核验与既有回归汇总

| 检查项 | 命令 | 退出码 | 结果摘要 | 证据 |
|---|---|---:|---|---|
| 依赖安装与 Workspace Junction 核验 | `npm ci` + junction 检查 | 0 | 3 个 workspace junction 均指向 `E:\idle-fishing-frontend\packages\*` | [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) |
| 正式产物构建与 69/69 SHA-256 核验 | `npm run build:contracts && npm run build:cocos && node tests/backend/be-002/portable/build.mjs` + `sync-be002-artifacts.mjs` | 0 | 69/69 文件与 FINAL-01 清单完全一致；隔离同步 51 个正式文件（排除 18 个 legacy `spike/` 文件） | [be002-sync-manifest.json](evidence/be002-sync-manifest.json) |
| Cocos Web 构建 | `node apps/game-client/scripts/build-be002-cocos.mjs web-mobile` | 0（Cocos 36） | 25 文件，2210.95 KB；BigInt 保留；0 spike 标记 | [build-web-mobile.log](evidence/web/build-web-mobile.log) · [build-identity.json](evidence/web/build-identity.json) |
| Cocos 微信小游戏构建（目标端 B） | `node apps/game-client/scripts/build-be002-cocos.mjs wechatgame` + 仅更新 `appid` | 0（Cocos 36） | 30 文件，2122.28 KB；静态审计 **14/14 PASS**；29/30 文件（含全部 13 JS）零变化 | [build-wechatgame.log](evidence/wechat-devtools/build-wechatgame.log) · [appid-patch-manifest.json](evidence/wechat-devtools/appid-patch-manifest.json) · [wechat-build-audit.json](evidence/wechat-devtools/wechat-build-audit.json) |
| Cocos 微信小游戏构建（目标端 C 导出接线版 r3） | `node apps/game-client/scripts/build-be002-cocos.mjs wechatgame --out-name=be002-wechatgame-r3 --collector-url=...` | 0（Cocos 36） | 30 文件，2126.40 KB；静态审计 **14/14 PASS**；消费完全一致的 51 个正式后端产物 | [build-wechatgame-r3.log](evidence/android/build-wechatgame-r3.log) · [build-identity-r3.json](evidence/android/build-identity-r3.json) · [wechat-build-audit-r3.json](evidence/android/wechat-build-audit-r3.json) |
| 既有前端单测回归 | `npm --prefix apps/game-client run test:frontend` | 0 | **36/36 PASS**，零回归 | 本轮终端实测 |

---

## 2. 目标端 A：Cocos Web 实测结果

- **浏览器与引擎**：Chrome `158.0.8127.37` / V8 `15.8.62.31` / Windows 10 x64
- **runtimeLabel**：`Cocos 3.8.8 web-mobile / Win32 / Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`
- **包身份**：`buildId = be002-web-mobile-20261203025150`，Bundle SHA-256 `76c14c7c1c9871d50328938cdaf292dc88b1a6c83bae211410ea4e670bbb1593`
- **控制台与错误**：`consoleErrorCount = 0`、`uncaughtExceptionCount = 0`、`error-log.json = []`（[console.log](evidence/web/console.log)）
- **原始报告与比较**：
  - [target-raw.json](evidence/web/target-raw.json)（`399,277` B，SHA-256 `5b729414ed5569b36b9f9f945322075e28dccf5124cede5075f6085fe522de57`）
  - 官方比较器（[target-gates.json](evidence/web/target-gates.json) / [official-compare.log](evidence/web/official-compare.log)）：**`PASS`（退出码 `0`）**，0 最终差异，0 诊断位差异，228/228 `coreMath`，2/2 `environment`
  - 补充全状态比较（[supplementary-comparison.json](evidence/web/supplementary-comparison.json)）：`rng02 = EXACT_MATCH`，`rng03 = EXACT_MATCH`，24h 性能 5 采样全状态 `EXACT_MATCH`
- **24h 环境专项性能**（`performance.now`，[environment-performance.json](evidence/web/environment-performance.json)）：
  - 5 次采样连续推进：`76.50 / 66.60 / 64.60 / 50.30 / 57.50 ms`（区间 **50.30–76.50 ms**）
  - 5 次采样分片总耗时：`104.90 / 97.60 / 93.90 / 83.80 / 88.80 ms`（区间 **83.80–104.90 ms**，266 片）
  - 5 次采样最大单片：`5.40 / 5.70 / 3.60 / 1.10 / 1.50 ms`（最大 **5.70 ms**）
  - 操作计数：`24` 日相边界、`2640` 天气切换、`8886` 事件检查、`1520` 事件开始、`1518` 事件到期、`266` 切片；`matchesContinuous = true`。
- **截图**：[web-boot.png](evidence/web/web-boot.png) · [web-correctness-done.png](evidence/web/web-correctness-done.png) · [web-perf-done.png](evidence/web/web-perf-done.png)

---

## 3. 目标端 B：微信开发者工具实测结果

- **工具与运行时**：微信开发者工具 `Stable v2.01.2510280` / 基础库 `3.18.1` / 模拟机型 `iPhone 12/13 (Pro)` (`iOS 10.0.1` / `WeChat 8.0.5`) / JS 引擎版本未知（NW.js `0.54.1` 内核，未直接暴露 V8 版本故标 `unknown`）
- **runtimeLabel**：`Cocos 3.8.8 wechatgame / WeChat DevTools (devtools) / iOS 10.0.1 / WeChat 8.0.5 / SDK 3.18.1`
- **包身份**：`buildId = be002-wechatgame-20261203025712`，AppID `wxe5a726b21f022962`，Bundle SHA-256 `79622eee6598513a705ac7ef698713b15e2bd2589632f07e808c8e78c5f86f6c`
- **能力探测**：`hasBigInt = true`、`hasDataView = true`、`hasDataViewBigUint64 = true`、`hasTextEncoder = true`、`hasWxFileSystemManager = true`（[runtime-metadata.json](evidence/wechat-devtools/runtime-metadata.json)）
- **原始报告与比较**：
  - [target-raw.json](evidence/wechat-devtools/target-raw.json)（`399,036` B，SHA-256 `056c48029abedc152f664836e1fcebe7b23b300e75af53ea8bd6219d0eb01aec`）
  - 官方比较器（[target-gates.json](evidence/wechat-devtools/target-gates.json) / [official-compare.log](evidence/wechat-devtools/official-compare.log)）：**`REVIEW_REQUIRED`（退出码 `2`）**
    - 全部硬门禁通过：`hardGatesPassed = true`、`rngExactMatch = true`（6/6）、`alpha1Exact = 7/7`、`goldens = 12/12`、`bigIntAvailable = true`、`coreMath = 228/228`、`environment = 2/2`
    - 捕获 **4 条非线性最终差异**（`CR_SMP_007`、`CR_SMP_013`、`CR_SMP_031`、`CR_SMP_050`）与 **1 条纯诊断位差异**（`CR_SMP_030`），详见第 5 节。
  - 补充全状态比较（[supplementary-comparison.json](evidence/wechat-devtools/supplementary-comparison.json)）：`rng02 = EXACT_MATCH`，`rng03 = EXACT_MATCH`，24h 性能 5 采样全状态 `EXACT_MATCH`
- **24h 环境专项性能**（`wx.getPerformance().now()` 校准 `ms`，`ratio = 1.003`，[environment-performance.json](evidence/wechat-devtools/environment-performance.json)）：
  - 5 次采样连续推进：`172.20 / 218.20 / 176.60 / 122.70 / 92.00 ms`（区间 **92.00–218.20 ms**）
  - 5 次采样分片总耗时：`235.40 / 326.40 / 273.90 / 173.30 / 198.00 ms`（区间 **173.30–326.40 ms**，266 片）
  - 5 次采样最大单片：`4.10 / 10.20 / 9.40 / 2.20 / 9.00 ms`（最大 **10.20 ms**）
  - 操作计数：`24 / 2640 / 8886 / 1520 / 1518`，`266` 切片；`matchesContinuous = true`。
- **截图**：[wechat-devtools-perf-done.jpg](evidence/wechat-devtools/wechat-devtools-perf-done.jpg)

---

## 4. 目标端 C：真机（HUAWEI PLA-AL10 / HarmonyOS 4.3.0）实测结果

- **设备与真实系统**：
  - 设备型号：`HUAWEI PLA-AL10`（ABI：`arm64-v8a`，`benchmarkLevel = 30`）
  - 真实操作系统：**HarmonyOS 4.3.0**（微信小游戏运行时报告 `platform = android`、`system = Android 12` / API `31` 兼容层；按规范明确标注，**不自动等同于全部原生 Android 机型**）
  - 微信客户端版本：`8.0.80`（`host.version = 671109183`）
  - 基础库版本：`3.18.2 [1685]`
  - JS 引擎版本：运行时未直接暴露，标为 `unknown`
- **runtimeLabel**：`Cocos 3.8.8 wechatgame / WECHAT_ANDROID / HUAWEI PLA-AL10 / Android 12 / WeChat 8.0.80 / SDK 3.18.2`
- **包身份**：`buildId = be002-wechatgame-20261203055728`，AppID `wxe5a726b21f022962`，Bundle SHA-256 `68d4a135235e88040968be8706231f87ccf611145a30196e605a603233294905`（消费与目标端 A/B 完全一致的 51 个正式后端产物 `d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`）
- **能力探测**：`hasBigInt = true`、`hasDataView = true`、`hasDataViewBigUint64 = true`、**`hasTextEncoder = false`**（后端纯 JS `random/utf8.mjs` 不依赖 `TextEncoder`，UTF-8 黄金精确通过）、`hasWxFileSystemManager = true`（[runtime-metadata.json](evidence/android/runtime-metadata.json)）
- **错误日志**：[error-log.json](evidence/android/error-log.json) = `[]`（0 报错）
- **原始报告与比较**：
  - [target-raw.json](evidence/android/target-raw.json)（`399,065` B，SHA-256 `e4856c92561cebee55e066899084a6b286b6c70a015d96f422b2abb53372e6a7`）
  - 官方比较器（[target-gates.json](evidence/android/target-gates.json) / [official-compare.log](evidence/android/official-compare.log)）：**`REVIEW_REQUIRED`（退出码 `2`）**
    - 全部硬门禁通过：`hardGatesPassed = true`、`rngExactMatch = true`（6/6）、`alpha1Exact = 7/7`、`goldens = 12/12`、`bigIntAvailable = true`、`coreMath = 228/228`、`environment = 2/2`
    - 捕获 **1 条非线性最终差异**（`CR_SMP_049`），其余 51 条抽样向量（含微信开发者工具差异的 `CR_SMP_007/013/030/031/050`）全部与 Node 逐位一致，详见第 5 节。
  - 补充全状态比较（[supplementary-comparison.json](evidence/android/supplementary-comparison.json)）：`rng02 = EXACT_MATCH`，`rng03 = EXACT_MATCH`，24h 性能 5 采样全状态 `EXACT_MATCH`
- **24h 环境专项性能**（`wx.getPerformance().now() / 1000`，实测校准 `us -> ms`，`ratio = 996.70`，[environment-performance.json](evidence/android/environment-performance.json)）：
  - 5 次采样连续推进：`26.18 / 27.07 / 25.74 / 25.92 / 26.67 ms`（区间 **25.74–27.07 ms**）
  - 5 次采样分片总耗时：`35.50 / 34.67 / 34.07 / 33.84 / 34.77 ms`（区间 **33.84–35.50 ms**，266 片）
  - 5 次采样最大单片：`0.56 / 0.39 / 0.41 / 0.25 / 0.48 ms`（最大 **0.56 ms**）
  - 操作计数：`24 / 2640 / 8886 / 1520 / 1518`，`266` 切片；`matchesContinuous = true`。
- **截图**：[android-perf-done.jpg](evidence/android/android-perf-done.jpg) · [android-remote-debug-panel.png](evidence/android/android-remote-debug-panel.png) · [android-remote-debug-screen.jpg](evidence/android/android-remote-debug-screen.jpg) · [android-r2-harmonyos-screen.jpg](evidence/android/android-r2-harmonyos-screen.jpg)

---

## 5. `REVIEW_REQUIRED` 非线性差异与纯诊断层差异全量明细（交负责人 FINAL-03 裁决）

> 按规范：所有 `REVIEW_REQUIRED` 非线性最终差异及纯诊断位差异均完整记录，前端不自行裁定可接受，不调整黄金数据，不修改抽样算法。

### 5.1 微信开发者工具（`Stable 2.01.2510280` / SDK `3.18.1`）vs Node 基线

| 向量 ID | 类别 | 冻结输入（`a, b, n, alpha, alphaBits, uBits, uJ`） | 端 | `powBits` | `scaledBits` | `rawIndex` | `clampedIndex` | `selectedIndex` | `selectedWeight` | 判定层说明 |
|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `CR_SMP_007` | `iss008` | `a=161, b=171, n=11, alpha=858477780502745.6 (0x4308663f793c46cd), uBits=0x3fefffffffffffff, uJ=9007199254740991` | Node | `0x3fed1745d1745d17` | `0x4024000000000000` | `10` | `10` | `10` | `171` | **最终层差异（REVIEW_REQUIRED）**；`powIsOne=false, clampTriggered=false, algo=float-pow-clamped` |
| `CR_SMP_007` | `iss008` | 同上 | 微信工具 | `0x3fed1745d1745d16` | `0x4023ffffffffffff` | `9` | `9` | `9` | `170` | 1 ULP 导致 `selectedIndex` 10 -> 9、`selectedWeight` 171 -> 170 |
| `CR_SMP_013` | `cross_libm_diff` | `a=1, b=100, n=100, alpha=90525377609555.44 (0x42d495453e6fd4dc), uBits=0x3fefffffffffffff, uJ=9007199254740991` | Node | `0x3fefae147ae147ad` | `0x4058bfffffffffff` | `98` | `98` | `98` | `99` | **最终层差异（REVIEW_REQUIRED）**；`powIsOne=false, clampTriggered=false, algo=float-pow-clamped` |
| `CR_SMP_013` | `cross_libm_diff` | 同上 | 微信工具 | `0x3fefae147ae147ae` | `0x4058c00000000000` | `99` | `99` | `99` | `100` | 1 ULP 导致 `selectedIndex` 98 -> 99、`selectedWeight` 99 -> 100 |
| `CR_SMP_030` | `first_bucket_B` | `a=1, b=11, n=11, alpha=0.06527229469126977 (0x3fb0b5af6308ac3c), uBits=0x3ca0000000000000, uJ=1` | Node | `0x3fb745d1745d1743` | `0x3feffffffffffffc` | `0` | `0` | `0` | `1` | **纯诊断层差异（最终选择一致）** |
| `CR_SMP_030` | `first_bucket_B` | 同上 | 微信工具 | `0x3fb745d1745d1742` | `0x3feffffffffffffb` | `0` | `0` | `0` | `1` | 1 ULP 仅体现在 `powBits`/`scaledBits`，索引与重量均为 `0 / 1` |
| `CR_SMP_031` | `first_bucket_B` | `a=1, b=100, n=100, alpha=0.12535577716556084 (0x3fc00ba879a53736), uBits=0x3ca0000000000000, uJ=1` | Node | `0x3f847ae147ae147b` | `0x3ff0000000000000` | `1` | `1` | `1` | `2` | **最终层差异（REVIEW_REQUIRED）**；`powIsOne=false, clampTriggered=false, algo=float-pow-clamped` |
| `CR_SMP_031` | `first_bucket_B` | 同上 | 微信工具 | `0x3f847ae147ae147a` | `0x3fefffffffffffff` | `0` | `0` | `0` | `1` | 1 ULP 导致 `selectedIndex` 1 -> 0、`selectedWeight` 2 -> 1 |
| `CR_SMP_050` | `bucket_skip_s02` | `a=1, b=9007199254740989, n=9007199254740989, alpha=1.0000000000000002 (0x3ff0000000000001), uBits=0x3fe64f765fd8adaa, uJ=6279819320405418` | Node | `0x3fe64f765fd8ada9` | `0x43364f765fd8ada7` | `6279819320405415` | `6279819320405415` | `6279819320405415` | `6279819320405416` | **最终层差异（REVIEW_REQUIRED）**；`powIsOne=false, clampTriggered=false, algo=float-pow-clamped` |
| `CR_SMP_050` | `bucket_skip_s02` | 同上 | 微信工具 | `0x3fe64f765fd8adaa` | `0x43364f765fd8ada8` | `6279819320405416` | `6279819320405416` | `6279819320405416` | `6279819320405417` | 1 ULP 导致 `selectedIndex` +1、`selectedWeight` +1 |

### 5.2 真机 `HUAWEI PLA-AL10`（HarmonyOS 4.3.0 / Android 12 兼容层 / `arm64-v8a` / 微信 `8.0.80` / SDK `3.18.2`）vs Node 基线

| 向量 ID | 类别 | 冻结输入（`a, b, n, alpha, alphaBits, uBits, uJ`） | 端 | `powBits` | `scaledBits` | `rawIndex` | `clampedIndex` | `selectedIndex` | `selectedWeight` | 判定层说明 |
|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `CR_SMP_049` | `bucket_skip_s02` | `a=1, b=9007199254740989, n=9007199254740989, alpha=1.0000000000000002 (0x3ff0000000000001), uBits=0x3fe64f765fd8ada9, uJ=6279819320405417` | Node | `0x3fe64f765fd8ada8` | `0x43364f765fd8ada6` | `6279819320405414` | `6279819320405414` | `6279819320405414` | `6279819320405415` | **最终层差异（REVIEW_REQUIRED）**；`powIsOne=false, clampTriggered=false, algo=float-pow-clamped` |
| `CR_SMP_049` | `bucket_skip_s02` | 同上 | 真机 PLA-AL10 | `0x3fe64f765fd8ada9` | `0x43364f765fd8ada7` | `6279819320405415` | `6279819320405415` | `6279819320405415` | `6279819320405416` | 1 ULP 导致 `selectedIndex` +1、`selectedWeight` +1；其余 51 条抽样向量全部与 Node 精确逐位一致 |

---

## 6. 目标端 D：iOS 真机状态

- **状态**：`NOT_RUN`（用户确认当前无物理 iPhone/iPad 真机可用，严禁以桌面 Safari、浏览器设备模拟或微信开发者工具模拟器替代）。详见 [evidence/ios/STATUS.json](evidence/ios/STATUS.json)。
