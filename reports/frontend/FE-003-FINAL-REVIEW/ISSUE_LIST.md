# ISSUE_LIST（独立审核发现清单）

- 候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 结论：**未发现新增阻断缺陷（0 个 BLOCKER / 0 个 P1 / 0 个 P2 新缺陷）**
- 本文件仅登记 9 项**非阻断观察**（OBSERVATION），因此**不产生 `REWORK_PROMPT.md`**（无需返工）

## 汇总

| ID | 类别 | 严重性 | 状态 | 是否阻断验收 |
|---|---|---|---|---|
| O-1 | 构建产物 provenance 覆盖范围 | 观察 | 记录 | 否 |
| O-2 | 历史测试可移植性/顺序依赖 | 观察 | 记录 | 否 |
| O-3 | `read()` 首次建库语义 | 观察 | 记录 | 否 |
| O-4 | 超时文案可读性 | 观察 | 记录 | 否 |
| O-5 | 探针清理超时默认值 | 观察 | 记录 | 否 |
| O-6 | dev 入口 RecoveryOwner 绑定 | 观察 | 记录 | 否 |
| O-7 | 正式微信包含历史 spike 子包 | 观察 | 记录 | 否 |
| O-8 | `FormalAppController` 体积 | 观察 | 记录 | 否 |
| O-9 | 未知结果错误码语义 | 观察 | 记录 | 否 |

---

## O-1 构建产物内嵌运行时字节未被冻结指纹绑定

- **源码位置**：`apps/game-client/scripts/sync-be009-runtime.mjs`（校验对象为 `packages/*/dist` 与 `assets/scripts/runtime-dist`）、`tests/frontend/fe-002-r1/audit-build-isolation.mjs`（产物侧仅符号/标记/必需文件检查）
- **设计依据**：DESIGN_DISPOSITION §2.5 要求"同步产物与 `runtime-dist` 逐字节一致"，未要求"最终 Cocos 产物内嵌模块与指纹一致"
- **预期 vs 实际**：预期"当前指纹正确 ⇒ 产物可信"；实际"指纹正确只覆盖 dist/runtime-dist，不覆盖 `build/<target>` 内嵌字节"
- **复现证据**：`evidence/obs04/obs04-artifact-provenance.json`
  - `B1`（移除正式符号）→ 审计 FAIL（可检测）
  - `B2`（保留符号、把内嵌 `save_slot_` 改写为 `save_slotX_`）→ 审计 **PASS**（未检测）
  - `B3` 篡改产物后 `--strict-cache` → **exit 0**
- **严重性**：观察（当前流程每次构建前 `rmSync(outDir)` + 强制 `sync --build`，正式目录不会有旧产物；风险限于"人工替换 build 目录"场景）
- **修复建议**：打包阶段把 `runtime-dist` 的 `combinedManifestSha256` 与内嵌模块清单哈希写进产物（如 `assets/main/index.js` 头部注释或独立 json），并在审计中断言

## O-2 历史测试依赖宿主绝对路径与执行顺序

- **源码位置**：`tests/frontend/fe-002-r2/fe002-r2-tests.mjs:205`（`E:\idle-fishing-review-output\FE-002-R1\candidate\...` 硬编码）；`tests/frontend/fe-002-r2|r3|r4` 需 `apps/game-client/build/web-mobile` 已存在；`tests/frontend/fe-001/run-fe001-tests.mjs` 不自行 sync BE-009 运行时
- **设计依据**：TASK §6 要求全量回归 142 项
- **预期 vs 实际**：预期"任意顺序在干净克隆可跑"；实际"必须先完成 Cocos 构建 + 先 sync BE-009 运行时"，否则 N01/N04/N05/N06 失败（本轮首轮实测 4 项失败，重排后 142/142）
- **复现证据**：`evidence/stage-e/results.jsonl` 首轮记录、`N01-fe001.log`（TS2307）、`N04-fe002-r2.log`（`Precondition missing`）
- **严重性**：观察（环境/可移植性，非候选逻辑缺陷；FE-002 冻结期即如此）
- **修复建议**：runner 内自带 sync + 前置构建检查；用环境变量替代硬编码归档路径

## O-3 `read()` 首次访问创建空库

- **源码位置**：`apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts`（`withDatabase(..., createIfMissing` 默认 `true`)）
- **设计依据**：DEC-05 要求 ISS-005 缺失时"零建库零写入"；当前正式入口未进入 initialize 故未触发
- **预期 vs 实际**：预期"读取不产生副作用"；实际"读取缺失库会创建库容器与 `files` store（不写业务数据）"
- **复现证据**：源码路径；`R1_02_formal_maingame_zero_prod_db` 证明当前正式入口**未**触发
- **严重性**：观察
- **修复建议**：ISS-005 交付时明确口径；如需零建库，可对 `read` 使用 `createIfMissing:false` 并把 ENOENT 映射为 `null`

## O-4 `deleteOwnedProbeDatabase()` 超时文案混用两个时间量

- **源码位置**：`WebIndexedDbFilePort.ts` 硬超时分支
- **预期 vs 实际**：文案 `timed out after ${Math.max(blockedGrace, 2000)}ms`，而定时器使用 `max(blockedGrace, 2000)`、`blockedGrace = max(20, cleanupTimeoutMs)`
- **严重性**：观察（可读性）
- **修复建议**：统一为单一常量

## O-5 探针默认清理超时 250ms

- **源码位置**：`probeAvailability()` 默认 `cleanupTimeoutMs = 250`
- **预期 vs 实际**：慢设备上真实删除可能超过 250ms → 报告 `BLOCKED`（不伪报成功，属保守偏差）
- **严重性**：观察
- **修复建议**：真机阶段评估并可能提高默认值

## O-6 dev 入口 `RecoveryOwner` 未绑定控制器

- **源码位置**：`apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts`（`recoveryOwner: { isDestroyed: () => this.destroyedFlag }`）
- **预期 vs 实际**：正式入口绑定 `destroyedFlag || controller.isDestroyed()`；dev 入口只绑定前者 ⇒ dev 环境无法复现"控制器销毁即取消后端恢复"
- **严重性**：观察（仅 dev 装配，控制器层仍丢弃迟到结果）
- **修复建议**：与正式入口统一

## O-7 正式微信包携带历史 `spike-pack` 子包

- **源码位置**：`apps/game-client/scripts/build-cocos.mjs` 的 `wechatgame` 允许清单
- **预期 vs 实际**：产物 `subpackages/spike-pack/` 7 个文件（`config.json`、`game.js`、2 个 import json、icon/texture），无 dev/mock/harness 代码或 fixture；`web-mobile` 不含
- **严重性**：观察（继承自 FE-002 冻结基线）
- **修复建议**：发布打包时决定是否保留

## O-8 `FormalAppController.ts` 体积偏大

- **源码位置**：`apps/game-client/assets/scripts/app/FormalAppController.ts`（2571 行）
- **严重性**：观察（可维护性）
- **修复建议**：按命令族/生命周期阶段拆分内部模块（不改变公共行为）

## O-9 未知命令结果使用 `BUSY` + 前缀

- **源码位置**：`FormalAppController.dispatchCommand()` 的 catch 分支
- **预期 vs 实际**：异常被包装为 `BUSY` + `DISPATCH_EXCEPTION:`；行为上被 `isUncertainCommandOutcome()` 正确识别为不确定并保留重试记录，但错误码语义略反直觉
- **严重性**：观察（若要新增专用码属契约变更，需设计方批准）
- **修复建议**：保持现状或按契约流程新增码

---

## 说明

以上 9 项均**不满足**"阻断缺陷"的判定标准（不导致门禁失败、不违反 DESIGN_DISPOSITION、不产生数据损坏或安全风险、不影响本轮任一强制验收项）。因此：

- 不创建 `REWORK_PROMPT.md`；
- 这些观察已同时登记在 `DEFERRED_ITEMS.md`，供后续任务（ISS-005 接线、微信专项、发布打包）跟进。
