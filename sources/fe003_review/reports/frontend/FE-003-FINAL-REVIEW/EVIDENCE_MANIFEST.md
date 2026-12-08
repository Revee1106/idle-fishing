# EVIDENCE_MANIFEST（FE-003 FINAL 独立审核证据清单）

- 候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 输出目录：`E:\idle-fishing-review-output\FE-003-FINAL-REVIEW-20261207-2215\`
- 逐文件 SHA-256 索引：`SHA256SUMS.txt`（220 项，覆盖除 `evidence/compiled/` 外的全部交付物；`compiled/` 为可由 `probes/prepare-compiled.ps1` 重现的本人编译产物）
- 总大小：约 9.3 MB（已清理可重建的临时克隆、Chrome profile 等大体积中间物）

## 1. 报告清单（18 份）

| 文件 | 内容 |
|---|---|
| `TASK.md` | 本任务书副本（15,424 字节，SHA-256 `A1E83395…`，见 `evidence/CODEX_RUN_STOPPED.md`） |
| `REVIEW_REPORT.md` | **最终报告（12 点）**：SHA、环境、证据完整性、问题闭环、全量回归、独立验证、六观察处置、新问题、平台保留、零修改证明、输出目录、裁决 |
| `CODE_REVIEW.md` | 阶段 B 源码复核总览与代码质量评估 |
| `DEFECT_CLOSURE_VERIFICATION.md` | 阶段 C：R1-01…R1-06、R2-01…R2-04 逐条闭环 |
| `CONTRACT_AND_DESIGN_VERIFICATION.md` | DEC-01…DEC-09 与 §2.1–§2.5 逐条对照 |
| `RUNTIME_PROVENANCE_REVIEW.md` | B1 运行时来源与指纹链 |
| `FILE_PORT_AND_STORAGE_REVIEW.md` | B2/B3 FilePort、探针、域与路径契约 |
| `PERSISTENCE_AND_LOCK_REVIEW.md` | B4 三槽持久化、Web Locks、R1-04 |
| `CONTROLLER_LIFECYCLE_REVIEW.md` | B5 控制器/UI 生命周期与重试身份 |
| `BUILD_ISOLATION_REVIEW.md` | B6 构建隔离、正式/dev 包内容、ISS-005 零副作用 |
| `HISTORICAL_CONTROL_REPORT.md` | 阶段 F：Control A/B、7 探针、负向候选 |
| `INDEPENDENT_PROBE_REPORT.md` | 阶段 D：OBS-01…OBS-06 |
| `TEST_VERIFICATION.md` | 阶段 E：全量回归逐命令记录 |
| `ACCEPTANCE_CHECKLIST.md` | 验收清单（A–I 组） |
| `DEFERRED_ITEMS.md` | 保留开放项、平台边界、未做事宜 |
| `ISSUE_LIST.md` | 观察项清单（0 阻断缺陷 / 9 观察） |
| `EVIDENCE_MANIFEST.md` | 本文件 |
| `SHA256SUMS.txt` | 全部交付物逐文件 SHA-256 |

> 无 `REWORK_PROMPT.md`：未发现需要返工的阻断缺陷。

## 2. 探针与工具（`probes/`，11 个）

| 文件 | 作用 |
|---|---|
| `run-stage-e.ps1` | 阶段 E 自建 runner（`-Group backend\|node\|cocos\|audit\|chrome`，`-Only` 选步；逐步记录 exit/耗时到 `results.jsonl`） |
| `chrome-harness.mjs` | 自建 Chrome + CDP harness（隔离 profile、静态服务器、多标签页、报告写出） |
| `obs01-real-blocked-delete.mjs` | OBS-01 真实阻塞删除探针 |
| `obs02-two-tab-concurrency.mjs` | OBS-02 双标签页同名并发探针（BroadcastChannel 事件栅栏） |
| `obs03-no-create-conditions.mjs` | OBS-03 `NO_CREATE` 八类条件探针 |
| `obs04-artifact-provenance.ps1` | OBS-04 产物 provenance 探针（含独立克隆 + 独立 `npm ci` 的错误源码用例） |
| `obs05-lifecycle.mjs` | OBS-05 生命周期组合探针 |
| `obs06-historical-negative-candidate.mjs` | OBS-06 历史负向候选只读探针 |
| `redirect-report-writes.cjs` | 把候选脚本默认写入 `reports/frontend/**` 的输出重定向到 `evidence/redirected-reports/` |
| `prepare-compiled.ps1` + `patch-relative-js.mjs` | 用候选 tsconfig 把被测代码编译到 `evidence/compiled/`（不写候选仓库） |

## 3. 证据目录

| 目录 | 文件数 | 内容 |
|---|---|---|
| `evidence/stage-e/` | 73 | 阶段 E 全部日志 + `results.jsonl` + `isolation-audit.json` + `wechat-build-audit.json` + `r2-01-review-green.json` + `r1-chrome/`（报告 + 3 截图） |
| `evidence/stage-f/` | 58 | `r1-06-historical-control-report.json` + `control-A-be008/`（日志、provenance、7 探针 JSON/脚本/日志）+ `control-B-be009/`（7 探针） |
| `evidence/obs01…obs06/` | 各 2–17 | 各自 `*.json` 结果与运行日志（obs04 含 B1/B2/B3 审计 JSON 与 4 份 sync 日志） |
| `evidence/redirected-reports/` | 26 | 被重定向的候选脚本输出（FE-003 六张截图、FE-002 十四张截图 + 报告、FE-002-R1 鼠标 3 文件、`redirect.log`） |
| `evidence/compiled/` | 192 | 本人编译产物（17 个应用/测试 `.js` + `runtime-dist` 拷贝），可由 `prepare-compiled.ps1` 重现 |
| `evidence/redirect-smoke/` | 2 | 重定向 hook 冒烟验证 |
| 根级关键日志 | — | `A-git-identity.log`、`A-evidence-sha256-reverify.log`、`F-final-cleanliness.log`、`CODEX_RUN_STOPPED.md`、`clone-b.log`、`npm-ci-b.log`、`obs-prepare-compiled.log` |

## 4. 关键证据索引（按验收项）

| 验收项 | 证据 |
|---|---|
| 远端 SHA / 提交链 / 祖先性 | `evidence/A-git-identity.log` |
| 历史证据未被改写（116/131/111 + 提交对象哈希） | `evidence/A-evidence-sha256-reverify.log` |
| 后端 1059 | `evidence/stage-e/B01…B11-*.log`、`results.jsonl` |
| 前端 Node 142 | `evidence/stage-e/N00…N10-*.log` |
| 6 目标构建 | `evidence/stage-e/C00…C05-*.log` |
| 4 目标隔离审计 + provenance 段 | `evidence/stage-e/isolation-audit.json`、`C07-isolation-audit.log` |
| 微信静态审计 10/10 | `evidence/stage-e/wechat-build-audit.json` |
| 严格类型 / 严格缓存 | `evidence/stage-e/C06-typecheck-cocos.log`、`C09-sync-build.log`、`C10-sync-strict-cache.log` |
| Chrome 25 / 10 / 7 / 14 / 鼠标 / 漂移 / 11 / 40 | `evidence/stage-e/H00…H07-*.log`、`r1-chrome/`、`corrupt-drift/`、`fe001-web/`、`s0-web/`、`redirected-reports/` |
| OBS-01…06 | `evidence/obs01…obs06/*.json` + 日志 |
| Control A/B + 7 探针 | `evidence/stage-f/**` |
| 负向候选 | `evidence/obs06/obs06-historical-negative.json` |
| 零修改证明 | `evidence/F-final-cleanliness.log`、`evidence/redirected-reports/redirect.log` |
| 并发 Codex 处置 | `evidence/CODEX_RUN_STOPPED.md` |

## 5. 复现方式（第三方可重跑）

1. `git clone https://github.com/Revee1106/idle-fishing.git && git checkout 20f2e3746c14973dadb683ce8ee088670b2f3055`
2. `npm ci`
3. `powershell -File probes/run-stage-e.ps1 -Group backend`（1059）
4. `powershell -File probes/run-stage-e.ps1 -Group cocos`（6 构建）→ `-Group audit`（类型/审计/微信/缓存）
5. `powershell -File probes/run-stage-e.ps1 -Group node`（142；**须在 cocos 之后**）
6. `powershell -File probes/run-stage-e.ps1 -Group chrome`（8 类 Chrome 门禁）
7. `powershell -File probes/prepare-compiled.ps1 -Out <输出目录>` → `node probes/obs01…obs03/obs05/obs06.mjs`、`powershell -File probes/obs04-artifact-provenance.ps1`
8. `node tests/frontend/fe-003-r1/run-r1-06-historical-control.mjs --out-root=<输出目录>/evidence/stage-f`（Control A/B）

## 6. 说明

- 所有证据均由本轮独立运行产生，未复制开发者或并发 Codex 运行的结果。
- 旧目录 `E:\idle-fishing-review-output\FE-003-FINAL-REVIEW\`（含 `probes\run-regression.ps1`）中的脚本与结论**未被复用**。
- 已清理可重建的大体积中间物（临时克隆、Chrome profile、篡改构建副本），以保持交付体积；相应结论保留在 JSON/日志中，且可按 §5 重现。
