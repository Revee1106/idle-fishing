# BE-009-R2 阶段进度

- 状态：**READY_FOR_REVIEW**（集中整改与全量回归完成，等待独立复审）
- 分支：`dev/be-009`
- 整改起点：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 正式补充设计：[BE-009-D02/D03 及 R2 条款](../../../docs/interfaces/23-BE-009-R2补充设计决议.md)

## 1. 阶段与提交

| 阶段 | 内容 | 提交 |
|---|---|---|
| 接手基线 | 工作树干净；远端 SHA 一致；R1 69/69、历史 813/813 已由完整独立审核复跑 | `7dbb21b` |
| 阶段 1 | P1 闭环、D02/D03、P2/P3、构建入口、设计记录 23、R2 测试 | `fd44143b2216bbc734a760a543a622b1076b4b9f` |
| 阶段 2 | 报告、19 探针、红绿证据、干净克隆验证归档 | 本文件所在提交（SHA 见最终交付说明） |

## 2. 完成内容

- **BE009-FR-001**：删除授权在存储域锁内、首次写入墓碑前重新采样可信时钟并复核；接口不变。
- **BE009-FR-002**：相邻事务保护既有档案完整性与永久引用单调；删除资格与裁剪共用规则；覆盖 commit/pending 恢复/迁移。
- **BE-009-D02**：新增 `CatchArchive.acquiredSpecialRodIds?`，记录事件/成就/级联真实首次特殊竿；三态、投影、兼容与不可变性。
- **BE-009-D03**：可信历史确认的首提交可跨刷新以 rev2 零收益检查点恢复；其余场景保持拒绝。
- **FR-003～006**：同扫描恢复诊断、可信路径时钟选择、失效凭证原因、流水连续与稳定裁剪。
- **FR-007～009**：真实文件三态、C01 证据口径与真实子进程、通用构建入口自举。
- 原 C01～C04 通过项与 C04 `ACCEPTED_BOUNDARY` 保持。

## 3. 最终验证

| 命令 | 结果 |
|---|---|
| `npm run typecheck` / `build:cocos` / `typecheck:cocos` / `verify` | 退出 0（82/82） |
| `verify:be001`～`verify:be008` | 199/155/40/64/25/45/60/137 全通过 |
| `verify:be009` | **116/116**，含 Node/Cocos ESM 消费 |
| 曲线一致性 | 6/6 |
| 历史回归合计 | **813/813** |
| 19 项独立探针 | 18/19 通过；D02 旧断言按设计反转 |
| 干净克隆 npm ci + 四条通用命令 + verify:be009 | 全部退出 0；82/82、116/116；Node/Cocos ESM PASS |

专项红绿：FR-001 5/8→8/8，FR-002 2/13→13/13，D03 5/9→9/9。

## 4. 交付物

- [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)
- [DESIGN_DISPOSITION.md](DESIGN_DISPOSITION.md)
- [ISSUE_REPORT.md](ISSUE_REPORT.md)
- [ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)
- [TEST_REPORT.md](TEST_REPORT.md)
- [DELETE_AUTHORIZATION_REPORT.md](DELETE_AUTHORIZATION_REPORT.md)
- [ARCHIVE_INVARIANT_REPORT.md](ARCHIVE_INVARIANT_REPORT.md)
- [INITIAL_RECOVERY_REPORT.md](INITIAL_RECOVERY_REPORT.md)
- [CLEAN_BUILD_REPORT.md](CLEAN_BUILD_REPORT.md)
- [FRONTEND_HANDOFF.md](FRONTEND_HANDOFF.md)
- [evidence/](evidence/)

## 5. 遗留门禁

- 浏览器真实多标签页、微信开发者工具/真机/真实文件/跨上下文锁：NOT_RUN。
- 真实广告 SDK：BLOCKED。
- 目标平台数据彻底清除能力与用户指引：NOT_RUN（发布前门禁）。
- 真机内存、正式发行 24h 性能：NOT_RUN。
- C04 完全无可信身份：ACCEPTED_BOUNDARY。
- H04/H05 留给 BE-010；H06、ISS-006/007/008/009 原状态。
- Node 进程内锁与同 Web Locks 管理器 Worker 不作为跨独立进程或真实多标签页验收。

## 6. 复核方式

1. `git switch dev/be-009` 并核对远端 SHA。
2. `npm ci`。
3. `npm run verify:be009`（116/116）。
4. 依次运行 `npm run verify` 与 `verify:be001`～`verify:be008`。
5. 复跑 `evidence/review-probes-r2.test.mjs`（18/19，唯一 D02 旧断言反转）。
6. 在干净克隆运行四条通用命令（无需前置构建）。

未合并 main，未启动 BE-010。
