# FE-003-PRE 任务书：BE-009 正式存档接入实施前设计

- **任务编号**：`FE-003-PRE`
- **工作包定位**：`FE-003`（BE-009 正式运行时接入及前端平台持久化装配，属于 `IF-012` 前置集成工作，不代表提前完成 `IF-012`）
- **授权状态**：`DESIGN_AUTHORIZED`（仅授权实施前设计、源码/依赖分析、平台能力分析、集成策略制定与验收矩阵编制；**不授权生产代码实现**）
- **当前交付状态**：**`FE-003_PRE_DESIGN_DECISION_REQUIRED`**（存在 9 项待项目负责人裁决的关键设计事项，详见 [`DESIGN_DECISIONS_REQUIRED.md`](DESIGN_DECISIONS_REQUIRED.md)）
- **执行者**：Gemini Neon High
- **工作区与分支**：`E:\idle-fishing-frontend` / 独立分支 `dev/fe-003`（切自 FE-002 冻结归档提交 `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6`）
- **编制日期**：2026-12-06

---

## 1. 固定基线

| 基线项 | 完整 SHA / 标识 | 说明 |
| --- | --- | --- |
| 正式 FE-002 冻结代码 | `66b702425a41a7cd64be2f7a09eac131fb845e39` | 前端已冻结验收代码基线 |
| FE-002 冻结归档 | `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6` | `dev/fe-003` 分支起点 |
| 正式 BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | 目标接入的后端持久化冻结基线（本轮只读分析，不合并） |
| BE-009 冻结归档 | `f152de61fd5a4adeba14991e5dc3489d92eb0105` | 后端归档参考（本轮只读读取） |
| FE-002 当前消费的 BE-008 基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | FE-002 与 BE-009 的精确 Git 共同祖先（`merge-base`） |
| `main` 已知基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` | 保持原状，本轮不合并 |

---

## 2. 设计目标与非目标

### 目标
1. 接入已正式冻结的 BE-009 后端运行时（`03c64fc6`）。
2. 通过正式入口 `createPersistentGameApplication` 完成应用装配。
3. 提供符合 BE-009 正式契约的平台 `FilePort` 与 `SaveDomainLock`。
4. 完整打通初始化、真实持久化存档、恢复、删除、显式新建与离线结算报告流程。
5. 完整保留 FE-002 已冻结的 UI、控制器串行门禁与重试生命周期（WeakMap 身份绑定与有界性）。
6. 严格保留正式包与开发包构建隔离及存储命名空间隔离。
7. 为后续 BE-010 广告事务接入预留正式端口边界（不实现广告）。

### 非目标
- 实现 BE-010 或接入真实广告 SDK；
- 重新设计三槽存档物理协议或重写后端业务规则；
- 重新设计 FE-002 重试记录体系；
- 新增正式游戏内容或调整数值（`ISS-005` 仍属设计方交付）；
- 完成完整 `IF-012` 发行验收、全面 UI 美化、云存档或自建服务端。

---

## 3. 设计交付文档索引（14 份）

| # | 文档 | 覆盖范围 |
| ---: | --- | --- |
| 1 | [`TASK.md`](TASK.md) | 授权边界、固定基线、目标与文档导航 |
| 2 | [`BASELINE_AND_DEPENDENCY_REPORT.md`](BASELINE_AND_DEPENDENCY_REPORT.md) | Git 拓扑、0 重叠文件实证、BE-008→BE-009 源码变化与前端依赖盘点 |
| 3 | [`INTEGRATION_STRATEGY.md`](INTEGRATION_STRATEGY.md) | **FE-D01**：双分支集成方案评估、运行时同步、指纹证明与 BE-008/BE-010 隔离 |
| 4 | [`PLATFORM_PERSISTENCE_SPEC.md`](PLATFORM_PERSISTENCE_SPEC.md) | **FE-D02**：FE-000/S0 复用审计、Web/微信 `FilePort` 与 `SaveDomainLock` 规范 |
| 5 | [`APPLICATION_ASSEMBLY_SPEC.md`](APPLICATION_ASSEMBLY_SPEC.md) | **FE-D03**：`createPersistentGameApplication` 装配、单权威生命周期与控制器最小适配 |
| 6 | [`SAVE_RECOVERY_UI_MATRIX.md`](SAVE_RECOVERY_UI_MATRIX.md) | **FE-D04**：13 类存档/恢复/删除/离线/销毁完整交互流与 UI 核查 |
| 7 | [`PLATFORM_CAPABILITY_MATRIX.md`](PLATFORM_CAPABILITY_MATRIX.md) | Web/Chrome/微信/真机真实能力边界与 `NOT_RUN`/`BLOCKED` 矩阵 |
| 8 | [`BUILD_AND_RUNTIME_ISOLATION_SPEC.md`](BUILD_AND_RUNTIME_ISOLATION_SPEC.md) | **FE-D05**：三类环境隔离、构建白名单、审计规则与存储命名空间隔离 |
| 9 | [`REGRESSION_STRATEGY.md`](REGRESSION_STRATEGY.md) | **FE-D07**：117 项历史测试与探针分级继承、受 BE-008 耦合断言明细与并行边界 |
| 10 | [`CONTRACT_AND_VERSION_IMPACT.md`](CONTRACT_AND_VERSION_IMPACT.md) | BE-009 公共契约增量、前端编译影响与版本常量核验 |
| 11 | [`ACCEPTANCE_MATRIX.md`](ACCEPTANCE_MATRIX.md) | **FE-D06**：17 项核心持久化与故障恢复测试场景全字段验收矩阵 |
| 12 | [`DESIGN_DECISIONS_REQUIRED.md`](DESIGN_DECISIONS_REQUIRED.md) | 9 项待项目负责人正式裁决的设计决议清单（`DEC-01`～`DEC-09`） |
| 13 | [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) | 获批后的分阶段 FE-003 实施计划、写权限边界与验收门禁 |
| 14 | [`DESIGN_SUMMARY.md`](DESIGN_SUMMARY.md) | 设计总览、关键发现摘要与评审交付说明 |

---

## 4. 本轮执行纪律确认

- 本轮仅阅读代码/设计、核查 Git 基线与编写 `reports/frontend/FE-003-PRE/` 下的 14 份设计报告；
- **未修改**生产代码、公共契约、历史测试、正式配置、后端工作区、`dev/fe-002`、`dev/be-009` 或 `main`；
- **未合并**后端分支，**未消费**尚未冻结的 BE-010 代码，**未自行宣布设计冻结或启动 FE-003 实现**。
