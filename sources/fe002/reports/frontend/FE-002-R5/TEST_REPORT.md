# FE-002-R5 测试验证报告

- **验证候选提交**：`86647d2b26385b28d157f30f60788d7264270f08`（整改起点 `93f2ed5`）
- **BE-008 冻结基线**：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- **环境说明**：Windows 10、Node `v24.20.0`、TypeScript `5.9.3`、Cocos Creator `3.8.8`、Chrome headless (CDP)；验证中显式清除 `ELECTRON_RUN_AS_NODE` 环境变量以确保 Cocos CLI 正常启动。
- **BE-008 指纹**：`146` 同步文件 / `73` `.mjs` 模块 / `combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`（见 `evidence/fe002-runtime-provenance.json`）。

## 1. 独立审核探针 32 / 33 红绿对照

| 探针 | RED（`93f2ed5`） | GREEN（`86647d2`） | 证据 |
| --- | --- | --- | --- |
| 探针 32（`retry-equivalent-handle-review.mjs`） | `RED_32_EXIT=1`：A/B/C 均在 `H2` 返回 `RETRY_ENVELOPE_MODIFIED`（3/5 失败） | **`GREEN_32_EXIT=0`（5/5 PASS）**：A/B 双向提交与重放均仅一次扣费（`290/1/1/2`）、C/D/E 全通过 | `evidence/red-32-retry-equivalent-handle.*` / `evidence/green-32-retry-equivalent-handle.*` |
| 探针 33（`retry-rounds-review.mjs`） | `RED_33_EXIT=1`：20 轮 19/20 拒绝、100 轮 99/100 拒绝，`lastHandle` 行失败 | **`GREEN_33_EXIT=0`（7/7 PASS）**：20/20、100/100 全部句柄与信封均 `OK`（`rejectedHandleRounds=[]`）、`retainedMax=1`、25 轮异信封不合并 `PASS` | `evidence/red-33-retry-rounds.*` / `evidence/green-33-retry-rounds.*` |

## 2. Node 自动化套件（历史 114 + R5 新增 3 = 117/117 PASS）

| 套件 | 通过 / 总数 | 证据日志 |
| --- | --- | --- |
| `FE-000` | `36 / 36` | `evidence/node-fe000.log` |
| `FE-001` | `32 / 32` | `evidence/node-fe001.log` |
| `FE-002` | `19 / 19` | `evidence/node-fe002.log` |
| `FE-002-R1` | `11 / 11` | `evidence/node-fe002-r1.log` |
| `FE-002-R2` | `6 / 6` | `evidence/node-fe002-r2.log` |
| `FE-002-R3` | `5 / 5` | `evidence/node-fe002-r3.log` |
| `FE-002-R4` | `5 / 5` | `evidence/node-fe002-r4.log` |
| **FE-002-R5（新增）** | **3 / 3** | `evidence/node-fe002-r5.log` |

- `R5-01`：H2 先提交后 H1 重放、H1 先提交后 H2 重放，均只发生一次扣款（`290/1/1/2`）。
- `R5-02`：20 轮与 100 轮全句柄/全信封 20/20、100/100 合法重放，`maxRetained=1`，切换后 WeakRef 验证临时句柄与信封被 GC 回收。
- `R5-03`：克隆/未登记句柄与信封拒绝（0 dispatch）、跨实例拒绝（0 dispatch）、历史 seq1 不清除 pending、同 seq 异信封撤销 `H1`/`H2`（0 dispatch）、代切换与销毁后失效、`1200/3000` 普通命令 `maxRetained=1`。
- 原 9 项真实应用重放探针：**9/9 PASS**（`evidence/replay-probe-9of9.log`、`evidence/replay-probe-9of9.json`）。

## 3. 类型检查、构建、隔离审计与浏览器回归

| 检查项 | 结果 | 证据 |
| --- | --- | --- |
| 客户端 `typecheck` | **exit 0**（含 BE-008 同步与 Cocos 3.8.8 声明检查） | `evidence/typecheck.log` |
| `web-mobile-fe002-dev` 构建 | **exit 0**（25 文件，`2571769` B，`Fe002Dev.scene`，SHA-256 `5e30ff391083368c5f4b5afe426cd67782ef7532055e17be60f21ddbc7e093c0`） | `evidence/build-web-dev.log` |
| `web-mobile` 正式构建 | **exit 0**（25 文件，`2541109` B，`MainGame.scene`，SHA-256 `7aaccefad8aaa9cd0276401ce0ac802ba5eb2ed2e63d49aa9b3fbd2c3f507548`） | `evidence/build-web-formal.log` |
| 正式包隔离审计 | **PASS**（`web-mobile` + `web-mobile-fe002-dev`） | `evidence/isolation-positive.log`、`evidence/isolation-positive.json` |
| `FE-002 Chrome E2E` | **14 / 14 PASS**（14 截图，0 console/page error） | `evidence/chrome-fe002.log`、`evidence/chrome-fe002-report.json`、`evidence/chrome-fe002-screenshots/` |
| 真实鼠标玩家操作与正式入口阻断 | **PASS**（正式入口 `PRODUCTION_UNBOUND`；开发入口真实起停钓/购买 `350 -> 340`） | `evidence/ui-player-ops.log`、`evidence/ui-player-ops/` |

**未变动与门禁边界**：`NEW-06` 保持关闭（不重开构建故障整改）；历史 `S0`、`FE-001`、微信静态与内置验收保持原结论；微信开发者工具、真机、BE-009/010、ISS-005、IF-012 保持原门禁。
