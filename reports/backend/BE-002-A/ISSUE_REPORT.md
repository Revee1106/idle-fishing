# BE-002-A 问题报告

## 1. 阻塞问题
无。

## 2. 技术债务边界（本轮不处理，未核销）

按任务 §9，以下事项由后续工作包承接，本轮**不修改、不宣称关闭**，且未触碰 `packages/game-config/src/semantics.ts`：

| 编号 | 状态 | 本轮处置 | 承接 |
|---|---|---|---|
| ISS-007 | `DEFERRED_TO_IF002（不得核销）` | 未修改；未实现逆 CDF 精确判据 | BE-002-B 专项（n=2, alpha=6243314768165359，精确 false / double true） |
| ISS-008 | `OPEN（IF-002）` | 未修改；未放宽 2^-53 阈值；未改冻结抽样公式 | BE-002-B 数学专项 + BE-002 最终跨运行时验收 |
| ISS-009 | `DEFERRED_TO_IF002` | 未修改；未实现战斗节点时间模型 | BE-002-B `maxFightBaseMs` 物理必败路径与节点时间模型 |

本轮新增的 `integrateWork`/`completionTimeMs` 仅是工作量推进原语，不涉及战斗节点失败/时间语义，故不改变上述债务结论。

## 3. 非阻塞观察（记录，供评审）

1. **行尾一致性（已处理）**：本机写入工具曾将部分文件写成 CRLF，而仓库 HEAD 为 LF（`core.autocrlf=false`）。已将所有新增/修改的源文件、测试与接入配置规范化为 LF；`packages/game-core/package.json` 的 diff 因此收敛为仅"新增 exports"。`src/spike/*` 一度因行尾规范化触及 stat 缓存显示为 modified，经核实与 HEAD **逐字节一致**（sha256 相同）并已 `git checkout HEAD -- src/spike` 复位，最终 `git status` 中 spike 为干净。
2. **`ratio` 当前数值门禁**：依 doc 16 §1，对不可有限表示（`Number(A)` 非有限）的 Nat 报 `NUMERIC_LIMIT`，对"有限但可能损失精度"的大 Nat 采用 `1/(1+K*D/A)` 近似并接受；此为当前技术门禁口径，非放宽正式契约。
3. **`roundMicro`/完成时间上限**：`ms*1e6` 超出安全整数或完成毫秒不可安全表示时，分别报 `NUMERIC_LIMIT`/返回 `null`，不做静默截断；极端超大 required 需由上层以更粗粒度速率或分段处理，属数值技术门禁范围。
4. **正式 Cocos `.mjs` 产物**：本轮仅预留 `dist/<module>/` 导出结构，未将新模块加入 `dist/cocos/*` 的 `.mjs` 迁移；按任务 §10，跨运行时（Node/Cocos Web/微信）黄金向量统一验收留 BE-002 最终门禁，未伪造真机结论。
5. **明确未实现（按边界）**：`castWork`/`waitDemand`/`waitRate`/`prepareWork`（IF-003）、环境调度/状态机/个体/战斗/经济（IF-004~007）、应用时钟高水位/离线/生命周期/持久化（IF-009）。未以 `throw NOT_IMPLEMENTED` 之类占位冒充 CoreApi 完成。

## 4. 依赖与范围合规

- 依赖方向：`game-core → contracts`（仅 `import type`，无运行期依赖）；未引入 `game-core → game-config` 业务依赖；未新增第三方运行时依赖；未使用 Node/Cocos/微信专用 API、系统时间或系统随机源。
- 仅修改授权文件：根 `package.json`、`tsconfig.test.json`、`packages/game-core/package.json`（构建/导出/测试接入）。未改禁改范围。

## 5. 结论

无 BLOCKED / FAILED 项；本工作包 READY_FOR_STAGE_REVIEW。ISS-007/008/009 维持原状，交 BE-002-B 及 BE-002 最终门禁。
