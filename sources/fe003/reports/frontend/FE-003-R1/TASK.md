# FE-003-R1 任务书（Task Specification）

## 1. 裁决与执行范围
- **裁决起点**：`FE-003` 候选 [`5c82bab6b3bcdc4a255bbf61faee8eab1b39c1ea`](../../FE-003/IMPLEMENTATION_REPORT.md)，原开发交付裁决 `FE-003_DEVELOPMENT_REWORK_REQUIRED`。
- **执行工作区与分支**：`E:\idle-fishing-frontend`（分支 `dev/fe-003`）。
- **任务目标**：在不推翻 `FE-003` 已认可主体架构、不重构后端/契约/正式配置、不接入未冻结 `BE-010` 的前提下，定点闭环 3 项实现整改（`R1-01`～`R1-03`）、补齐 3 项验收证据（`R1-04`～`R1-06`），完成全量前后端与 6 目标构建回归并交付审查。

## 2. 固定基线
| 基线项 | 提交 SHA |
| --- | --- |
| 整改起点（原候选） | `5c82bab6b3bcdc4a255bbf61faee8eab1b39c1ea` |
| `BE-009` 合并提交 | `1089e008012f0fadd776a48fccad1274a01faeaf` |
| `BE-009` 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| `BE-009` 冻结归档 | `f152de61fd5a4adeba14991e5dc3489d92eb0105` |
| `FE-002` 冻结代码 | `66b702425a41a7cd64be2f7a09eac131fb845e39` |
| `FE-002` 冻结归档 | `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6` |
| `BE-008` 历史基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| `main` 基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` |

## 3. 授权任务清单
| 编号 | 对应问题/要求 | 核心交付物与验收要求 |
| --- | --- | --- |
| **R1-01** | `FE003-PRECHECK-01` | 运行时真实来源与构建产物完整性：可信输入/产物摘要缓存、正式构建强制从冻结源码干净重编、`prepare-cc-declarations.mjs` 永不跳过同步、`audit-build-isolation.mjs` 校验 provenance、8 项独立红绿用例通过、失败后清理旧输出 |
| **R1-02** | `FE003-PRECHECK-02` | `WebIndexedDbFilePort.read` 同事务 `count + get` 严格区分 Key 不存在 vs 字符串 vs `null`/`undefined`/非法类型并抛 `READ_TYPE_ERROR`；修订 `probeAvailability` 为默认 `NO_CREATE` 零建库/零写入并清理迟到连接；真实 Chrome IDB 9 场景 + 进入 `BE-009` 实测 |
| **R1-03** | `FE003-PRECHECK-03` | `sanitizeStorageDomain` / `sanitizeRelativeStoragePath` / `sanitizeRelativeListDir` 无隐式修剪/无别名注入检查；Chrome 真实双域隔离与 `navigator.locks` 验证；`WeChatFsFilePort` 仅映射可信 `ENOENT`/`no such file or directory`，严格模拟单测完成（不虚称真机验证） |
| **R1-04** | P13-4/5 补强 | 真实 Chrome 双标签 + 真实 `ThreeSlotSaveRepository` + 真实 `navigator.locks`：在槽位写入前、历史确认前、清除 `tx_state` 前 3 个真实在途位置暂停并关闭持锁 Tab A，验证 Tab B 接管恢复与零重复扣款 |
| **R1-05** | 销毁边界证据补齐 | 补齐 8 项销毁时序与实际磁盘文件快照对比（init 调后端前/后、recover 等锁/首写前/首写后、普通提交进后端后、迟到通知与旧 UI 阻止、同域新实例接管） |
| **R1-06** | `FE003-OBS-03` | 使用无共享 Junction 的独立临时克隆与独立 `npm ci`，严格分开记录 A（`FE-002` `66b70242` + `BE-008` `90fb179b`）与 B（`FE-003` + `BE-009` `03c64fc6`），覆盖探针 32/33、9 项重放、20/100 轮、1200/3000 边界、生命周期、GC、真鼠标、构建失败关闭 |
| **全量回归与交付** | — | 6 个 Cocos 目标 + 4 目标构建隔离审计 + 前后端全量回归 + 12 份 `FE-003-R1` 报告 + 受保护零差异验证 + 提交推送等待独立审核 |
