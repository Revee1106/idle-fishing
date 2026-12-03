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
| npm | `11.4.2`（`npm ci` 通过锁文件完成，未改动 `package.json` 或 `package-lock.json`） |
| TypeScript | `5.9.3` |
| Cocos Creator | `3.8.8`（`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`） |
| Chrome | `158.0.8127.37` / V8 `15.8.62.31`（`C:\Program Files\Google\Chrome\Application\chrome.exe`） |
| Edge（备选） | `158.0.4370.45` |
| 微信开发者工具 | `Stable v2.01.2510280`（`E:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat`；当前 CLI 服务端口关闭，需用户开启或手动操作） |

Workspace junction 核验（全部指向当前专项工作区 `E:\idle-fishing-frontend`，未误指后端工作区）：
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
  - 消费清单摘要 SHA-256：`d247053adaac15b197960e7d1f73240fe7d25cc5ed5456cbbaf03f3e4a96ddc4`
  - 详见 [be002-sync-manifest.json](evidence/be002-sync-manifest.json)。

## 4. 隔离专项验收入口与构建接线设计

严格遵守隔离要求（不改动 `apps/game-client/assets/`、不污染 `Boot.scene`、不启动 FE-002、不提交 dist/缓存/构建包、确保专项输入与预期绝不进入未来正式发行包）：

| 新增文件 | 职责 |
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
| `tests/frontend/be-002-final/collect-target-evidence.mjs` | 一键导入微信开发者工具 / Android / iOS 导出的原始 JSON，自动执行官方与补充比较并生成 SHA-256 |
| `tests/frontend/be-002-final/reconstruct-chunks.mjs` | 控制台分段导出校验恢复工具（用于受限设备的兜底导出） |

### 专项入口能力核对
1. 显示 FINAL-01 候选 SHA、冻结核心 SHA、构建 ID、产物清单摘要、运行环境与运行状态。
2. 独立启动完整正确性验收（`runTargetAcceptance(targetInputs, runtimeLabel)`）。
3. 导出完整未截断 UTF-8 `target-raw.json`（Web 走 Blob 下载 + CDP 原文读取；微信走 `wx.getFileSystemManager().writeFileSync` + 回读长度校验 + 真机 `wx.shareFileMessage` + 控制台带校验分段兜底）。
4. 独立启动 24 小时环境性能测试（`runEnvironmentPerformance(performanceInput, monotonicNowMs, timerLabel, runtimeLabel)`），微信端自动实测校准 `wx.getPerformance().now()` 单位（微秒/毫秒），拒绝用 `Date.now()` 伪造单调时钟。
5. 导出完整未截断 UTF-8 `environment-performance.json`。
6. 全阶段错误捕获（`RESOURCE_LOAD` / `CORRECTNESS_RUN` / `PERFORMANCE_RUN` 等），屏幕实时展示并保存 `error-log.json`。

## 5. 代码所有权与后端零修改证明

仅修改/新增以下前端范围路径：
- `apps/game-client/be002-acceptance/`
- `apps/game-client/build-configs/buildConfig_*_be002.json`
- `apps/game-client/scripts/{sync,build}-be002-*.mjs`
- `tests/frontend/be-002-final/`
- `reports/frontend/BE-002-FINAL/`

对以下受保护路径执行 `git diff --stat b820d85c1b1b7d800cb8d0534ae088555aaba9c5 -- packages/ docs/ config/ tests/backend/ reports/backend/ package.json package-lock.json` 结果完全为空（零修改）。
