# BE-009-R4 测试报告

- 环境：Windows 10 x64、Node v24.22.1、TypeScript 5.9.3
- 整改起点：`c7a82de8443d155d1fd18a15691b3aa421fd5809`
- 原始日志：[evidence/](evidence/)；退出码：[evidence/exit-codes.txt](evidence/exit-codes.txt)

## 1. 接手基线

R3 固定候选独立复跑：BE-009 148/148、历史 813/813、R2 边界 16/16、原 19 探针 18/19（D02 旧断言）、R3 独立流水边界 1/3（两项 P1 回归）。

## 2. 两项 P1 红绿

| 项 | RED（R3 固定候选原始证据） | GREEN（R4） | 日志 |
|---|---|---|---|
| R4-02 超容量合法结算 | 容量 1：FAILED/`ledger aggregate mismatch`；应用 SAVE_IO；重开金币 100 | 容量 1/2/3 全部 COMMITTED；金币 124、goldIn 24；重开 124 | `pre-r4-r3-independent-probes.log` / `r3-boundaries-r4.log` |
| R4-01 普通流水损坏误兼容 | 不同毫秒三条、仅末笔错误：VALID、写 rev2、清空三条 | CORRUPT、零写入、字节不变 | 同上；`pre-r4-r2-boundary-control.log`（R2 对照 CORRUPT） |
| R3 独立边界探针 | 1/3 | **3/3** | `r3-boundaries-r4.log` |
| 真实 R1 现场 | R3 已通过；R4 保持 | 12 连买 rev13→rev14、金币 9880、水位 12；续买 rev15；钓鱼 rev22 重开 | `real-r1-r4.log` |

## 3. R4 专项

新增 14 项 + R3 用例补充 1 项（LEGACY-R3-04b）：

| 文件 | 用例数 | 覆盖 |
|---|---:|---|
| `r4-ledger-transition.test.ts` | 7 | 容量 3/2/1、旧流水 + 超容量、离线批量多检查点、正负组合与等额虚增拒绝、改写/删除/容量/身份拒绝 |
| `r4-legacy-d04.test.ts` | 7 | 真实 R1 正样本（含来源哈希/逐字段/续业务）、兼容失败恢复、不同时间戳、无尾段、错误尾段、单条、篡改留存条目 |
| `legacy-ledger.test.ts` | +1 | 任意手工反转不是 R1 形状（CORRUPT） |

BE-009 专项由 148 增至 **163**。R3 的 `LEGACY-R3-04` 与 `FR-006-R3-01/02` 样本按 R4 边界修正（见 ISSUE_REPORT §3），非法断言全部保留。

## 4. 完整验证

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run typecheck` / `build:cocos` / `typecheck:cocos` | 0 | `typecheck.txt`、`build-cocos.txt`、`typecheck-cocos.txt` |
| `npm run verify` | 82/82 | `verify.txt` |
| `verify:be001`～`verify:be008` | 199/155/40/64/25/45/60/137 全通过 | `verify-be00*.txt` |
| `verify:be009` | **163/163**（含 SAVE-T06、Node/Cocos ESM） | `verify-be009.txt` |
| 曲线一致性 | 6/6 | `curve-consistency.txt` |
| 历史回归合计 | **813/813** | 同上 |

## 5. 独立探针

- R3 独立边界：3/3（`r3-boundaries-r4.log`）。
- R3 真实 R1：1/1（`real-r1-r4.log`）。
- R2 独立边界 16：16/16（`r2-boundaries-r4.log`）。
- 原 19 项历史探针：18/19（`original-19-probes-r4.log`；唯一失败是 D02 旧断言，新语义已由 D02 专项证明）。

## 6. 干净克隆

在独立克隆（HEAD `483ce9d1793be03f8eb2466c4795cee7f98da7a0`）执行 `npm ci`（added 7 packages）后，未做前置构建直接运行：

| 顺序 | 命令 | 结果 |
|---|---|---|
| 0 | `npm ci` | 0 |
| 1 | `npm run typecheck` | 0 |
| 2 | `npm run build:cocos` | 0 |
| 3 | `npm run typecheck:cocos` | 0 |
| 4 | `npm run verify` | 0，82/82 |
| 5 | `npm run verify:be009` | 0，**163/163**；Node/Cocos ESM PASS |

日志：`evidence/clean-clone-*` 与 `evidence/clean-clone-exit-codes.txt`。

## 7. 未执行门禁

浏览器真实多标签页、微信开发者工具/真机/真实文件/锁、真实广告 SDK、目标平台数据清除能力与用户指引、真机内存与 24h 性能：保持 NOT_RUN / BLOCKED。
