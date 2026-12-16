# IF-CONTENT-P1-SIM · 首批 B/D 首日挂机体验交付报告

2026-12-16 Asia/Taipei · [任务书 v1.0](TASK-BD.md) · [方案 v0.1](SIM_SCOPE_REVIEW_V0.1.md) · [动态授权与状态](EVENTS.md)

**交付状态：BD_REWORK_REQUIRED**（确认实现问题；B 硬失败，D 按任务书 NOT_RUN；本报告只作自测交付，不构成通过）。

## 0. 结果先行

本批未获得可比较的 B/D 玩家体验数据。B 组 `bd-b-01` 在首个离线区间结算完成后、写入首份离线报告证据时因实现缺陷（BigInt 直接进入 JSON 序列化）硬失败，进程在第 3.3 秒（程序内）退出；按任务书"B 有硬失败或必要证据缺口即停止"，D 组 `bd-d-01` 未启动并标 NOT_RUN。失败运行的唯一模拟域已按规消耗，未重入、未换键、未重试。实现缺陷已修复为返工候选（类型检查与 11 项纯数据测试通过），但按"零重试/一次启动"边界未再运行，等待负责人就新的运行许可作出裁决。

### 0.1 B/D 玩家体验对照表（本批未产出）

| 指标 | B · bd-b-01（默认 STOP） | D · bd-d-01（SELL_NEW + FIRST_COLOR） | D−B |
|---|---|---|---|
| 全天实际有效作钓时间 | 未产出（FAIL，见 §4） | NOT_RUN | — |
| 有效挂机占比 | 未产出 | NOT_RUN | — |
| 离线暂停时间 | 未产出 | NOT_RUN | — |
| 离线额度外时间 | 未产出 | NOT_RUN | — |
| 12 小时回归玩家状态 | 未落盘（结算已发生、证据行写入前崩溃） | NOT_RUN | — |
| 24 小时回归玩家状态 | 未运行到 | NOT_RUN | — |
| 手动出售收入 | 未产出（首段前台手动卖鱼回执见 §4.3 观察） | NOT_RUN | — |
| 自动出售收入 | 不适用（STOP） | NOT_RUN | — |
| 其他现金收入 | 未产出 | NOT_RUN | — |
| 装备及解锁支出 | 未产出 | NOT_RUN | — |
| 最终金币余额 | 未产出 | NOT_RUN | — |
| 鱼护库存及估值 | 未产出 | NOT_RUN | — |
| 最终等级及经验 | 未产出 | NOT_RUN | — |
| 首次购买鱼竿时间 | 未产出 | NOT_RUN | — |
| 水库解锁情况 | 未产出 | NOT_RUN | — |
| 处理鱼护及恢复操作次数 | 未产出（首段前台命令计数见 §4.3） | NOT_RUN | — |

## 1. 接手与固定基线

- 接手时点：2026-12-16 14:51–14:56 +0800。工作区 `E:\idle-fishing-sim`，分支 `dev/if-content-p1-sim`，接手时 clean、upstream 同步 0/0、stash 0。
- 接手 HEAD：先核验到 `1cd5141695a13f5569cdbe12ac77b39e55f38b24`；复查发现远端已前进至 `743959577c7d81a9c6415028ccfa44bce3571fa9`（负责人 14:46:22 +0800 提交，新增 [BD_PROXY_HANDOFF.md](BD_PROXY_HANDOFF.md) 与 OWNER-BD-PROXY-AUTH-01 预授权事件，代理尚未切换、不改变本执行者职责）。核对单父链后 ff-only 快进，未回退、未覆盖。
- 任务书提交 `398e9000e1a5f2f9835c5ec8db8aea2b3b4e908a`，任务书 blob `cc70414b8e259fe953b7609062644b2853efee06` 与远端一致；398e900→1cd5141 增量仅 EVENTS.md。
- 固定基线核对一致：main `0aa69bb6def04c666a94092d2dec12091864bca7`、设计 C3 `9b63bef93b4f98ebf52b9bb509753ec1779ec2c4`、CONFIG 关闭 `025718fb204b07dab2bcfeeaeb6399b07c9edc16`、实验候选 `699846174aff8d575a96938cb094cefbbf226137`。远端共枚举 42 个 heads。
- 七项 SHA-256 实测全部与 [CP1_MANIFEST](../IF-CONTENT-P1-CONFIG/CP1_MANIFEST.md) 一致：identity `6e07f679…`、rules `ca1946f6…`、content `426914218…`、build-pack `1f20139f…`、config `7b81ee77…`、manifest `327448fb…`、validation `d15f6229…`；contentHash `c0c27879…` 在 loadPack 时复核。
- 交接记录事件 IF-CONTENT-P1-SIM-BD-EXEC-HANDOFF-01 已随提交 `f4ee9515b96f04c3638f4ed9e6de7b0f80cc0d71` 推送并独立读回。准备证据见 `evidence/bd/prep/`。

## 2. 实现与环境

- 实现白名单：新增 `apps/simulator/if-content-p1/bd/`（run.ts 唯一入口、manifest.json 固定输入清单、tsconfig.json 独立类型检查）、`tests/content/if-content-p1/sim/bd/bd.test.ts`、本目录报告与 `evidence/bd/`，仅追加 EVENTS.md。历史 S1/S2A/CP1、引擎、应用、契约、配置、根脚本、锁与依赖零改动（`06-whitelist-check.txt`）。
- 入口按任务书直接消费正式 `ApplicationApi`、未包装的 `createProductionFishingEngine`、原生 `ThreeSlotSaveRepository`、独立临时文件域（mkdtemp 独占目录、路径校验、文件级 SHA 记录）；虚拟 `ClockProvider` 与确定性 `IdentityProvider`（seed32=1）；固定日历 [0,360000)、[43200000,43560000)，其后 86400000 只结算；无广告端口、无后台手动操作、无唤醒插入、无额度变更。
- 实现候选（实际运行所用）：`c6404fd12e13133bd1bdc2ff7830c2a034cdb9cf`；run.ts sha256 `e21b205dc69feee3b28eb831fbf4d754466f3912f991e9ce4a16ba1583e1cb59`、manifest.json `ffd257449564d98512a4436f3b670d2d64a96b61bb4141a02917abd80887da97`、tsconfig.json `1369aad69387c1079110a200c6e06ed1810227c23d6c27cf1f5daa3f9ddf3177`、bd.test.ts `4826d13e9643027118240f10349fb27d91727eb5c1e0349f10dac3147ee3ffad`。远端读回与本地逐字节一致。
- 返工候选（修复 BigInt 证据序列化缺陷，未运行）：提交见 §8；修复为 `deltaNat` 显式十进制字符串 + 证据序列化 `bigintText` 兜底，测试新增守护用例（11/11 通过）。
- 实际执行模型：DeepSeek 4.1 Flash 1017（模型自述）；宿主 Windows 10.0.19045 x64；Git Bash；Node v24.20.0 / npm 11.4.2 / TypeScript 5.9.3（锁定）/ git 2.50.1。会话、实例 ID 与精确额度 UNKNOWN。
- 环境准备（一轮，命令实耗合计约 38.7 s，远低于 15 min 上限）：`npm ci` 6.9 s、`npm run build` 9.7 s、`npm run build:config` 6.8 s、`npm run build:application` 6.6 s、独立 `tsc --noEmit` 7.6 s、`node --test` 1.1 s，全部 exit=0（`evidence/bd/prep/03-prep-round.txt`）。开发迭代期间另有约 9 s 的 tsc/测试复核，一并如实计入。配置消费者检查：7 指纹一致、SIMULATOR 接受、RELEASE 注册以 `CFG_RELEASE_EXPERIMENT` 拒绝、唯一诊断 `CFG_WARN_EXPERIMENT_PACK`（WARNING，预期）——`04-config-consumer.txt`。纯数据正反测试 11/11（`05-static-tests.txt`），覆盖：合法/未知组、重复参数、清单变化、缺授权、既存输出拒绝；时间缺段/重复与毫秒级不守恒；收支差 1 金；30 条跨 10/页汇总与重复 ID；20+10 尾批；手锁/保护/零价排除；pending 单列；资格与现金不足不发购买命令；证据行 BigInt 序列化守护。

## 3. 运行结果

| 项 | B · bd-b-01 | D · bd-d-01 |
|---|---|---|
| 状态 | **FAIL（硬失败）** | **NOT_RUN** |
| 命令 | `node apps/simulator/if-content-p1/bd/run.ts --case B` | 未执行 |
| 退出码 | 1 | — |
| 进程墙钟 / 程序内 | 5132 ms / 3251 ms | — |
| 模拟域 | 1（已消耗，失败留存） | 0 |
| 证据 | 89,799 B（trace 89,377 B + summary + reservation + stdout/stderr + run-record） | 无 |
| 重试 | 0（未重入、未换键） | — |

B 失败前已完成的真实链路：新档 initialize（RUNNING、等级 1、0 金、30 格、STOP、replenish 关闭、IDLE）→ 首次登录决策 START → 6 分钟前台（1 s tick、按公开状态整理/出售）→ onHide（边界 360000）→ 后台 11.9 h → `onShow` 真实结算 → 按 startedAt/endedAt/deadline/额度档配对到离线报告并通过现金闭合断言 → **在写入首份离线报告证据行时因 `cross` 差值携带原始 BigInt 崩溃**。离线报告的 acc、暂停码等核心数据未能落盘，构成必要证据缺口。

## 4. BD01～BD06 逐项状态

| 编号 | 状态 | 依据 |
|---|---|---|
| BD01 身份和范围 | **部分通过 / 整体不成立** | 固定候选、七指纹、依赖锁、独占域、配置正反、白名单、静态检查全部通过；B 新档断言符合 §3（initialize 快照已落盘）。D 组身份未验证（NOT_RUN）。按"任一不符停止"原则不作 PASS。 |
| BD02 时间 | **FAIL** | B 第一段 onShow 结算发生且报告对象通过边界/额度断言，但证据行未落盘；逐段 `fishingMs+pausedMs+lostMs=42840000` 与全天守恒总校验未执行到。属"必要证据缺口即阻塞"。 |
| BD03 仓储与恢复 | NOT_RUN | B 未到达 12 h 回归整理；D 未运行。 |
| BD04 经济与成长 | NOT_RUN | 首段离线现金闭合已在内存通过校验但数据未落盘；其余未验证。 |
| BD05 保存和邻例 | NOT_RUN | 未到达终点封存。 |
| BD06 交付 | **不完整** | 本报告与证据索引齐备，但核心对照数据缺失，按 BD_REWORK_REQUIRED 交付。 |

### 4.1 失败前可复核的观察（不构成玩家结论）

- 首捕 34 s（现实时间，前台第一段）、6 分钟前台内到 2 级（298 s）；与 S1 参照（首捕 P50≤60 s、首升 3–5 min）方向一致。
- 默认 STOP 下首段前台共 10 条命令回执：START ×1、手动批售 ×8（单条 1 金/批）、其余 1 条为末次 tick 后的决策；仓内未满、无暂停。
- 单条售价 1 金（首段草鱼/鲫鱼类普通鱼），与"首购溪流竿 160 金"的距离仍然很远——仅为链路观察，不能外推首日经济。
- 失败运行临时域保留在 `C:\Users\WANGWENJIE10\AppData\Local\Temp\ifp1-bd-mFGGkp`（不提交）；按"失败留存"未删除。

## 5. 预算账（如实）

| 项 | 上限 | 实际 |
|---|---|---|
| 准备命令实耗 | ≤15 min，一轮 | ~38.7 s（六条命令）+ ~9 s 开发迭代复核 |
| B 启动 | 1 次、≤300 s、1 域 | 1 次、5.1 s 墙钟、1 域（失败消耗） |
| D 启动 | 1 次、≤300 s、1 域 | 0 次（NOT_RUN） |
| 运行合计 | ≤600 s | 5.1 s |
| 本批新增证据 | ≤64 MiB（B/D ≤24 MiB，准备与交付 ≤16 MiB） | 约 0.15 MiB |
| 自动重试 / 额外域 | 0 / 0 | 0 / 0 |

CP1 预算未触碰；历史 UNKNOWN、NOT_RUN、预留与账本原样保留。

## 6. 实际发现的问题

- **BD-ISSUE-01（阻塞，已定位并修复，未运行验证）**：证据写入器把 `BigInt` 差值直接放入 `offline-report.cross`，`JSON.stringify` 抛 `TypeError: Do not know how to serialize a BigInt`，导致 B 在首段离线报告落盘时崩溃。影响：B 硬失败、D NOT_RUN、首批对照数据未产出。修复：`deltaNat()` 统一输出十进制字符串，证据序列化加 `bigintText` 兜底；纯数据测试新增守护用例。修复后类型检查与 11/11 测试通过，但按"零重试/一次启动"边界未再运行。
- **BD-OBS-01**：失败运行的日志显示离线结算、报告配对、额度档与现金闭合在引擎/应用层工作正常，缺陷仅在工具自身的证据序列化层——工具链路本身接近可用，修复面小。
- **BD-OBS-02**：验收检查器（时间守恒、现金闭合、分页去重、批上限、手锁/保护排除、购买资格）已由纯数据测试覆盖，但真实路径仅验证到第一段结算，未覆盖面见 BD02–06。

## 7. 证据索引（`evidence/bd/`）

| 路径 | 内容 | SHA-256 |
|---|---|---|
| prep/00-remote-heads.txt | 42 远端 heads 原始快照 | 见文件 |
| prep/01-handover-check.txt | 接手核验（工作区/分支/增量/任务书 blob） | 见文件 |
| prep/02-remote-drift.txt | 1cd5141→7439595 增量核验 | 见文件 |
| prep/03-prep-round.txt | 六条准备命令、退出码、耗时 | 见文件 |
| prep/04-config-consumer.txt | SIMULATOR 接受 / RELEASE 拒绝正反 | 见文件 |
| prep/05-static-tests.txt | 11 项纯数据测试输出 | 见文件 |
| prep/06-whitelist-check.txt | 白名单差异 | 见文件 |
| bd-b-01/trace.jsonl | B 失败前全部证据行（89,377 B） | `sha256` 见 summary.json |
| bd-b-01/summary.json | B 状态 FAIL、耗时、字节 | 见文件 |
| bd-b-01/reservation.json | 独占预约（manifest 哈希、授权事件） | 见文件 |
| bd-b-01/stdout.txt / stderr.txt | 原始输出与失败栈 | 见文件 |
| bd-b-01/run-record.txt | 失败点、现场与重跑政策 | 见文件 |

## 8. 交接与恢复（PM-002 §5 口径）

- 已完成：接手归档；实现与准备检查；候选 c6404fd 推送读回；B 一次真实运行（失败）；失败证据固化；实现缺陷修复（返工候选，类型检查+测试通过）。
- 未完成：B 的第二次启动（需新授权与新的唯一域）；D 的首次启动；BD02–05 全部真实证据；BD_REPORT 的玩家对照数据。
- **不可重跑键**：`bd-b-01`（域已消耗，禁止重入或换键重建）；实现修复后运行须使用新的运行键并事先获负责人放行。
- 剩余门禁：主控预审 → 负责人裁决（接受返工并授予新的 B/D 运行许可，或另行安排）；独立审核仍 UNASSIGNED。
- 本报告提交 SHA 以随后远端查询为准，不自引用。
