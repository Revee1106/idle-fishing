# ISSUE_CLOSURE_MATRIX — FE-003-R3 问题闭环矩阵

| 编号 | 来源 | 严重性 | 问题描述 | RED 复现证据 | 修复与验证措施 | GREEN 验证证据 | 状态 |
|---|---|---|---|---|---|---|---|
| **R3-01** (`FE003-FINAL-QA-01` + 预审 #1/#2/#3) | 项目负责人裁决 / OBS-04 / 第一轮预审 | P1/P2 | 最终构建产物与可信构建记录闭环（含消除公开记录生成 API、区分构建代码 SHA 与纯报告归档后代提交、补齐 `.creator/` 输入绑定） | `evidence/red/r3-01-red-baseline.json`、`r3-01-red-obs04-b2-audit.json` | 移除 `build-artifact-provenance.mjs` 中记录生成导出，私有化至 `build-cocos.mjs` CLI 构建与双审计 JSON 校验之后；`verifyFrontendCandidateShaRelation()` 仅允许精确匹配或纯 `reports/frontend/*` 后代；`computeFrontendBuildInputs()` 与 `getFrontendGitInfo()` 纳入 `.creator/` | `evidence/green/r3-01-artifact-provenance.log`（11/11 PASS）；`evidence/green/verify-build-artifacts-all6.json`（6/6 PASS）；`evidence/green/formal-artifact-gate-control.json`（7/7 PASS） | **CLOSED (READY FOR REVIEW)** |
| **R3-02** (`FE003-FINAL-OBS-06`) | 项目负责人裁决 / O-6 | 观察→确认缺陷并最小修复 | `Fe003DevBootEntry.ts` 中 `recoveryOwner` 未绑定各自 `FormalAppController` | `evidence/red/r3-02-red-chrome.json` | `Fe003DevBootEntry.ts` 区分 `componentDestroyed` 与 `destroyedFlag` 并绑定各控制器 `ctrl.isDestroyed()`（第一轮预审已通过） | `evidence/green/r3-02-green-chrome.json`（8/8 PASS）；`evidence/green/obs05-lifecycle.json`（18/18 PASS）；`fe003-r1` 13/13 PASS | **CLOSED (READY FOR REVIEW)** |

## 原已关闭问题与延期观察（保持状态）

- R1-01～R1-06、R2-01～R2-04 共 10 项已关闭问题：本轮未重新实施，相关回归全部通过（`N09` 13/13、`N10` 6/6、`H00` 25/25、`H01` 10/10、`H02` 7/7、`N04` 6/6、`X01` `1d7e7e8` 负向控制 PASS）。
- 其余 7 项延期观察（O-2、O-3、O-4、O-5、O-7、O-8、O-9）及开放/阻塞项（ISS-005、微信可靠锁、微信 L5/L6、真实广告 SDK、IF-012）：保持原状态，未纳入 R3。
