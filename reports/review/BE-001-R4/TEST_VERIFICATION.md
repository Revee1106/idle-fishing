# BE-001-R4 测试复验报告（TEST_VERIFICATION）

本报告严格区分**复用的公司 LLM 工程机械复跑证据**与**Gemini 本轮独立执行的定点复验**，不将复用证据冒充为本轮重新执行。

运行环境：Windows 10，Node.js `v24.20.0`，npm `11.4.2`，Python `3.14.3`，`jsonschema 4.26.0`，Git `2.50.1.windows.1`。
审核工作区：`E:\idle-fishing-r4-be001`（detached HEAD `14d2f40fba53b5bd1607586a255c42c678a6355a`，619 项跟踪文件零修改）。
独立构建只读来源：`E:\idle-fishing-r4-verify-be001`（同一完整 SHA `14d2f40fba53b5bd1607586a255c42c678a6355a`，干净工作区）。

## 1. 复用的公司 LLM 工程回归证据（核验真实日志，未重跑全量）

已逐项核验 `E:\idle-fishing-r4-verify-logs\` 的候选 SHA、执行命令、退出码与真实日志输出（只读查阅，未覆盖）：

| 项目 | 证据路径（只读复用） | 核验结果 |
|---|---|---|
| 9 条工程命令（`npm ci`、`build/typecheck`、`consumers`、`test:be001`、`verify:be001`、`verify`） | `E:\idle-fishing-r4-verify-logs\summary-01-09.txt`、`01..09-*.log` | 9/9 EXIT=0；BE-001 **137/137 pass**（原 106 + 新增 31）；S0 **82/82 pass** |
| 公共契约 172 声明消费 | `E:\idle-fishing-r4-verify-logs\10-consumer.log` | PASS（172 导出、NodeNext/Bundler 严格编译、4/4 `@ts-expect-error`） |
| R1 48 场景 + 32 项精确诊断 | `E:\idle-fishing-r4-verify-logs\11-probes-48.log`、`12-check-probes-32.log` | 48 distinct scenarios PASS; 32 targeted semantic diagnostics match |
| R2 33 项增量 + 逐行门禁 | `E:\idle-fishing-r4-verify-logs\13-delta.log`、`14-delta-gate.log` | 33 rows, 0 expected/actual mismatches |
| R3 16 探针 / 33 Schema / 34 Decimal | `E:\idle-fishing-r4-verify-logs\15..18-*.log` | 16/16 MATCH、33/33 Schema、34/34 Decimal |
| REWORK-03 dist 自审 | `E:\idle-fishing-r4-verify-logs\19-self-review-37.log` | 37/37 self-review boundaries pass |

## 2. Gemini 本轮独立执行的定点复验

以下 4 项由 Gemini 直接在 `E:\idle-fishing-r4-be001\reports\review\BE-001-R4\evidence\` 下独立执行，只读加载 `E:\idle-fishing-r4-verify-be001\packages\game-config\dist\index.js`：

| 验证项目 | 执行脚本 | 退出码 | 独立复验结果 | 证据文件 |
|---|---|---|---|---|
| R3 原 16 项探针 + N01/N10 核验 | `node evidence/r3-audit.mjs`（核验过 diff：仅恢复首字节 `i` 与更新 `VERIFY_ROOT`，0 处输入/断言改动） | 0（由下游门禁判定） | 16/16 MATCH；N01 全冻结 `true`；N10 导出面隔离 `true` | `evidence/r3-audit.log`、`evidence/r3-audit-results.json` |
| R3 原 33 项 Draft 2020-12 Schema + 34 项 100 位 Decimal 对照 | `python -X utf8 evidence/r3-oracle.py`（核验过 diff：仅恢复首字节 `i`） | 0（由下游门禁判定） | **schema=33/33 agree (0 diffs)**（`r3-event-discovery-valid` 已转为 `python=True candidate=True`）；**numeric=34/34 agree (0 diffs)** | `evidence/r3-oracle.log`、`evidence/r3-oracle-results.json` |
| R4 四项修复直接关联 26 项相邻边界 | `node evidence/r4-targeted.mjs` | 0 | **26/26 PASS**（R3-N01 6 项、R3-N02 6 项、R3-N03 4 项、R3-N04 10 项，逐项断言 `ok`/`code`/精确 `path`） | `evidence/r4-targeted.log`、`evidence/r4-targeted-results.json` |
| R4 严格门禁 + 12 项扩展 Schema Draft 2020-12 对照 | `python -X utf8 evidence/r4-gate-and-schema.py` | 0 | 严格断言 `r3-probes=16/16`、`r3-schema=33/33`、`r3-decimal=34/34`、`r4-targeted-schema=12/12` 全部通过（任一不一致均非零退出） | `evidence/r4-gate-and-schema.log`、`evidence/r4-targeted-schema-results.json` |

## 3. 适配副本一致性核验

经 `git diff --no-index` 将 `E:\idle-fishing-r4-verify-logs\adapted\r3-audit.mjs` 与 `r3-oracle.py` 同 R3 原始归档逐行比对：
- `r3-audit.mjs`：仅恢复首字节 `i` 并将 `VERIFY_ROOT` 改为 `E:\idle-fishing-r4-verify-be001`；16 项探针、33 项 Schema 用例、34 项数值输入、N01/N10 核验逻辑零改动。
- `r3-oracle.py`：仅恢复首字节 `i`；100 位 Decimal 与 `Draft202012Validator` 对照逻辑零改动。
- 本轮 R4 `evidence/` 中保存的副本已去除 UTF-8 BOM 并统一 LF，执行结果可完全复现。

## 4. 覆盖边界声明

本轮 34/34 数值对照样本涵盖 R2 oracle 及 `n=11`、`n=2`、`n=1000`、`MAX_SAFE_INTEGER` 代表样本，**不包含**已正式登记为 `DEFERRED_TO_IF002` 的已知极限精度误判值（`n=2, alpha=6243314768165359`）；不宣称已覆盖全部数学输入空间。正式内容、S3 长期模拟、Cocos/微信真机（DI-07，NOT_RUN）、T09 真实广告（BLOCKED）及真机性能维持原门禁。
