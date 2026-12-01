# Issues

记录尚未解决的设计、技术边界与待后续验收事项。
每项问题包含：问题编号、描述、影响模块、复现条件或依据、建议方案、当前状态。
未经设计方/负责人确认的问题不得自行视为已解决。

---

## ISS-001：T09 真实微信激励视频广告尚未验收
- **描述**：GATE-01 已完成广告适配器与 5 态 Stub + 回调去重在 Node / Chrome / 微信真机（`HUAWEI-PLA-AL10`）的验证，但尚未具备真实微信激励视频广告位（`adUnitId`）及流量主实测环境。
- **影响模块**：`apps/game-client` 平台广告适配层及后续商业化激励流程。
- **依据**：`archive/20261128-gate01-final`（`reports/integration/GATE-01/ISSUE_REPORT.md` B4、`ACCEPTANCE_REPORT.md` T09）。
- **建议方案**：在具备合法真实广告位后，于商业化接入及正式发布前门禁补全加载、完播、早退、失败、前后台切换、回调去重与真实发奖闭环验收。
- **当前状态**：`BLOCKED（负责人批准延后，仍未验收）`

## ISS-002：真机内存指标暂未取得且内存预算未冻结
- **描述**：微信小游戏真机 JS 运行时未暴露浏览器标准 `performance.memory` API，真机测试界面输出 `Mem: unavailable_in_runtime`。
- **影响模块**：`apps/game-client` 性能观测与后续真机性能验收。
- **依据**：`HUAWEI-PLA-AL10` 真机实测截图 `02-device-page1-24h-perf-59ms.jpg` 与 `DEVICE_PERFORMANCE_REPORT.md`。
- **建议方案**：内存预算暂不冻结；后续 S1/正式内容阶段使用微信开发者工具真机调试 Memory 剖析面板及微信性能监控浮窗补充采样并制定内存阈值。
- **当前状态**：`OPEN（监控中，内存预算暂不冻结）`

## ISS-003：正式规则与多档机型性能重测前置项
- **描述**：S0 阶段真机性能数据（24h 连续 59ms / 分片 56ms / 最大单片 2ms）与暂定预算（200ms/500ms、4ms/8ms）仅基于实验负载与单台 Android 设备（`HUAWEI-PLA-AL10`，Android 12 / 微信 `8.0.80` / 基础库 `3.18.1`）。
- **影响模块**：`packages/game-core`、`apps/game-client` 离线结算与 UI 渲染。
- **依据**：`DEVICE_PERFORMANCE_REPORT.md`（GATE-01 最终收口版）。
- **建议方案**：正式规则与游戏内容落地后，在低中高端 Android 与 iOS 真机重新测量并冻结正式性能标准；同步在 iOS 真机核对 `wx.getPerformance().now()` 单位行为。
- **当前状态**：`OPEN（待正式内容完成后重测）`

## ISS-004：首次建档未持久化内存数据的恢复边界（既有设计约束，非缺陷）
- **描述**：若首次建档从未成功持久化且页面刷新/进程销毁导致原待保存内存状态丢失，应用保持冻结并报告恢复失败，**不保证恢复已丢失的内存数据，且严禁使用默认初始状态冒充恢复成功**。
- **影响模块**：`apps/game-client` 存档协调与恢复界面（`BootEntry.ts`、`SingleWriterSaveCoordinator.ts`）。
- **依据**：REWORK-08 Astra FINAL 独立复验关闭 R5-02。
- **建议方案**：长期保持该安全边界，后续正式 UI 需向玩家清晰呈现存储空间不足或首次建档失败引导。
- **当前状态**：`ACCEPTED_BOUNDARY（永久保留技术边界）`

---

## S1-GATE-01 技术债务登记（2026-12-01）

以下事项均不因 BE-001 / FE-001 FINAL PASS 核销。证据 SHA 指向固定审核归档或候选提交。

## ISS-005：正式内容配置与长期数值模拟尚未完成
- **描述**：`config/rules`、`config/content` 仍为占位；正式鱼种、体色、装备、地区、经济与长期模拟未落地。测试 fixture 不等于正式内容。
- **影响模块**：`config/`、`packages/game-config`、`packages/game-core`、`apps/game-client`。
- **依据**：BE-001 FINAL PASS 候选 `14d2f40fba53b5bd1607586a255c42c678a6355a`；`docs/interfaces/21` §3、§6.1。
- **建议方案**：按 S3 阶段产出正式内容，以 `RELEASE` 用途执行完整校验与数值模拟验收。
- **关闭条件**：正式内容通过 RELEASE 校验且 S3 数值验收通过。
- **当前状态**：`OPEN（S3 / IF-002 承接）`

## ISS-006：非初始钓位全装备物理可捕获性未静态校验
- **描述**：`CFG02_EMPTY_POOL` 未按 `∃(rod,line) ∈ config.rods × config.lines` 的物理可捕获性过滤；该检查不属当前 BE-001 阻塞硬约束。
- **影响模块**：`packages/game-config/src/semantics.ts`、正式地区/装备内容。
- **依据**：`reports/review/BE-001-R4/ISSUE_DISPOSITION.md`（ISS-R02-05），归档 `932479733419f211063655b18e5c095ad60da502`。
- **建议方案**：IF-002+/S3 以全配置竿线存在性为口径，经设计方确认后纳入。
- **关闭条件**：专项检查实现并通过独立验收。
- **当前状态**：`DEFERRED_NON_BLOCKING`

## ISS-007：分辨率阈值精确反例（IF-002 必须承接）
- **描述**：`n=2`、`alpha=6243314768165359` 时，精确末段概率跨度低于 `2^-53`，精确判定为 `false`（应拒绝），当前 double 判定为 `true`（实际接受）。相对阈值偏差约 `2.2054×10^-17`。这是已发现并留证的实际数值误判，不是理论风险。
- **影响模块**：`packages/game-config/src/semantics.ts`（`inverseCdfMinMass`）、运行时随机抽样。
- **依据**：`reports/review/BE-001-R3/evidence/r3-boundary-sensitivity.json`，R3 归档 `f6a24e5b351c197fa0e61d65f5ce7f0cef354747`；R4 归档 `9324797…` 确认 34/34 样本不含该值。
- **建议方案**：IF-002 纳入该精确反例（不得仅测试两个相邻数值），决定是否采用精确/有理数判据；在正式发行前关闭。
- **关闭条件**：候选在 `alpha=6243314768165359` 上精确判定 false 且实际拒绝，并有独立证据；正式发行前复验。
- **当前状态**：`DEFERRED_TO_IF002（不得核销）`

## ISS-008：理论逆 CDF 跨度判据的跨运行时核验
- **描述**：`alpha=858477780502745` 理论跨度低于 `2^-53` 仍应拒绝；不得放宽阈值或修改冻结抽样公式。IF-002 需核验实际抽样及跨运行时数学一致性。
- **影响模块**：`packages/game-config`、`packages/game-core` PRNG/抽样、微信与浏览器运行时。
- **依据**：R3 审核归档 `f6a24e5b…`；`reports/backend/BE-001-REWORK-02/ISSUE_REPORT.md`（ISS-R02-02）。
- **建议方案**：IF-002 跨 Node/Chrome/微信核验；保持冻结公式。
- **关闭条件**：跨运行时抽样一致性验收通过且判据保持。
- **当前状态**：`OPEN（IF-002）`

## ISS-009：maxFightBaseMs 物理必败路径与节点时间模型
- **描述**：`semantics.ts` 中“物理超载鱼永不进入 FIGHTING”的注释与文档 16 §7 / 18 §5 不一致；物理必败仍可能在 sustain/burst 节点触发失败。节点时间模型与工作量口径需在 IF-002 明确。
- **影响模块**：`packages/game-config/src/semantics.ts`、`packages/game-core` 战斗结算。
- **依据**：`reports/review/BE-001-R3/CODE_REVIEW.md` 非阻塞观察 1；R4 归档 `9324797…`；本次集成未修改实现。
- **建议方案**：IF-002 明确节点、工作量与时间模型并修正注释。
- **关闭条件**：模型与注释一致且有测试/文档证据。
- **当前状态**：`DEFERRED_TO_IF002`

## ISS-010：初始化销毁时序的文档与实现差异
- **描述**：FE `SELF_REVIEW.md:41` 声称 destroy 同步调用 `pendingInitDestroyResolver`；实际为底层 `initialize` 结算后等待者才收到 `SHELL_DESTROYED`。
- **影响模块**：`apps/game-client/assets/scripts/app/FormalAppController.ts`。
- **依据**：`reports/review/FE-001-R4/ISSUE_DISPOSITION.md` R4-OBS-01；FE R4 归档 `a4da91c22668987496e74b99decd7a193dd394a7`。
- **建议方案**：后续文档按实测语义修正；不新增取消协议。
- **关闭条件**：文档修正并在后续报告中引用实测语义。
- **当前状态**：`ACCEPTED_OBSERVATION（非阻塞）`

## ISS-011：FE 开发报告行数统计误差
- **描述**：`FE-001-REWORK-03/IMPLEMENTATION_REPORT.md` §2 行数与实际 Git numstat 不符。
- **正确值**：`FormalAppController.ts +554/-212`、`FormalShellView.ts +113/-43`、`fe001-shell.test.ts +392/-0`、`verify-fe001-web.mjs +112/-1`，合计 **+1171/-256**。
- **影响模块**：仅文档。
- **依据**：FE R4 归档 `a4da91c22668987496e74b99decd7a193dd394a7` 的 `candidate-numstat.txt`；`reports/review/FE-001-R4/REVIEW_REPORT.md`。
- **建议方案**：已归档记录，不修改历史报告。
- **关闭条件**：由负责人决定是否在后续文档修订中统一口径。
- **当前状态**：`ACCEPTED_OBSERVATION（非阻塞）`

## ISS-012：旧 WebView 输入能力双缺失的保守回退
- **描述**：`pointerType` 与 `sourceCapabilities` 同时缺失时，取消触摸后的首个独立鼠标点击可能被保守消费一次，第二次可用；支持目标内的 Chrome 原生输入未出现该现象。
- **影响模块**：`apps/game-client/assets/scripts/ui/FormalShellView.ts`。
- **依据**：`reports/review/FE-001-R4/ISSUE_DISPOSITION.md` R4-OBS-03；`r4-input.json`。
- **建议方案**：纳入目标平台兼容验收；不得声称所有浏览器及真机已验证。
- **关闭条件**：目标平台矩阵验证通过或明确不支持旧内核。
- **当前状态**：`OPEN（平台兼容验收）`

## ISS-013：真实 ApplicationApi 业务联调未执行
- **描述**：前端仅在受控 API/测试替身上验证；真实 `ApplicationApi` 未在 `apps/game-client` 与本地业务接口实现之间执行端到端联调。本项目初期不建设实际服务端，联调不要求部署任何远程服务。
- **影响模块**：`apps/game-client`、后续 `packages/game-application` 及其本地业务接口。
- **依据**：FE R4 归档 `a4da91c…` 的 `TEST_VERIFICATION.md`、`ISSUE_DISPOSITION.md`。
- **建议方案**：后续 `packages/game-application` 本地业务接口就绪后，在本地执行端到端联调。
- **关闭条件**：真实 `ApplicationApi` 联调通过（客户端对接本地业务接口实现）。
- **当前状态**：`NOT_RUN`

## ISS-014：FE-001 微信真机未验证
- **描述**：仅有静态构建审计与 Web 证据，未在微信真机/开发者工具运行。
- **影响模块**：`apps/game-client` 微信平台适配。
- **依据**：FE R4 归档 `a4da91c…`。
- **建议方案**：真机验收阶段执行。
- **关闭条件**：微信真机运行与性能/内存验收通过。
- **当前状态**：`NOT_RUN`

## ISS-015：正式发行隔离与真机性能
- **描述**：正式发行隔离、真机内存预算与多档机型性能未冻结（与 ISS-002/ISS-003 关联）。
- **影响模块**：发布配置、`apps/game-client`、微信运行时。
- **依据**：GATE-01 结论与 FE R4 `ISSUE_DISPOSITION.md`。
- **建议方案**：按后续授权、发布配置及真机测量验收。
- **关闭条件**：发行隔离检查与多档真机性能验收通过。
- **当前状态**：`OPEN（原门禁）`

## ISS-016：历史 CRLF 日志与 BE-R3 归档脚本首字节适配
- **描述**：历史证据中 3 份命令重定向日志按 CRLF 原字节保留；`archive/be-001-r3-review` 的 `r3-audit.mjs`/`r3-oracle.py` 首字节缺失已由 `ISS-R03-01` 披露并以适配副本执行。
- **影响模块**：证据归档。
- **依据**：`reports/backend/BE-001-REWORK-03/ISSUE_REPORT.md` ISS-R03-01；R4 归档 `9324797…`。
- **建议方案**：保留原字节与适配差异；后续归档流程校验脚本可执行性。
- **关闭条件**：归档流程改进后由负责人确认。
- **当前状态**：`ACCEPTED_OBSERVATION（保留）`

## ISS-017：SCHEMA_ONEOF 消息构造重复三元分支
- **描述**：`json-schema.ts` 中 `validCount > 1 ? 'SCHEMA_ONEOF' : 'SCHEMA_ONEOF'` 为既有冗余写法，无行为差异。
- **影响模块**：`packages/game-config/src/json-schema.ts`。
- **依据**：`reports/backend/BE-001-REWORK-03/ISSUE_REPORT.md` OBS-R03-01；R4 归档 `9324797…`。
- **建议方案**：后续清理。
- **关闭条件**：清理并回归通过。
- **当前状态**：`OPEN（低优先级）`

## ISS-018：单克重量区间无法由合法内容构造
- **描述**：CFG03 六档连续闭区间约束下最小合法跨度为 6 克；`minX==maxX` 退化路径仅由专项夹具驱动。
- **影响模块**：`packages/game-config/src/semantics.ts`。
- **依据**：BE REWORK-03 `ISSUE_REPORT.md` OBS-R03-02。
- **建议方案**：若后续内容规则放宽档位约束，需复核该路径。
- **关闭条件**：内容规则变更时复核并测试。
- **当前状态**：`OPEN（内容阶段复核）`

## ISS-019：已知判别值但其余 const 不匹配时的诊断粒度
- **描述**：`category` 已知但 `trigger` 错误/缺失时走完整 `oneOf` 并报 `SCHEMA_ONEOF`，不输出分支级细节；与 Draft 2020-12 布尔有效性一致。
- **影响模块**：`packages/game-config/src/json-schema.ts`。
- **依据**：BE REWORK-03 `ISSUE_REPORT.md` OBS-R03-03。
- **建议方案**：保持既有诊断风格；如后续需要分支级诊断再扩展。
- **关闭条件**：设计方决定是否增强诊断。
- **当前状态**：`ACCEPTED_OBSERVATION`

## ISS-020：BE-R3 归档脚本首字节缺失
- **描述**：`archive/be-001-r3-review` 的 `r3-audit.mjs`/`r3-oracle.py` 原始 blob 首字节缺少 `i`，直接执行会语法错误；已用适配副本恢复首字节及根路径。
- **影响模块**：审核证据归档。
- **依据**：`reports/backend/BE-001-REWORK-03/ISSUE_REPORT.md` ISS-R03-01；R3 归档 `f6a24e5b…`。
- **建议方案**：归档维护方在后续归档流程中校验脚本可执行性；不修改原始归档。
- **关闭条件**：归档流程改进并由负责人确认。
- **当前状态**：`ACCEPTED_OBSERVATION（不修改原归档）`
