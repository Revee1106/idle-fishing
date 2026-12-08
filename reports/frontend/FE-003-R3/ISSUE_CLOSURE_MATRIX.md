# ISSUE_CLOSURE_MATRIX — FE-003-R3 问题闭环矩阵

| 编号 | 来源 | 严重性 | 问题描述 | RED 复现证据 | 修复与验证措施 | GREEN 验证证据 | 状态 |
|---|---|---|---|---|---|---|---|
| **R3-01** (`FE003-FINAL-QA-01`) | 项目负责人裁决 / OBS-04 | P2 | 最终构建产物与可信构建记录之间未建立强制关联；对 `web-mobile` 复制件改写 `save_slot_` → `save_slotX_` 后原结构审计仍 PASS（`exit=0`） | `evidence/red/r3-01-red-baseline.json`、`r3-01-red-obs04-b2-audit.json` | 新增 `build-artifact-provenance.mjs` 与 `verify-build-artifacts.mjs`（Layer 3）；`build-cocos.mjs` 仅在全链路成功后写出 `fe003-artifact-provenance-<target>.json` 并自检，失败即清理；`audit-build-isolation.mjs` 区分结构审计边界（`finalArtifactIntegrityVerified=false`）并新增 `--verify-artifact-provenance` | `evidence/green/r3-01-artifact-provenance.log`（10 场景 9/9 PASS）；`evidence/green/verify-build-artifacts-all6.json`（6/6 PASS）；`evidence/green/formal-artifact-gate-control.json`（7/7 PASS） | **CLOSED (READY FOR REVIEW)** |
| **R3-02** (`FE003-FINAL-OBS-06`) | 项目负责人裁决 / O-6 | 观察→确认缺陷并最小修复 | `Fe003DevBootEntry.ts` 中 `recoveryOwner` 仅检查 `this.destroyedFlag` 未绑定各自 `FormalAppController`；控制器销毁而场景组件存活时（等锁期间/扫描后写前）无法取消 BE-009 恢复，产生实际写盘；且 `destroyPrimaryEntry()` 会污染仍在运行的 secondary controller | `evidence/red/r3-02-red-chrome.json`（`redLock` 与 `redScan` 均返回 `RECOVERED_VALID` 且 `diskUnchanged=false`） | `Fe003DevBootEntry.ts` 区分 `componentDestroyed` 与 `destroyedFlag` 并为每个控制器绑定 `ctrl.isDestroyed()` | `evidence/green/r3-02-green-chrome.json`（8/8 Chrome 实测 PASS）；`evidence/green/obs05-lifecycle.json`（18/18 PASS）；`fe003-r1` 13/13 PASS | **CLOSED (READY FOR REVIEW)** |

## 原已关闭问题与延期观察（保持状态）

- R1-01～R1-06、R2-01～R2-04 共 10 项已关闭问题：本轮未重新实施，相关回归全部通过（`N09` 13/13、`N10` 6/6、`H00` 25/25、`H01` 10/10、`H02` 7/7、`N04` 6/6、`X01` `1d7e7e8` 负向控制 PASS）。
- 其余 7 项延期观察（O-2、O-3、O-4、O-5、O-7、O-8、O-9）及开放/阻塞项（ISS-005、微信可靠锁、微信 L5/L6、真实广告 SDK、IF-012）：保持原状态，未纳入 R3。
