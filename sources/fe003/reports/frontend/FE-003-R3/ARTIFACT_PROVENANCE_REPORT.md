# ARTIFACT_PROVENANCE_REPORT — R3-01 最终构建产物可信来源验证报告

## 1. 基线对比（RED -> GREEN）

- **RED 基线**（`reports/frontend/FE-003-R3/evidence/red/r3-01-red-baseline.json`、`r3-01-red-obs04-b2-audit.json`）：
  - 在基线 `20f2e374...` 上对 `web-mobile` 隔离复制件执行 OBS-04 B2 改写（`save_slot_` → `save_slotX_`，改写 1 个文件）：
  - 原 `audit-build-isolation.mjs` 返回 `exitCode=0`（`overallStatus=PASS`），且不存在 `fe003-artifact-provenance-web-mobile.json`。
- **GREEN 闭环**（代码提交 `c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`）：
  - 6 个 Cocos 目标全部由 `build-cocos.mjs` 私有流程干净产出对应 `fe003-artifact-provenance-<target>.json`。
  - `verify-build-artifacts.mjs` 对全部 6 个目标通过（`OVERALL: PASS`，`scope=FULL_FINAL_ARTIFACT_INTEGRITY_AND_PROVENANCE`）。
  - `audit-build-isolation.mjs --verify-artifact-provenance` 对 4 个目标通过（`finalArtifactIntegrityVerified=true`）。
  - 不带 `--verify-artifact-provenance` 的结构隔离审计仍可通过结构检查，但明确标示 `verificationScope=STRUCTURAL_ISOLATION_AND_RUNTIME_SYNC_ONLY`、`finalArtifactIntegrityVerified=false`。

## 2. 独立克隆 11 项红/绿验证结果（`r3-01-artifact-provenance.test.mjs`）

原始日志：`reports/frontend/FE-003-R3/evidence/green/r3-01-artifact-provenance.log`（11 个测试用例，11/11 PASS，0 fail，耗时 3846.55s）。

| 场景编号 | 测试用例 | 验证方式 | 结果 |
|---|---|---|---|
| §3.4 #1 | `Scenario 1` | 独立克隆 + `npm ci` + 干净构建 `web-mobile` 与 `wechatgame` + `verify-build-artifacts.mjs` + `audit-build-isolation.mjs --verify-artifact-provenance` + `--strict-cache` | PASS |
| §3.4 #2（OBS-04 B2） | `Scenario 2` | 隔离复制件内改写 `save_slot_` → `save_slotX_`（保留全部正式符号）：Layer 2 结构审计通过但报 `finalArtifactIntegrityVerified=false`；Layer 3 `verify-build-artifacts` 与 `--verify-artifact-provenance` 均拒绝 | PASS |
| §3.4 #3 | `Scenario 3` | 隔离复制件内缺失文件（删除 `index.html`）、新增文件（`extra-injected.js`）、替换文件内容（`Cocos` → `CocoX`）：Layer 3 均拒绝 | PASS |
| §3.4 #4 | `Scenario 4` | 在独立克隆中提交前端变更完成 v2 构建后，将 v1 旧包体替换回 `web-mobile` 配对 v2 记录：Layer 3 拒绝 | PASS |
| §3.4 #5 | `Scenario 5` | 隔离复制件中使用 `wechatgame` 记录冒充 `web-mobile` 记录：Layer 3 拒绝（`target_platform_and_config_match`） | PASS |
| §3.4 #6 + 预审 #2/#3 | `Scenario 6` | (6a) 修改前端源码；(6b) 空提交漂移；(6c) 修改 BE-009 受保护文件；(6d) 修改/新增 `.creator/` 文件；(6f) 提交非报告文件 `tests/...`；(6g) 回退到构建提交的父提交 — 均拒绝；(6e) 仅提交 `reports/frontend/*` 纯文档后代提交 — **PASS**（`PURE_DOCS_DESCENDANT`）并继续严格核对全部构建输入摘要 | PASS |
| §3.4 #7 | `Scenario 7` | 隔离复制件中缺失记录（`trusted_artifact_record_exists`）或损坏 JSON（`trusted_artifact_record_valid_schema`）：Layer 3 均拒绝 | PASS |
| §3.4 #8 & #9 | `Scenario 8 & 9` | 构建失败后输出与记录均被清理且 Layer 3 拒绝；恢复源码并重新干净构建后恢复 PASS | PASS |
| §3.4 #10 | `Scenario 10` | 对历史负向候选 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` 只读执行 `audit-build-isolation.mjs`：因实际 dev 模块/标记泄漏而 FAIL | PASS |
| 预审 #1 | `Scenario 11` | `build-artifact-provenance.mjs` 与 `build-cocos.mjs` 均无 `createTrustedBuildArtifactRecord` 或任意写记录导出；import `build-cocos.mjs` 不发射记录 | PASS |
| 预审 #1 | `Scenario 12` | 受控 Cocos 失败（`exit-1`、`Missing class`、`audit-fail`）不生成任何 PASS 记录且清除既有输出/记录；伪造 `cocosRawExitCode=1` 的记录被 Layer 3 拒绝（`build_verification_flags_passed`） | PASS |

## 3. 当前正式构建目录正负对照（`verify-formal-artifact-gate-control.mjs`）

原始证据：`reports/frontend/FE-003-R3/evidence/green/formal-artifact-gate-control.json`、`verify-build-artifacts-all6.json`、`audit-isolation-4targets-full.json`、`audit-isolation-4targets-structural.json`。

| 对照项 | 结果 | 详情 |
|---|---|---|
| `positive_verify_all6_targets_pass` | PASS | 真实 `apps/game-client/build` 上 `verify-build-artifacts.mjs` exit 0 |
| `positive_audit_full_provenance_pass` | PASS | `audit-build-isolation.mjs --verify-artifact-provenance` exit 0，`finalArtifactIntegrityVerified=true` |
| `positive_audit_structural_only_declares_false` | PASS | 仅结构审计 exit 0 但明确输出 `finalArtifactIntegrityVerified=false` |
| `negative_b2_structural_only_passes_with_verified_false` | PASS | 真实 `web-mobile` 隔离复制件改写 `save_slot_` → `save_slotX_`（1 文件）：结构审计 exit 0 且 `finalArtifactIntegrityVerified=false` |
| `negative_b2_layer3_gate_rejects` | PASS | `verify-build-artifacts.mjs` exit 1 |
| `negative_b2_full_audit_rejects` | PASS | `audit-build-isolation.mjs --verify-artifact-provenance` exit 1 |
| `negative_missing_record_rejects` | PASS | 缺记录的复制件下 `verify-build-artifacts.mjs` exit 1 |

## 4. 6 目标实际最终产物清单摘要（`c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`）

归档完整记录见 `reports/frontend/FE-003-R3/evidence/green/build-records/`：

| 目标 | 平台 | 文件数 | 总字节 | `bundleDigestSha256` | 记录文件 |
|---|---|---|---|---|---|
| `web-mobile` | `web-mobile` | 25 | 2,646,625 | `d44497d9da74aee8fdd143ef71c742fb7f053d7bb41f438d290178fbc1c1f047` | `fe003-artifact-provenance-web-mobile.json` |
| `wechatgame` | `wechatgame` | 37 | 2,558,572 | `9c1230a63d5009c755d6a01a923fa0307c55bdabb93c3a8f767f22ae1b9b257d` | `fe003-artifact-provenance-wechatgame.json` |
| `web-mobile-fe003-dev` | `web-mobile` | 25 | 2,668,397 | `0c423e048e08b58208fa2a2d69f1c63b439c897cf8a1a5b5ebbce9aadb222bfa` | `fe003-artifact-provenance-web-mobile-fe003-dev.json` |
| `web-mobile-fe002-dev` | `web-mobile` | 25 | 2,655,783 | `0198b7e2456caf9876692503aa2c25a04c2b4bff1bfada69c57cc49225faf2a1` | `fe003-artifact-provenance-web-mobile-fe002-dev.json` |
| `web-mobile-fe001-dev` | `web-mobile` | 36 | 2,785,902 | `8f41359eb07b718c0a1deffb69cf4e922e582efd2823b53af0d0b42935e0f0e5` | `fe003-artifact-provenance-web-mobile-fe001-dev.json` |
| `web-mobile-s0` | `web-mobile` | 36 | 2,216,325 | `4de701e19c91283364fcf3e937de9f12823485f2b06ab8660e76f344aacaef1b` | `fe003-artifact-provenance-web-mobile-s0.json` |

（以上 6 份记录均关联 `frontendCandidateSha=c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`、`inputFileCount=272`（`web-mobile`，含 `.creator/default-meta.json`）、`backendFrozenSha=03c64fc6e1057c9cee8c813450d1b43b447384f4`、`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`、`contractsDistIndexDtsSha256=cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`、`node=v24.20.0`、`typescript=5.9.3`、`cocosCreator=3.8.8`。）
