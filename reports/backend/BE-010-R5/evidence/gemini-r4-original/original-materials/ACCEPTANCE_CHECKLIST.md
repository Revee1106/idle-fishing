# BE-010-R4 · 复审验收核对清单

| 检查项 | 要求 | 实测状态 | 依据 |
|---|---|---|---|
| 1 | 远端实际 SHA 与指定候选 `1f45ee0294db8131a9160644ef4409f6498b8119` 一致 | **PASS** | `git rev-parse HEAD` / `git ls-remote` |
| 2 | R4 五个提交完整祖先链成立 | **PASS** | `git merge-base --is-ancestor` 5/5 退出 0 |
| 3 | 首个任务书提交 `dae9f8b` 仅含 `TASK.md` | **PASS** | `git diff --name-status e283ad8 dae9f8b` |
| 4 | R3→R4 生产源码修改仅限 `application.ts` 与 `ad-time.ts` | **PASS** | `git diff --name-status e283ad8 5d380120 -- packages/` |
| 5 | 最终测试源码 SHA 为 `5d380120`；`5d380120→1f45ee02` 仅增 R4 报告与证据 | **PASS** | `git diff --name-status 5d380120 1f45ee02` |
| 6 | R4 `SHA256SUMS.txt` 逐文件校验 | **PASS（88/88）** | `OK=88 FAIL=0` |
| 7 | 原 Gemini 探针归档与原审核目录一致；路径适配无断言改动 | **PASS** | 4/4 SHA-256 一致；逆向替换全文相等 |
| 8 | QA-01 / QA-02 / QA-03 原缺陷定点关闭 | **PASS** | `P1A/B/C` 5/5、`P2` 1/1、`P5A` + `IND-QA03` 7/7 |
| 9 | R4 内部重构与独立组合边界验证 | **FAIL（发现 2 项新 P1）** | `BE10-R4-QA-01`（`IND-A1/A2/A3/A4`）、`BE10-R4-QA-02`（`IND-B1`） |
| 10 | `P3` 迁移观察项独立裁决 | **PASS（保留 `BE10-OBS-A`）** | [P3_MIGRATION_DISPOSITION.md](P3_MIGRATION_DISPOSITION.md) |
| 11 | 全量机械回归（140/140、246/246、807/807、曲线、R5、D02、SAVE-T06、ESM、typecheck、历史探针） | **PASS** | 仅既定 `R-A10`（18/19）与 `P3`（`BE10-OBS-A`）退出 1 |
| 12 | 平台延期项目诚实标为 `NOT_RUN` | **PASS** | [DEFERRED_ITEMS.md](DEFERRED_ITEMS.md) |
| 13 | 生产源码、契约、配置、历史审核材料未改动 | **PASS** | `git status --short` 均为空 |
