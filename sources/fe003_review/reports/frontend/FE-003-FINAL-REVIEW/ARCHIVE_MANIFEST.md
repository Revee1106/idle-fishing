# ARCHIVE_MANIFEST — FE-003 FINAL 独立审核证据归档清单

- 归档分支：`archive/fe-003-final-review-20261207`
- 归档目录（仓库内）：`reports/frontend/FE-003-FINAL-REVIEW/`
- 被审候选（归档基线，未改动）：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 原始审核输出目录（家庭电脑）：`E:\idle-fishing-review-output\FE-003-FINAL-REVIEW-20261207-2215`
- 原始审核裁决（**未修改、未重新裁定**）：`FE-003_INDEPENDENT_REVIEW_PASS`
- 归档状态：见本目录 `ARCHIVE_VERIFICATION.md`

## 1. 归档内容总览

| 组 | 文件数 | 说明 |
|---|---|---|
| 报告（根目录） | 18 | `TASK.md`、`REVIEW_REPORT.md`、`CODE_REVIEW.md`、`DEFECT_CLOSURE_VERIFICATION.md`、`CONTRACT_AND_DESIGN_VERIFICATION.md`、`RUNTIME_PROVENANCE_REVIEW.md`、`FILE_PORT_AND_STORAGE_REVIEW.md`、`PERSISTENCE_AND_LOCK_REVIEW.md`、`CONTROLLER_LIFECYCLE_REVIEW.md`、`BUILD_ISOLATION_REVIEW.md`、`HISTORICAL_CONTROL_REPORT.md`、`INDEPENDENT_PROBE_REPORT.md`、`TEST_VERIFICATION.md`、`ACCEPTANCE_CHECKLIST.md`、`DEFERRED_ITEMS.md`、`ISSUE_LIST.md`、`EVIDENCE_MANIFEST.md`、`SHA256SUMS.txt` |
| `probes/` | 11 | 自建 runner、Chrome/CDP harness、OBS-01…OBS-06 探针、重定向 hook、编译准备脚本 |
| `evidence/` | 193 | 阶段 A/F 日志、`stage-e/`、`stage-f/`、`obs01…obs06/`、`redirected-reports/`、`redirect-smoke/`、`EXCLUDED-compiled-SHA256SUMS.txt`（新增，见 §4） |
| 归档说明（本次新增） | 5 | `ARCHIVE_MANIFEST.md`、`MODEL_HANDOFF_RECORD.md`、`HOME_TO_COMPANY_HANDOFF.md`、`ARCHIVE_VERIFICATION.md`、`ARCHIVE_SHA256SUMS.txt` |
| 归档目录属性（本次新增） | 2 | `.gitattributes`（`* -text`，禁止换行转换）、`.gitignore`（`!*.log`，仅在本目录内重新纳入日志） |

原始审核根目录共 **222** 个文件（221 项被 `SHA256SUMS.txt` 索引 + `SHA256SUMS.txt` 自身），其中 `evidence/compiled/` 另有 **192** 个派生文件被**排除**（见 §4）。

## 2. 逐文件摘要

| 清单 | 覆盖范围 | 位置 |
|---|---|---|
| 原始 221 项 | 原始审核全部交付物（不含 `evidence/compiled/`） | `SHA256SUMS.txt`（原始文件，未改动） |
| 归档全部文件 | 归档目录内除 `ARCHIVE_SHA256SUMS.txt` 自身以外的所有文件（含本次新增说明文件） | `ARCHIVE_SHA256SUMS.txt` |
| 被排除的派生文件 | `evidence/compiled/` 192 项 | `evidence/EXCLUDED-compiled-SHA256SUMS.txt` |

三种视图的关系：原始 221 项在归档中的**字节**与原始完全一致（见 `ARCHIVE_VERIFICATION.md` §3），因此 `SHA256SUMS.txt` 中的 SHA-256 对归档文件同样成立。

## 3. 关键事实记录（与审核过程一致，未修改结论）

| 事实 | 记录位置 |
|---|---|
| 审核用时 1 小时 17 分 38 秒 | 本文件 §1、`REVIEW_REPORT.md`（原始报告按原样归档） |
| 裁决 `FE-003_INDEPENDENT_REVIEW_PASS`，且明确"不表示可发布、非 FINAL_PASS/冻结" | `REVIEW_REPORT.md` §12、`ACCEPTANCE_CHECKLIST.md` §I |
| 九项非阻断观察（O-1…O-9） | `ISSUE_LIST.md`（原文）、`DEFERRED_ITEMS.md` §3 |
| O-1：最终 Cocos 产物内嵌 BE-009 运行时未与可信构建来源完整绑定 | `ISSUE_LIST.md` O-1、`INDEPENDENT_PROBE_REPORT.md` OBS-04、`RUNTIME_PROVENANCE_REVIEW.md` §7 O-1、`BUILD_ISOLATION_REVIEW.md` §6 O-1 |
| OBS-04 探针与运行产物 | `probes/obs04-artifact-provenance.ps1`、`evidence/obs04/`（13 项断言、B1/B2/B3 审计 JSON、4 份 sync 日志） |
| 模型切换与会话压缩 | `MODEL_HANDOFF_RECORD.md` |
| 并发 Codex 运行被停止、其产物未复用 | `evidence/CODEX_RUN_STOPPED.md` |
| 误覆盖 FE-002-FINAL 探针 JSON 后恢复的真实记录 | `TEST_VERIFICATION.md` §6、`REVIEW_REPORT.md` §10、`evidence/A-evidence-sha256-reverify.log` |

## 4. 被排除项（明确记录）

| 排除对象 | 数量 | 原始字节 | 排除原因 | 安全恢复方式 |
|---|---|---|---|---|
| `evidence/compiled/` | 192 | 1,136,578 | 由候选 `tsconfig` 派生的 `tsc` 输出（17 个 `.js` + 160 个 `runtime-dist` 拷贝 + 测试编译产物）。属**构建/派生产物**，按本任务"不得上传无关构建产物"与仓库"构建产物不得混入源码"的规则排除；不影响任何报告的结论可复现性 | 在候选克隆内执行 `powershell -File reports/frontend/FE-003-FINAL-REVIEW/probes/prepare-compiled.ps1 -Out <输出目录>` 后重新生成，并用 `evidence/EXCLUDED-compiled-SHA256SUMS.txt` 逐文件核对 |

未排除任何 `.log`、`.json`、`.png`、`.mjs`、`.ps1`、`.cjs` 原始文件；未排除任何报告。

## 5. 敏感性检查结论

- 凭证/令牌/私钥/Cookie/`Authorization`/`access_token`/`password`/`api_key`/`secret` 模式扫描：**0 命中**（扫描覆盖归档目录全部文件）。
- 无 `.env`、`.pem`、`.key`、`credential*`、`token*`、`secret*`、浏览器 `profile` 目录等文件。
- 未包含浏览器 profile、Cookie 数据库、`node_modules`、Cocos `library/temp/build`、`chrome-temp`（这些在本轮归档前已从原目录清理，且从未进入归档）。
- 注意：日志与报告中含**主机路径与用户名**（如 `C:\Users\<user>\...`、`E:\idle-fishing-...`）、本机 Chrome 版本、临时目录名、CDP `clientId` 与 localhost 端口。这些是审核可追溯性所需的最小主机信息，不含凭证；如需对外发布，建议先做路径脱敏（见 `HOME_TO_COMPANY_HANDOFF.md` §4）。
- 截图内容为项目 UI（游戏界面/对话框），不含个人信息。

## 6. 恢复与使用

公司电脑（或任何机器）从 GitHub 获取：

```bash
git clone https://github.com/Revee1106/idle-fishing.git
cd idle-fishing
git switch --detach archive/fe-003-final-review-20261207   # 或 git checkout archive/fe-003-final-review-20261207
cd reports/frontend/FE-003-FINAL-REVIEW
# 校验 221 项原始证据：
sha256sum -c SHA256SUMS.txt          # Linux / macOS / Git-Bash
# 或：校验归档全部文件（含新增说明）：
sha256sum -c ARCHIVE_SHA256SUMS.txt
```

Windows PowerShell 等价校验见 `HOME_TO_COMPANY_HANDOFF.md` §2。

## 7. 尚待项目负责人裁决（本归档不处置）

| 项 | 状态 |
|---|---|
| 是否批准 `FINAL_PASS` / 正式冻结 | 未批准（归档不创建 tag、不改结论） |
| 九项观察（尤其 O-1 构建产物运行时绑定）是否作为发布前必办 | 待裁决 |
| 是否接受 `FE-003_INDEPENDENT_REVIEW_PASS` 作为 FE-003 验收结论 | 负责人已"接收审核结果"，但未批准 FINAL_PASS |
| ISS-005、微信 L5/L6、微信可靠锁、真实广告 SDK、IF-012 | 全部保持开放（`DEFERRED_ITEMS.md`） |

本归档**不**修改审核裁决、**不**重新确定问题等级、**不**整改 O-1、**不**启动 FE-003-R3 / FE-004、**不**创建冻结 tag。
