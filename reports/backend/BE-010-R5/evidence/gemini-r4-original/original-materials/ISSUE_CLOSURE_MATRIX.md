# BE-010-R4 · 问题闭环矩阵

- **复审候选 SHA**：`1f45ee0294db8131a9160644ef4409f6498b8119`（分支 `dev/be-010`）
- **最终裁决**：**`BE-010_R4_INDEPENDENT_REVIEW_REWORK_REQUIRED`**

---

## 1. 原 R3 独立审核缺陷复审结果

| 原缺陷编号 | 级别 | R3 缺陷描述 | R4 复审实测状态 | 独立证据 |
|---|---|---|---|---|
| **BE10-FINAL-QA-01** | P1 | 恢复流程（`adoptLoaded` / `restoreForeground` / `openOffline`）将滞后 `cursorMs` 绑定到恢复时刻，导致恢复写盘窗口错算时间并放行 `expiresAt+1` | **CLOSED** | 原 `probe-synthetic-recovery-window.test.mjs` **5/5 PASS**（[日志](evidence/probe-synthetic-recovery-window.test.log)）；`IND-D1` **PASS**（[日志](evidence/probe-r4-independent.test.log)） |
| **BE10-FINAL-QA-02** | P2 | `HIDE` 因 `CLOCK_ERROR` 失败后 `SHOW` 在 `RUNNING` 提前返回，导致前台锚点永久关闭 | **CLOSED** | 原 `probe-anchor-gaps.test.mjs` `P2` **PASS**（[日志](evidence/probe-anchor-gaps.test.log)）；`r4-time-evidence.test.ts` 双入口失败 `HIDE` / 持续异常拒绝 / 重复 `SHOW` 全部 **PASS** |
| **BE10-FINAL-QA-03** | P2 | 直接 `ApplicationApi.onHide()` 未关闭前台锚点，后台休眠单调回执绕过墙钟核验 | **CLOSED** | 原 `probe-direct-hide-asymmetry.test.mjs` **1/1 PASS**（两入口均 `FAILED / AD_TIME_UNVERIFIED`，[日志](evidence/probe-direct-hide-asymmetry.test.log)）；`IND-QA03` 7 场景强断言等价 **PASS**（[日志](evidence/probe-r4-independent.test.log)） |

---

## 2. 本轮 R4 独立复审新发现阻塞缺陷

| 新缺陷编号 | 级别 | 问题描述 | 独立实测状态 | 独立证据 |
|---|---|---|---|---|
| **BE10-R4-QA-01** | **P1（阻塞）** | `createGameRecord`（`application.ts:630-631`）、`restoreForeground`（`application.ts:1515-1516`）与自定义存档端口 `showTask`（`application.ts:1374-1375, 1392-1393`）中，`resetWorldAnchor()` 将滞后的 `state.cursorMs` 绑定至较晚的 `mono`，而 `AdTimeEvidence.resume()` 将时间基座投影至当前 `mono`/`wall`，导致世界逻辑基座与广告时间基座永久失步、压缩新广告有效期并在异步提交/间隔超 60s 时使全新 100ms 广告立即 `FAILED / AD_EXPIRED` | **OPEN / FAIL（4/4 复现：`IND-A1`、`IND-A2`、`IND-A3`、`IND-A4`）** | [probe-r4-independent.test.log](evidence/probe-r4-independent.test.log) |
| **BE10-R4-QA-02** | **P1（阻塞）** | `final` 报告删掉 `state.offline` 后，在 `commitCandidate(final)` / `concludeAdsOnRecovery` / `upgradeSaveConfiguration` 期间触发 `HIDE`（`application.ts:1287-1292, 1504-1516`），使实例以 `runState = 'BACKGROUND'`、`state.offline = undefined` 退出；下次 `SHOW` 命中 `!this.state!.offline` 分支（`application.ts:1445-1455`），跳过世界补算并用旧 `cursorMs` 重建 `worldAnchor`，同时将 `AdTimeEvidence.active` 投影至当前 `wall`，造成后台时间丢失及后续所有新广告立即 `FAILED / AD_EXPIRED` | **OPEN / FAIL（2/2 复现：`IND-B1 direct`、`IND-B1 provider`）** | [probe-r4-independent.test.log](evidence/probe-r4-independent.test.log) |

---

## 3. 非阻塞观察与未改动核心能力

| 项目 | 复审状态 | 说明 |
|---|---|---|
| `BE10-OBS-A`（原 `P3` 热切配置边界） | **保留为非阻断观察** | 同进程活体 `SHOWING` + `setCurrent()` 触发 `activeAdPending` 守卫（`MIGRATION_FAILED`），见 [P3_MIGRATION_DISPOSITION.md](P3_MIGRATION_DISPOSITION.md) |
| `BE10-OBS-B`（历史 `R-A10`） | **保留既定 D02 差异** | 19 项历史探针 18/19，仅 `R-A10` 按已批准 D02 语义差异失败；D02 专项 9/9 通过 |
| `AdTimeEvidence` 核心时间映射与跨身份隔离 | **PASS** | `IND-B2`、`IND-C1`、`IND-C2`、`IND-D1` 与 `r4-time-evidence` 35/35、原 `be-010` 105/105 全绿 |
| BE-009 / 历史回归 / 曲线 / ESM / TypeScript | **PASS** | 246/246、807/807、6/6、29/29、2/2、Node/Cocos ESM、typecheck 全绿 |
