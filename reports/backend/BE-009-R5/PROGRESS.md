# BE-009-R5 阶段进度

- 状态：**READY_FOR_REVIEW**（两项 P1 整改、完整矩阵与全量回归完成，等待定点复审）
- 分支：`dev/be-009`
- 整改起点：`22105606cc9fa717fa3cbd1b62b5e7db31d5a21a`
- 代码与测试提交：`44ffc119281457ca4478f1897dc6b661abe5f766`
- 报告与证据提交：`f5f88e2`（报告/探针脚本）与分支头（证据日志）；完整远端 SHA 见交付说明

## 1. 阶段

| 阶段 | 内容 | 结果 |
|---|---|---|
| 接手基线 | 工作树干净；起点与授权一致；R4 复审七份报告、关闭矩阵与原始探针全部读取 | `2210560` |
| 红证据 | 审核方 9 项反例适配路径后复跑 | **5/9**（四项失败复现，日志归档） |
| R5-01 | D04 四类异常因果归因、时间单调、末笔归因 | 探针 9/9；因果专项 9/9 |
| R5-02 | `A=min(B+N,C)` 精确保留、N 推断审计、跨度拒绝、提交与恢复一致 | 矩阵 29/29；三项非法删除转绿 |
| 独立验收 | R3 3/3、R2 16/16、真实 R1 1/1、业务 2/2、原 19 探针 18/19（历史一致） | 全部归档 |
| 全量回归 | BE-009 210/210；历史 807/807；曲线 6/6；ESM 消费 PASS | 退出码 0 |
| 交付 | 报告与证据、提交推送、远端 SHA 核验 | 本文件所在提交 |

## 2. 完成内容

- **R5-01**：新增创建顺序时间单调、断链位置归因、末笔归因；中间缺失不再自动解释末笔余额；无法归因一律冻结；真实 R1 12 连买与受控 9→10/99→100 路径保留；五夹具文件用冻结写入器逐字节重现。
- **R5-02**：单一有效容量下精确保留不变量；N 由 `nextObjectSeq` 全部真实分配路径（金币/购饵、坦克、离线会话）推断；跨度超限拒绝；commit、pending 恢复使用同一校验；容量缩容/扩容、零收益、非金币分配、自动出售、奖励级联、多检查点实测。
- 未修改既有断言、公共契约、正式配置、前端工作区与已关闭模块。

## 3. 验证摘要

| 项 | 结果 |
|---|---|
| BE-009 入口 | **210/210**（原 163 + R5 47） |
| 历史回归 | **807/807** + 曲线 6/6 |
| R3 独立边界 | **3/3** |
| R2 独立边界 | **16/16** |
| 审核方独立探针 | **5/9 → 9/9** |
| 真实 R1 现场 | 1/1（rev13→14→15→22，重开一致） |
| 业务探针 | 2/2 |
| 原 19 项历史探针 | 18/19（R-A10 历史一致） |
| D02 / SAVE-T06 | 套件内通过 |
| Node/Cocos ESM 消费 | PASS |

## 4. 交付物

- [TASK.md](TASK.md)
- [DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md)
- [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)
- [ISSUE_REPORT.md](ISSUE_REPORT.md)
- [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)
- [LEDGER_INVARIANT_REPORT.md](LEDGER_INVARIANT_REPORT.md)
- [LEGACY_SAVE_COMPATIBILITY_REPORT.md](LEGACY_SAVE_COMPATIBILITY_REPORT.md)
- [TEST_REPORT.md](TEST_REPORT.md)
- [PROGRESS.md](PROGRESS.md)
- [evidence/](evidence/)

## 5. 遗留门禁

浏览器真实多标签页、微信开发者工具/真机/真实文件/锁、真实广告 SDK、发行性能保持 NOT_RUN；C04 无身份边界、H04/H05、H06 与 ISS-006/007/008/009 维持原状态。

## 6. 复核方式

1. 核对 `dev/be-009` 本地与远端 SHA（报告与证据日志位于整改提交 `44ffc11` 之后的分支头历史）。
2. `npm run verify:be009`（210/210）。
3. `npm run verify` 与 `verify:be001`～`verify:be008`（807）+ `node --test tests/integration/curve-consistency.test.ts`（6）。
4. `node --test reports/backend/BE-009-R5/evidence/independent-boundaries-r3.test.mjs`（3/3）、`independent-r2-boundaries.test.mjs`（16/16）、`real-r1-save.test.mjs`（1/1）、`business-ledger.test.mjs`（2/2）。
5. 审核方 R4 反例：`tests/backend/be-009/r5-independent-probes.test.ts`（9/9）。

未合并 main，未创建冻结 tag，未启动 BE-010。
