# ARTIFACT_PROVENANCE_REPORT — R3-01 最终构建产物可信来源验证报告

## 1. 基线对比（RED -> GREEN）

- **RED 基线**（`reports/frontend/FE-003-R3/evidence/red/r3-01-red-baseline.json`、`r3-01-red-obs04-b2-audit.json`）：
  - 在基线 `20f2e374...` 上对 `web-mobile` 隔离复制件执行 OBS-04 B2 改写（`save_slot_` → `save_slotX_`，改写 1 个文件）：
  - 原 `audit-build-isolation.mjs` 返回 `exitCode=0`（`overallStatus=PASS`），且不存在 `fe003-artifact-provenance-web-mobile.json`。
- **GREEN 闭环**（提交 `dbb16514b301482fa5be2f9374ca814b81d67313`）：
  - 6 个 Cocos 目标全部由 `build-cocos.mjs` 干净产出对应 `fe003-artifact-provenance-<target>.json`。
  - `verify-build-artifacts.mjs` 对全部 6 个目标通过（`OVERALL: PASS`，`scope=FULL_FINAL_ARTIFACT_INTEGRITY_AND_PROVENANCE`）。
  - `audit-build-isolation.mjs --verify-artifact-provenance` 对 4 个目标通过（`finalArtifactIntegrityVerified=true`）。
  - 不带 `--verify-artifact-provenance` 的结构隔离审计仍可通过结构检查，但明确标示 `verificationScope=STRUCTURAL_ISOLATION_AND_RUNTIME_SYNC_ONLY`、`finalArtifactIntegrityVerified=false`。

## 2. 独立克隆 10 项红/绿验证结果（`r3-01-artifact-provenance.test.mjs`）

原始日志：`reports/frontend/FE-003-R3/evidence/green/r3-01-artifact-provenance.log`（9 个测试用例，9/9 PASS，0 fail，总耗时 ~1938s）。

| 场景编号（TASK §3.4） | 测试用例 | 验证方式 | 结果 |
|---|---|---|---|
| 1 | `Scenario 1` | 独立克隆 + `npm ci` + 干净构建 `web-mobile` 与 `wechatgame` + `verify-build-artifacts.mjs` + `audit-build-isolation.mjs --verify-artifact-provenance` + `--strict-cache` | PASS |
| 2（OBS-04 B2） | `Scenario 2` | 隔离复制件内改写 `save_slot_` → `save_slotX_`（保留全部正式符号）：Layer 2 结构审计通过但报 `finalArtifactIntegrityVerified=false`；Layer 3 `verify-build-artifacts` 与 `--verify-artifact-provenance` 均拒绝（`final_bundle_files_and_digest_match`） | PASS |
| 3 | `Scenario 3` | 隔离复制件内测试缺失文件（删除 `index.html`）、新增额外文件（`extra-injected.js`）、替换文件内容（`Cocos` → `CocoX`）：Layer 3 均拒绝 | PASS |
| 4 | `Scenario 4` | 在独立克隆中提交前端变更完成 v2 构建后，将 v1 旧包体替换回 `web-mobile` 配对 v2 记录：Layer 3 拒绝（`final_bundle_files_and_digest_match`） | PASS |
| 5 | `Scenario 5` | 隔离复制件中使用 `wechatgame` 的记录冒充 `web-mobile` 记录：Layer 3 拒绝（`target_platform_and_config_match`） | PASS |
| 6 | `Scenario 6` | 构建后修改前端输入文件（`FormalGameBootEntry.ts`）、空提交切换 Git HEAD、或修改 BE-009 受保护文件（`packages/game-application/src/index.ts`）：Layer 3 均拒绝 | PASS |
| 7 | `Scenario 7` | 隔离复制件中删除记录（`trusted_artifact_record_exists`）或写入损坏 JSON（`trusted_artifact_record_valid_schema`）：Layer 3 均拒绝 | PASS |
| 8 | `Scenario 8 & 9` | 已有成功产物与记录前提下，在 `packages/game-core/src/faults.ts` 注入脏改动触发 `build-cocos.mjs` 失败：输出目录与可信记录均被删除，Layer 3 拒绝 | PASS |
| 9 | `Scenario 8 & 9` | 恢复源码并重新执行合法干净 `build-cocos.mjs web-mobile` 后，Layer 3 验证恢复 PASS | PASS |
| 10 | `Scenario 10` | 对历史负向候选 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` 只读执行 `audit-build-isolation.mjs`：因实际 dev 模块/标记泄漏而 FAIL，未因缺新记录掩盖 | PASS |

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

## 4. 6 目标实际最终产物清单摘要（`dbb16514b301482fa5be2f9374ca814b81d67313`）

归档完整记录见 `reports/frontend/FE-003-R3/evidence/green/build-records/`：

| 目标 | 平台 | 文件数 | 总字节 | `bundleDigestSha256` | 记录文件 |
|---|---|---|---|---|---|
| `web-mobile` | `web-mobile` | 25 | 2,646,625 | `9d8590422cca0cbc6d4228fde2dfe7b5f0e93c91c5076987630ce43b3f70666f` | `fe003-artifact-provenance-web-mobile.json` |
| `wechatgame` | `wechatgame` | 37 | 2,558,561 | `cef00537593de25e44c2685270736ee5c4303ac17f0731121e9d0cf6e06ad47d` | `fe003-artifact-provenance-wechatgame.json` |
| `web-mobile-fe003-dev` | `web-mobile` | 25 | 2,668,397 | `5ab92bac36543391263103341e8a4fba739bc8866bd3f5501105b9540947d527` | `fe003-artifact-provenance-web-mobile-fe003-dev.json` |
| `web-mobile-fe002-dev` | `web-mobile` | 25 | 2,655,782 | `b1dc66c9861d6b7e4daf3041553e9e1657daa3093f85dacbbbbec2c53d9f9292` | `fe003-artifact-provenance-web-mobile-fe002-dev.json` |
| `web-mobile-fe001-dev` | `web-mobile` | 36 | 2,785,906 | `76573b0ca897878cbe88b784d8894fc56ae14c958492945948d9b162ec9aa3dc` | `fe003-artifact-provenance-web-mobile-fe001-dev.json` |
| `web-mobile-s0` | `web-mobile` | 36 | 2,216,325 | `4de701e19c91283364fcf3e937de9f12823485f2b06ab8660e76f344aacaef1b` | `fe003-artifact-provenance-web-mobile-s0.json` |

（以上 6 份记录均关联 `frontendCandidateSha=dbb16514b301482fa5be2f9374ca814b81d67313`、`backendFrozenSha=03c64fc6e1057c9cee8c813450d1b43b447384f4`、`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`、`contractsDistIndexDtsSha256=cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`、`node=v24.20.0`、`typescript=5.9.3`、`cocosCreator=3.8.8`。）
