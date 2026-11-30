 BE-001-R3 独立测试与数值/Schema 复验（TEST_VERIFICATION）

运行环境：Windows 10，Node.js `v24.20.0`，npm `11.4.2`，Python `3.14.3`，`jsonschema 4.26.0`，Git `2.50.1.windows.1`。
审核工作区：`E:\idle-fishing-r3-be001`（detached HEAD `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`，全程零构建写入、558 项跟踪文件零修改）。
独立执行克隆：`E:\idle-fishing-r3-verify-be001`（同一完整 SHA `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`，干净状态）。

## 1. 公司 LLM 工程机械复跑核验

核验 `E:\idle-fishing-r3-verify-logs\` 与 `E:\idle-fishing-r3-evidence\FREEZE-REPORT.md` 全部 9 条工程命令与 5 项独立确认：候选 SHA、命令、退出码与真实日志均核对一致（摘要留存于 `evidence/company-llm-verify-summary.txt`）：

| # | 命令 | 退出码 | 核验结果 | 原始日志 |
|---|---|---|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | 0 | 安装成功 | `E:\idle-fishing-r3-verify-logs\01-npm-ci.log` |
| 2 | `npm run build:contracts` | 0 | 编译成功 | `E:\idle-fishing-r3-verify-logs\02-build-contracts.log` |
| 3 | `npm run typecheck:contracts` | 0 | 类型检查通过 | `E:\idle-fishing-r3-verify-logs\03-typecheck-contracts.log` |
| 4 | `npm run typecheck:config` | 0 | 类型检查通过 | `E:\idle-fishing-r3-verify-logs\04-typecheck-config.log` |
| 5 | `npm run build:config` | 0 | 产出 `dist/index.js` 及声明 | `E:\idle-fishing-r3-verify-logs\05-build-config.log` |
| 6 | `npm run typecheck:contracts:consumers` | 0 | Node/Cocos 双消费者通过 | `E:\idle-fishing-r3-verify-logs\06-typecheck-contracts-consumers.log` |
| 7 | `npm run test:be001` | 0 | 106/106 pass，0 fail | `E:\idle-fishing-r3-verify-logs\07-test-be001.log` |
| 8 | `npm run verify:be001` | 0 | 106/106 pass | `E:\idle-fishing-r3-verify-logs\08-verify-be001.log` |
| 9 | `npm run verify` | 0 | S0 82/82 pass | `E:\idle-fishing-r3-verify-logs\09-verify.log` |

## 2. Gemini 独立复跑与对抗验证

以下各项均由本轮审核方 Gemini 在 `E:\idle-fishing-r3-verify-be001` 上独立执行，结果写入 `reports/review/BE-001-R3/evidence/`：

| 验证项目 | 执行命令 | 退出码 | 实际结果 | 证据文件 |
|---|---|---|---|---|
| BE-001 开发测试（含新增 28 项不变量测试） | `npm run test:be001` | 0 | **106 / 106 PASS**（原 78 + 新增 28） | `evidence/r3-test-be001.log` |
| S0 历史回归 | `npm run verify` | 0 | **82 / 82 PASS** | `evidence/r3-verify-s0.log` |
| WP-A 公共契约 172 声明消费 | `node .../consumer.mjs` | 0 | **172 导出**，NodeNext/Bundler 严格编译 PASS，4/4 `@ts-expect-error` 生效，blob 一致 | `evidence/r3-wpa-172-consumer.log` |
| R1 48 项场景 + R2 32 项精确诊断 | `node .../probes.mjs` + `python -X utf8 .../check-probes.py` | 0 / 0 | **48 distinct scenarios PASS; 32 targeted semantic diagnostics match** | `evidence/r3-r1-48-probes.log`、`evidence/r3-r1-48-gate.log` |
| R2 33 项增量场景 + 逐行门禁 | `node .../delta.mjs` + `node .../delta-gate.mjs` | 0 / 0 | **33 rows, 0 expected/actual mismatches**（不以采集脚本退出 0 代替核对） | `evidence/r3-r2-delta.log`、`evidence/r3-r2-delta-gate.log` |
| Gemini R3 独立对抗与入口核验 | `node .../evidence/r3-audit.mjs` | 0（采集脚本，逐项检出 mismatch） | 检出 **R3-N01（3 例）、R3-N02（2 例）、R3-N03（1 例）、R3-N04（3 例）**；N01 全冻结通过；N10 导出面与 `package.exports` 隔离通过 | `evidence/r3-audit.log`、`evidence/r3-audit-results.json` |
| Gemini 扩展标准 Schema（33 例）+ 100 位 Decimal（34 例）独立参考 | `python -X utf8 .../evidence/r3-oracle.py` | 0（报告汇总 1 处 Schema 差异、0 处数值差异） | Schema **32/33 一致**（REWORK-02 25 例全一致；新增 `r3-event-discovery-valid` 检出 R3-N03）；Decimal 数值 **34/34 一致** | `evidence/r3-oracle.log`、`evidence/r3-oracle-results.json` |
| 100 位 Decimal 阈值邻域敏感度扫描（`n=2,11,100,1000`） | 独立 Python Decimal 脚本 | 0 | `n=11,100,1000` 在 ±5 窗口 0 分歧；`n=2` 在 `alpha=6243314768165359` 存在约 0.25 ulp 舍入分歧（相对误差 `2.2e-17`） | `evidence/r3-boundary-sensitivity.json` |

## 3. 测试真实性与独立参考审查

1. **REWORK-02 `rework02-invariants.test.ts`（28 项）真实性**：全部 28 项均直接调用真实校验器并断言 `ok`、目标诊断 `code` 与完整 JSON Pointer `path`（分辨率负例严格断言 `errorCodes === ['CFG03_RESOLUTION']`），未发现放宽断言、吞异常或伪造通过。
2. **REWORK-02 `threshold-neighborhood.mjs/.py` 独立性审查**：
   - `threshold-neighborhood.py` 使用独立 Python 100 位 `Decimal` 复算 `(1/n)^(1/alpha)` 与 `1-((n-1)/n)^(1/alpha)`，具备真正独立性。
   - `threshold-neighborhood.mjs` 仅复写了生产端 2 行对数公式而未直接调用 `dist/index.js` 的 `validateConfig`。本轮 R3 已通过 `r3-audit.mjs` + `r3-oracle.py` 直接调用 `dist/index.js` 的 `validateConfig` 执行 34 组端到端验证，与 100 位 Decimal 达到 **34/34 一致**，证实生产端分辨率判断真实闭合。
3. **REWORK-02 `schema-cases.mjs` / `schema-compare.py` 真实性审查**：25 项用例确实调用了 `dist/index.js` `validateGameConfigShape` 与 Python `Draft202012Validator`，25/25 结果可复现；但 25 项仅覆盖 `initial`/`cosmetics` 与基础结构，未覆盖 `DISCOVERY` 事件这一多 `const` 判别联合分支，导致漏检 R3-N03。本轮扩展 8 项有区分价值的联合分支用例后立即检出 R3-N03。

## 4. 关键 R3 对抗结果明细

| 探针 ID | 分组 | 预期 `ok` | 实际 `ok` | 实际诊断 | 对应结论 |
|---|---|---|---|---|---|
| `R3-BASE` | SANITY | `true` | `true` | `[]` | 基线合法 |
| `R3-STAT-LTE-NOT-EMPTY-POOL` | N03-N04 | `true` | **`false`** | `CFG02_EMPTY_POOL@/config/positions/position.lake.dock` | **R3-N01 (P1)** |
| `R3-STAT-LTE-NOT-ZERO-EMPTY-POOL` | N03-N04 | `true` | **`false`** | `CFG02_EMPTY_POOL@/config/positions/position.lake.dock` | **R3-N01 (P1)** |
| `R3-STAT-LTE-FIGHT-BYPASS` | N03-N04-N07 | `false` | **`true`** | `[]` | **R3-N01 (P1)** |
| `R3-FIGHT-CURVE-BELOW-MINX` | N07 | `false` | **`true`** | `[]` | **R3-N02 (P1)** |
| `R3-FIGHT-CURVE-ABOVE-MAXX` | N07 | `false` | **`true`** | `[]` | **R3-N02 (P1)** |
| `R3-EVENT-DISCOVERY-VALID` | N02 | `true` | **`false`** | `SCHEMA_CONST@/config/events/event.disc/category` | **R3-N03 (P1)** |
| `R3-EVENT-EXTRA-VALID` | N02 | `true` | `true` | `[]` | 对照通过 |
| `R3-PROBE-SPECIES-BOUNDS-ZERO` | N06 | `false` | **`true`** | `[]` | **R3-N04 (P2)** |
| `R3-PROBE-GRADE-BOUNDS-ZERO` | N06 | `false` | **`true`** | `[]` | **R3-N04 (P2)** |
| `R3-PROBE-COLOR-BOUNDS-ZERO` | N06 | `false` | **`true`** | `[]` | **R3-N04 (P2)** |
| `R3-PROBE-ACTIVITY-BOUNDS-ZERO` | N06 | `false` | `false` | `CFG03_BOUNDS@/config/probability/activityBounds` | N06 活动度关闭 |
| `R3-PROBE-TIMING-ACTIVITY-ZERO` | N06 | `false` | `false` | `CFG04_DURATION_ORDER@/config/timing/activity` | N06 活动度关闭 |
| `R3-PROBE-INITIAL-ELIGIBLE-ATTEMPTS-0` | N03 | `true` | `true` | `[]` | N03 零下界关闭 |
| `R3-PROBE-REPLACEMENT-RECOVERY-BELOW-MIN` | N07 | `false` | `false` | `CFG04_RECOVERY_WORK@/config/events/event.rep/recoveryMs` | 替代下界关闭 |
| `R3-PROBE-REPLACEMENT-RECOVERY-ABOVE-MAXWORK` | N07 | `false` | `false` | `CFG04_RECOVERY_WORK@/config/events/event.rep/recoveryMs` | 替代上界关闭 |

## 5. 未纳入本轮测试项（保持原门禁状态）

正式内容数值（`config/rules`、`config/content`）、S3 长期数值模拟、Cocos/微信真机运行（DI-07，NOT_RUN）、T09 真实广告（BLOCKED）、真机内存与多设备性能均维持既有状态，不属于本轮验收阻断项。
