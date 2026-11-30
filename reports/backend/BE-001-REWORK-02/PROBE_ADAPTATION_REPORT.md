# BE-001-REWORK-02 探针与夹具适配报告（PROBE_ADAPTATION_REPORT）

原则：原 R1/R2 脚本与归档证据永久保留、不修改；本报告的适配只作用于本轮隔离副本，且每条都说明“原安全断言没有被削弱”。逐字差异见 `evidence/probes-adaptation.diff`、`evidence/delta-adaptation.diff`。

## 1. REWORK-01 已认可的 7 项适配（沿用，不重新裁决）

R2 归档已逐项裁决 ACCEPTED，本轮原样保留，不重复登记为新适配：

| 场景 | 适配内容 | 原安全断言是否保留 |
|---|---|---|
| AUD-BUG-02 | 空槽无法生成合法摘要，分别要求序列化抛错与 `SCHEMA_SPARSE` 结构诊断 | 保留：两种失败都必须发生 |
| AUD-VER-01 | 两条路径显式激活新版 | 保留：历史注册与幂等重注册断言不变 |
| AUD-VER-03 | 保留含分隔符输入拒绝，另加两个合法三元组精确查询 | 保留：非法键拒绝仍在 |
| AUD-LEG-02 | 移除可变 Map 后改为“导出缺失 + 正式 RELEASE 拒绝”双断言 | 保留且加强 |
| AUD-CFG01-03 | 普通鱼线无特殊竿保底资格，命中目标字段 `REF_MISSING` | 保留 |
| AUD-CFG03-05 | 11 克、alpha=1000 合法；9e15 触发指定 `shapeAlpha` 的 `CFG03_RESOLUTION` | 保留：反例仍指定 code 与 path |
| AUD-CFG08-02 | `speedMultiplier=1` 合法，完整有效配置获准 | 保留 |

## 2. 本轮新增调用路径适配

### 2.1 `delta.mjs`：`mapping-surface` 读取守卫

- 原因：本轮按 D04 收回了 `runConfigValidation`，原脚本直接调用 `gameConfig.runConfigValidation.toString()` 会在导出缺失时抛 `TypeError`，从而以“脚本崩溃”而非“断言失败”结束。
- 差异：仅在取 `.toString()` 前加 `typeof ... === 'function'` 守卫，缺失时记 `declaredOptions=false`。
- 安全语义：并未放宽。`delta-gate.mjs` 现在额外断言 `surface.helperExport === 'undefined'` 与 `declaredOptions === false`；若注入入口被重新导出，`helperExport` 变为 `'function'`，门禁立即失败。
- 原脚本其余 33 行增量场景、期望值、断言未改。

### 2.2 测试内调用路径（不影响审核脚本）

- `tests/backend/be-001/` 中原有测试仍走 `validateConfig`/`validateConfigForTesting`，无调用路径变化。
- 新增 `rework02-invariants.test.ts` 通过公开入口 + `import()` 检查导出面，不依赖已收回的低层函数。

## 3. 本轮共同时间夹具单位修正（E2）

`tests/backend/be-001/config-fixtures.ts`、`evidence/probes.mjs`、`evidence/delta.mjs` 三处的同一组基础夹具按冻结毫秒定义修正：

| 字段 | 修正前 | 修正后 | 单位与依据 |
|---|---|---|---|
| `timing.cast.minWorkMs` | 100000 | 100 | 毫秒；`maxActiveMs=5000` |
| `timing.cast.maxWorkMs` | 5000000 | 5000 | 毫秒；与 `maxActiveMs` 对齐 |
| `timing.fight.minWorkMs` | 100000 | 1 | 毫秒；`maxActiveMs=60000` |
| `timing.fight.maxWorkMs` | 100000000 | 60000 | 毫秒；与 `maxActiveMs` 对齐 |
| `timing.prepare.minWorkMs` | 100000 | 100 | 毫秒；`maxActiveMs=5000` |
| `timing.prepare.maxWorkMs` | 5000000 | 5000 | 毫秒；与 `maxActiveMs` 对齐 |

说明：
- 文档 16 §4 明确 `baseMs`/`minWorkMs`/`maxWorkMs` 均为毫秒，`required = round(clamp(...)×1e6)` 微工作。原夹具声称“合法”但按毫秒语义在正常速度下必然超出 `maxActiveMs`，属夹具错误，不是产品规则。
- 只改测试样本与隔离执行副本；`minRealMs`/`maxActiveMs` 未动；原始 R1/R2 脚本与证据未动。
- 生产校验未因此放宽：针对时间约束的负例（等号/超 1ms/实际基础超限/广告不可救）继续真实失败，见 `R2-N07` 用例。
- 该类适配单独登记（本节），不与 REWORK-01 原 7 项混计；`config-fixtures.ts` 的修改与 `probes.mjs`/`delta.mjs` 的修改分别记录在 `git diff` 与 `probes-adaptation.diff`/`delta-adaptation.diff`。

## 4. 其它差异

- `probes.mjs`/`delta.mjs` 的根路径、导入路径、输出文件名按本轮工作区调整（R2 归档脚本按 `reports/review/...` 相对路径输出）。
- 新增本轮门禁脚本（非适配）：`delta-gate.mjs`、`api-surface-check.mjs`、`resolution-conflict.mjs`、`threshold-neighborhood.mjs`、`threshold-neighborhood.py`、`schema-compare.py`。
- 复制的 R2 独立脚本 `reference.py`、`check-probes.py`、`consumer.mjs`、`schema-inputs.json`、`decimal-oracle.json`、`semantic-diagnostics.json` 内容未改，只在本轮证据目录下重跑。

## 5. “原脚本零修改”声明的更正

本轮**不是**原版脚本零修改复跑：`probes.mjs` 与 `delta.mjs` 各有 1 处时间夹具修正（及 `delta.mjs` 1 处导出读取守卫），`config-fixtures.ts` 有 1 处时间夹具修正。除上述差异外，48 项探针主体、32 项精确诊断、33 行增量场景与全部期望值保持原样。原始归档脚本仍可在 R2 归档分支按原样复现其原始结论。
