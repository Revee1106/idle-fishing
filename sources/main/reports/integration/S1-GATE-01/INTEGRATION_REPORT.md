# S1-GATE-01 联合集成报告（INTEGRATION_REPORT）

## 1. 输入与祖先

| 项 | 值 |
|---|---|
| main（联合基线） | `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26` |
| 公共契约交接 | `250f377f9df3ce8d1a4312f097268a51f61965ec`（父提交 = main） |
| BE-001 最终候选 | `14d2f40fba53b5bd1607586a255c42c678a6355a` |
| FE-001 最终候选 | `85964bb6b192854fef3c02a2968bd4905c1f94c9` |
| BE/FE 公共祖先（merge-base） | `250f377f9df3ce8d1a4312f097268a51f61965ec` |
| main 与 BE / FE 的公共祖先 | `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26` |

祖先核验：main 是 handoff 的祖先；handoff 同时是 BE 与 FE 候选的祖先；BE 与 FE 之间除 handoff 外无共同提交。

## 2. 代码所有权与变更范围（相对 handoff）

| 侧 | 变更文件数 | 范围 |
|---|---:|---|
| BE-001 | 202 | `packages/game-config/`、`packages/contracts/`、`tests/backend/be-001/`、`reports/backend/`、根 `package.json`/`package-lock.json`/`tsconfig.test.json` |
| FE-001 | 215 | `apps/game-client/`、`tests/frontend/fe-001/`、`reports/frontend/` |
| 交集 | **0** | 两侧无同路径修改，所有权清晰 |

## 3. 合并提交关系

采用保留历史的正常 `git merge --no-ff`，未使用 squash / rebase / cherry-pick，未合并任何审核归档分支。

| 步骤 | 提交 | 父提交 | 说明 |
|---|---|---|---|
| 基线 | `94a306f` | — | main |
| 合并 BE | `734bd436253e4b1dcdde1ac35944f907c405ba1c` | `94a306f` + `14d2f40` | `merge: integrate BE-001 final acceptance candidate into s1-gate01` |
| 合并 FE | `43267de3b4b805d2af6c4864ae1e29b4ad4f453f` | `734bd436` + `85964bb` | `merge: integrate FE-001 final acceptance candidate into s1-gate01` |
| 设计登记 | `3b3292dfe2810261757cd7daf0d8af6f91a575eb` | `43267de3` | `docs(design): register S1-GATE-01 acceptance and design clarifications` |

- 两次合并均无冲突（`ort` 策略，0 冲突文件）。
- 未发生 ours/theirs 整文件覆盖。

## 4. 集成一致性核验

| 检查 | 结果 |
|---|---|
| BE 验收源码与 BE 候选一致 | `packages/game-config`、`packages/contracts`、`tests/backend/be-001`、根配置与锁文件：逐 blob 比对 0 差异 |
| FE 验收源码与 FE 候选一致 | `apps/`、`tests/frontend/fe-001/`：逐 blob 比对 0 差异 |
| 公共契约 | `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` 均为 `9339334b866627a024ace505c0ecf560cf5c92d2`；工程定义仅一份 |
| 根配置与锁文件 | 与 BE 候选完全一致（BE 为唯一修改责任方） |
| 历史 v0.2 设计目录 | 相对 main 0 变更 |
| BE/FE 报告与证据 | 两侧 `reports/backend`、`reports/frontend` 全部保留，无遗漏 |
| 审核归档 | 未合并；由固定远程分支保存，SHA 见 ACCEPTANCE_REPORT |

## 5. 新增设计与登记文件

- `docs/interfaces/21-S1第一批设计补充与技术债务.md`（新增，DI-01～DI-07 + 技术债务索引）
- `DECISIONS.md`（追加 S1-GATE-01 验收登记，不改写历史）
- `ISSUES.md`（追加 ISS-005～ISS-020，保留 ISS-001～004 原文）

## 6. 集成后规模

- 联合源码树包含 BE 与 FE 全部开发、整改及验收报告/证据。
- 联合报告与证据位于 `reports/integration/S1-GATE-01/`。
- 未引入任何新业务实现、Mock 冒充真实联调或正式玩法界面。

## 7. 工作区

- 联合工作区：`E:\idle-fishing-s1-gate01`（独立克隆，`core.autocrlf=false`、`core.longpaths=true`）
- 联合分支：`integration/s1-gate01`
- 未复用或覆盖任何既有脏工作区；FE 机械验证目录的 `default-s0.png` 既有差异未被复制进联合候选。
