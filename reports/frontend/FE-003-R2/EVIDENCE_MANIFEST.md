# FE-003-R2 证据清单 (`EVIDENCE_MANIFEST.md`)

- **交付目录**：`reports/frontend/FE-003-R2/`
- **逐文件 SHA-256 索引**：[evidence-sha256.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/evidence-sha256.json)（共 **116** 个原始证据文件，总计 **2,427,372** 字节）

## 1. 交付报告清单（12 份）

1. [TASK.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/TASK.md)（独立先行提交 `bca3026227c7bb674c641c1cf950dbe8d01bd758`）
2. [IMPLEMENTATION_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/IMPLEMENTATION_REPORT.md)
3. [ISSUE_CLOSURE_MATRIX.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/ISSUE_CLOSURE_MATRIX.md)
4. [PROBE_DATABASE_ISOLATION_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/PROBE_DATABASE_ISOLATION_REPORT.md)
5. [RUNTIME_PROVENANCE_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/RUNTIME_PROVENANCE_REPORT.md)
6. [DESTROY_LIFECYCLE_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/DESTROY_LIFECYCLE_REPORT.md)
7. [HISTORICAL_NEGATIVE_CONTROL_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/HISTORICAL_NEGATIVE_CONTROL_REPORT.md)
8. [ACCEPTANCE_MATRIX.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/ACCEPTANCE_MATRIX.md)
9. [TEST_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/TEST_REPORT.md)
10. [ISSUE_REPORT.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/ISSUE_REPORT.md)
11. [PROGRESS.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/PROGRESS.md)
12. [EVIDENCE_MANIFEST.md](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/EVIDENCE_MANIFEST.md)

## 2. 原始证据分类导航（`evidence/`）

- **R2-01 Chrome 探针隔离红绿证据**：`r2-01-red-chrome.json`、`r2-01-green-chrome.json`、`chrome-r2-01.log`
- **R2-02 运行时可信来源红绿与产物清单**：`r2-02-red-provenance.log`、`r2-02-green-provenance.log`、`r2-02-clean-sync-build.log`、`sync-clean-rebuild.log`、`sync-strict-cache.log`、`fe003-runtime-provenance.json`、`fe003-trusted-build-cache.json`
- **R2-04 历史负向候选恢复与详情**：`r2-04-red-fe002-r2.log`、`r2-04-historical-candidate-recovery.json`、`r2-04-negative-audit-detail.json`
- **Cocos 6 目标构建、Typecheck 与 4 目标隔离审计**：`typecheck.log`、`build-web-mobile*.log`（5 份）、`build-wechatgame.log`、`03-isolation-audit.json`、`03-isolation-audit.log`、`wechat-build-audit.log`
- **前端 Node 回归（10 套件）**：`node-fe-000.log`、`node-fe-001.log`、`node-fe-002.log`、`node-fe-002-r1.log`、`node-fe-002-r2.log`、`node-fe-002-r3.log`、`node-fe-002-r4.log`、`node-fe-002-r5.log`、`node-fe-003.log`、`node-fe-003-r1.log`
- **Chrome E2E 全量证据**：`chrome-r1/fe003-r1-chrome-report.json` + 截图（3 张）、`chrome-r1.log`、`chrome-fe003-25.log`、`chrome-fe002-14.log`、`fe002-web-e2e-report.json`、`chrome-real-mouse.log`、`chrome-corrupt-drift.log`、`chrome-fe001-11.log`、`fe001-web-e2e-results.json`、`chrome-fe000-40.log`、`fe000-40-web-results.json`
- **Control A vs B 与 7 项原审核探针**：`r1-06-control.log`、`r1-06-historical-control-report.json`、`control-A-be008/*`、`control-B-be009/*`
- **后端与联合契约基线**：`be-verify.log`、`be-verify-be001.log`..`be-verify-be009.log`、`be-curve-consistency.log`
- **受保护基线零差异审计**：`10-protected-diffs.log`
