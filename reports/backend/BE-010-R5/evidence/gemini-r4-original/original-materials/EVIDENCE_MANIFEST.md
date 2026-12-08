# BE-010-R4 · 独立复审证据清单

- **输出根目录**：`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`
- **候选仓库克隆**：`E:\idle-fishing-review-be010-gemini-r4`（detached HEAD `1f45ee0294db8131a9160644ef4409f6498b8119`）
- **R1 对照克隆**：`E:\idle-fishing-review-be010-gemini-r1`（detached HEAD `9497629f815998e553db7dd732c15d9e49029db0`）
- **SHA-256 校验清单**：[SHA256SUMS.txt](evidence/SHA256SUMS.txt)

## 1. 复审报告文件

| 文件 | 用途 |
|---|---|
| [REVIEW_REPORT.md](REVIEW_REPORT.md) | 独立复审主报告与最终裁决 |
| [ISSUE_CLOSURE_MATRIX.md](ISSUE_CLOSURE_MATRIX.md) | R3 三项缺陷闭环与 R4 新发现缺陷矩阵 |
| [ISSUE_LIST.md](ISSUE_LIST.md) | 新发现两项 P1 阻塞缺陷详情、位置、最小复现与建议整改范围 |
| [TIME_EVIDENCE_CODE_REVIEW.md](TIME_EVIDENCE_CODE_REVIEW.md) | `ad-time.ts` 与 `application.ts` 内部重构逐项审查 |
| [INDEPENDENT_PROBE_REPORT.md](INDEPENDENT_PROBE_REPORT.md) | 新增独立组合探针结果报告 |
| [TEST_VERIFICATION.md](TEST_VERIFICATION.md) | 全量机械回归、原探针与历史探针实测统计 |
| [P3_MIGRATION_DISPOSITION.md](P3_MIGRATION_DISPOSITION.md) | `P3` 热切配置边界独立裁决 |
| [ACCEPTANCE_CHECKLIST.md](ACCEPTANCE_CHECKLIST.md) | 复审验收核对清单 |
| [DEFERRED_ITEMS.md](DEFERRED_ITEMS.md) | 平台延期与 `NOT_RUN` 清单 |
| [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md) | 本证据清单 |

## 2. 探针目录（`probes/`）

- `probes/probe-r4-independent.test.mjs`：R4 独立新增 11 项组合与边界探针（复现 `BE10-R4-QA-01` 与 `BE10-R4-QA-02`）
- `probes/adapted-original/`：原 R3 Gemini 4 份独立探针的路径适配执行副本（仅替换静态导入路径前缀）
- `probes/adapted-historical/`：9 组 BE-009/历史独立探针及 `r1-trim.mjs` 路径适配执行副本

## 3. 证据目录（`evidence/`）

- `evidence/environment.log`：审核环境、候选 SHA、远端对齐与工作树状态
- `evidence/gate-exits.txt`、`evidence/historical-exits.txt`：全部门禁与历史探针实际命令及退出码汇总
- `evidence/r3-to-r4-application.diff`：R3 `e283ad8` 至 R4 `5d380120` 的 `application.ts` 完整源码差异
- `evidence/verify*.log`、`evidence/typecheck*.log`、`evidence/r4-time-evidence.log`、`evidence/curve-consistency.log`、`evidence/r5-retention-matrix.log`、`evidence/d02.log`、`evidence/save-t06.log`：全量机械回归原始日志
- `evidence/probe-*.log`、`evidence/historical-*.log`：原探针、历史探针及新增独立组合探针原始日志
- `evidence/SHA256SUMS.txt`：除自身外全部复审输出文件的 SHA-256 校验清单
