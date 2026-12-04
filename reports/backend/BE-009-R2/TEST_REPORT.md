# BE-009-R2 测试报告

- 环境：Windows 10 x64、Node v24.22.1、TypeScript 5.9.3
- 整改起点：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 代码提交（干净克隆验证对象）：`fd44143b2216bbc734a760a543a622b1076b4b9f`
- 原始日志：[evidence/](evidence/)；退出码：[evidence/exit-codes.txt](evidence/exit-codes.txt)

## 1. 接手基线

- R1 候选专项 69/69、历史回归 813/813 由完整独立审核复跑确认。
- 本轮在起点工作树干净、远端 SHA 一致后开始。

## 2. R2 专项红绿（两个 P1 与 D03）

采用“临时还原 R1 前行为 → 运行专项 → 恢复”的真实红绿：

| 项 | RED（临时还原） | GREEN（R2 实现） | 日志 |
|---|---|---|---|
| BE009-FR-001 删除授权 | 5/8 通过，3 失败（排队过期/读取跨期仍写墓碑） | 8/8 | `r2-01-red.txt` / `r2-01-green.txt` |
| BE009-FR-002 档案不变量 | 2/13 通过，11 失败（五种违规提交） | 13/13 | `r2-02-red.txt` / `r2-02-green.txt` |
| BE-009-D03 首提交恢复 | 5/9 通过，4 失败（刷新后仍拒绝） | 9/9 | `r2-d03-red.txt` / `r2-d03-green.txt` |

独立审核原始探针日志也保留为 RED 证据：`pre-r2-review-probes.log`（7 通过 / 12 失败 / 1 待裁决）。

## 3. R2 新增/更新测试

BE-009 专项由 69 项增至 **116 项**（新增 47 项，更新既有用例）：

| 文件 | 用例数 | 覆盖 |
|---|---:|---|
| `delete-authorization.test.ts` | 8 | 排队/读取跨期、边界、非法/回拨、墓碑跨期、READY/FROZEN/C04 |
| `archive-invariants.test.ts` | 13 | 8 种非法变更、首次/纪录、UNKNOWN、发现引用、合法裁剪、pending 恢复 |
| `special-rod-archive.test.ts` | 9 | 事件/成就/多级链、重复/普通/无捕获、三态、长期裁剪、版本、投影、重放 |
| `first-commit-recovery.test.ts` | 9 | 真实子进程 + 缺失/损坏/错槽/错世代/冲突/时钟/检查点故障 |
| `recovery-diagnostics.test.ts` | 5 | A→B→C、rev2 漂移、无关世代、跨实例 token、无预览 |
| `ledger-integrity.test.ts` | 2 | 同毫秒后缀、末笔余额、真实文件拒绝 |
| `offline-report-contract.test.ts` | +1 | 真实子进程在首次报告读取前退出 77 |
| 既有 SAVE-T08/T15、ARCHIVE-T07/T08/T10、BE-008 夹具 | 更新 | 真实文件三态、D02、UNKNOWN、D03 语义、合成余额账本一致性 |

## 4. 完整验证

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run typecheck` | 0 | `typecheck.txt` |
| `npm run build:cocos` | 0 | `build-cocos.txt` |
| `npm run typecheck:cocos` | 0 | `typecheck-cocos.txt` |
| `npm run verify` | 82/82 | `verify.txt` |
| `npm run verify:be001`～`verify:be008` | 199+155+40+64+25+45+60+137，全部通过 | `verify-be00*.txt` |
| `npm run verify:be009` | **116/116**，含 Node/Cocos ESM 消费 | `verify-be009.txt` |
| 曲线一致性 | 6/6 | `curve-consistency.txt` |

历史回归合计 **813/813** 通过，失败与跳过均为 0。

## 5. 19 项独立探针

使用审核原脚本，仅把导入前缀从审核 clone 替换为整改工作区（差异见 `review-probes-original.test.mjs` 与 `review-probes-r2.test.mjs`）：

- **18/19 通过**。
- 唯一“失败”是 `R-A10 D02` 的原断言 `acquiredSpecialRodIds === undefined`；D02 实现后实际为 `['rod.special']`，属批准设计的预期反转（新增 D02-T01 证明新语义）。
- 其余原失败项（过期删除、五种档案违规、诊断漂移、无关世代、跨实例 token、断裂流水、首候选刷新）全部转为通过。
- 日志：`review-probes-r2.log`。

## 6. 可复现构建

干净克隆（`fd44143`）执行 `npm ci` 后，未做任何前置构建直接运行四条通用命令与 `verify:be009`，结果见 [CLEAN_BUILD_REPORT](CLEAN_BUILD_REPORT.md) 与 `clean-clone-*` 日志。

## 7. 未执行门禁

浏览器真实多标签页、微信开发者工具/真机/真实文件/锁、真实广告 SDK、目标平台数据清除能力与用户指引、真机内存与 24h 性能：保持 NOT_RUN / BLOCKED，未用 Node 结果冒充。
