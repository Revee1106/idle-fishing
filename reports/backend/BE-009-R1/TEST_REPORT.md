# BE-009-R1 测试报告

- 环境：Windows 10 x64、Node v24.22.1、npm（随 Node）、TypeScript 5.9.3、Git（工作区要求）
- 分支：`dev/be-009`
- 整改起点：`1194fdf5d7de8e703be3a1445a4979248619529c`
- 原始命令输出：见 [evidence/](evidence/)；逐项退出码见 [evidence/exit-codes.txt](evidence/exit-codes.txt)。

## 1. 接手基线

`npm run verify:be009` 在整改起点通过 42/42，失败/跳过均为 0。日志：[baseline-verify-be009.txt](evidence/baseline-verify-be009.txt)。

## 2. 专项红绿证据

### 2.1 C02 恢复时钟（真实缺陷的红绿）

将恢复时钟门禁与应用失败映射临时还原为 R1 前的行为（契约类型保持新定义），运行 `recovery-clock.test.ts`：

| 阶段 | 结果 | 日志 |
|---|---|---|
| RED（R1 前行为） | 1 通过 / **6 失败**：恢复把回拨映射为 `CONCURRENT_RECOVERY_STATE_CHANGED`，且会进入写入/覆盖诊断 | [r1-02-red.txt](evidence/r1-02-red.txt) |
| GREEN（R1 实现） | **7/7 通过** | [r1-02-green.txt](evidence/r1-02-green.txt) |

### 2.2 C03 重要事件档案（真实缺陷的红绿）

将档案关联写入、真实效果判定、UNKNOWN/空/非空裁剪与字段校验临时还原为 R1 前行为，运行 `important-archive.test.ts` + `retention.test.ts`：

| 阶段 | 结果 | 日志 |
|---|---|---|
| RED（R1 前行为） | 3 通过 / **10 失败**：新档案无关联、旧逻辑按配置存在 `EXTRA` 事件保护所有档案 | [r1-03-red.txt](evidence/r1-03-red.txt) |
| GREEN（R1 实现） | **13/13 通过** | [r1-03-green.txt](evidence/r1-03-green.txt) |

### 2.3 C01 与 C04

- C01 原阻塞是任务/契约冲突而非代码缺陷：正式签名保持 `onShow(): Result<void>`，无需制造红测；专项 C01-T01～T04 全绿。
- C04 原有安全边界已正确：不破坏代码制造红测，保留全部权威证据损坏的真实文件负向验证 C04-T01～T04 全绿。

### 2.4 契约映射（真实回归）

首次运行 `verify:be001` 时 `CONTRACT-A1` 失败（两份契约注释字节不一致）。已改为字节级一致。专项红绿：

| 阶段 | 结果 | 日志 |
|---|---|---|
| RED（注入一字节差异） | 2 通过 / **1 失败**（`CONTRACT-A1`） | [r1-contract-red.txt](evidence/r1-contract-red.txt) |
| GREEN（字节一致） | **3/3 通过**；最终 `verify:be001` 199/199 通过 | [r1-contract-green.txt](evidence/r1-contract-green.txt) |

## 3. R1 新增与更新测试

新增 27 项，BE-009 专项共 69 项（原 42 项含 SAVE-T08 按正式语义更新）。

| 测试文件 | 用例 | 覆盖 |
|---|---|---|
| `c01-offline-report-contract.test.ts` | C01-T01 | `onShow` 返回 void；报告提交先于订阅发布；重复 SHOW 不生成第二份；查询不再发基础收益；`ApplicationUpdate` 不含报告字段 |
| | C01-T02 | 报告已持久化但 UI 未读即崩溃，重开后仍可查询且不重复入账 |
| | C01-T03 | 报告提交 FAILED：不发布、不展示；同目录重开只生成一份，与干净基线业务一致 |
| | C01-T04 | 报告提交 UNCERTAIN：不发布；重开后恰好一份，与干净基线业务一致 |
| `recovery-clock.test.ts` | CLOCK-R01 | 恢复墙钟 highWater−1ms → `CLOCK_ERROR`，字节不变，凭证保留；校正后同凭证恢复；消费后重放拒绝 |
| | CLOCK-R01b | 墙钟等于 highWater 允许恢复 |
| | CLOCK-R01c | NaN / −1 / 1.5 / 超安全整数 → `CLOCK_ERROR` 且零写入 |
| | CLOCK-R01d | 首次待存候选跨时钟拒绝保留；校正后恢复 rev1，原始候选一致 |
| | CLOCK-R02 | 应用层保留原诊断/预览/token/floor，文件不变；校正后恢复 |
| | CLOCK-R03 | 首提交失败 + 回拨：`CLOCK_ERROR`，冻结态与原文件保持；校正后恢复 rev1 |
| | CLOCK-R04 | 恢复已真实提交后采样时钟异常：`READY` 真实状态保留、运行态门禁、无可写命令 |
| `important-archive.test.ts` | ARCHIVE-T01 | 一次性 EXTRA 新鲜 claim → 关联；第二次已领取事件 → 空数组 |
| | ARCHIVE-T02 | 可重复金币事件 → 确认空关联 |
| | ARCHIVE-T03 | 事件实际授予特殊竿 → 关联；重复转换 → 不关联 |
| | ARCHIVE-T04 | 发现真实解锁：事件关联 + `discoveryLog.archiveId` 权威引用 + 隐藏钓位解锁 |
| | ARCHIVE-T05 | REPLACEMENT / FAILURE / EMPTY 不建立虚假档案 |
| | ARCHIVE-T06 | 多事件去重并按 UTF-16 稳定排序 |
| | ARCHIVE-T07 | 缺字段有效；空 ID、重复 ID、非数组被存档验证拒绝 |
| | ARCHIVE-T08 | 旧字段缺失存档真实加载/再保存/重加载，保持 UNKNOWN 且保守保留 |
| | ARCHIVE-T09 | 10 次捕获长期裁剪：普通档案有界、一次性事件档案在流水/结算裁剪后仍保留 |
| | ARCHIVE-T10 | 版本切换保留关联与不可变捕获事实，裁剪规则不变 |
| | ARCHIVE-T11 | 公开 `fishArchive` 投影不泄漏内部关联 |
| | ARCHIVE-T12 | 真实文件重启、命令回执重放、恢复后唯一关联 |
| `corruption-boundary.test.ts` | C04-T01 | 全部权威证据损坏：反复 load/recover/observe/clear/beginEpoch 均拒绝且字节不变 |
| | C04-T02 | 反复 initialize/startNewGame/recoverSave/requestDelete/confirmDelete 不重建、不授权、诊断保持 `SAVE_CORRUPT` |
| | C04-T03 | 旧损坏标记确认凭证不能授权后续全毁扫描 |
| | C04-T04 | 仅世代损坏但历史可信：受控删除、新世代 rev1 仍工作 |
| `retention.test.ts` | SAVE-T08（更新） | 首次/特殊色/纪录/持有/报告/重要/UNKNOWN 保留；确认空普通档案裁剪；报告上限与幂等键不变 |

## 4. 完整验证命令

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run typecheck` | PASS | `evidence/typecheck.txt` |
| `npm run build:cocos` | PASS | `evidence/build-cocos.txt` |
| `npm run typecheck:cocos` | PASS | `evidence/typecheck-cocos.txt` |
| `npm run verify` | PASS | `evidence/verify.txt` |
| `npm run verify:be001` … `verify:be008` | PASS | `evidence/verify-be001.txt` … `verify-be008.txt` |
| `npm run verify:be009` | PASS，**69/69** | `evidence/verify-be009.txt` |
| `node --test tests/integration/curve-consistency.test.ts` | PASS，6/6 | `evidence/curve-consistency.txt` |

`verify:be009` 同时执行源码类型检查、Node/Cocos consumer 类型检查与 `dist-consumer.mjs`，证明正式构建产物的 Node/Cocos ESM 消费可用。

## 5. 历史回归

| 套件 | 测试数 | 结果 |
|---|---|---|
| `verify`（be-000） | 82 | PASS |
| `verify:be001` | 199 | PASS |
| `verify:be002` | 155 | PASS |
| `verify:be003` | 40 | PASS |
| `verify:be004` | 64 | PASS |
| `verify:be005` | 25 | PASS |
| `verify:be006` | 45 | PASS |
| `verify:be007` | 60 | PASS |
| `verify:be008` | 137 | PASS |
| 曲线联调 | 6 | PASS |
| **合计** | **813** | **813 PASS / 0 FAIL / 0 SKIP** |

原有测试未删除、未跳过；`retention.test.ts` 的预期按 BE-009-D01 C03 正式语义更新，覆盖范围扩大。

## 6. 未执行门禁

真微信文件、浏览器真实多标签页、真机锁/内存/性能、真实激励广告、发布前平台数据彻底清除能力：保持 NOT_RUN / BLOCKED，未用 Node 结果冒充。
