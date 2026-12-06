# D04 兼容事务精确授权复审（R6-02）

- 固定候选：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 裁决：**R6-02 CLOSED**

---

## 1. D04 历史兼容与确定性变换授权规则

R5 遗留问题根因在于 `ThreeSlotSaveRepository.recoverScan` 根据 `previous.legacy !== undefined || highest.legacy !== undefined` 设置宽泛的 `ledgerCompat: true`，导致 `validateSaveTransition` 整段跳过 `checkLedgerTransition`。

R6 彻底关闭该缺口：

1. **移除宽泛开关**：`TransitionValidationOptions`（`save-validation.ts:482-489`）删除 `ledgerCompat`；`validateSaveTransition`（491-544 行）始终执行完整 `checkLedgerTransition`。
2. **精确兼容检查点授权**：`authorizedCompatCheckpoint(previous, candidate)`（`save-repository.ts:543-557`）要求：
   - `previous.legacy !== undefined`；
   - 解析前一确认槽原始物理文本 `previous.raw` 中的 JSON `payload`；
   - 重新执行 `validateSaveStateCompat(payload, this.options.versions, this.usage)`；
   - `allowed.ok && allowed.legacy !== undefined` 且 `canonicalStringify(allowed.data) === canonicalStringify(candidate.state)`（逐字段完全相等）。
3. **非目标槽保护**：在 legacy 相关 pending 事务中（`save-repository.ts:579-589`），若标记目标槽既不是未写入空槽、也不是 `revision <= expectedRevision` 的未动过旧槽、且不符合 `targetRevision + tx.candidate` 验证，直接返回 `FROZEN (CONCURRENT_RECOVERY_STATE_CHANGED)`，阻止利用前态下限绕过或推进确认历史。
4. **普通提交与普通 pending 恢复一致**：当 `previous.legacy === undefined && highest.legacy === undefined` 时（`save-repository.ts:625-634`），恢复路径以候选版本 `ledgerCapacity` 调用完整 `validateSaveTransition(previous.state, highest.state, { ledgerCapacity })`。

---

## 2. 物理存档、规范化状态与故障恢复边界

- **REORDER**：规范化后所有流水明细集合、余额、统计与全部非流水字段均不变，仅恢复按创建序号排序；如果 pending 候选多删、少删、改写明细或改动任意非流水字段，均被 `authorizedCompatCheckpoint` 拒绝。
- **CLEAR_PREFIX**：仅允许 `validateSaveStateCompat` 基于物理原始状态与 R1 比较器唯一识别的合法前缀清理结果；超出授权的任何明细删改或资产增减均无法通过 `same(allowed.data, candidate.state)`。
- **三槽协议与故障恢复语义保持**：
  - D03 首提交恢复（`expectedRevision === null`，`trustedFirstCandidate`）未作改动；
  - 兼容检查点期间若遭遇槽写失败、历史写失败或事务清标失败（`R6-CP-08` 三分支），保持 `FROZEN (PENDING_RECOVERY_REQUIRED)`，重调恢复后按零收益检查点安全完成并维持资产完全不变；
  - 已确认兼容候选但事务标记未清理（`R6-CP-09`）正常只做检查点并清标。

---

## 3. 真实历史存档验收（固定 R1 基线）

1. **五文件逐字节复现**：在独立基线克隆 `E:\idle-fishing-review-be009-r6-opus-r1`（`7dbb21b13ec333242cce7400554e3ebe568b568b`）构建后运行 `gen-r1-fixed-identities.mjs`，连续 12 次购买鱼饵生成物理 `revision = "13"`、`gold = "9880"`、`lastClientCommandSeq = "12"`、`nextObjectSeq = "13"`、留存 `gold:7 / gold:8 / gold:9`（delta `-10`，末笔余额 `9910`）。五个文件的 SHA-256 与 R5 历史基线 `r1-hashes.json` **5/5 逐字节一致**（[r1-hashes.json](evidence/r1-hashes.json)、[r1-regenerate.log](evidence/r1-regenerate.log)）。
2. **R1 兼容与后续真实业务**：
   - 原独立探针 `real-r1-save.test.mjs`（[probe-real-r1-save.log](evidence/probe-real-r1-save.log)）与 `r6-object-identity.test.ts` `R6-ID-09/10` 均证实：
   - 兼容前物理 revision `13` → 兼容后 revision `14`，金币 `9880`、命令水位 `12`、`nextObjectSeq = "13"` 全部保持，非流水业务状态无损；
   - 重复 `load()` 保持 `revision = "14"`，五个文件哈希无变化；
   - 后续第一次真实 `BUY` 使用 `nextSeq = "13"`，生成合法新流水 `gold:13`，提交至 `revision = "15"`、金币 `9870`、命令水位 `13`、`nextObjectSeq = "14"`；
   - 随后启动钓鱼、切换后台并离线结算重开，正常推进至 `revision = "22"`（3 次尝试、2 条结算、1 份报告），金币维持 `9870`。

---

## 4. 独立实测（R6-02）

- 原探针 `pending-and-allocations.test.mjs`（[probe-pending-and-allocations.log](evidence/probe-pending-and-allocations.log)）：
  - `D04_PENDING_EXACT`：`RECOVERED_VALID`，`confirmedRevision="3"`，`ledger=[["r5.review:gold:9","5"],["r5.review:gold:11","5"]]`，`gold="150"`。
  - `D04_PENDING_EXTRA_DROP`：`FAILED`，`reason="CONCURRENT_RECOVERY_STATE_CHANGED"`，`sameFiles=true`，`confirmedRevision="1"`。
  - `PENDING_VERSION_LEGAL_SHRINK`：`RECOVERED_VALID`，`confirmedRevision="3"`，`ledger=[["r5.review:gold:2","11"],["r5.review:gold:3","13"]]`，`gold="129"`。
  - `PENDING_VERSION_OVERTRIM`：`FAILED`，`sameFiles=true`，`confirmedRevision="1"`（注：`reason="IO_UNAVAILABLE"` 与 R5 历史实测一致，见 [问题清单](ISSUE_LIST.md) `OBS-03`）。
- `r6-compat-authorization.test.ts`（13/13 通过，[r6-compat-authorization.log](evidence/r6-compat-authorization.log)）：覆盖 `R6-CP-01` 至 `R6-CP-11`（含 `CP-08` 槽写/历史写/清标三类故障恢复）。
