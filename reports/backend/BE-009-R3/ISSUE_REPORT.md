# BE-009-R3 问题整改报告

- 整改起点：`fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`（R2 复审 `BE-009_R2_REWORK_REQUIRED`）
- 最终状态：`BE-009_R3_READY_FOR_REVIEW`
- 编号严格使用 R2 复审 `ISSUE_CLOSURE_MATRIX.md` / `ISSUE_LIST.md` 的实际编号。

## 1. 原 11 项处置

| 编号 | R2 状态 | R3 处置 | 证据 |
| --- | --- | --- | --- |
| FR-001（P1，删除授权时钟） | REWORK | **CLOSED**：应用确认样本/可信 highWater/锁内证据下限进入最终授权；可观测回拨拒绝；单调解回退拒绝 | `DELETE_AUTHORIZATION_REPORT.md`；`r3-delete-clock.test.ts`；`r3-01-green-r2-boundaries.log` |
| FR-002（P1，档案不变量） | CLOSED | **保持 CLOSED**：全部 ARCHIVE-INV / 非法候选 / 迁移 / 检查点 / 整代删除回归通过 | `r3-verify-be009.log`（145/145） |
| FR-003（P2，恢复诊断） | REWORK | **CLOSED**：写实新证据后的失败使用同锁新扫描 floor/backup（F05） | `r3-recovery-boundaries.test.ts` FR-005；`r3-01-green-r2-boundaries.log` |
| FR-004（P2，恢复时钟） | REWORK | **CLOSED**：仅对实际可采纳候选做 strict highWater；未绑定高槽返回真实回退诊断（F04） | FR-004-R3-01；CLOCK 探针 |
| FR-005（P2，失效凭证） | CLOSED | **保持 CLOSED**：no-valid-preview 与失效凭证区分，零写入 | 原探针与全量 |
| FR-006（P2，留存流水） | REWORK | **CLOSED**：留存条目不可重写/必须为连续后缀/聚合差量校验（F06）；新写入统一稳定裁剪 | `r3-ledger-transition.test.ts`；`r3-01-green-r2-boundaries.log` |
| FR-007（P3，ARCHIVE-T08） | CLOSED | **保持 CLOSED**：真实文件三态回归通过 | 全量 |
| FR-008（P3，T02 子进程） | CLOSED | **保持 CLOSED**：真实退出 77 重开回归通过 | 全量 |
| FR-009（P3，干净构建） | CLOSED | **保持 CLOSED**：四条冷启动命令独立通过（见 TEST_REPORT） | 冷启动日志 |
| D02（特殊竿） | CLOSED | **保持 CLOSED**：D02-T01～09 与独立探针通过 | 全量 |
| D03（首提交恢复例外） | REWORK | **CLOSED**：已确认历史优先 → rev2；冲突冻结；未确认才 rev1；writeCandidate 确认下限保护（F01） | `INITIAL_RECOVERY_REPORT.md`；`r3-first-commit.test.ts` |

## 2. R2 复审新问题处置

| 编号 | 级别 | 处置 | 证据 |
| --- | --- | --- | --- |
| BE009-R2-F01（D03 同页重复 rev1） | P1 | **CLOSED**：同页确认后 rev2；物理槽/历史/事务断言；R2 探针 INITIAL B 转绿 | `r3-01-green-r2-boundaries.log`；`r3-first-commit.test.ts` |
| BE009-R2-F02（R1 合法存档被拒） | P1 | **CLOSED（D04）**：真实 R1 工作区 12 次 BUY 存档（rev13）在兼容事务后 rev14 正常打开；资产/回执保持；严格新校验保留 | `r3-02-green-legacy-application.log`；`LEGACY_SAVE_COMPATIBILITY_REPORT.md` |
| BE009-R2-F03（锁内回拨清档） | P1 | **CLOSED**：两条回拨探针转绿 | 同 FR-001 |
| BE009-R2-F04（未绑定高槽时钟） | P2 | **CLOSED** | 同 FR-004 |
| BE009-R2-F05（清标失败旧诊断） | P2 | **CLOSED** | 同 FR-003 |
| BE009-R2-F06（已确认流水重写） | P2 | **CLOSED** | 同 FR-006 |
| BE009-R2-F07（Worker 互斥证据） | P2 | **CLOSED**：原生锁标记 UNSUPPORTED；验证过的 Atomics 锁 + 确定性屏障 + 重叠/双提交检测 | `LOCK_RELIABILITY_REPORT.md`；`cross-context.test.ts` |
| BE009-R2-F08（引用集合重复构建） | P3 | **CLOSED**：有删除档案时复用一次引用集合 | `r3-ledger-transition.test.ts` FR-008 |

## 3. 本轮额外发现并修复

- **R2 遗漏的买饵裁剪比较器**：`start.ts` 的 `recordPurchase` 仍使用 R1 的 `(at, id)` 字典序比较器。它会让 R2/R3 的正常买饵在裁剪时产生并不严格有效的候选（提交会被拒绝或产生旧缺陷）。本轮统一调用 `trimLedger`（稳定按 `at`），并新增“兼容后继续实际购买/保存/重开”的验收。属 D04 新事务严格规则的必要配套。
- **SAVE-T15 clear 期望修正**：该用例旧期望 revision 1 与 D03 冲突，按正式要求改为 revision 2（收紧，不是放宽）。其余故障分支保持 revision 1。

## 4. 原始证据归档

- R2 复审按字节补齐的两份被 `.gitignore` 排除的原始日志，已复制到版本化证据并核对 SHA-256：
  - `r2-original-developer-pre-r2-review-probes.log` → `11BD3BCD6386331E09CB2234EE709C2E859A9956AEFFF01F67ADD5070F3111FD`
  - `r2-original-developer-review-probes-r2.log` → `4E18BE5F2D67F198C82C1C44BA1D1AC2CA18F90903D961DF3568F27411869DD3`
  - 与 R2 复审 `provenance-sha256.txt` 完全一致；未重新生成或冒充。日志与证据用 `git add -f` 强制纳入版本控制，不修改 `.gitignore`。
- Worker 原始故障/埋点/原生锁日志与首轮全量日志一并归档（`r3-r2-worker-*`、`r3-r2-first-full-run-verify-be009.log`）。

## 5. 保留门禁

真实浏览器多标签页、微信工具/真机/跨上下文锁、目标平台彻底清除、真机内存与发行性能、真实广告 SDK：NOT_RUN/BLOCKED。C04 保持 `ACCEPTED_BOUNDARY`。H04/H05 由 BE-010 承接，H06 原范围，ISS-006/007/008/009 原状态。
