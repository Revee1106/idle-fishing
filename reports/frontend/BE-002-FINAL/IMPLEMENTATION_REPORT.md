# BE-002 FINAL-02 跨运行时集成验收实现报告（IMPLEMENTATION_REPORT）

## 1. 基线与工作区身份

| 项目 | 实际核验值 |
|---|---|
| 专项工作区 | `E:\idle-fishing-frontend` |
| 专项分支 | `integration/be-002-final` |
| 分支起点（FINAL-01 候选 SHA） | `b820d85c1b1b7d800cb8d0534ae088555aaba9c5` |
| 冻结后端生产源码 SHA | `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9` |
| 保护分支核验 | `origin/main`=`6115f52e95866e577ac1424a8be8d8ab74c34253`、`origin/dev/be-002`=`b820d85c1b1b7d800cb8d0534ae088555aaba9c5`、`origin/fix/be-002-b`=`a4555729bc6dd10d3f98f7ae73b5565f0aa5b6e1`、`origin/design/be002-b-company`=`94a79fbf80fa9f37c2e3d367033bf06a04996e05` |
| 后端工作区状态 | 未占用、未切换 `E:\idle-fishing-backend` |

## 2. 实际工具链版本与依赖核验

| 工具 | 实测版本 / 路径 |
|---|---|
| Node.js | `v24.20.0` |
| npm | `11.4.2`（`npm ci` 通过锁文件完成，未改动根 `package.json` 或 `package-lock.json`） |
| TypeScript | `5.9.3` |
| Cocos Creator | `3.8.8`（`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`） |
| Chrome | `158.0.8127.37` / V8 `15.8.62.31`（`C:\Program Files\Google\Chrome\Application\chrome.exe`） |
| 微信开发者工具 | `Stable v2.01.2510280` / 基础库 `3.18.1`（`E:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat`） |
| 实测手机设备 | `HUAWEI PLA-AL10`（真实系统 **HarmonyOS 4.3.0**，微信小游戏通过 Android 12 / API 31 兼容层运行，`arm64-v8a`，微信 `8.0.80`，基础库 `3.18.2 [1685]`，`benchmarkLevel=30`） |

Workspace junction 核验（全部指向 `E:\idle-fishing-frontend\packages\*`，未误指后端工作区）：
- `node_modules\@idle-fishing\contracts` -> `E:\idle-fishing-frontend\packages\contracts`
- `node_modules\@idle-fishing\game-config` -> `E:\idle-fishing-frontend\packages\game-config`
- `node_modules\@idle-fishing\game-core` -> `E:\idle-fishing-frontend\packages\game-core`

## 3. 正式核心产物构建与 SHA-256 逐项核验

在 `E:\idle-fishing-frontend` 依次执行：
```powershell
npm run build:contracts
npm run build:cocos
node tests/backend/be-002/portable/build.mjs
```

对 `packages/game-core/dist/cocos/` 全部 **69/69** 文件逐项比对 `reports/backend/BE-002-FINAL/evidence/cocos-artifacts.sha256`：
- 匹配：**69 / 69**（`mismatched=0, missing=0, extra=0`）。
- 隔离消费清单（排除 18 个历史 `spike/` 文件，仅消费 51 个正式核心及便携验收文件：`random/`、`math/`、`time/`、`environment/`、`faults.mjs`、`faults.d.mts`、`acceptance/`）：
  - 消费清单摘要 SHA-256（全目标端统一一致）：`d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`
  - 详见 [be002-sync-manifest.json](evidence/be002-sync-manifest.json)。

## 4. 隔离专项验收入口、构建与平台 IO 演进记录

严格遵守隔离要求（不改动 `apps/game-client/assets/`、不污染 `Boot.scene`、不启动 FE-002、不提交 dist/缓存/构建包、确保专项输入与预期绝不进入未来正式发行包）：

| 文件 | 职责 |
|---|---|
| `apps/game-client/be002-acceptance/assets/scenes/Be002Acceptance.scene`（及 `.meta`） | 最小隔离验收场景（Canvas + Camera + `Be002AcceptanceEntry`） |
| `apps/game-client/be002-acceptance/assets/scripts/Be002AcceptanceEntry.ts`（及 `.meta`） | 隔离专项验收 UI 与平台 IO 接线，直接导入 `./be002/acceptance/index.mjs`，零重复算法、零 BigInt polyfill、零 Number 降级、零 spike 引用 |
| `apps/game-client/build-configs/buildConfig_web-mobile_be002.json` | 隔离 `web-mobile` 构建配置（仅包含 `Be002Acceptance.scene`） |
| `apps/game-client/build-configs/buildConfig_wechatgame_be002.json` | 隔离 `wechatgame` 构建配置（仅包含 `Be002Acceptance.scene`） |
| `apps/game-client/scripts/sync-be002-artifacts.mjs` | 校验 69/69 FINAL-01 SHA-256 后，将 51 个正式核心/验收产物同步至 gitignored 的 `apps/game-client/build/be002-project/` |
| `apps/game-client/scripts/build-be002-cocos.mjs` | 清空旧输出、先同步校验、调用真实 Cocos Creator 3.8.8 CLI 构建并审计产物身份与 BigInt 保留情况 |
| `tests/frontend/be-002-final/compare-supplementary.mjs` | 封装调用冻结后端官方比较器 `run-node.mjs compare`，并独立执行 `foundation.rng02`/`rng03` 及 24h 环境性能 5 次采样全业务状态精确比较 |
| `tests/frontend/be-002-final/verify-be002-web.mjs` | 驱动真实 Chrome CDP 加载真实 `be002-web-mobile` 构建，独立执行正确性与 24h 性能、导出完整原始 JSON、截图与比较 |
| `tests/frontend/be-002-final/audit-be002-wechat-build.mjs` | 审计真实 `be002-wechatgame` 构建包结构、正式模块、BigInt 语法保留与零 spike 污染 |
| `tests/frontend/be-002-final/collect-target-evidence.mjs` | 归档目标端原始 JSON，自动执行官方与补充精确比较并生成 SHA-256 |
| `tests/frontend/be-002-final/receive-device-evidence.mjs` | 仅用于本轮真机验收导出的一次性本地热点接收器（校验 FNV-1a 与 UTF-8 JSON 完整性后直接落盘，不进入任何正式游戏代码） |
| `tests/frontend/be-002-final/import-bundle-json.mjs` / `reconstruct-chunks.mjs` | 组合导出包与分段日志校验恢复辅助工具 |

### 小游戏包身份与真机导出平台 IO 记录
1. **目标端 B（微信开发者工具）**：
   - 使用 `be002-wechatgame`（`buildId = be002-wechatgame-20261203025712`），经用户授权仅修改 `project.config.json#appid`：`touristappid` -> `wxe5a726b21f022962`（466 B -> 471 B）。
   - 变更前后包身份：`d1da0eeaf9ebd0cb958899d5580b567ebf9ed0ebcceffa8ee133d6fe99debe20` -> `79622eee6598513a705ac7ef698713b15e2bd2589632f07e808c8e78c5f86f6c`。
   - 其余 **29 / 30** 个文件（含全部 13 个 JS 文件与主脚本 `assets/main/index.js` = `dbb65fd841901d4974b27bd221b2b28d8b99c5c9f3c1a2a10908e47459a55f25`）**0 字节变化**（详见 [appid-patch-manifest.json](evidence/wechat-devtools/appid-patch-manifest.json)）。
   - 模拟器实测通过 `wx.getFileSystemManager()` 写入 `WeappFileSystem` 并无损提取全部完整 JSON。
2. **目标端 C（HUAWEI PLA-AL10 / HarmonyOS 4.3.0）**：
   - 实机首次使用上述同源包 `be002-wechatgame` 运行即 0 报错完成正确性（38.95 ms）与 24h 性能（25.89–28.25 ms，最大单片 0.55 ms），并成功写入 `wxfile://usr/be002_acceptance/*.json`。
   - 因微信小游戏未开放 `wx.shareFileMessage`、微信开发者工具 2.01 仅保留真机调试 2.0（在安卓小游戏上 Console 挂载在空 `main_context` 无日志输出）且该正式 AppID 未在 `mp.weixin.qq.com` 声明剪贴板隐私，前端仅在隔离验收脚本 `Be002AcceptanceEntry.ts` 中增加了可选的构建期注入本地测试接收地址（默认 `null`，源码无硬编码 IP）以通过手机热点直传取回完整未截断 JSON，生成 `be002-wechatgame-r3`（`buildId = be002-wechatgame-20261203055728`，Bundle SHA-256 `68d4a135235e88040968be8706231f87ccf611145a30196e605a603233294905`，静态审计 **14/14 PASS**，消费完全一致的 51 个正式后端产物 `d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`），成功通过 `FNV-1a` 校验无损采集全部 4 份真机原始 JSON。

## 5. 代码所有权与后端零修改证明

仅修改/新增以下前端范围路径：
- `apps/game-client/be002-acceptance/`
- `apps/game-client/build-configs/buildConfig_*_be002.json`
- `apps/game-client/scripts/{sync,build}-be002-*.mjs`
- `tests/frontend/be-002-final/`
- `reports/frontend/BE-002-FINAL/`

对以下受保护路径执行 `git diff --stat b820d85c1b1b7d800cb8d0534ae088555aaba9c5 -- packages/ docs/ config/ tests/backend/ reports/backend/ package.json package-lock.json` 结果**完全为空（零修改）**。
