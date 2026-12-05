# FE-002-R4 测试验证报告

- **验证候选提交**：`4d07b233c5c4682488b9ba719947f500fe31be6e`（整改起点 `0b473ac`）
- **BE-008 冻结基线**：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- **运行环境**：Windows 10、Node `v24.20.0`、TypeScript `5.9.3`、Cocos Creator `3.8.8`、Google Chrome headless (CDP)
- **BE-008 运行时指纹**：`146` 同步文件 / `73` `.mjs` 模块 / `combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`（详见 `evidence/fe002-runtime-provenance.json`）

## 1. 红绿独立复现验证（R4-01 / R4-02）

| 验证项 | RED（起点 `0b473ac`） | GREEN（候选 `4d07b23`） | 证据 |
| --- | --- | --- | --- |
| `retry-boundaries-review.mjs` | `EXIT_RETRY=1`；`same-seq-repeated-uncertainty-bounded` `cycle 0..19` 增长 `1→20` | `EXIT_RETRY=0`；**6/6 PASS**，`cycle 0..19` 全程 `retained=1, pending=1` | `evidence/red-01-retry-boundaries.*` / `evidence/green-01-retry-boundaries.*` |
| `failure-boundaries-review.mjs`（含 `config-missing`） | `config-missing`: `exit=2, previousOutputExists=true, unchangedBundle=true, auditOfResidualOutput=0` | `config-missing`: `exit=2, previousOutputExists=false, stageExists=false, siblingIntact=true, auditOfResidualOutput=1`；12/12 全绿 | `evidence/red-02-*` / `evidence/green-02-*` |

## 2. Node 自动化套件（历史 109 + R4 新增 5 = 114/114 PASS）

| 套件 | 通过 / 总数 | 证据日志 |
| --- | --- | --- |
| `FE-000` | `36 / 36` | `evidence/node-fe000.log` |
| `FE-001` | `32 / 32` | `evidence/node-fe001.log` |
| `FE-002` | `19 / 19` | `evidence/node-fe002.log` |
| `FE-002-R1` | `11 / 11` | `evidence/node-fe002-r1.log` |
| `FE-002-R2` | `6 / 6` | `evidence/node-fe002-r2.log` |
| `FE-002-R3` | `5 / 5` | `evidence/node-fe002-r3.log` |
| **FE-002-R4（新增）** | **5 / 5** | `evidence/node-fe002-r4.log` |

### 关联重试专项探针

- `retry-extra-review.mjs`（1200/3000 正常命令与历史重放）：**PASS**，`1200` 与 `3000` 均 `max=1`、WeakRef `48/48` 与 `118/118` 回收、历史 seq1 重放保持 seq2 未决（`evidence/retry-extra-1200-3000.log`、`evidence/retry-extra-1200-3000.json`）。
- `replay-probe-review.mjs`（原 9 项真实引擎重放探针）：**9/9 PASS**（`evidence/replay-probe-9of9.log`、`evidence/replay-probe-9of9.json`）。

## 3. 冷启动干净 Worktree 与多目标构建

1. **冷启动验证**（独立 worktree `E:\fe-r4-cold` @ `4d07b23`，无预置 `runtime-dist`、`temp/declarations`、`build`；验证后已移除并 `git worktree prune`）：
   - `npm ci` + BE-008 全量包构建（exit 0）
   - `npm --prefix apps/game-client run typecheck`（exit 0，真实 Cocos 3.8.8 CLI 生成 `temp/declarations/cc.d.ts`）
   - 连续构建 `web-mobile-fe002-dev -> web-mobile -> wechatgame` 与正式包隔离审计 `PASS`（`evidence/cold-npm-ci.log`、`evidence/cold-be-build.log`、`evidence/cold-typecheck.log`、`evidence/cold-build-*.log`、`evidence/cold-isolation.log`、`evidence/cold-isolation.json`）。
2. **工作区五目标构建与隔离审计**（基于 `4d07b23`）：
   - `web-mobile`：PASS，25 文件，2540938 bytes，SHA-256 `d2619253771c3e7c4bcd56efdd479928db58cdda1fa3c04246aefec535e13262`，`launch=db://assets/scenes/MainGame.scene`
   - `web-mobile-fe002-dev`：PASS，25 文件，2571602 bytes，SHA-256 `4d8a92ca50bd019aa155856b34c979ed2fb49c2b5c3bf13c22334eaffec18da1`，`launch=db://assets/scenes/Fe002Dev.scene`
   - `wechatgame`：PASS，37 文件，2452880 bytes，SHA-256 `c4537885055f223063f1be06270e10ac1efef8117f0dde313684720981a43c59`，`launch=db://assets/scenes/MainGame.scene`
   - `web-mobile-s0`（exit 0）与 `web-mobile-fe001-dev`（36 文件，exit 0）
   - 正向隔离审计：`PASS`（`evidence/isolation-positive.json`）；旧候选 `1d7e7e8` 负向隔离审计：`FAIL`（exit 1，`evidence/isolation-negative.json`）。

## 4. 浏览器 E2E、真实鼠标操作与微信静态回归

| 检查项 | 结果 | 证据 |
| --- | --- | --- |
| `FE-002 Chrome E2E` | `14 / 14 PASS`（14 张截图，0 console/page error） | `evidence/chrome-fe002.log`、`evidence/chrome-fe002-report.json`、`evidence/chrome-fe002-screenshots/` |
| 真实鼠标 A→B→C 漂移重确认 | `PASS`（`recovered: RUNNING`） | `evidence/ui-p1-03.log`、`evidence/ui-p1-03/` |
| 真实鼠标玩家操作 + 正式入口阻断 | `PASS`（正式入口 `PRODUCTION_UNBOUND`；开发入口真实起停钓/购买 `350 -> 340`） | `evidence/ui-player-ops.log`、`evidence/ui-player-ops/` |
| 历史 `S0 Web`（`web-mobile-s0`） | `40 / 40 PASS` | `evidence/s0-web-40of40.log`、`evidence/s0-web-40of40.json` |
| 历史 `FE-001 Web`（`web-mobile-fe001-dev`） | `11 / 11 PASS` | `evidence/fe001-web-11of11.log`、`evidence/fe001-web-11of11.json` |
| 微信小游戏内置审计 / 静态审计 | `10 / 10 PASS` / `8 / 8 PASS` | `evidence/wechat-builtin.log`、`evidence/wechat-static.log`、`evidence/wechat-static-audit.json` |

**NOT_RUN 边界**：微信开发者工具运行态、Android/iOS 真机、BE-009/BE-010 接入、`ISS-005`、`IF-012` 按授权边界维持不变。
