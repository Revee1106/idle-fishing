# BE-001-REWORK-03 测试报告

## 1. 环境

Windows 10（win32 x64），Node `v24.20.0`，npm `11.4.2`，Python `3.14.3`，`jsonschema 4.26.0`，Git `2.50.1.windows.1`。
工作区 `E:\idle-fishing-be001-rework03`（`dev/be-001` @ `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`）。

## 2. 原 9 条工程命令

| # | 命令 | 退出码 | 结果 | 日志 |
|---|---|---|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | 0 | 安装成功 | `evidence/logs/01-npm-ci.log` |
| 2 | `npm run build:contracts` | 0 | 编译成功 | `evidence/logs/02-build-contracts.log` |
| 3 | `npm run typecheck:contracts` | 0 | 通过 | `evidence/logs/03-typecheck-contracts.log` |
| 4 | `npm run typecheck:config` | 0 | 通过 | `evidence/logs/04-typecheck-config.log` |
| 5 | `npm run build:config` | 0 | 产出 `dist/index.js`/声明 | `evidence/logs/05-build-config.log` |
| 6 | `npm run typecheck:contracts:consumers` | 0 | Node/Cocos 双消费者通过 | `evidence/logs/06-typecheck-consumers.log` |
| 7 | `npm run test:be001` | 0 | **137/137 pass，0 fail** | `evidence/logs/07-test-be001.log` |
| 8 | `npm run verify:be001` | 0 | **137/137 pass** | `evidence/logs/08-verify-be001.log` |
| 9 | `npm run verify` | 0 | **S0 82/82 pass** | `evidence/logs/09-verify-s0.log` |

BE-001 总数构成：原 106 项 + 本轮新增 `rework03-regressions.test.ts` 31 项 = 137 项。

## 3. 独立/历史门禁

| 门禁 | 命令 | 退出码 | 结果 | 日志 |
|---|---|---|---|---|
| 公共契约 172 声明消费（NodeNext/Bundler + 4/4 负向断言） | `node reports/backend/BE-001-REWORK-02/evidence/consumer.mjs` | 0 | PASS | `evidence/logs/10-wpa-172-consumer.log` |
| R1 48 场景 | `node evidence/probes.mjs` | 0 | 48/48 PASS | `evidence/logs/11-r1-48-probes.log` |
| R1 32 项精确语义诊断 | `python -X utf8 evidence/check-probes.py` | 0 | 32/32 match | `evidence/logs/12-r1-48-32-gate.log` |
| R2 33 行增量 | `node evidence/delta.mjs` | 0 | 采集完成 | `evidence/logs/13-r2-delta.log` |
| R2 增量逐行门禁 | `node evidence/delta-gate.mjs` | 0 | 33 rows，0 expected/actual mismatch | `evidence/logs/14-r2-delta-gate.log` |
| API 导出面 | `node evidence/api-surface-check.mjs` | 0 | PASS（`runConfigValidation` 不在导出面） | `evidence/logs/15-api-surface.log` |
| dist 级相邻边界自审 | `node evidence/self-review-probes.mjs` | 0 | 37/37 边界 PASS | `evidence/logs/16-self-review-probes.log` |

说明：R1/R2 脚本从 `reports/backend/BE-001-REWORK-02/evidence/` 复制到本轮 `evidence/` 后执行，产物落在本轮证据目录，历史 R2 证据目录零修改。

## 4. R3 四项缺陷 失败→成功闭环

采集脚本 `r3-audit`/`r3-oracle` 由 R3 归档脚本适配（仅替换被审计工作区根路径；归档副本首字节截断已在适配副本中修正，见 `ISSUE_REPORT.md` ISS-R03-01），并在基线构建 `E:\idle-fishing-r3-verify-be001`（同一 SHA，已构建 dist，只读）与本轮构建上分别执行同一套探针与参考对照。

| 指标 | 基线（before） | 整改后（after） | 门禁行为 |
|---|---|---|---|
| R3 审计 16 项探针 | **9 处 MISMATCH** | **16/16 MATCH** | `gates/r3-audit-gate.mjs`：before EXIT=1，after EXIT=0 |
| Draft 2020-12 Schema 33 例 | **32/33 一致**（差异 `r3-event-discovery-valid`） | **33/33 一致** | `gates/r3-oracle-gate.mjs`：before EXIT=1，after EXIT=0 |
| 100 位 Decimal 34 例 | 34/34 一致 | 34/34 一致（无回归） | 同上 after EXIT=0 |

基线 9 处 MISMATCH 明细（`evidence/logs/before-r3-audit.log`）：

- R3-N01：`R3-STAT-LTE-NOT-EMPTY-POOL`（误报 `CFG02_EMPTY_POOL`）、`R3-STAT-LTE-NOT-ZERO-EMPTY-POOL`（同上）、`R3-STAT-LTE-FIGHT-BYPASS`（500s 对抗放行）。
- R3-N02：`R3-FIGHT-CURVE-BELOW-MINX`、`R3-FIGHT-CURVE-ABOVE-MAXX`（单点 500000ms 曲线放行）。
- R3-N03：`R3-EVENT-DISCOVERY-VALID`（合法 DISCOVERY 误拒 `SCHEMA_CONST`）。
- R3-N04：`R3-PROBE-SPECIES-BOUNDS-ZERO`、`R3-PROBE-GRADE-BOUNDS-ZERO`、`R3-PROBE-COLOR-BOUNDS-ZERO`（`{0,0}` 放行）。

整改后 16 项逐项 MATCH 输出见 `evidence/logs/after-r3-audit.log`；33 项 Schema 逐例一致见 `evidence/logs/after-r3-oracle.log` 与 `evidence/after/r3-oracle-results.json`。

## 5. 新增回归测试清单（31 项）

文件：`tests/backend/be-001/rework03-regressions.test.ts`（仅新增，未删除或弱化任何既有断言）。

- R3-N01（8 项）：两个合法非初始钓位反例；可达重型鱼种 fight 上界；STAT 全边界与 NOT/ALL/ANY 组合（22 个 satisfiable 原子/组合 + 4 个恒假组合）；天气/日相/装备成长保守 unknown（CFG04 路径）；恒假种群仍排除；初始状态求值不变；unknown 不作为必然成立。
- R3-N02（10 项）：定义域左/右单点反例；合法常量；端点等于/超过硬时限（±1ms）；部分重叠；全区间覆盖；内部峰值合法/非法；最小 6 克区间；退化单克区间；零额外对抗时间；正常工作量与硬上限规则不放松。
- R3-N03（8 项）：合法 EXTRA/DISCOVERY 共享 AFTER_SETTLEMENT；五类 EventDef 合法样例；错误 category（`SCHEMA_UNION_TAG`）；正确 category 错误 trigger（`SCHEMA_ONEOF` 且无假标签）；缺少判别字段；交叉非法字段；其他判别联合（Reward/ItemRef/Modifier/Condition/RAW 输入与未知标签）；32 层/1024 节点预算边界（32/1024 通过，33/1025 精确报错）。
- R3-N04（5 项）：三通道 `{0,0}` 拒绝且路径互不串扰；`{0,2}` 与 `{2,2}` 合法；负值/倒置拒绝；活动度关闭规则保持；显式零权语义保持。

本文件 31 项在 `07-test-be001.log` 与 `08-verify-be001.log` 中均通过；任一 expected/actual 不一致会使 `node --test` 非零退出。

## 6. 测试真实性说明

1. 所有断言直接调用生产校验器（源码入口与构建产物 `dist/index.js` 两条路径均覆盖），断言真实 `ok`/`code`/完整 `path`。
2. 采集脚本本身不作为门禁：`gates/r3-audit-gate.mjs` 与 `gates/r3-oracle-gate.mjs` 对采集结果逐项核对，实测在基线数据上 EXIT=1、在整改数据上 EXIT=0（`before/after` 两组日志均留存）。
3. R3 归档 33 项 Schema 用例与 34 项数值样本在本轮 before/after 两次运行中名称与顺序完全一致（33/33、34/34 同名同序），保证对照口径未漂移。
4. 未删除原有任何断言；未使用跳过/吞异常/伪造通过。

## 7. 未纳入本轮测试项（维持原门禁状态）

正式内容数值（`config/rules`、`config/content`）、S3 长期数值模拟、Cocos/微信真机（DI-07，NOT_RUN）、T09 真实广告（BLOCKED）、真机内存与多设备性能维持既有状态，不属于本轮阻断项；未启动 BE-002。
