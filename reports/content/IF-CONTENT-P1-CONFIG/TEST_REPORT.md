# IF-CONTENT-P1-CONFIG · 实验配置测试报告（TEST_REPORT）

- 性质：**引用真实历史测试证据**的汇总报告；CP3 不重新运行任何测试、构建、打包或模拟。每条证据均指向既有提交/报告/原始日志。
- 不得把矩阵行数、诊断文件数量或复跑结果累加为"新增独立测试数量"；下列各套件按历史实际运行分别记数。
- 标签口径：E2E（真实初始化/合法命令/真实推进与结算）；E2E_WITH_CONTROLLED_RNG（真实推进+受控随机输入）；WHITEBOX（合法可追踪的白盒前置/终态）；REUSED_EVIDENCE；NOT_RUN；EVIDENCE_GAP。合法白盒终态**不是**自然随机捕获，也不证明长期频率。

## 1. CP1（commit `699846174…`，回执 `9b4940df…`）

- 真实 `validateConfig(JSON_TEXT, 'SIMULATOR')`：**ok=true、ERROR=0、WARNING=1**（唯一 `CFG_WARN_EXPERIMENT_PACK`，预期）；contentHash=c0c27879…。
- 双次隔离生成：config.json/manifest.json/validation-report.json **逐字节一致**（cmp IDENTICAL）。
- 证据：evidence/cp1/03-pack-run1.txt、04-reproducibility.txt、repro-run2/*（本次 CP3 已逐项复核字节哈希）。

## 2. CP2-A（交付 `0a53951b…`，K2 `6e1d66a6…`）

- 专项套件：`node --test … cp2-a.test.mjs` → **23/23 PASS**（含 A01–A10 全部子用例）。
- A01–A12：A01 固定包正向；A02 RELEASE 拒绝 + resolver 拒绝注册；A03 严格解析/哈希完整性；A04 字段引用 + tanks spaceUnits 数字/字符串对照；A05 容量链/成就/鱼缸；A06 初始免费路径；A07 六档/普通色/资源键；A08 事件/条件/保底（含设计断言）；A09 全局边界（含 STAGE_WORK/WAIT_RATE/SUSTAIN 认证负向）；A10 resolver 生命周期；A11 `npm run verify:be001` **199/199**（EXIT=0，wall 59.45s）；A12 三产物复现**逐字节一致**。
- CFG01–CFG10：每项均有本包真实正向 + 至少一项实际语义负向（映射见 CP2A_MATRIX.md）。
- **修正旧报告过度表述（主控复审口径）**：CP2-A 矩阵实际 **NOT_RUN 为六行**（非三行）。
- 证据：evidence/cp2-a/03-k1-node-test-final.txt、04-k2-a11-verify-be001.txt、05-k2-a12-repro.txt、diags/*（本次 CP3 逐项复核 150 条字节哈希）。

## 3. CP2-B（交付 `b15a5567…`，K3 `8112286a…`）

- 13/13：`CP2B_RUN=run04 node --test … cp2-b.test.ts` → **tests=13 pass=13 fail=0 EXIT=0**。
- B01 装配（SIMULATOR ok + RELEASE 引用 CP2-A 证据）；B02 seed89 真实首捕（鲫 107g、30413ms、XP15、+5 金币、停钓无新尝试）；B03 沉湖 300/301 阈值判别（同 cast 同 U）与资格门禁；B05 钱袋真实 BEFORE_DRAW 命中/重放/再命中、环境推进；B06 结算桶 + FAILED 注入无部分提交；B07 广告能力/业务拒绝 beginAd=0；B08 三状态真实仓储 COMMITTED/VALID；B09 CFG10_TANK_DOWNGRADE 补 CP2A-OBS-02。
- **已知缺陷（已被 R1 取代）**：原 B04 对 albino.snakehead / gold.snakehead 使用 `pondReady` 默认 **bait.free**（固定偏好 0）——白盒乌鳢终态对当前饵实际不可达；该两用例**不因 13/13 复跑重新生效**，其验收依据由 CP2-B-R1 R01 的合法虫饵证据替代（F01 已于负责人裁决 CLOSED）。
- 证据：evidence/cp2-b/run04/final-node-test.txt、run01–run04 diags（本次 CP3 逐项复核 59 条字节哈希）。

## 4. CP2-B-R1（交付 `4d379eca…`，R1C3 `0cf9028a…`）

- **两套统计分别成立**：R1 新增 `R1_RUN=run05 node --test … cp2-b-r1.test.ts` → **12/12**；原 13 测试独立复跑 `CP2B_RUN=r1-replay-01` → **13/13**。两者不重复计数、不累加为 25 条新 E2E。
- R01（F01 关闭依据）：真实传播负向（免费饵下 pop.p1.wulie 不在真实 distribution 候选）+ 四色各自**真实首捕资金→BUY 虫饵→真实切选/开竿（单次扣饵）→WAITING 锁定 cast 的真实候选/grade/color 正权重正概率→同一 attempt 白盒终态→真实 settleAttempt**；两乌鳢色独立 diag；60 金币为固定成就奖励。
- R02（F02）：真实 `randomApi.next` 副本预读，结算后整份 streams 与"仅 personal-event 推进一次"精确一致（其余流逐词不变）；n=300→301 / n=301 命中归 0；资格外零消耗。
- R03（F02）：切竿触发冻结取消语义（源码引用），旧 attempt 不可结算、新 cast 锁新竿；历史纪录不替代现场（999g/另鱼均不授）。旧"锁定竿≠当前竿成功终态"经合法命令不可达（记录，不伪造）。
- R04（F02）：真实 GameApplication + 生产引擎 + MemorySave；明确 FAILED→SAVE_IO/FROZEN、confirmedFloor=确认修订、durable 零变化；COMMITTED 对照。
- R05（F02）：五类广告拒绝逐命令、完整业务切片前后全等；分点 RESET→AD_LIMIT；真实持久化离线零收益报告双层读回；beginAd=0。
- R06（F02）：三独立域首次 COMMITTED 后**新仓储实例** load VALID；miss 301→302 二次读回；hit 恢复后再捕不重复/无 50；heritage 恢复后再次 1000g 竹竿挑战竿/成就/claim 唯一、无新获取关联。
- R07（F02/OBS-02）：首捕 +5 为独立 ACHIEVEMENT 分录；钱袋受控 RNG 实际观察锁定 `work.required=4000×10^6=4×10^9` 微毫秒、`work.done=44×10^6`、`stageActiveMs=44`、整次尝试 `activeElapsedMs=25000`；**恢复工作量 4×10^9 ≠ 整次尝试耗时**（旧 8000ms 口径与"4×10^6 微毫秒"笔误均以本报告为准，旧报告未改）。
- 证据：evidence/cp2-b/r1/run05/final-node-test.txt、r1-replay-01/node-test.txt、run01–run05 diags、original-recovered/*（本次 CP3 逐项复核 71 条字节哈希）。

## 5. 主控复审修正项（全部按最终口径记录）

1. CP2-A 实际 NOT_RUN 为**六行**（非三行）。
2. 原 B04 非法乌鳢前置**不因 13/13 复跑自动有效**，由 R01 新证据取代。
3. R1 **并非**四色均独立断言精确 60 金币分录（pale/两乌鳢未分别 assert sixtyCount）；固定成就奖励为 60 且 gold.crucian 与跨色用例明确检查单条。
4. R02 EMPTY 对照**沿用原 13 套件证据**（R1 未独立重验）。
5. R04 **非所有公开字段逐项断言**（实际明确比较 gold、confirmedFloor、durable 全等）。
6. R05 **未显式断言 expiry 比较及真实 GOLD 过滤行**（diag 提供未过期值；持久切片与拒绝核心成立）。
7. R06 沉湖命中态**第二次 COMMITTED 后的再次 load 为 NOT_RUN**（报告此前"均二次读回"为过度表述，以本报告更正）。
8. R07 报告的 craftedU=0.394558… 为**结算后**预读值，不能作为命中前 U；真实受控命中与锁定事实仍有效（原 CP2-B 真实命中 U=0.00277778…）。
9. 钱袋恢复工作量为 **4000×10^6=4×10^9 微毫秒**，不是整次尝试耗时。
10. B09 已完成 CP2A-OBS-02 所需补充验证，历史观察保留。

## 6. 严格未验证（NOT_RUN / EVIDENCE_GAP 保留，不得当作通过）

- NOT_RUN：MOVE_FISH 运行期拒超限、随机零档实际不可复活（频率）、全 9 钓位及全装备组合实际可捕获性（ISS-006/SIM）、长期概率/经济/收藏周期、完整离线一致性、存档迁移/崩溃/并发/真机、真实广告回调/领取/正向收益、50 金币正常路径重复转换（claim 守卫下不可达）、hit 二次 commit 后 load、R02 EMPTY 独立重验。
- EVIDENCE_GAP：完整历史原始终端转录（仅 8 份 tail 片段已恢复：6 份 CP2-B、2 份 R1）；历史检查点瞬时 push/ls-remote stdout 未全部独立留存；时间元数据核验限制。
- 本报告不声称任何上述未验证项通过；全部历史日志命令/退出码/结果以各阶段报告与 evidence 路径为准（逐字节哈希复核见 CP3_DELIVERY_INDEX.md）。
