# IF-CONTENT-P1-SIM · S2A-R1 CP0 证据适用性矩阵（EVIDENCE MATRIX）

对应 CP0-07。结论仅陈述事实；历史证据能否正式复用由主控及负责人按 PM-004 G6.2 另行裁决，本文件不批准复用、不把旧 FAIL/BLOCKED/NOT_RUN 视为通过、不改写任何原数据。

## 1 独立核验方法与结果

- 环境：E:\idle-fishing-sim @ dev/if-content-p1-sim，接手基线 8dfafc02a53351efd0fc01af374e3193ee7b9ffd；核验时 HEAD=5ad812465e51a282e0e10407b2eede48ea23fe5c。原始输出见 evidence/s2-a-r1/cp0/cp0-07-index-check.txt 与 cp0-01-fixed-shas.txt、cp0-06-fingerprints.txt。
- A3 主索引 evidence/s2-a/SHA256SUMS：575 行、575 个唯一路径；`sha256sum -c` 实际执行 **575 OK / 0 FAILED**（exit 0，1,419 ms）。索引文件自身 SHA256=`f26ddacc776985a86fc985a62eaedb88ad7b51be6951360e080d1f30734ab928`，与 A3 同步回执记录一致。
- A3 回执独立索引 evidence/s2-a/a3-readback/SHA256SUMS：`sha256sum -c` 实际执行 **52 OK / 0 FAILED**（exit 0）。
- 固定工具指纹（独立重算，文件哈希，未运行工具入口）：s2a-manifest.json SHA256=`4ae16f854bb8ea2173dea030806ffadb33a98774c3db4629a1364e188f1f36ef`（=A2 冻结值）；codeFingerprint（11 个 s2/*.ts+diagnostics.json 排序散列）=`4dc6455003b0d6e6878ad53714b26b0c3c0777ce90152a4a4d43e6eea5127737`（=A2 冻结 source fingerprint）；diagnostics.json SHA256=`2310d1032beb606b90647aa8b4046775206c8f57988fe3423d5666d90d9881e5`（=C06 等 summary 记录值）。三项一致证明工具与固定输入自 A2 冻结后未变。
- 关键报告 SHA256（工作树字节，本次计算）：S2A_IMPLEMENTATION_REPORT a3719635…、S2A_TEST_REPORT 8d0f2378…、S2A_ISSUE_REPORT d718fb21…、S2A_MATRIX 9ac1cd70…、S2A_RUN_INDEX b6f1d206…、S2B_EXECUTION_PROPOSAL d06a00cb…、S2A_SYNC_RECEIPT 2dab1325…、TASK-S2A 85726a21…、TASK-S2A-R1 1d713118…、TASK-S2A-R1-CP0 c1525f9b…（全文见 cp0-01-fixed-shas.txt）。A3 回执对报告与索引的独立读回记录见 evidence/s2-a/a3-readback/。
- blob 与工作树：七项固定配置分列 Git blob 内容 SHA256 与工作树 SHA256，均一致；EOL 五文件 i/lf w/lf、两文件 i/none w/none，无 CRLF 偏差（cp0-01-fingerprints.txt）。575 项索引以工作树字节复核通过；索引内容为工作树文件哈希（非 Git blob 哈希），未见 CRLF 导致的不匹配。

## 2 A01～A06 证据适用性

| 项 | 已有原证据（路径） | 实际结论（原文） | 适用条件 | 受影响依赖 | 缺口 |
|---|---|---|---|---|---|
| A01.a 七指纹/SIMULATOR 注册/RELEASE 拒绝/真实新档 | evidence/s2-a/a0/、a1/a1-C01-89/、cp0-01-fingerprints.txt | PASS（七指纹与 K0/A2 一致；C01 verifyNewGame 断言） | 固定配置字节与工具候选不变时成立 | 全部运行的前提 | 无（本轮独立复核 575/575+指纹） |
| A01.b 独占域/三槽重开/非法 seed·路径·重复拒绝 | a1/a1-C02-89/、a3/*CMD 负向输出 | PASS | 同候选 C02 域 | 观察/保存语义 | 无 |
| A01.c 完整中断续跑与恢复索引 | 无实现 | BLOCKED（S2A_MATRIX:18） | — | R1-03/CP3 | 跨进程账本、原子预占、索引重建均缺失（cp0-06） |
| A02.a 1/2/4 日历、8h 额度、暂停不双计 | a3-h01…h06/summary.json | PASS（每报告 fishing+paused+lost=区间） | 同日历逻辑 | R1-05 | 无 |
| A02.b 7d 终点返回、无额外玩家命令、24h 同前缀 | a3-h07/（trace 96,506,771 B） | PASS（前缀一致） | 单样本 | 资源外推 | 仅一个 7d 样本（删失/总体不可估） |
| A02.c 后台里程碑累计与状态可观测 | a3 C03/C04 只读回填 stdout | PASS（累计值回填；状态字段 NOT_OBSERVED） | 证据脚本口径 | R1-05 | 即时状态不可恢复（PENDING_CONFIRMATION） |
| A02.d 三 1 秒参考、同刻重复、后台拒绝 | a3-d01/d02/d03、C01/C02 | PASS | 未启用加速 | R1-02 | 无（同适配器，非生产对照） |
| A03.a >50 终态、旧差集 RED | a3-c03-89/（单切片 60 终态、旧窗口 50；8h 自动售 769） | PASS（RED 见证） | 真实生产切片 | R1-02/CP4 | 无 |
| A03.b 跨 1000 流水 | a3-c04-89/（1,671 笔，旧末态保留 1,000；差额实证） | PASS | 多窗口真实累计 | R1-02/CP4 | 无 |
| A03.c 手动/自动/补货现金与参考饵价 | a3-c05-89/（手售 1、自动售 6、补货 1+；refBait=2） | PASS | 真实命令/补货 | R1-04 | 手动 SALE 无 fishId（仅命令轨迹可归属） |
| A03.d 三槽同刻重开、受控 FAILED、未确认不计 | a1-c02-89/（磁盘+内存域） | PASS | 受控失败端口 | R1-03/CP3 | 无 |
| A03.e 短长片原/新完整对照 | D01–D03（同适配器） | BLOCKED（S2A_MATRIX:27；S1-OBS-03 保留） | — | R1-02/CP1 | 缺未包装生产引擎独立对照（本轮确认接口存在，未执行） |
| A04.a 9 策略/12 B-H/B-G/B-F/B-C 计划锁定 | a2-plan-*.stdout、s2a-manifest.json | PASS（注册/计划锁定） | 同清单 | CP2 | B-C 无执行实现、B-F 容量组未建 |
| A04.b 六同装短属性、35 点合法 | a3-f01…f06/ | PASS | 受控 8 级 760 金 | CP2 | 单种子 |
| A04.c 全部资格/保护/批量单测 | s2.test.ts 等 7 静态单测；H/F 运行 | BLOCKED（S2A_MATRIX:30） | — | R1-04 | 买不起/首购与解锁预算冲突/全部保护分支未穷尽 |
| A05.a 65×6 固定枚举 | content-plan 输出 390 行（A2） | PASS | 固定配置 | CP4 | 动态可生成性未全验 |
| A05.b P1 端点/同重体色/物理正负 | a3-c06-89/（FAIL，assert(heavy)） | FAIL（原结论；保留） | 仅原始失败证据 | R1-01/CP1 | 新候选未实测（NOT_RUN） |
| A05.c R5 青鱼零权/GIANT 正权、鳜鱼零权/虾饵正权 | a3-c07-89/ | PASS | 固定 R5 输入 | CP4 | 相邻正档仅 GIANT（如报告） |
| A05.d 钱袋正式 +20 与重复拒绝 | a3-c08-89/（318 次受控词内命中，STALE_COMMAND） | PASS | 受控合法事件流 | CP4 | 其余事件/保底待执行 |
| A06.a 分位/删失/缺失/配对 | 静态单测 + sample-statistics.stdout | PASS | 工具口径 | CP2 | — |
| A06.b 资源/唯一状态/证据索引 | a3-execution-index.json、resource-totals.json、SHA256SUMS | PASS（本轮 575/575 实际复核） | — | 全局 | — |
| A06.c per-cell 完整统计与 S2B 可执行交付 | 无 | BLOCKED（S2A_MATRIX:37） | — | R1-05/R1-06/CP2/CP3 | 归属字段、执行入口、批次硬闸缺失 |

## 3 R1-01～R1-06 证据与建议复用组（待主控/负责人裁决）

| R1 项 | 已有原证据 | 实际结论 | 建议主控考虑复用的组（非批准） | 复用前置条件（G6.2） | 缺口 |
|---|---|---|---|---|---|
| R1-01 A05/C06 | a3-c06-89 失败链（assert(heavy)@boundary-diagnostics.ts:152）；content.json 静态事实；C07/C08 | C06 FAIL 保留；引擎物理规则未被证否 | C07/C08 正反组；C06 原始失败仅作线索 | 工具/配置字节不变（本轮已证），仍须 CP1 新用例实测正权与物理终态 | P1 草鱼 LARGE 名义 6000g 实际正权/物理结果；鲫鱼 81/200g 同重色真实终态；失败 XP 0 实证 |
| R1-02 A03 | C03/C04 RED、C02 三槽/FAILED、D01–03 | 观察器在同一适配器下成立；独立对照未做 | C03/C04 的 RED 见证在工具不变时可引用 | 独立对照输入/断言固定后才可叠加 | 未包装生产引擎 vs 新观察器同输入短长片、手/自动售、补货、FAILED/重开、跨窗见证 |
| R1-03 A01 | run.ts/sample.ts 预占与预算检查位置（本轮定位） | 单进程检查存在；跨进程账本/索引重建缺失 | 无（缺可复用正向证据） | — | 授权清单、原子预占、只续未启动、失败不消失、异常索引、外部硬闸 |
| R1-04 A04 | strategy.ts/statistics.ts 现状；H/F 运行；7 静态单测 | 部分 PASS；归属/离线复算缺口已定位 | F01–F06 受控短例；H 运行的策略行为观察 | 组合身份（装备/位置/饵）字节与输入匹配 | 九策略资格/保护正反、跨钓位售鱼来源、现金/绩效/一次性奖/资本支出分离、login 复算一致 |
| R1-05 A06/A02 | OfflineReport、report/capped 20、日历回填、ledger 字段 | 部分 PASS；首次解锁≠首售等字段缺口 | H01–H07 的日历/报告原始轨迹 | 报告/资产保留窗口理解一致 | per-cell 完整指标、首捕/首售/首解锁分离、估值班、删失分母、配对 |
| R1-06 A06/A05 | candidatePlan（44 cell × N，NOT_RUN）、默认拒绝 | 计划可校验；执行入口不存在 | B0/B1/B2 计划输出本身 | 仅作规划输入 | 获批执行入口、固定 argv、批次绑定、资源硬闸、B-C/B-F 可执行场景 |

明确：以上「建议复用」仅为事实分层，**不代表批准**；旧 FAIL/BLOCKED/NOT_RUN/EVIDENCE_GAP 一律不得作为通过证据复用（PM-004 G6.2 第 2 条）。

## 4 历史消耗与证据量来源

- 普通 10 条（H01–H07、D01–D03）：虚拟累计 1,125,180,000 ms；短属性 6 条（F01–F06）：3,600,000 ms；专项 8 组 12 真实域：87,051,000 ms；全部已执行模拟墙钟累计 1,054.522 s；原始轨迹 143,131,242 B；峰值 RSS 728,719,360 B（H07）。
- 来源：S2A_TEST_REPORT.md「资源」段、evidence/s2-a/a3/resource-totals.json、a3-execution-index.json；本轮仅复核三份文件在 575 索引内且索引全通过，未重算统计口径。

## 5 原 08 R01～R22 保留状态

S2A_MATRIX.md「原 08 的后续场景与证据」表整体保留：R01–R22 各自状态（部分背景证据、NOT_RUN、待执行）按原表执行，未因 CP0 改变；ISS-006、GAP-04/05/06/10/11、ISS-005、S1-OBS-01～03 全部保留。CP0 不关闭、不降级任何历史失败或观察。

## 6 证据索引（本轮新增）

- 新增调查证据目录：reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp0/（含 handoff、CP0-01/02/06/07 原始输出与 SHA256SUMS；总量远低于 32 MiB 帽，未复制任何旧大型轨迹）。
- 本文件与 FACTS、SYNC_RECEIPT 的提交/读回记录见 SYNC_RECEIPT 与 EVENTS 追加事件。
