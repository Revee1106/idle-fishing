# FE-003-R1 独立历史对照与原审查探针报告（Historical Control Report）

> 本报告严格独立分开记录 **Control A（`FE-002` 冻结 `66b70242` + `BE-008` `90fb179b`）** 与 **Control B（`FE-003` `dev/fe-003` + `BE-009` `03c64fc6`）** 两组实测结果，绝不混用统计。自动化脚本：[`run-r1-06-historical-control.mjs`](../../../tests/frontend/fe-003-r1/run-r1-06-historical-control.mjs)，总结果文件：[`evidence/r1-06-historical-control-report.json`](evidence/r1-06-historical-control-report.json)。

## 1. Control A 独立隔离环境核查（Zero Junction）

- **克隆工作区**：系统临时目录独立 `git clone` 并检出 `66b702425a41a7cd64be2f7a09eac131fb845e39`，在其内部独立执行 `npm ci --ignore-scripts`。
- **路径与祖先核验**：
  - `node_modules/@idle-fishing/contracts` `realpath` 指向临时克隆自身 `packages/contracts`（不指向父级 `BE-009` 仓库）。
  - `git merge-base --is-ancestor 90fb179b029bbe3a894118bfe2fd93d53eacec3d HEAD` = true；`03c64fc6`（`BE-009`）在克隆 A 中 **不存在**（`containsBe009 = false`）。
- **BE-008 运行时同步（`sync-be008-runtime.mjs --build`）**：
  - `syncedFileCount = 146`（`73` `.mjs` 模块），`combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`，`contractsDistIndexDtsSha256 = 5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5`。

## 2. Control A（`BE-008`）vs Control B（`BE-009`）分列结果

### 2.1 Control A：`FE-002` 冻结代码 + `BE-008` 历史运行时

| 验证项目 | 实际结果 | 证据日志 |
| --- | --- | --- |
| 独立克隆内 Cocos 构建 `web-mobile` & `web-mobile-fe002-dev` | **PASS**（均 clean exit 0） | [`02-build-web-mobile.log`](evidence/control-A-be008/02-build-web-mobile.log)、[`03-build-fe002-dev.log`](evidence/control-A-be008/03-build-fe002-dev.log) |
| Node `fe-000` / `fe-001` / `fe-002` / `fe-002-r1` | **36/36**, **32/32**, **19/19**, **11/11 PASS** | [`node-fe-000.log`](evidence/control-A-be008/node-fe-000.log)～[`node-fe-002-r1.log`](evidence/control-A-be008/node-fe-002-r1.log) |
| Node `fe-002-r2` | **5/6 PASS，1 项环境前置缺失（`NEW-06-02`）**（`E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` 已不存在于宿主机，未篡改原断言） | [`node-fe-002-r2.log`](evidence/control-A-be008/node-fe-002-r2.log) |
| Node `fe-002-r3` / `fe-002-r4` / `fe-002-r5`（含构建失败关闭与边界） | **5/5**, **5/5**, **3/3 PASS** | [`node-fe-002-r3.log`](evidence/control-A-be008/node-fe-002-r3.log)～[`node-fe-002-r5.log`](evidence/control-A-be008/node-fe-002-r5.log) |
| Chrome `verify-fe002-web.mjs` | **14/14 PASS** | [`04-verify-fe002-web.log`](evidence/control-A-be008/04-verify-fe002-web.log) |
| Chrome 真鼠标操作 `probe-real-ui-player-ops.mjs` | **PASS**（`gold=350 -> 340, rev=14`） | [`05-probe-real-ui-player-ops.log`](evidence/control-A-be008/05-probe-real-ui-player-ops.log) |

### 2.2 `FE-002-FINAL` 原生 7 项审查探针逐一对照

以下 7 项均直接拷贝运行 `reports/frontend/FE-002-FINAL/evidence/*.mjs` 原脚本，未作任何弱化改写：

| 原审查探针脚本 | 覆盖项 | Control A（`BE-008`）实测结果 | Control B（`BE-009`）实测结果 |
| --- | --- | --- | --- |
| `retry-extra-review.mjs` | 探针 32 / `1200` 与 `3000` 边界 + 生命周期 | `1200`：`passed=30, failed=1170, refs=48, collected=48, max=1`；`3000`：`passed=30, failed=2970, refs=118, collected=118, max=1`；`lifecycle.final.seq=2`（[`A` JSON](evidence/control-A-be008/probes/retry-extra.json)） | `1200`：`passed=30, failed=1170, refs=48, collected=48, max=1`；`3000`：`passed=30, failed=2970, refs=118, collected=118, max=1`；`lifecycle.final.seq=2`（[`B` JSON](evidence/control-B-be009/probes/retry-extra.json)） |
| `r5-extra-review.mjs` | 探针 33（L1～L7 别名生命周期与 20/100 轮 GC） | `7/7 L1..L7 completed=true`；`20` 轮：`collectedH=18/18, collectedE=18/18, retainedMax=1, heapDeltaKB=25`；`100` 轮：`collectedH=98/98, collectedE=98/98, retainedMax=1, heapDeltaKB=378`（[`A` JSON](evidence/control-A-be008/probes/r5-extra-review.json)） | `7/7 L1..L7 completed=true`；`20` 轮：`collectedH=18/18, collectedE=18/18, retainedMax=1, heapDeltaKB=25`；`100` 轮：`collectedH=98/98, collectedE=98/98, retainedMax=1, heapDeltaKB=378`（[`B` JSON](evidence/control-B-be009/probes/r5-extra-review.json)） |
| `replay-probe-review.mjs` | 原 9 项真实应用重放闭环 | **9/9 PASS**（`completed=true`，含 `cross-generation-retired-envelope-and-handle` 等）（[`A` JSON](evidence/control-A-be008/probes/probe-p1-02-review.json)） | **9/9 PASS**（`completed=true`）（[`B` JSON](evidence/control-B-be009/probes/probe-p1-02-review.json)） |
| `retry-equivalent-handle-review.mjs` | 20/100 等价句柄互换重放 | **PASS**（[`A` JSON](evidence/control-A-be008/probes/retry-equivalent-handle-review.json)） | **PASS**（[`B` JSON](evidence/control-B-be009/probes/retry-equivalent-handle-review.json)） |
| `retry-rounds-review.mjs` | 20 轮 & 100 轮不可变信封与 `retainedMax=1` | **PASS**（[`A` JSON](evidence/control-A-be008/probes/retry-rounds-review.json)） | **PASS**（[`B` JSON](evidence/control-B-be009/probes/retry-rounds-review.json)） |
| `retry-boundaries-review.mjs` | 同 `seq` 重复 `SAVE_UNCERTAIN` 有界性 | **PASS**（`retained=1, pending=1` 稳定有界）（[`A` JSON](evidence/control-A-be008/probes/retry-boundaries-review.json)） | **PASS**（`retained=1, pending=1` 稳定有界）（[`B` JSON](evidence/control-B-be009/probes/retry-boundaries-review.json)） |
| `retry-replace-gate-review.mjs` | 未 `recover` 前新不同命令不替换挂起上下文 | **PASS**（`pendingUnchangedWithoutRecover=true`）（[`A` JSON](evidence/control-A-be008/probes/retry-replace-gate-review.json)） | **PASS**（`pendingUnchangedWithoutRecover=true`）（[`B` JSON](evidence/control-B-be009/probes/retry-replace-gate-review.json)） |

- `FE-003` 新候选用另行执行的本轮 Chrome 与前端全量回归也已同步证明：`verify-fe002-web.mjs` `14/14 PASS`、真鼠标操作 `PASS`、`fe-002-r3`（含构建失败关闭）`5/5 PASS`、`node-fe-002-r5` `3/3 PASS`。
