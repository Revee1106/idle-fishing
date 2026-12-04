# BE-009-R2 首次提交可信历史恢复报告（BE-009-D03）

## 1. 背景

首提交在槽与可信历史均已写实、仅清标失败时，刷新后的新实例没有内存候选，原实现返回 `INITIAL_COMMIT_STATE_UNAVAILABLE`。D03 允许在全部证据一致时使用锁内验证的磁盘候选完成受控恢复；其余情况保持原安全语义。

## 2. 实现

`save-repository.ts` 的首次提交恢复分支：

1. 优先沿用原有同实例 `initialCommitState` 校验与 rev1 写入；与已确认槽哈希冲突时仍返回 `CONCURRENT_RECOVERY_STATE_CHANGED`。
2. 内存候选不可用时，`trustedFirstCandidate` 检查：
   - 事务标记存在且 `expectedRevision = null`、`targetRevision = '1'`；
   - 无扫描问题、冲突或事务标记损坏；
   - 可信历史 revision 1 且 candidate 与事务一致；
   - 目标槽存在完整 VALID rev1，epoch/hash 与事务一致；
   - 其他完整槽只能是同一候选的完全一致副本，不得有更高 revision。
3. 通过后调用正式零收益 `checkpoint`：以 revision 2 写入、回读、确认历史并清标，之后返回 `RECOVERED_VALID`。不会复用或覆盖已确认的 revision 1。
4. 任何条件不满足仍返回 `INITIAL_COMMIT_STATE_UNAVAILABLE`，零写。

## 3. 验收（真实 Node 文件 + 独立进程）

子进程 `tests/backend/be-009/first-commit-child.ts` 在首提交的墓碑清标阶段注入失败后退出；父进程重新打开同一目录恢复。

| 用例 | 断言 | 结果 |
|---|---|---|
| D03-T01 | 仅清标失败：刷新后恢复 rev2；业务状态/金币/等级/RNG/命令水位与磁盘 rev1 原状态深等；事务标记清除；重复恢复被冻结门禁拒绝 | PASS |
| D03-T02 | 可信历史缺失或损坏：拒绝 | PASS |
| D03-T03 | 候选 hash 不匹配、目标槽错误：拒绝 | PASS |
| D03-T04 | 世代错误、目标槽损坏：拒绝 | PASS |
| D03-T05 | 额外冲突完整 revision：拒绝，且仓库不采用该候选 | PASS |
| D03-T06 | 时钟回拨：`CLOCK_ERROR`，所有真实文件字节不变 | PASS |
| D03-T07 | 检查点写入/历史确认/清标故障：冻结、不虚报成功；重试后恢复，业务状态与原候选深等，不重复发收益 | PASS |

同实例原候选恢复（SAVE-T15 四类故障）继续通过；跨刷新失败仅保留在 D03 明确允许的场景之外。

## 4. 证据

- `tests/backend/be-009/first-commit-recovery.test.ts`
- `tests/backend/be-009/first-commit-child.ts`
- 原始探针 R-A03（“已确认首候选在标记未清时重启”）由失败转为通过。
