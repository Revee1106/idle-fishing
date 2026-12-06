# BE-009-R5 测试报告

- 任务：BE-009-R5；起点 `22105606cc9fa717fa3cbd1b62b5e7db31d5a21a`
- 环境：Windows 10 x64，Node v24.20.0，npm 11.4.2（[evidence/environment.txt](evidence/environment.txt)）
- 全部日志位于 [evidence/](evidence/)，均为本工作区实际执行输出

## 1. 测试计数

| 测试 | 通过 / 执行 | 证据 |
|---|---:|---|
| `npm run verify:be009`（含构建、源码类型检查、Node/Cocos 消费者类型检查） | **210/210** | [verify-be009.log](evidence/verify-be009.log) |
| ├ 原 BE-009 套件 | 163/163（包含） | 同上 |
| ├ R5 独立探针（审核方反例复用） | 9/9（包含） | 同上 |
| ├ R5 D04 因果 | 9/9（包含） | [r5-d04-causality.log](evidence/r5-d04-causality.log) |
| └ R5 保留矩阵 | 29/29（包含） | [r5-retention-matrix.log](evidence/r5-retention-matrix.log) |
| `npm run verify` + `verify:be001`～`verify:be008` | **807/807**（82 + 199 + 155 + 40 + 64 + 25 + 45 + 60 + 137） | [historical-regression.log](evidence/historical-regression.log) |
| 曲线一致性 | 6/6 | [curve-consistency.log](evidence/curve-consistency.log) |
| R3 独立边界（原 3 项） | 3/3 | [independent-boundaries-r3.log](evidence/independent-boundaries-r3.log) |
| R2 独立边界（原 16 项） | 16/16 | [independent-r2-boundaries.log](evidence/independent-r2-boundaries.log) |
| 真实 R1 现场（12 连买升级与续业务） | 1/1 | [real-r1-save.log](evidence/real-r1-save.log) |
| 业务探针（自动出售、奖励级联） | 2/2 | [business-ledger.log](evidence/business-ledger.log) |
| 原 19 项历史探针 | 18/19（R-A10 旧 D02 断言，历史一致） | [original-19-probes.log](evidence/original-19-probes.log) |
| 审核方独立探针（整改前） | 5/9（4 项失败，红色证据） | [r5-independent-probes-red.log](evidence/r5-independent-probes-red.log) |
| 审核方独立探针（整改后） | **9/9** | [r5-independent-probes-green.log](evidence/r5-independent-probes-green.log) |
| D02 正式新语义 | 9/9（`special-rod-archive.test.ts`，套件内） | verify-be009.log |
| SAVE-T06 / APP-T03 / CLOCK-T02 | 通过（`offline-consistency.test.ts`，套件内） | verify-be009.log |
| Node ESM 产物消费 | PASS | verify-be009.log 倒数第二行 |
| Cocos ESM 产物消费（Node 执行） | PASS | verify-be009.log 末行 |
| R1 夹具逐字节重生成 | 5/5 哈希一致 | [r1-regeneration.log](evidence/r1-regeneration.log) |
| 保留规则拒绝原因快照 | 7 个负向 + 4 个正向 | [retention-rejections.log](evidence/retention-rejections.log) |

历史回归合计 807，加上曲线一致性 6 项即整改要求中的 813 项，全部通过。

## 2. 新增 R5 测试（独立统计 47 项）

| 文件 | 数量 | 内容 |
|---|---:|---|
| `tests/backend/be-009/r5-independent-probes.test.ts` | 9 | 审核方 R4 反例逐项复用（样本/断言不变，仅路径与 R1 比较器来源适配） |
| `tests/backend/be-009/r5-d04-causality.test.ts` | 9 | 同毫秒排序、中间断链、末笔不一致、组合、时间倒序、真实尾段与篡改 |
| `tests/backend/be-009/r5-retention-matrix.test.ts` | 29 | B/N/C 正向 14 组、负向 7 组、零收益、文件仓库 5 组、ApplicationApi 2 组 |

审核方文件级四项失败样本整改后结果（[绿日志](evidence/r5-independent-probes-green.log)）：

- `DELETE_OLD_NO_APPEND` → `FAILED`，`detail=ledger retention count`，`sameFiles=true`
- `DELETE_OLD_WITH_APPEND_ROOM` → `FAILED`，`detail=ledger retention count`，`sameFiles=true`
- `DELETE_NEW_WITH_ROOM` → `FAILED`，`detail=ledger retention count`，`sameFiles=true`
- `D04_INTERIOR_ONLY` → `CORRUPT`，`sameFiles=true`

## 3. 未修改历史断言

未修改任何既有测试断言；R5 仅新增三个测试文件。原 19 项历史探针保留旧预期，R-A10 的唯一失配与其历史记录一致（D02 新语义由设计方批准，专项独立 9/9）。

## 4. 构建与平台边界

- 冷启动入口：`verify:be009` 内部依次执行 contracts/config/cocos/application 构建与源码类型检查，全部退出 0（见日志首段）。
- `npm run verify` 包含 `typecheck`、`build:cocos`、`typecheck:cocos`，历史日志首段退出 0。
- 浏览器真实多标签页、微信开发者工具/真机、真实广告 SDK、发行性能：**NOT_RUN**（既有门禁，未在本轮范围）。
- Cocos 运行域证据为 Cocos ESM 产物在 Node 中实际提交、回读与重开；不包含 Cocos 编辑器/真机。
