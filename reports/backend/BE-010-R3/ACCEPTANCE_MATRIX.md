# BE-010-R3 · 验收矩阵（实际）

- 候选：`dev/be-010`（提交 SHA 见 `EVIDENCE_MANIFEST.md`）
- BE-010 专项：**105/105**（原 92 + R3 新增 13），Node/Cocos ESM PASS
- 结论：P1 已修复、两个真实生命周期窗口已覆盖、非平台门禁全部完成 → **BE-010_R3_READY_FOR_REVIEW**

## 1. R3 专项（13）

| 测试 | 入口 | 结果 |
|---|---|---|
| R3-01 before / exactly / expiresAt+1 | lifecycle | 3/3 |
| R3-01 before / exactly / expiresAt+1 | direct | 3/3 |
| R3-02 HIDE 窗口精确时间 | lifecycle / direct | 2/2 |
| R3-03 SHOW 恢复窗口 | lifecycle / direct | 2/2 |
| R3-03 时钟异常 | direct | 1/1 |
| R3-01 同进程故障恢复不重映射 | direct | 1/1 |
| R3-01 重复 HIDE | lifecycle | 1/1 |

## 2. 回退门禁

| 项 | 结果 | 日志 |
|---|---|---|
| `verify:be010`（含构建与 ESM） | 105/105 + PASS | `verify-be010.log` |
| 清理构建后 `verify:be010` | 105/105 + PASS | `verify-be010-clean.log` |
| `verify:be009` | 246/246 + ESM | `verify-be009.log` |
| `verify` + `verify:be001–be008` | 807/807（82+199+155+40+64+25+45+60+137） | `verify*.log` |
| 曲线一致性 | 6/6 | `curve-consistency.log` |
| R5 六项 / 29 矩阵 | 6/6、29/29 | `probe-d04-watermark.log`、`probe-pending-and-allocations.log`、`r5-retention-matrix.log` |
| R4/R3/R2 | 9/9、3/3、16/16 | `probe-retention-and-d04.log`、`probe-independent-boundaries.log`、`probe-independent-r2-boundaries.log` |
| 容量2 / 业务流水 / 真实 R1 | 2/2、2/2、1/1 | 对应 `probe-*.log` |
| 原 19 项探针 | 18/19（R-A10 D02 旧断言，未改） | `probe-independent-original-on-r2.log` |
| D02 / SAVE-T06 | 9/9、2/2 | `d02.log`、`save-t06.log` |
| `typecheck` / `typecheck:cocos` | PASS（0 error） | `typecheck.log`、`typecheck-cocos.log` |

## 3. 红测

| 证据 | SHA | 结果 |
|---|---|---|
| `red-r2-lifecycle-windows.log` | `cea64a2` | 13 项中 5 失败（NEW-01 三边界（lifecycle）、NEW-02（lifecycle）、重复 HIDE），8 通过（direct 路径与 SHOW 窗口） |

如实说明：R2 的直接 `onHide` 路径与 SHOW 窗口测试在旧代码上也能通过；NEW-03 属于旧测试未覆盖（Case B 在 HIDE 前登记），本轮以 barrier 顺序证据补齐，未虚构为 RED。

## 4. 平台延期

真实微信 SDK/接收时间、真机文件系统、Android/iOS、24h 性能、平台数据清除、发行专项：NOT_RUN-平台。
