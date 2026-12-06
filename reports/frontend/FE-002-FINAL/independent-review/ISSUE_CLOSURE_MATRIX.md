# FE-002-R5 问题关闭矩阵

## 1. 本轮唯一整改项
| ID | 原严重度 | R4 状态 | R5 裁决 | 依据 |
| --- | --- | --- | --- | --- |
| FE002-R4-F01 / NEW-03（等价重试句柄误判 `RETRY_ENVELOPE_MODIFIED`） | P1 | REWORK | **CLOSED** | 静态审查结果见 [REVIEW_REPORT.md §2.2](<REVIEW_REPORT.md>)。R4 红色复现：[30-red-r4-probe32.log](<evidence/30-red-r4-probe32.log>)、[31-red-r4-probe33.log](<evidence/31-red-r4-probe33.log>)。R5 绿色：[32-retry-equivalent-handle.log](<evidence/32-retry-equivalent-handle.log>)、[33-retry-rounds.log](<evidence/33-retry-rounds.log>)、[38b-r5-extra-probe.log](<evidence/38b-r5-extra-probe.log>)、[17-fe002-r5-node.log](<evidence/17-fe002-r5-node.log>) |

## 2. 保持关闭和延期的项（只做回归确认）
| 项 | 状态 | 回归证据 |
| --- | --- | --- |
| 原 3 个 P1 | 保持 CLOSED | 9/9 重放探针：[37-replay-probe.log](<evidence/37-replay-probe.log>)。P1-03 UI：[44-ui-p1-03.log](<evidence/44-ui-p1-03.log>) |
| NEW-01 / NEW-02 / NEW-04 | 保持 CLOSED | FE-002/R1/R2 套件全部通过：[12-fe002-node.log](<evidence/12-fe002-node.log>)、[13-fe002-r1-node.log](<evidence/13-fe002-r1-node.log>)、[14b-fe002-r2-node-after-build.log](<evidence/14b-fe002-r2-node-after-build.log>) |
| NEW-06 | 保持 CLOSED（按要求未运行 12 项故障全周期） | R3/R4 套件 5/5、5/5：[15b](<evidence/15b-fe002-r3-node-after-build.log>)、[16b](<evidence/16b-fe002-r4-node-after-build.log>)。隔离审计：[42-isolation-positive.log](<evidence/42-isolation-positive.log>) |
| NEW-05、ORIG-03～07、ISS-005、IF-012 后续项 | 保持 DEFERRED | 本轮未涉及。正式入口仍因 ISS-005 返回 `PRODUCTION_UNBOUND`，与预期一致 |
| 微信真机、Android/iOS 真机、BE-009/010 | 平台门禁，不阻塞冻结 | — |

## 3. 本轮新增观察（均非缺陷）
| ID | 类别 | 严重度 | SHA / 位置 | 触发 | 期望 / 实际 | 证据 | 影响 | R5 引入？ | 范围内？ | 最小处理 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R5RV-O1 | 维护建议（测试顺序依赖） | Info | `66b70242` [fe002-r2-tests.mjs:161–163](<E:/idle-fishing-review-fe002-r5/tests/frontend/fe-002-r2/fe002-r2-tests.mjs#L161-L163>)，以及 R3-02-01、R4-02-01 | 没有 `build/web-mobile` 产物时运行 R2/R3/R4 套件 | 期望：自给自足，或明确跳过。实际：断言 `Precondition missing … run build-cocos.mjs web-mobile first`，测试失败 | 构建前：[14-fe002-r2-node.log](<evidence/14-fe002-r2-node.log>)、[15](<evidence/15-fe002-r3-node.log>)、[16](<evidence/16-fe002-r4-node.log>)。构建后 6/6、5/5、5/5：[14b](<evidence/14b-fe002-r2-node-after-build.log>)、[15b](<evidence/15b-fe002-r3-node-after-build.log>)、[16b](<evidence/16b-fe002-r4-node-after-build.log>) | 只影响执行顺序。这是测试设计上明确的前置条件，R4 中已存在 | 否 | 否 | 可选：在套件说明中写明需要先构建 |
| R5RV-O2 | 文档差异 | Info | `66b70242` [TEST_REPORT.md:38–39](<E:/idle-fishing-review-fe002-r5/reports/frontend/FE-002-R5/TEST_REPORT.md#L38-L39>) | 独立重新构建 | 报告中为 2571769 B / 2541109 B。本次实测为 2571776 B / 2541106 B，摘要也不同。文件数都是 25 | [40-build-dev.log](<evidence/40-build-dev.log>)、[41-build-web.log](<evidence/41-build-web.log>) | Cocos 产物不是逐字节可复现，R4 中同样存在（2571601/2540937）。构建审计 PASS | 否 | 否 | 无 |
| R5RV-O3 | 审核探针自我修正 | Info | 审核方脚本 [r5-extra-review.mjs](<evidence/r5-extra-review.mjs>) 的 L4 | destroy 之后调用 `retryPendingCommand` | 探针原假设返回 `SHELL_DESTROYED`。实际返回 `INVALID_ARGUMENT/NO_PENDING_RETRY_COMMAND`，dispatch 为 0，经济状态不变 | 首次运行：[38-r5-extra-probe-run1-strict-assert.log](<evidence/38-r5-extra-probe-run1-strict-assert.log>)。修正后：[38b-r5-extra-probe.log](<evidence/38b-r5-extra-probe.log>) | 无。destroy 会清空 pending 记录，结果仍然安全拒绝（fail-closed） | 否 | 否 | 已修正探针断言，不算缺陷 |
| R5RV-O4 | 测试强度建议 | Info | [fe002-r5-tests.mjs:197–204](<E:/idle-fishing-review-fe002-r5/tests/frontend/fe-002-r5/fe002-r5-tests.mjs#L197-L204>) | R5-02 的 GC 断言 | 只要求回收比例 ≥80%，并且只在 `global.gc` 存在时才断言 | 本审核实测别名回收 18/19、98/99：[r5-extra-review.json](<evidence/r5-extra-review.json>) | 无 | 是（新测试） | 否 | 可选：把阈值收紧到 total-1 |
| R5RV-O5 | 环境 / 文本引用 | Info | 7 个客户端文件中出现 "BE-009/BE-010" 字样 | `git grep` | 这些都是门禁提示或说明文本，R4 中已有同样 7 处，R5 没有改动这些文件。不是 BE-009/010 代码 | [REVIEW_REPORT.md §1](<REVIEW_REPORT.md>) | 无 | 否 | 否 | 无 |
| R5RV-E1 | 环境限制 | Info | 宿主环境 | 继承了 `ELECTRON_RUN_AS_NODE=1` | 不清除时 Cocos CLI 报错并 exit 9。链路脚本已清除该变量 | [chain-summary.txt](<evidence/chain-summary.txt>) 第 1–2 行 | 无 | 否 | 否 | 无 |

**已复现缺陷：无。未验证风险：无。设计限制：WeakMap 的值强引用 canonical record，但 record 数量受 `activeRetryRecords` 约束，最多 1 条，且有 GC 证据。**
