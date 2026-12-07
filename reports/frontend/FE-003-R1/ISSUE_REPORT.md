# FE-003-R1 问题与环境边界报告（Issue Report）

## 1. 本轮已关闭的整改项

1. **FE003-PRECHECK-01 / R1-01**：已关闭。[`RUNTIME_PROVENANCE_REPORT.md`](RUNTIME_PROVENANCE_REPORT.md) 与 `r1-01-provenance.test.mjs` 验证了无参构建不再吞并来源不明 `dist/`、声明与运行时一一配对、正式构建强制重编且 `--strict-cache` 与失败关闭均生效。
2. **FE003-PRECHECK-02 / R1-02**：已关闭。[`FILE_PORT_CONTRACT_REPORT.md`](FILE_PORT_CONTRACT_REPORT.md) 验证 `WebIndexedDbFilePort.read` 区分 Key 不存在 vs 有效字符串 vs 非法值（`READ_TYPE_ERROR`）并在 `BE-009` 下阻断新建世代，`probeAvailability` 默认 `NO_CREATE` 零建库零写入；并如实登记 `MainGame.scene` 当前未主动调用 `probeAvailability()`。
3. **FE003-PRECHECK-03 / R1-03**：已关闭（微信以严格 Node 模拟完成）。无歧义域映射、禁止静默规范化、`WeChatFsFilePort` 严格缺失映射与真实 Chrome 双域锁隔离全过。
4. **R1-04 / R1-05 / R1-06（FE003-OBS-03）**：已补齐全部实测证据，见 [`PERSISTENCE_AND_LIFECYCLE_REPORT.md`](PERSISTENCE_AND_LIFECYCLE_REPORT.md) 与 [`HISTORICAL_CONTROL_REPORT.md`](HISTORICAL_CONTROL_REPORT.md)。

## 2. 客观环境差异与明确未执行边界（如实登记）

| 编号 | 类别 | 具体事实描述 | 是否阻断 R1 交付审查 |
| --- | --- | --- | --- |
| **R1-ENV-01（`NEW-06-02` 外部宿主机目录缺失）** | 宿主机外部前提 | 历史套件 `tests/frontend/fe-002-r2/fe002-r2-tests.mjs` 第 `204` 行 `NEW-06-02` 断言读取固定绝对路径 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build`。该外部历史审查产物目录在本机现已不存在，导致在**独立克隆的 `FE-002` + `BE-008` 基线（A）**与**当前 `dev/fe-003` + `BE-009`（B）**下运行 `run-fe002-r2-tests.mjs` 均呈 **5/6 PASS、1 FAIL（`Precondition missing for NEW-06-02`）**。为尊重历史基线、未修改 `fe002-r2-tests.mjs` 任何断言；核心隔离负向检查（`NEW-06-01`、`NEW-06-03` 及 `fe-002-r3` 全部失败边界）均 **100% PASS**。 | 非代码回归缺陷，需在交付中透明披露由独立审查官核验 |
| **R1-BOUNDARY-WX（微信 L5/L6）** | 平台运行边界 | 本轮未启动微信开发者工具（`L5 NOT_RUN`）亦未执行微信真机运行（`L6 NOT_RUN`）；`WeChatFsFilePort` 的严格错误识别与未获可靠锁零写入阻断系在 Node 严格模拟（`L4_NODE_SIMULATED`）与 `wechatgame` 构建产物审计下完成验证，**不宣称真实微信错误码、真机文件系统或真机可靠锁已实机验证**。 | 按任务授权边界执行 |
| **ISS-005（未交付正式数值/内容配置）** | 项目外部依赖 | `config/rules` 与 `config/content` 尚未交付；`MainGame.scene` 正确以 `PRODUCTION_UNBOUND (FORMAL_CONTENT_CONFIG_MISSING)` 停机，真实 Chrome 确认不触发 `idle_fishing_prod_v1` 建库。 | 既定前置阻塞，维持不变 |
