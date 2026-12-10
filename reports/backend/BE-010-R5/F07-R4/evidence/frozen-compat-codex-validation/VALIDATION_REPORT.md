# BE-010 F07-R4 冻结协议真实行为专项工程验证

任务 `BE-010-F07-R4-FROZEN-COMPAT-CODEX-VALIDATION-01`  
交付对象 GPT-6.2 项目主控  
状态 **CODEX_VALIDATION_REWORK_REQUIRED**

BE-009 原始套件 246/246，BE-010 R4 原始套件 140/140。FC-T05 的同进程恢复边界未达验收。R4 在采纳已经写入磁盘的 final 候选后，于 `BACKGROUND` 状态开出新的 28,800,000 ms 离线额度。活动钓鱼对照在真正在线之前于物理存档记录了 120,000 ms 钓鱼、525 金币和 525 XP，并在后续 SHOW 生成第二份报告。该问题与负责人接受的冷启动不可区分限制分别有独立实测证据。

## 接手声明

- 本次角色为 Codex 工程验证执行者。产品入口为 Windows Codex Desktop，运行时版本 `0.174.0-alpha.17`，模型自述 GPT-6，精确模型子型号、后端路由、推理档位及可用额度为 `UNKNOWN`。会话与聊天 ID 均为 `01a2605d-6468-7a00-8992-9a1d87976282`。本次执行期间无模型切换或委派。
- 初始目录 `E:\idle-fishing`。Windows 10 Pro 22H2 x64，build 19045.6466，PowerShell 7.7.0，Git 2.50.1.windows.1，Node v24.20.0，npm 11.4.2。时间按 Asia/Taipei。初次工作区盘点客户端时间为 2026-12-10T23:14:12.3783285+08:00。
- 确认前仅执行身份、权威文档、远端和现有工作区只读核对。负责人对授权归档至实际接手窗口确认未同步事项 `NONE`，归档于下列确认提交。随后本聊天明确确认最终启动核验 HEAD 为 `1a4a231f90f1ada470312fb05c1914611f872290`。启动前复查一致后建立独立根目录。
- 角色授权及确认归档均已实际远端读回。专项报告保存在本机独立输出目录，通过本聊天交付主控审阅材料。

## 固定 SHA

| 身份 | SHA |
| --- | --- |
| main 正式恢复入口 | `e91c378c6051a9a2974a8b537e51598c281bdb0d` |
| 授权归档及确认窗口起点 | `7cc31f1a0559e82263cd68d115a782887b4ca3ea` |
| 负责人确认归档 | `974d98686ff8d3de39dafe466eb6d5a267a59350` |
| 最终启动核验 HEAD 和结束时 dev/be-010 | `1a4a231f90f1ada470312fb05c1914611f872290` |
| 固定设计候选 | `0ddc4faef9d007a72a7d943acf788b874ed232f4` |
| BE-010 R4 源码 | `5d380120cdb4b39801c2265f0858feb801f1a508` |
| BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| BE-009 冻结归档及 dev/be-009 HEAD | `f152de61fd5a4adeba14991e5dc3489d92eb0105` |

远端枚举 52 个 heads。GitHub 比对和隔离克隆均核实两笔纯任务书追加、父链以及固定候选和源码祖先关系。固定交接任务书全文 920 行，SHA-256 为 `a00b054da2838e0d1bff4406cbba0dc3f3109f949db237cb663a5d11e6488265`。归档后追加的确认与澄清分别为 14 和 17 行。证据见 [启动 refs](remote-start.tsv)、[结束 refs](remote-finish.tsv)、[GitHub 比对](remote-compare.json)、[父链](handoff-history.txt)、[原件身份](baseline-blobs.tsv) 和 [任务书全文](baselines/task-auth.md)。

## 家庭电脑工作区

| 目录及 Git 根 | 分支 | HEAD | upstream | ahead/behind | 工作区状态 | stash |
| --- | --- | --- | --- | --- | --- | --- |
| E:/idle-fishing | main | `e91c378c6051a9a2974a8b537e51598c281bdb0d` | origin/main | 0/0 | clean | 0 |
| E:/idle-fishing-backend | dev/be-010 | `e0a4b3fd51d9cc1288cdcb85d34afbe5064a42ac` | origin/dev/be-010 | 0/6 | clean | 0 |
| E:/idle-fishing-frontend | dev/fe-003 | `ed676594e55c13761457df3818151fb158e8b6d6` | origin/dev/fe-003 | 0/7 | clean | 0 |
| E:/idle-fishing-review | detached HEAD | `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c` | 无 | 不适用 | 31 项未跟踪 | 0 |

ahead/behind 相对于本地跟踪引用，实际 GitHub HEAD 单独记录。冻结使用现有目录只读操作 `GIT_OPTIONAL_LOCKS=0`。结束时四个目录的 HEAD、状态和 stash 数与启动快照一致。另盘点 E: 顶层匹配目录中 61 个 Git 工作区，原始状态列表随材料交付。见 [指定目录原始快照](workspaces-before.txt)、[额外目录快照](workspace-discovery.txt) 和 [四目录结束校验](workspaces-after.txt)。

## 原始测试

两个独立克隆检出各自固定 SHA。npm 缓存和临时目录均位于本次新建隔离根下。使用固定源树原有的命令，Windows 实际入口为 `npm.cmd`。两套源码结束时 `git diff --exit-code HEAD` 均为 0，工作区状态为空，`package.json` 和 `package-lock.json` 的运行前后 SHA-256 均匹配。见 [源树完整性](source-integrity.tsv)。

| checkout | 完整命令 | 执行结果 | 日志 |
| --- | --- | --- | --- |
| be009 | `npm ci` | exit 0，安装 7 个包 | [原始输出](be009-npm-ci.log) |
| be009 | `npm run verify:be009` | exit 0，246 PASS，0 FAIL，含原 LIFE-T01/T03 | [原始输出](be009-verify-be009.log) |
| be010-r4 | `npm ci` | exit 0，安装 7 个包 | [原始输出](be010-r4-npm-ci.log) |
| be010-r4 | `npm run verify:be010` | exit 0，140 PASS，0 FAIL | [原始输出](be010-r4-verify-be010.log) |

npm 输出包含新版提示，实际运行继续使用 11.4.2。安装和原套件无环境错误。构建、类型检查和消费端脚本的输出随各自原始日志保存。

## FC-T01～FC-T09

| ID | 结果 | 实测与范围 |
| --- | --- | --- |
| FC-T01 | PASS | 保留原 LIFE-T01/T03 断言。补充 Node FilePort 存档实测首次 SHOW +6,000 ms，结算中 HIDE，再 SHOW +15,000 ms。确认持久化一份报告，pausedMs=6,000，endedAt=1700000015000。 |
| FC-T02 | PASS | 未锁定、锁定未完成、完成 target、WORLD_ONLY 及再次 HIDE/SHOW 均观测。物理 cursor 从 1700000000000 经锁内检查点 1700000000100 到 WORLD_ONLY 检查点 1700000010000，最终到 1700000020000。target=1700000006000，settledUntil 封顶于 target，allowance=28,800,000，deadline=1700028800000，旧 sessionId 保留至一份报告。最终 fishingMs=6,000，pausedMs=0，lostMs=0。检查引擎输入/输出、报告累计器、金币、库存、XP 和 RNG 与真实存档的对应。 |
| FC-T03 | PASS | 8 小时 deadline−1 / deadline / deadline+1 和 24 小时上限+1，`T<D`、`T=D`、lostMs 精确。广告 EXTENSION 待下一会话一次性消耗，实际离线升级保留既有 8 小时额度，下一会话升为 12 小时。24 小时上限用有效 fixture 升级后，由真实引擎推进模拟经过时间。 |
| FC-T04 | PASS | final 提交前、写入期间、确认成功及后续广告/配置迁移在途的 HIDE/SHOW 顺序均实测；direct 与 provider 覆盖，provider 轨迹记录五次额外通知翻转。确定失败表现为 `SAVE_IO`，仓库修复 intent marker，final 候选槽缺失。未落盘的不确定保持老确认记录和 marker。已写槽的不确定在 history 仍指旧 revision 时保留可验证 pending 候选，后续恢复按物理结果采纳。广告在 final 未确认时仍 SHOWING，普通配额未消费，无提前开新额度；后续已确认报告保持原值。同进程采纳后另开额度的行为见 FC-T05。 |
| FC-T05 | FAIL | real engine `WORLD_ONLY` 可在无 offline 对象时经正式仓库提交尾部推进，保留已确认报告、广告、个人收益和对象序列，此可行性子项 PASS。R4 写入确认成功分支下一次 SHOW 可到 RUNNING 并保留原物理 cursor，尾部 3,000 ms 未以 WORLD_ONLY 持久化。R4 UNCERTAIN 且实际落盘分支在仍为 BACKGROUND 时开出新额度并产生真实收益，此同进程约束 FAIL。跨重启不可区分复现 PASS，属负责人已接受范围。 |
| FC-T06 | PASS | 两份真实报告跨重开可分别领取 GOLD；另测 final UNCERTAIN 未落盘的故障恢复后，再创建合法第二会话，两份奖励各付一次。sessionId、reportId 与 nextObjectSeq 对齐，GOLD 金币流水各用一个序号，重复回调零写，重复申请持久化 ALREADY_CLAIMED 命令回执且经济状态、广告配额及对象序列一致。 |
| FC-T07 | PASS | 回调跨业务午夜归广告发起日。回拨并恢复同档、同档重开保留 epoch/报告/对象序列/配额。正式删除后，同日及次日的新存档均初始化序列为 1、空报告和空配额；旧报告领取被拒，旧回调无法完成新请求，新回调正常归新档。 |
| FC-T08 | PASS | 独立覆盖/时间断言检出锁改值、锁内漏段、WORLD_ONLY 错发、额度增加、累计器改动和轨迹截断；合法 WORLD_ONLY 不误拒。正式仓库负控制拒绝错误报告身份、对象序列回退、旧世代报告注入，物理文件摘要一致。这里的 ledger 截断为验证用推进区间记录截断。 |
| FC-T09 | PASS | 固定候选静态核对 12 个 REV、INV-T01～T14、10 个 R4-G 和 246/140 回归要求。冻结两套原命令真实复跑。候选模型全量重验、各上游 Gate 的重新裁决、微信 SDK、真机、平台锁和真实 24h 性能均为 NOT_RUN。 |

### FC-T04 状态可复验入口

所有 snapshot.json 中的 confirmedRevision 由物理 history 与对应槽的已验证候选共同确定。pending 由物理 transaction marker 和解码槽的哈希、revision 匹配确定。每个目录保留原始文件字节、物理观察和事件轨迹。

| 观察 | 证据 |
| --- | --- |
| final 前 HIDE，checkpoint 后继续 | [前置 HIDE](run-03/traces/final-before.json) |
| final 槽写入中 HIDE 后成功，下一次 SHOW | [确定成功](run-03/traces/final-committed.json) |
| marker 写入失败，intent 修复但无 final 槽 | [确定失败](run-03/traces/final-failed.json) |
| final 槽已写，返回 UNCERTAIN | [已落盘](run-03/traces/final-uncertain-written.json) |
| final 槽未写，返回 UNCERTAIN | [未落盘](run-03/traces/final-uncertain-unwritten.json) |
| provider 通知、已确认 final 后广告与迁移在途 | [provider](run-03/traces/final-provider.json)、[广告](run-03/traces/final-ad-inflight.json)、[迁移](run-03/traces/final-migration-inflight.json) |
| 原先广告未提前支付，恢复后两份 GOLD | [故障恢复与领取](award-recovery-v2/traces/two-gold-after-uncertain-slot.json) |

### FC-T05 同进程反例与冷启动实验

1. 活动钓鱼反例中，final 前为物理 revision 13，最终候选槽为 revision 14，此时 history 仍指 13。HIDE 在等待槽写入的 barrier 内通知。槽实际写完后注入不确定返回。应用调用 `recoverSave(STANDARD)` 后在 revision 18 且 `BACKGROUND` 时已有新 offline 对象。新会话起点 1700000120000，target 与 cursor 为 1700000240000，deadline 为 1700028920000，新对象 ID 与原报告不同。金币 649→1174、总 XP 564→1089。原已确认报告逐字段保留，普通广告配额在该反例保持空，真正在线后的 SHOW 观测到第二份离线报告。见 [反例轨迹](economic-impact/traces/uncertain-final-active-fishing.json) 和 [权威物理 revision 18 的摘要](economic-impact/physical/uncertain-final-active-fishing/fresh-allowance-before-online/snapshot.json)。
2. 固定 R4 的可触达源码路径是 `recoverTask` 在采纳 `RECOVERED_VALID` 后调用 `restoreForeground(true)`，该路径在没有 offline 且 wall > cursor 时合成新会话，发生在随后判断是否仍在后台之前。直接成功分支在已清 offline 的下一次 SHOW 可切 RUNNING 而没有 WORLD_ONLY 推进。见 [R4 固定源码](https://github.com/Revee1106/idle-fishing/blob/5d380120cdb4b39801c2265f0858feb801f1a508/packages/game-application/src/application.ts#L1418)。
3. 验证可行性时，探针用真实引擎推进 `WORLD_ONLY`，再经正式三槽仓库保存真实候选。cursor 前进 3,000 ms，原报告、个人收益、广告字段和 nextObjectSeq 一致，offline 仍缺省。此路径是探针直接调用，生产生命周期尚未接入该责任。见 [WORLD_ONLY 物理证据](run-03/physical/world-only-after-report/world-only-confirmed/snapshot.json)。
4. 冷启动中，历史 A 的报告已确认，应用仍为 BACKGROUND。历史 B 在同样的物理文件上处理后续 SHOW 并达到 RUNNING，尚无新持久化提交。两处实际断点的一组 generation、history、三个 slot 逐字节相同且 marker 缺省。以两组字节作为进程丢失断点，由两个独立 Node 进程在同一时刻冷加载，均合成同样的第二报告。冷加载后两份实际物理存档也逐字节相同。这证明冻结存档中存在不可区分的这对历史，实验用断点副本重启，未模拟断电时文件系统失效。见 [断点与子进程结果](run-03/traces/final-committed.json)、[重启前 A](run-03/physical/final-committed/after-hide/snapshot.json)、[重启前 B](run-03/physical/final-committed/next-show/snapshot.json)。

## 重现与未完成事项

从隔离根运行。为避免覆盖证据，使用新隔离根、相同相对路径的两个固定克隆、两套原命令和相同探针源码。Node FilePort 使用真实文件及 fsync，故障注入由可等待的 barrier 决定。年份与时间间隔由可控 wall/mono 驱动，广告回调走固定测试夹具的 provider，非真实 SDK。确切命令、退出码和执行顺序见各原始日志。

| 探针 | 本次日志 | 证据用途 |
| --- | --- | --- |
| [probe-be009.mjs](probe-be009.mjs) | [exit 0，1/1](probe-be009.log) | 原生命周期间隔的独立物理快照 |
| [probe-v3.mjs](probe-v3.mjs) | [exit 1，14/16](probe-run-03.log) | 核心四类 R4 验证及恢复反例；两条 FC-T03 起始夹具配置校验不通过 |
| [probe-fc03.mjs](probe-fc03.mjs) | [exit 0，2/2](probe-fc03.log) | 独立复跑两条 FC-T03，使用首层固定 8h、末层达到 24h 的合法测试夹具 |
| [probe-economic.mjs](probe-economic.mjs) | [exit 0，1/1](probe-economic.log) | 活动钓鱼条件下复现并断言同进程缺陷，探针通过表示缺陷真实重现 |
| [probe-award-recovery-v2.mjs](probe-award-recovery-v2.mjs) | [exit 0，1/1](probe-award-recovery-v2.log) | 不确定未落盘情况下广告未提前支付、恢复后两次合法 GOLD |

保留了探针 v1、v2 和领取测试首轮原始日志。首轮探针含有自身断言和夹具问题：累计器变异写错层级、provider 哨兵预期错误、migration helper 名称遮蔽、确定失败 marker 预期错误，以及把合法的重复领取命令回执当作零磁盘写。正式结论使用修订后的专项证据，原测试、固定源码和冻结规则保持原样。FC-T03 的补充运行使用通过现有生产配置校验的内存 fixture。

本任务已交付现有 R4 同进程缺陷和方案 A 的可行原语证据。FC-T05 同进程生产行为仍 FAIL。跨重启限制的风险已按负责人决策保留。原 REV/INV/R4-G、历史证据缺口、OBS、MODEL_PARTIAL 和平台范围以原任务书为准。未做生产变更、原测试变更、仓库写入或后续阶段动作。交回 GPT-6.2 复核证据和裁决。全部交付文件的原始字节摘要见 [SHA256SUMS](SHA256SUMS)。
