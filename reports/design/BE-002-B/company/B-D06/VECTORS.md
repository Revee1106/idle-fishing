# 验收向量与复现

从指定设计工作区根目录，在 PowerShell 7 执行：

```powershell
& ./reports/design/BE-002-B/company/B-D06/evidence/run.ps1
```

依赖 Python 3.12 标准库与支持原生 TypeScript 类型剥离的 Node 24.20.0。脚本只向同一 evidence 目录写入；无需安装工作区 node_modules。stripTypeScriptTypes 在该 Node 版本提示 ExperimentalWarning，不影响退出码。复跑的性能数值会随机器负载变化。

| 测试组 | 计数 | 输入、实际调用及核对方式 |
|---|---:|---|
| 初次量化 | 28 | reference.py 生成原始 binary64 位模式及独立 A/B 参考；numeric.mjs 解码同一位模式，调用正式 roundMicro/workFromMs、现行私有配置函数源码、D06 原型。保留输入、乘积、取整、安全性、Nat 或错误。负值及非有限原始参数分别观测 core 前置条件和配置夹取/认证顺序 |
| 动作速率 | 29 | 微小正数、真实半微邻点、不同 cap（缺省、小正数、等号、0、非法 Nat、2⁸⁰）、0/负/非有限、不可量化先于小 cap 或非法 cap。断言正式函数的结果/错误码 |
| 候选与积分 | 29 | 每个输入同时检查两个原语。MAX_SAFE 起止边界、精确到界、绝对时间和相对时长超界、余量不足一毫秒、逆序、零时段/速率、超阈、非法 Nat、负速、不安全时间；2⁵³、2⁶³、2²⁰⁰ 的 −1/0/+1 邻域。与 Python divmod 及无界整数参考逐项比对 |
| 连续和切片 | 12 | 4 个场景 × 每个速率段整段/二分/三分加空段；含 2¹²⁸ 初始工作、永不在本区间完成、已完成后继续、零速再提速。分别核对 done 与锁存的 first，保存每步 completedAtMs |
| WorkBound | 14 | 全部认证/单一或混合未认证、两种路径顺序、跨阶段聚合、有限夹取、夹后不安全、有限相加溢出、最小 1、下限夹取、空曲线/零曲线、空 PREPARE、预算等号/+1 |
| 历史私有函数 | 5 | P062–P066，直接从当前 semantics.ts 提取原函数并使用正式 makeIssue；与推荐判定并列。P063 独立工作门禁通过，配置全链的时长错误另由真实入口测试 |
| 真实配置 | 25 | 使用正式 JSON_TEXT/RELEASE 的 ConfigApi。config.mjs 保存构造配方，config-out.json 记录 schema、issues、摘要字段及定点原语结果。包含三个阶段的大数、两种极小派生值、曲线分量、四个时长顺序错误、夹取与预算、广告、替代恢复、物理失败及永久不可能路径 |
| **总计** | **142** | **全部符合预期。** 断言数、参考生成条数和性能采样均未重复计入 |

历史 P040–P044 对应 quant 的 literal991、literal993、half、half2 和 wrapper 比对；P045–P049 对应 rates。P050–P058 对应 times 的 exact / short / ceil / span / sumUnsafe / exactMax 及区间穿越证明。P059–P061 用 wide 合法上限复现同一未夹取数值；P062–P066 单列历史组。没有执行旧探针入口。

## 原始证据

| 文件 | 用途 |
|---|---|
| [reference.py](evidence/reference.py)、[reference.json](evidence/reference.json) | Python 独立生成输入、原始取整与 Nat 语义、时间及各速率段的预期值 |
| [numeric.mjs](evidence/numeric.mjs)、[numeric-out.json](evidence/numeric-out.json) | 正式原语及影子工作门禁逐行结果；乘积及输入以十六进制保存，Infinity、NaN、−0 可辨识 |
| [shadow.mjs](evidence/shadow.mjs) | 从固定源码提取现行私有函数及 D04 纯构造器。未运行 D04 文件的顶层写盘逻辑。D06 配置函数与正式 core 独立 |
| [config.mjs](evidence/config.mjs)、[config-out.json](evidence/config-out.json) | 每次从干净 fixture 重建。合法配置重新封包；schema 负例使用原 manifest 作外壳，将待检数据送入 schema，错误码与原始路径均保留 |
| [perf.mjs](evidence/perf.mjs)、[perf-out.json](evidence/perf-out.json) | 输入、环境、样本量、41 个批次原始值及汇总 |
| [run.ps1](evidence/run.ps1)、[commands.json](evidence/commands.json)、[SCOPE.md](evidence/SCOPE.md) | 复现入口、四步退出码、工作区和变更范围 |

## 工作站微基准

Windows x64 10.0.19045，Intel i5-8600K，Node 24.20.0 / V8 13.6.233.17-node.53。每项 8 批预热、41 批计时；按批轮转项目顺序。表中 ns/op 的分位数取**批均值**的最近秩。一般项目为每批 8000 次（328000 个计时操作）；32 片场景每批 256 次（10496 次完整重放）。

| 操作 | 平均 ns/op | p50 | p95 |
|---|---:|---:|---:|
| roundMicro | 77.7 | 72.3 | 94.3 |
| workFromMs | 79.3 | 73.6 | 91.0 |
| requiredWorkMicro 现行 | 35.1 | 31.9 | 43.8 |
| 推荐配置原型 | 36.3 | 33.5 | 48.9 |
| actionRateMicro | 153.4 | 147.0 | 176.7 |
| completionTimeMs | 234.6 | 231.5 | 257.0 |
| integrateWork | 341.9 | 340.2 | 359.6 |
| 大 Nat 连续积分，32 ms | 548.3 | 538.2 | 596.9 |
| 同一工作切 32 段，总耗时 | 24119.8 | 23996.9 | 26284.4 |

现行及推荐配置量化使用同一序列、同一夹取范围，逐输入先断言结果相同。异常/极小正数的语义差异用正确性向量验证，不混入开销比较。大 Nat 两条路径从同一 2²⁰⁰ 工作量起步、到同一阈值，比较首次完成时间和最终工作量。此基准不含 FSM、快照事务、调度、完整鱼池计算、渲染或微信运行时。完整 24h 与实际单切片验收状态为 NOT_RUN。
