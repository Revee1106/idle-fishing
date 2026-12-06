# FE-002-R5 最终单项独立质量验收报告

- 审核方：Claude Opus 5.5（独立审核）；整改方：Gemini Neon High
- 输入状态：`FE-002_R5_READY_FOR_REVIEW`
- **审核结论：`FE-002_R5_REVIEW_PASS`**
- 审核时间：2026-12-06（Asia/Taipei）
- 审核方式：只读审核。在独立 worktree `E:\idle-fishing-review-fe002-r5`（HEAD `66b70242`）中构建和运行。未修改生产代码、断言、契约、配置或后端。未提交、推送、合并或打 tag。

## 1. 固定候选

| 角色 | SHA |
| --- | --- |
| R5 候选（报告提交） | `66b702425a41a7cd64be2f7a09eac131fb845e39` |
| R5 代码提交 | `86647d2b26385b28d157f30f60788d7264270f08` |
| R4 基线 | `93f2ed5eec4a48a8593a17d032a9c8c7b0b17a32` |
| R3 | `0b473acadb455633d8596033b9b96818a530dd37` |
| BE-008 冻结 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| main | `6115f52e95866e577ac1424a8be8d8ab74c34253` |

`93f2ed5e..66b70242` 范围内，`apps/` 和 `packages/` 下只改了 [FormalAppController.ts](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts>)（+50/-20 中的代码部分）。其余变更是 `reports/frontend/FE-002-R5/**` 和新增的 `tests/frontend/fe-002-r5/**`。历史测试文件、后端、契约和配置都没有改动。证据：[00-git-provenance.txt](<evidence/00-git-provenance.txt>)、[00b-controller-diff.patch](<evidence/00b-controller-diff.patch>)。

受保护仓库未被修改：`E:\idle-fishing`（6115f52，干净）、`E:\idle-fishing-frontend`（66b7024，干净）、`E:\idle-fishing-backend`（f152de6，干净）。审核 worktree 运行结束后 `git status --porcelain` 为空。

## 2. 唯一整改项 FE002-R4-F01 / NEW-03 裁决：CLOSED

### 2.1 R4 缺陷机制
R4 的 `retryCommand` 在 WeakMap 命中后用 `target !== record.handle` 判断信封是否被篡改。每一轮 SAVE_UNCERTAIN→recoverStandard 都会重新绑定一个新的等价句柄 Hk（k≥2）指向同一 canonical record，但 `record.handle` 始终是 H1。因此合法的 H2..HN 都会被判为 `INVALID_ARGUMENT/RETRY_ENVELOPE_MODIFIED`，且 dispatch 为 0。

### 2.2 R5 修复（静态审查）
- [FormalAppController.ts:460–479](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts#L460-L479>) 新增 `RetryContextKind = 'HANDLE' | 'ENVELOPE'` 和 `RetryContextBinding { record, kind }`。
- [FormalAppController.ts:525](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts#L525>) 的 `retryContexts` 改为 `WeakMap<object, RetryContextBinding>`。
- WeakMap 写入点只有两处，kind 都正确：
  - 注册：[FormalAppController.ts:1067–1068](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts#L1067-L1068>)，handle→`HANDLE`，envelope→`ENVELOPE`。
  - 重绑定：[FormalAppController.ts:772–773](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts#L772-L773>)，同样区分。
- WeakMap 读取点只有 [FormalAppController.ts:1211](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts#L1211>)。未命中时返回 `UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`，所以克隆、展开和裸对象仍被拒绝。
- 篡改检查保留在 [FormalAppController.ts:1219–1232](<E:/idle-fishing-review-fe002-r5/apps/game-client/assets/scripts/app/FormalAppController.ts#L1219-L1232>)。现在比较的是 `canonicalJson(target)` 和按 kind 选取的 `record.canonicalHandleJson` 或 `record.canonicalSnapshotJson`，而不是对象身份。等价别名能通过，被修改过内容的已登记对象仍会失败。
- controller/app/session/generation/epoch/storageDomain 的作用域检查（`sameRetryCommandScope` 和 `sameLogicalRetryCommand`，:436–454）以及后续的 revoked/destroy 分支没有改动。
- 强引用集合 `activeRetryRecords` 只在 :777 处 add。:719、:742、:750、:763、:771、:1263、:1316 处 delete。`revokeAllRetryContexts`（:703）会 clear 它，该函数在 :1120、:1369、:1896、:2013、:2142（destroy）、:2367、:2376 被调用。R5 没有引入新的无界强集合。
- WeakMap 的值强引用 canonical record，但键（调用方持有的 H/E 对象）仍可回收。这一点有 GC 证据支持（见 §3.4），不是仅凭"用了 WeakMap"推断的。
- 后端幂等重放路径未改。重放通过真实 BE-008 ApplicationApi 的 `dispatch` 完成，未发生二次扣费。

### 2.3 动态红绿对照（独立运行）
| 探针 | R4 `93f2ed5e`（红） | R5 `66b70242`（绿） |
| --- | --- | --- |
| 32 retry-equivalent-handle | exit 1：A/B/C 失败，D/E 通过 | exit 0：5/5 |
| 33 retry-rounds | exit 1：20 轮中 19/20、100 轮中 99/100 个句柄被拒为 `RETRY_ENVELOPE_MODIFIED`，lastHandle 行失败 | exit 0：7/7，所有轮次 `replayHandles` 和 `replayEnvelopes` 全部 OK，`rejectedHandleRounds=[]` |

R4 的缺陷已复现，R5 的修复已验证。

## 3. 独立测试结果摘要
详细数据见 [TEST_VERIFICATION.md](<TEST_VERIFICATION.md>)。

1. **场景 A/B（真实 BE-008 ApplicationApi）**：初始 300 金币，执行 uncertain H1→recover→uncertain H2→recover。A：H2 提交后重放 H1/E1/E2。B：H1 提交后重放 H2/E2/E1。两种场景最终都是 gold=290、bait=1、revision=1、nextSeq=2，只扣费一次。提交时 dispatchDelta=1，pending 释放为 null，retained=1。
2. **20/100 轮**：以 retryPending、最后句柄、最后信封三种方式各完成最终提交，6 行全部通过。所有 Hk/Ek 重放都成功，没有出现 `RETRY_ENVELOPE_MODIFIED`。只扣费一次，retainedMax=1，canonical envelope 不变。
3. **生命周期**：全部通过（本审核补充探针 L1–L7、R4 边界探针、9 项重放探针）。
4. **内存/GC（`--expose-gc` + WeakRef）**：
   - 20 轮：别名键 19 个，回收 18 个句柄、18 个信封。
   - 100 轮：别名键 99 个，回收 98/98。
   - 未回收的 1 个是 `lastCommand` 仍在引用的最后一个别名，属于预期。
   - 1200/3000 普通命令：WeakRef 分别回收 48/48、118/118，maxRetained=1。
5. **Node 套件**：117/117 通过（36+32+19+11+6+5+5+3）。另外 9/9 重放探针、探针 32 5/5、探针 33 7/7 单独计数。
6. **typecheck** exit 0。真实 Cocos 3.8.8 构建 `web-mobile`（MainGame.scene）和 `web-mobile-fe002-dev`（Fe002Dev.scene）都 exit 0。隔离审计 OVERALL PASS。Chrome FE-002 E2E 14/14 通过，console/page error 为 0。真实鼠标操作 5/5 通过：起钓/停钓、购买 300→290 且 bait=1、正式入口返回 `PRODUCTION_UNBOUND`。
7. **BE-008 指纹**：同步 146 个文件，其中 73 个 mjs，`combinedManifestSha256=18e45170…0a0f`，与要求一致。

## 4. 14 项通过条件核对
| # | 条件 | 结果 |
| --- | --- | --- |
| 1 | 固定 SHA，候选内只改了控制器 | ✅ |
| 2 | WeakMap 每个 set/get/rebind 都使用正确的 kind | ✅ |
| 3 | 篡改检查保留，克隆和未登记对象被拒绝 | ✅ |
| 4 | 作用域、generation、epoch、storageDomain、revoke、destroy 语义保留 | ✅ |
| 5 | 无新增无界强集合 | ✅ |
| 6 | 探针 32 5/5、探针 33 7/7，且 R4 红色已复现 | ✅ |
| 7 | 场景 A/B：290/1/1/2，只扣费一次，pending 已释放 | ✅ |
| 8 | 20/100 轮三种提交方式全部重放 OK | ✅ |
| 9 | 内存有界，并有 GC 回收证据 | ✅ |
| 10 | 生命周期拒绝场景均为 0 dispatch | ✅ |
| 11 | Node 117/117，114 个历史测试未改动，9 项重放探针通过 | ✅ |
| 12 | typecheck、两个真实构建、隔离审计 | ✅ |
| 13 | Chrome 14/14、真实鼠标操作、正式入口阻断 | ✅ |
| 14 | BE-008 指纹一致，无 BE-009/010 代码，已关闭和延期项保持原状 | ✅ |

## 5. 新增问题与限制
没有发现 R5 引入的缺陷，没有新的 P0/P1/P2。非缺陷观察见 [ISSUE_CLOSURE_MATRIX.md](<ISSUE_CLOSURE_MATRIX.md>) §3：测试顺序依赖、构建字节数漂移、审核探针自我修正、R5-02 的 GC 阈值偏宽、BE-009 文本引用。

## 6. 结论
**`FE-002_R5_REVIEW_PASS`**

建议正式冻结 FE-002。
