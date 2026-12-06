# BE-009-R3 测试报告

环境：Windows 10.0.19045 x64、Node v24.20.0、npm 11.4.2、TypeScript 5.9.3。整改起点 `fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`。

## 1. 代码与测试提交

- 主体代码/测试/证据：`a1a5e65db19b3e7fc08f2bc76de004bee09cc49d`
- 追加锁专项测试（源码不变）：`9009cfa`（`test(be-009-r3): cover lock holder exit, domain isolation and old-generation writers`）
- 冷启动回归在 `a1a5e65`（源码与最终 HEAD 相同；其后仅新增测试/报告）的四个独立 clone 上执行。

## 2. 主门禁

| 命令 | 退出码 | 结果 | 证据 |
| --- | --- | --- | --- |
| `npm run verify:be009` | 0 | 构建链 + 源码 tsc + **148/148** 测试 + Node/Cocos consumer 类型检查 + dist-consumer（Node 与 Cocos ESM 真实首提交/重开） | `evidence/r3-verify-be009-final.log` |

148 = 原 116 + R3 新增 32（legacy 13、first-commit 5、delete-clock 3、recovery-boundaries 2、ledger-transition 3、cross-context 由 1 扩为 7）。

## 3. 历史回归 813/813

| 套件 | 通过 | 证据 |
| --- | --- | --- |
| `npm run verify`（BE-000） | 82/82 | `evidence/r3-hist-verify.log` |
| verify:be001 | 199/199 | `r3-hist-be001.log` |
| verify:be002 | 155/155 | `r3-hist-be002.log` |
| verify:be003 | 40/40 | `r3-hist-be003.log` |
| verify:be004 | 64/64 | `r3-hist-be004.log` |
| verify:be005 | 25/25 | `r3-hist-be005.log` |
| verify:be006 | 45/45 | `r3-hist-be006.log` |
| verify:be007 | 60/60 | `r3-hist-be007.log` |
| verify:be008 | 137/137 | `r3-hist-be008.log` |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | `r3-hist-curve.log` |

合计 82+199+155+40+64+25+45+60+137+6 = **813**。

## 4. 独立探针（红 → 绿）

| 探针 | 起点（红） | R3（绿） | 证据 |
| --- | --- | --- | --- |
| R2 复审 16 项边界（路径适配） | 9/16，7 失败（F01/F02/F03×2/F04/F05/F06） | **16/16** | `r3-01-red-r2-boundaries.log` → `r3-01-green-r2-boundaries.log` |
| 原 19 项独立探针 | 18/19（D02 语义） | 18/19（唯一失败仍为 D02 已批准语义变化：`acquiredSpecialRodIds=['rod.special']`） | `r3-baseline-original-19.log` → `r3-green-original-19.log` |
| R1 真实 ApplicationApi 12 连买旧档 | 初始化被拒（SAVE_CORRUPT） | PASS：rev13→rev14，清除 3 条失真流水，gold 9880/命令水位 12 保持，严格有效 | `r3-02-red-legacy-application.log` → `r3-02-green-legacy-application.log` |
| Node 原生 `worker_threads.locks` | 26/200 重叠（R2 复审环境） | 21/200 重叠（本环境）→ 判定 UNSUPPORTED | `r3-r2-worker-raw-node.log`、`r3-04-node-native-locks.log` |

探针源码/证据归档：`r3-r2-boundaries-red.test.mjs`、`r3-original-19-probes.test.mjs`、`r3-legacy-application-probe.test.mjs`、`r3-02-green-legacy-application.test.mjs`、`r3-worker-raw-node.mjs`、`r3-r2-worker-instrumented.*`。

## 5. R3 专项分层

| 层 | 内容 | 结果 |
| --- | --- | --- |
| 真实文件 + 真实引擎（unit/integration） | D03 A/B/C、冲突冻结、确认下限、F04/F05、D04 全矩阵、删除时钟、F06 流水、F08 引用集合 | 148/148 全通过 |
| 同进程多 Worker（真实文件） | Atomics 锁 20 轮、重叠/双提交检测、持锁退出、域隔离、旧世代 | 7/7 |
| 真实 R1 工作区 | R1 ApplicationApi 12 连买 → R3 兼容 → 继续购买/重开 | PASS |
| 冷启动 | 四独立 clone | 全部 0 |

## 6. 四条通用命令独立冷启动

四个独立 `git clone`（`dev/be-009` @ `a1a5e65`），各自 `npm ci`，执行前 `packages/*/dist` 文件数为 0：

| 命令 | clone | npm ci | dist-before | 命令退出 | 证据 |
| --- | --- | --- | --- | --- | --- |
| `npm run typecheck` | 0 | 0 | 0 | **0** | `r3-cold-typecheck.log`、`r3-cold-typecheck-npm-ci.log` |
| `npm run build:cocos` | 0 | 0 | 0 | **0** | `r3-cold-build-cocos.log` |
| `npm run typecheck:cocos` | 0 | 0 | 0 | **0** | `r3-cold-typecheck-cocos.log` |
| `npm run verify` | 0 | 0 | 0 | **0**（82/82） | `r3-cold-verify.log` |

状态汇总：`r3-cold-start-status.txt`。

## 7. 测试语义修正与预期变化（透明登记）

1. `tests/backend/be-009/application.test.ts` SAVE-T15 `clear` 分支：期望从 revision 1 改为 revision 2。原因：该场景是已确认首提交（历史+槽已写实，仅清标失败），D03 要求推进 rev2；旧期望正是 R2 审核 F01 的缺陷行为。其余故障分支保持 rev1。属收紧，不是放宽。
2. 原 19 项探针的唯一失败为 D02 已批准的语义变化（旧断言要求特殊竿无关联，现设计要求 `['rod.special']`），与 R2 复审基线一致；未删除该断言，由新专项补充验证。
3. 原 R1 应用兼容探针的 "兼容前后文件不变" 断言按 D04 设计替换为 "必须发生真实兼容事务且 revision +1、业务保持"；R1 存档生成与业务断言保留。红证据保留原始探针日志。

## 8. 未执行项（NOT_RUN / UNSUPPORTED）

- 真实浏览器多标签页 Web Locks：NOT_RUN。
- 微信开发者工具/真机/微信文件与跨上下文锁：NOT_RUN / UNSUPPORTED。
- 跨独立进程锁：UNSUPPORTED（未提供经 OS 验证的锁）。
- 真实广告 SDK：BLOCKED；真机内存/发行 24h 性能：NOT_RUN；目标平台彻底清除与用户指引：NOT_RUN。
- C04 完全无可信身份：`ACCEPTED_BOUNDARY`（保持严格冻结）。

## 9. 证据完整性

- R2 复审两份被忽略的原始日志按原始字节归档至 R3 证据并纳入版本控制（SHA-256 与复审 `provenance-sha256.txt` 一致，见 `r2-original-provenance.sha256.txt`）；同时在原 R2 证据目录补交同名原始文件（`git add -f`）。
- Worker 首轮失败/埋点/原生锁/复跑日志全部归档，未重新生成冒充原始运行证据。
