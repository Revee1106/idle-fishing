# BE-009-R4 阶段进度

- 状态：**READY_FOR_REVIEW**（两项 P1 整改与全量回归完成，等待最终定点复审）
- 分支：`dev/be-009`
- 整改起点：`c7a82de8443d155d1fd18a15691b3aa421fd5809`
- 代码与测试提交：`483ce9d1793be03f8eb2466c4795cee7f98da7a0`

## 1. 阶段与提交

| 阶段 | 内容 | 提交 |
|---|---|---|
| 接手基线 | 工作树干净；R3 候选 148/148、历史 813/813、R3 边界 1/3 | `c7a82de` |
| 阶段 1 | R4-01 D04 识别收紧、R4-02 流水相邻事务、真实 R1 夹具与 R4 测试 | `483ce9d` |
| 阶段 2 | 全量矩阵、独立探针复跑、报告、干净克隆验证 | 本文件所在提交（SHA 见最终交付说明） |

## 2. 完成内容

- **R4-01**：D04 兼容机制保持；识别限定为 R1 磁盘排序、同毫秒组、连续余额前部、未计入金币尾段（报告未裁剪）、R1 比较器重建选择与严格复验。真实 R1 12 连买 rev13→14、金币 9880/水位 12 保持，续业务通过；普通损坏全部冻结。
- **R4-02**：相邻事务流水校验区分完整事务累计增量与裁剪后后缀；单事务新增超过容量合法提交；无裁剪时精确等式；新增序号/追加顺序/容量检查；非法改写/删除/伪造继续拒绝。
- R3 用例语义修正两项已登记（LEGACY-R3-04 形状、FR-006 受控追加的 `nextObjectSeq`）。
- 真实 R1 存档以固定 SHA 工作区生成并随报告提交 provenance。

## 3. 验证

| 项 | 结果 |
|---|---|
| BE-009 专项 | **163/163** |
| 历史回归 | **813/813** |
| R3 独立流水边界 | **1/3 → 3/3** |
| R3 真实 R1 现场 | 1/1（rev13→14，续买 rev15，钓鱼 rev22 重开） |
| R2 独立边界 16 | 16/16 |
| 原 19 探针 | 18/19（D02 旧断言按批准语义反转） |
| 四条通用命令 / 干净克隆 | 全部 0；82/82、163/163；Node/Cocos PASS |
| Node/Cocos ESM | PASS |
| 曲线一致性 | 6/6 |

## 4. 交付物

- [TASK.md](TASK.md)
- [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)
- [DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md)
- [ISSUE_REPORT.md](ISSUE_REPORT.md)
- [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)
- [LEGACY_SAVE_COMPATIBILITY_REPORT.md](LEGACY_SAVE_COMPATIBILITY_REPORT.md)
- [LEDGER_TRANSITION_REPORT.md](LEDGER_TRANSITION_REPORT.md)
- [TEST_REPORT.md](TEST_REPORT.md)
- [PROGRESS.md](PROGRESS.md)
- [evidence/](evidence/)

## 5. 遗留门禁

浏览器真实多标签页、微信开发者工具/真机/真实文件/锁、真实广告 SDK、目标平台数据清除能力与用户指引、真机内存与 24h 性能保持 NOT_RUN / BLOCKED；C04 无身份边界保持 ACCEPTED_BOUNDARY；H04/H05 留 BE-010；H06 与 ISS-006/007/008/009 原状态。

## 6. 复核方式

1. 核对 `dev/be-009` 本地与远端 SHA。
2. `npm ci` 后 `npm run verify:be009`（163/163）。
3. `npm run verify` 与 `verify:be001`～`verify:be008`（813）。
4. 运行 `evidence/independent-boundaries-r3.test.mjs`（3/3）、`evidence/real-r1-save-r3.test.mjs`（1/1）、R2 16 与 R4 专项。
5. 干净克隆四条通用命令无需前置构建。

未合并 main，未创建冻结 tag，未启动 BE-010。
