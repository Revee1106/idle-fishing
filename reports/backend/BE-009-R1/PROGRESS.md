# BE-009-R1 阶段进度

- 状态：**READY_FOR_REVIEW**（整改与全量回归完成，等待独立审核）
- 分支：`dev/be-009`
- 整改起点：`1194fdf5d7de8e703be3a1445a4979248619529c`
- 原冻结业务基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- 正式裁决：[BE-009-D01](../../../docs/interfaces/22-BE-009补充设计决议.md)

## 1. 阶段与提交

| 阶段 | 内容 | 提交 |
|---|---|---|
| 接手基线 | `npm run verify:be009` 42/42 通过，工作树干净 | `1194fdf` |
| 阶段 1 | 正式裁决落实：契约、引擎、应用、持久化、设计记录 22 | `579d849` |
| 阶段 2 | C01～C04 专项红绿回归（新增 27 项，更新 SAVE-T08） | `cfa315e` |
| 阶段 3 | 报告、证据、验收矩阵与全量验证归档 | 本文件所在提交（SHA 见最终交付说明） |

## 2. 完成内容

- C01：保持 `onShow(): Promise<Result<void>>` 与 `initialize().reportIds`；报告权威来源为已确认持久化的 `ReadApi.reports()`；订阅通知后重新查询；提交失败/不确定不提前发布。
- C02：新增 `RecoveryFailureReason = SaveFailure | 'CLOCK_ERROR'`；恢复写前严格时钟门禁；保留原诊断、确认上下文与待存候选；校正时间后可重试。
- C03：`CatchArchive.importantEventIds?` 在结算事务内精确写入；UNKNOWN 保守保留、空数组可裁剪、非空永久保留；旧档兼容；公开投影不泄漏。
- C04：全部权威证据损坏时严格冻结，登记 `ACCEPTED_BOUNDARY`；可核实证据的受控删除保留；发布前平台数据清除门禁已登记。

## 3. 最终验证

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | 退出 0 |
| `npm run build:cocos` | 退出 0 |
| `npm run typecheck:cocos` | 退出 0 |
| `npm run verify` | 82/82 |
| `npm run verify:be001` … `verify:be008` | 199 + 155 + 40 + 64 + 25 + 45 + 60 + 137，全部通过 |
| `npm run verify:be009` | **69/69**，含 Node/Cocos ESM 消费 |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 |

历史回归合计 **813/813** 通过，失败与跳过均为 0。逐项退出码与原始输出见 [evidence/exit-codes.txt](evidence/exit-codes.txt)。

专项红绿：

- C02：`r1-02-red.txt` 1 通过 / 6 失败 → `r1-02-green.txt` 7/7。
- C03：`r1-03-red.txt` 3 通过 / 10 失败 → `r1-03-green.txt` 13/13。
- 契约字节映射：`r1-contract-red.txt` 2/3 → `r1-contract-green.txt` 3/3。
- C01 与 C04 的既有正确边界保留真实绿色证据，未人为破坏代码。

## 4. 交付物

- [DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md)
- [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)
- [TEST_REPORT.md](TEST_REPORT.md)
- [ISSUE_REPORT.md](ISSUE_REPORT.md)
- [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)
- [ARCHIVE_RETENTION_REPORT.md](ARCHIVE_RETENTION_REPORT.md)
- [FRONTEND_HANDOFF.md](FRONTEND_HANDOFF.md)
- [evidence/](evidence/)

## 5. 遗留门禁

- 浏览器真实多标签页、微信开发者工具/真机锁与持久化、真机内存与发行性能：NOT_RUN。
- 真实激励广告：BLOCKED（原状态）。
- 发布前平台数据彻底清除能力与用户指引：NOT_RUN，必须在真机验证后才能对外承诺。
- `BE009-R1-Q01`：成就奖励特殊竿的权威事件关联方式，待设计方最小裁决，不影响本轮验收。
- ISS-006/007/008/009 原状态；H04/H05 留给 BE-010；H06 保持原范围。

## 6. 家庭电脑恢复与复核

1. `git switch dev/be-009`；已有分支时 `git pull --ff-only origin dev/be-009`。
2. `git rev-parse HEAD` 与 `git ls-remote --heads origin dev/be-009` 核对完整 SHA。
3. `npm ci`。
4. `npm run verify:be009`（69/69），再按需运行 `npm run verify` 与 `verify:be001`～`verify:be008`。
5. 阅读 [ISSUE_REPORT.md](ISSUE_REPORT.md) 与 [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md) 的边界说明。

未合并 main，未启动 BE-010。
