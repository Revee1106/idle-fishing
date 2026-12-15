# IF-CONTENT-P1-CONFIG · CP2-B 报告（CP2B_REPORT）

- 状态：**本地全部必验通过；最终状态以 K3 推送与独立远端读回后的同步回执为准**（完成前不宣称 CP2B_REVIEW_READY）。
- 任务：IF-CONTENT-P1-CONFIG · CP2-B 有限 L2 关键运行语义验证（TASK-CP2B.md；B01–B10 / K0–K3）。
- 性质：配置 + **有限运行语义**验证。覆盖矩阵所列场景；**不代表**长期概率/经济、全 9 钓位实际可捕获性、完整离线一致性、迁移、真实平台存储/真机、广告正向收益或发行通过。CP2 整体未关闭；CP2-B 通过不自动启动 CP3。

## 1. 执行身份

| 项 | 值 |
|---|---|
| 模型 | DeepSeek 4.1 Flash 1017（负责人当次确认选型符合；子档不可自省 = UNKNOWN） |
| 宿主 | Qoder Desktop 公司电脑（QoderCN，实例 UNKNOWN）；额度快照 UNKNOWN |
| 角色 | CP2-B 唯一事务执行者；实现者，不能自审 |
| 主控/独审 | GPT-6.2 主控预审；独审 UNASSIGNED |
| 工具链 | node v24.20.0 / npm 11.4.2；固定锁 npm ci；构建 build:contracts/build:config/build(core)/build:application/typecheck:config 全部 EXIT=0 |

## 2. 固定基线

接手时远端 HEAD `c999ea1744d92753dff14ad5cc85105a63f5a82c`（= 任务书）；负责人固定接手父基线 `7480e7de…`（= c999ea17 父提交）；CP2-A 交付 `0a53951b…` / K2 `6e1d66a6…`；CP1 产物 `69984617…` / 回执 `9b4940df…`；main `3c5e8c3…`（未变）；技术 `7a634657…`；设计 `7e081c66…`（v0.24）；contentHash `c0c27879…`；固定 configVersion=ifp1.config.0.1.0 / engine.v0.3 / schemaVersion=1 / experiment=true。

## 3. 工作区

`E:\idle-fishing-content`：接手 clean、HEAD 0a53951；`merge --ff-only` 快进至 c999ea17；最终 ahead/behind 0/0、clean、无 stash；未触碰其他工作区。

## 4. 检查点与同步

| 检查点 | 提交 | 远端核验 |
|---|---|---|
| K0 接手声明 | `834552e431b716e267de21a93ea8a0f82e8f5cde` | ls-remote = 834552e；EVENTS/证据读回一致 |
| K1 B01/B02/B09 | `8c4e2f11df688264d2b5fc72a4e13cd295a0ba23` | ls-remote = 8c4e2f1；测试与 B02 diag 读回一致 |
| K2 B03–B06 | `1eacf6fc149e4cfac5d350bc599449f0597c211d` | ls-remote = 1eacf6f；B03 diag/whitebox.ts 读回一致 |
| K3 B07/B08/B10 | 本提交（SHA 以外部 ls-remote 为准，见同步回执） | 推送后独立核验（回执记录） |

## 5. B01–B10 验收摘要

- **B01** 固定包 SIMULATOR 装配：ok、0 ERROR、唯一 CFG_WARN_EXPERIMENT_PACK；真实 resolver 注册+激活；生产引擎四入口；RELEASE 拒绝引用 CP2-A 真实证据（REUSED_EVIDENCE）。
- **B02** 初始可玩 E2E：初始 0 金币/1 级/竹竿/尼龙/免费饵/P1/30 格/1 缸位、STOP/补货关闭/无自动售；seed 89 第 1 次尝试、模拟 30413ms 获真实 SUCCESS（鲫 107g NORMAL normal，XP 15，首捕 +5 金币，ach.first.catch claim，档案入库）；免费饵零购买/零库存消耗/零 baitUsed；无广告请求；STOP 后 120s 无新尝试。
- **B03** 沉湖保底（真实 settleAttempt）：先判再增 n=300 vs 301、同一合法 cast（luck=10）与同一构造 U（p300=0.001111111≤U=0.001113333<p301=0.001115556）：n=300 未命中且恰 +1 至 301；n=301 命中 → rod.sunk 一次、pity→0、claim `["event","loot.sunkrod.v1"]`、档案 important/acquired 关联；池塘/物理通过失败/空竿/已拥有均不累计且不消费 EXTRA 流；同 attempt 重放 STALE_COMMAND；命中后不再重复、无 50 金币。50 金币防御性转换在 claim 守卫下正常路径不可达 → NOT_RUN（配置保留）。
- **B04** 成就现场条件：竹竿挑战 1000g 边界授予 heritage 一次；999g/真实购得 rod.stream/另一鱼种/非成功均不授予。四种特殊体色均合法授予；normal 与非成功不授；60 金币 ACHIEVEMENT 分录恰一条且跨色不重复；firstColor XP claim 键实测。
- **B05** 事件：钱袋真实 BEFORE_DRAW 命中（构造 U=0.00277778<p=0.00555556）→REPLACEMENT 恢复工作量、+20 金币一次、无鱼/档案/纪录/成功计数/捕获 XP/claimKey；重放拒绝；第二次命中再 +20；高 U 未命中。环境：共享 weather.main、地区状态独立推进/保留、active 事件限定挂载范围。
- **B06** 原子性：成功结算桶（输入、鱼/档案、奖励、所有权、claim、pity、RNG、ledger 余额链、watermark、mustCommit）全部一致；应用层真实推进至 mustCommit 后注入 FAILED → SAVE_IO/FROZEN，durable 无部分提交、确认修订不动、端口收到完整候选；无注入对照 COMMITTED（金币 5、结算入档、READY）。
- **B07** 广告休眠：无 coordinator 五类目标全部 AD_UNAVAILABLE；探针 coordinator 下 SPEED→AD_UNAVAILABLE、EXTENSION→AD_LIMIT、RESET(无点)→AD_UNAVAILABLE、(真实分配点后)→AD_LIMIT、BAIT→AD_UNAVAILABLE、真实零广告收益离线报告 GOLD→AD_UNAVAILABLE；beginAd 调用 0；无金币/经验/点数/饵库存/离线扩展/加速/领取标记副作用（拒绝命令的回执/revision 推进按契约允许）。
- **B08** 有限隔离保存恢复（ThreeSlotSaveRepository，SIMULATOR）：沉湖未命中 pity=301、命中态（竿/claim/档案/pity=0）、传承成就态 三份状态均通过真实存档校验 COMMITTED→新实例 load VALID，字段还原；恢复后合法结算不复重、无 50 金币；多次 commit/load 持久化正确；仅隔离 OS 临时目录（cp2b-save-*），用后清理自建目录。
- **B09** CP2A-OBS-02 补充：仅 tank.medium.maxWeightG=499 重封印 → CFG10_TANK_DOWNGRADE@/config/tanks/tank.medium/upgradeFromIds、无哈希噪声；原 3000g 正向 ok。
- **B10** 最终完整复跑 run04：**tests=13 pass=13 fail=0 skipped=0 EXIT=0**；受保护路径零差异；CP1 三源三产物+工具指纹不变；CP2-A 历史零差异；证据 SHA-256 清单见 10-sha256-index.txt。

## 6. 实际 E2E 运行结果

| 场景 | 种子/时钟 | 结果 |
|---|---|---|
| 初始首捕 | seed 89、锚点 0、1 次尝试、模拟 30413ms | SUCCESS 鲫 107g；XP 15；+5 金币；ach.first.catch |
| 钱袋命中 | seed 89、构造首抽 U=0.00277778 | REPLACEMENT；+20 金币；恢复 8000ms；重放 STALE_COMMAND |
| 钱袋再命中 | 同种子、另一次尝试 | REPLACEMENT；EVENT 20 分录共 2 |
| 环境推进 | pond 20min + reservoir 5min 实推进 | 共享档案、地区独立、pond 状态保留 |
| GOLD 拒绝 | 真实持久化离线 30min → 报告 adEligibleGold '0' | BEGIN_AD GOLD → AD_UNAVAILABLE；beginAd 0 |

## 7. 沉湖先判再增与奖励去重

- 阈值由冻结公式（base 0.001 × luck A/(A+K)=10/90 × 曲线 1.0/1.004）计算，U 由 xoshiro128** 可控词构造并经真实 randomApi 预读核对；n=300/301 同 U 对照证明"先判再增"。
- 命中后 claim 与所有权双守卫：后续合法成功不再发竿、不再得 50 金币、不再消耗 EXTRA 流；重放同 attempt 拒绝。

## 8. 成就现场条件

- 竹竿挑战严格依赖实际捕获现场（锁定 cast 的 rod、FISH_SPECIES、FISH_WEIGHT≥1000、SUCCESS），历史纪录或当前选竿不能替代；1000g 边界真实可捕获（竹竿 18N 下鲤鱼 1000g 峰值约 7.6N）。
- 特殊体色：四色均经真实条件与结算；60 金币奖励一次；捕获 XP/其他成就与目标奖励按 claim/ledger 分项核对，不以总差额冒充。

## 9. 钱袋及结算原子性

- 钱袋非一次性（无 claimKey），同 attempt 重放拒绝，跨 attempt 可再得；不产生鱼/档案/纪录/成功计数/捕获 XP。
- 结算桶与持久化 FAILED 注入均证明不半提交；失败候选完整暴露给端口但从未被宣布为已确认。

## 10. 广告休眠

- 能力与业务双层门禁按真实契约区分 AD_UNAVAILABLE/AD_LIMIT；零配额、speedMultiplier=1、goldRate=0 生效；无平台调用、无请求/序号/收益/领取变化；拒绝命令合法回执不算状态破坏。

## 11. 真实隔离保存恢复

- 三份状态通过真实 validateSaveStateWithIdentity 路径（repository commit 内）；WHITEBOX 前置均按冻结契约构造并记录出处，未修改校验字段/存档字节/历史身份；未触碰真实存档；未做迁移/崩溃矩阵。

## 12. 鱼缸单体上限补充对照

B09 完成 CP2A-OBS-02 建议的独立反例（仅降低 maxWeightG）与合法对照。

## 13. 测试数量与耗时

- 最终完整复跑 run04：13 个测试全过（EXIT=0），测试阶段约 3.1s；历史迭代 run01（3/3）、run02/run02b/run02c（K2 修正过程）、run03（K3 迭代）原始失败与通过记录全部保留，未删除、未覆盖。
- 矩阵行数与 diag 文件数量不计为独立测试数量。

## 14. 指纹与历史保护

CP1 三源（6e07f679…/ca1946f6…/426914218…）、三产物（7b81ee77…/327448fb…/d15f6229…）、工具（1f20139f…）未变；config/tools/packages/apps/docs/tests/backend/根构建/锁/CI 相对 c999ea17 零差异；CP0/CP1/CP2-A 报告与证据未修改（证据 09）。

## 15. 失败、观察与未完成

- 必验失败：无。
- 迭代留痕：B03/B04/B05/B06/B07 的脚本表述错误（幸运公式 A/(A+K)、环境键 JSON 组合键、advance mustCommit 提前返回、settleAttempt 以 Result 返回、reports 分页、diag 防覆盖等）均在白名单按固定契约修正，原始失败保留于 run 目录。
- 保留：CP1-OBS-01~03、CP2A-OBS-01~03 原文保留；GAP-04/05/06 资料缺口、GAP-07/08/09/13 运行/模拟项、GAP-10/11/12、ISS-005/ISS-006、PRODUCTION_UNBOUND、BE-010 暂停全部保留。
- NOT_RUN：真实广告回调/领取/正向收益、正常路径 50 金币重复转换（不可达）、全 9 钓位实际可捕获性、长期概率/经济、完整离线一致性、迁移/崩溃矩阵、真机与微信平台存储；CP1-OBS-02 历史日志缺口为 EVIDENCE_GAP（CP2-A B09 已补独立对照）。

## 16. 候选、远端与待同步

- 固定实验产物候选 `699846174aff8d575a96938cb094cefbbf226137`（只读，未变更）；K0 `834552e4…`、K1 `8c4e2f11…`、K2 `1eacf6fc…`；K3 提交 SHA 与实际远端 HEAD 以外部 ls-remote + fetch 读回为准（回执事件记录）。
- 待同步项：NONE（K3 提交经推送并读回后由同步回执确认）。

## 17. 下一道门禁

GPT-6.2 主控预审 → 负责人裁决。CP2-B 通过不代表 CP2 整体关闭；CP3、SIM、P2、BE-010、正式独审、冻结、main 合并、tag 均未授权，需分别明确授权。
