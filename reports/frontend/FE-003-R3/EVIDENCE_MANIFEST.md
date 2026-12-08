# EVIDENCE_MANIFEST — FE-003-R3 证据清单

所有受控报告与原始证据均归档于 `reports/frontend/FE-003-R3/`，逐文件校验摘要见 `SHA256SUMS.txt`（通过 `.gitattributes` `* -text` 与 `.gitignore` `!*.log` 保持 LF/二进制字节一致）。

## 1. 交付文档

- `TASK.md` — 原始任务书原文（单独提交 `b02cf486a28610a5b84b0dc4c2e57604e465a6e5`）
- `IMPLEMENTATION_REPORT.md` — R3-01 / R3-02 实施与保护边界报告
- `BUILD_ARTIFACT_TRUST_MODEL.md` — 三层验证模型与信任边界声明
- `ARTIFACT_PROVENANCE_REPORT.md` — R3-01 红/绿验证、正式目录正负对照与 6 目标清单摘要
- `DEV_RECOVERY_OWNER_REPORT.md` — R3-02 缺陷复现、最小修复与 Chrome 实测报告
- `ISSUE_CLOSURE_MATRIX.md` — R3 问题闭环矩阵
- `ACCEPTANCE_MATRIX.md` — 验收矩阵
- `TEST_REPORT.md` — 全量构建、Node 与 Chrome 回归报告
- `DEFERRED_ITEMS.md` — 保留延期事项与平台边界
- `PROGRESS.md` — 阶段进度记录
- `EVIDENCE_MANIFEST.md` — 本文件
- `SHA256SUMS.txt` — 本目录全量文件 SHA-256 摘要清单

## 2. 原始 RED 证据（`evidence/red/`）

- `evidence/red/r3-01-red-baseline.json` — 基线 `20f2e374...` 上 OBS-04 B2 复现摘要（改写 `save_slot_` → `save_slotX_` 后 `auditExit=0`，且无 `fe003-artifact-provenance-web-mobile.json`）
- `evidence/red/r3-01-red-obs04-b2-audit.json` — RED 阶段结构隔离审计原始 JSON
- `evidence/red/r3-02-red-chrome.json` — 修复前 `web-mobile-fe003-dev` 真实 Chrome 下 `redLock` 与 `redScan` 缺陷复现原始 JSON

## 3. 原始 GREEN 证据（`evidence/green/`）

- `evidence/green/r3-01-artifact-provenance.log` — 独立克隆 10 项红/绿场景完整测试日志（9/9 PASS）
- `evidence/green/r3-02-green-chrome.json` — 修复后 `web-mobile-fe003-dev` 真实 Chrome R3-02 验证原始 JSON（8/8 PASS）
- `evidence/green/obs05-lifecycle.json` — 只读复跑归档 `512f0f66...` 原 `obs05-lifecycle.mjs` 原始 JSON（18/18 PASS）
- `evidence/green/verify-build-artifacts-all6.json` — Layer 3 门禁对全部 6 个 Cocos 目标验证结果（6/6 PASS）
- `evidence/green/formal-artifact-gate-control.json` — 当前构建目录正负对照结果（7/7 PASS）
- `evidence/green/isolation-audit-structural.json` — 4 目标结构隔离审计结果（`finalArtifactIntegrityVerified=false`）
- `evidence/green/audit-isolation-4targets-structural.json` — 正负对照阶段结构审计输出
- `evidence/green/audit-isolation-4targets-full.json` — 4 目标完整来源审计输出（`finalArtifactIntegrityVerified=true`）
- `evidence/green/wechat-build-audit.json` — 微信小游戏静态审计输出（10/10 PASS）
- `evidence/green/r2-01-green.json` — R2-01 Chrome 探针隔离验证输出（10/10 PASS）
- `evidence/green/r1-chrome/` — R1 Chrome 7/7 原始报告及截图（含 `R1_02_formal_maingame_zero_prod_db`）
- `evidence/green/hist-1d7e7e8-audit.json` — 历史 `1d7e7e8` 负向控制原始审计 JSON（FAIL 于禁止模块/标记）
- `evidence/green/regression-results.jsonl` — 31 步全量回归Runner逐项退出码与耗时汇总
- `evidence/green/logs/` — `C00..C13`、`N00..N10`、`H00..H04`、`X01` 共 31 份原始运行日志
- `evidence/green/build-records/` — 6 目标实际可信构建记录（含逐文件清单 `artifactFiles`）、`fe003-runtime-provenance.json` 与 `fe003-trusted-build-cache.json`

## 4. 历史报告写保护重定向归档（`evidence/redirected-reports/`）

- 由 `tests/frontend/fe-003-r3/redirect-legacy-reports.cjs` 捕获的历史套件写入（含 `FE-003` Chrome 25/25 报告与截图及 `redirect.log`），保证 `reports/frontend/FE-000..FE-003-R2` 历史目录零改动。
