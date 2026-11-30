 BE-001-R3 探针与夹具适配审查（PROBE_ADAPTATION_REVIEW）

本轮对 REWORK-01 已认可的 7 项适配、REWORK-02 新增的 2 类适配（共同时间夹具单位修正 E2 + `delta.mjs` 导出守卫）以及所有原始归档证据的完整性进行了逐字节比对。

## 1. 原始归档证据与脚本完整性核验

使用 `git diff --no-index` 将 `E:\idle-fishing-r3-evidence\BE-001-R2\evidence\`（来源 `66ffeacc84c1c5073a19697443d3649356723a6f`）与 `reports/backend/BE-001-REWORK-02/evidence/` 逐文件比对：

| 文件 | 相对 R2 归档差异 | 裁决 |
|---|---|---|
| `check-probes.py` | 0 字节差异（完全一致） | 原样保留 |
| `consumer.mjs` | 0 字节差异（完全一致） | 原样保留 |
| `reference.py` | 0 字节差异（完全一致） | 原样保留 |
| `semantic-diagnostics.json` | 0 字节差异（完全一致） | 原样保留 |
| `decimal-oracle.json` | 0 字节差异（完全一致） | 原样保留 |
| `probes.mjs` | 仅 3 行 `timing.cast/fight/prepare` 毫秒单位修正，与 `probes-adaptation.diff` 逐字节一致 | **ACCEPTED** |
| `delta.mjs` | 仅 3 行 `timing.cast/fight/prepare` 毫秒单位修正 + 第 427 行 `typeof gameConfig.runConfigValidation === 'function'` 守卫，与 `delta-adaptation.diff` 逐字节一致 | **ACCEPTED** |
| `reports/backend/BE-001-REWORK-01/` | 相对父提交 `0e21bdf9` 0 字节差异 | 原样保留 |

## 2. REWORK-01 已批准 7 项适配（沿用确认）

`AUD-BUG-02`、`AUD-VER-01`、`AUD-VER-03`、`AUD-LEG-02`、`AUD-CFG01-03`、`AUD-CFG03-05`、`AUD-CFG08-02` 均在 `probes.mjs` 中保持与 R2 归档完全一致，无任何新增改动或弱化，继续维持 **ACCEPTED**。

## 3. 本轮新增适配逐项裁决

### 3.1 共同时间夹具毫秒单位修正（E2）

- **涉及位置**：
  - `tests/backend/be-001/config-fixtures.ts:130-133`
  - `reports/backend/BE-001-REWORK-02/evidence/probes.mjs:96-99`
  - `reports/backend/BE-001-REWORK-02/evidence/delta.mjs:96-99`
- **改动内容**：
  - `cast`: `minWorkMs: 100000 -> 100`, `maxWorkMs: 5000000 -> 5000`（`maxActiveMs = 5000` 不变）
  - `fight`: `minWorkMs: 100000 -> 1`, `maxWorkMs: 100000000 -> 60000`（`maxActiveMs = 60000` 不变）
  - `prepare`: `minWorkMs: 100000 -> 100`, `maxWorkMs: 5000000 -> 5000`（`maxActiveMs = 5000` 不变）
- **对原有测试触发条件的影响审查**：
  - 依据文档 16 §4，`minWorkMs`/`maxWorkMs` 单位为毫秒，`required = round(clamp(baseMs, minWorkMs, maxWorkMs) * 1e6)`。旧夹具误填了微工作量量级（如 `cast.minWorkMs = 100000` > `maxActiveMs = 5000`），导致基础夹具自身就不合法。
  - 全面排查 `tests/backend/be-001/*.ts` 中所有 `timing.*` 引用及 R1 48 场景、R2 32 项精确诊断与 R2 33 行增量场景：原有正反例均不受此基础修正削弱；`cast-work`（`5001/5000`）、`R2-N07` 全部正反例均在修正后真实触发对应诊断，未出现因无关时间错误掩盖其他生态/概率/版本错误的情况。
- **裁决**：**ACCEPTED**。

### 3.2 `delta.mjs` 导出读取守卫（N10 适配）

- **涉及位置**：`reports/backend/BE-001-REWORK-02/evidence/delta.mjs:427`
- **改动内容**：读取 `gameConfig.runConfigValidation.toString()` 前增加 `typeof gameConfig.runConfigValidation === 'function'` 守卫，缺失时记 `declaredOptions: false`。
- **安全性核查**：R2-N10 要求移除 `runConfigValidation` 公开导出，原代码直接调用 `.toString()` 会在正确修复后抛出 `TypeError` 崩溃；配套 `delta-gate.mjs` 明确断言 `helperExport === 'undefined'` 且 `declaredOptions === false`，同时 `api-surface-check.mjs` 与本轮 `r3-audit.mjs` 独立核验了 `dist/index.js`、`dist/index.d.ts`、`dist/config-api.d.ts` 与 `package.json.exports`。安全断言非但未削弱，反而由静态观测增强为硬失败门禁。
- **裁决**：**ACCEPTED**。

## 4. R3 独立审核副本说明

本轮 R3 未修改任何历史归档证据或开发脚本；R3 独立验证脚本 `evidence/r3-audit.mjs` 与 `evidence/r3-oracle.py` 均全新编写并置于 `reports/review/BE-001-R3/evidence/`，只读导入 `E:\idle-fishing-r3-verify-be001\packages\game-config\dist\index.js` 执行验证。
