# IF-CONTENT-P1-CONFIG · CP1 实验配置生成与真实校验（正式任务书）
日期 2026-12-15 Asia/Taipei；授权事件 OWNER-CP0-CLOSE-CP1-AUTH-01（见 EVENTS.md）。原 TASK.md 继续作为唯一专项入口及 CP0 历史任务书，本文件为 CP1 专项续篇。L1 隔离实验配置，不接线、不发行。

## 1. 基线、角色、门禁
- 固定 CP0 接手父基线 d1b8bd677e4a90d546a807b747a9d432f87617b9；本次主控仅归档 TASK-CP1.md 与追加 EVENTS.md，实际接手 HEAD 为经独立核验的归档提交；不得 reset 回父基线或混入他人提交。main 3c5e8c3dd9bd3ccee3f6b9d82e9da145923b0836；技术 7a634657e3d404ecef0137f70910b3de1aa7eea5；设计 7e081c66757fc69a4359785bce5cf7a5f3f8c63e v0.24；其他固定依赖见 TASK.md，不合并设计树。保留 BE-010 暂停及 ISS-005 PRODUCTION_UNBOUND。
- DeepSeek 4.1 Flash 1017 延续唯一事务执行者，负责按批准映射生成实验配置、最小打包工具、真实 SIMULATOR 校验、证据与 Git；GPT-6.2 主控负责复杂裁决和短归档以免额外交接，独审 UNASSIGNED。实际新会话宿主/子档/额度 UNKNOWN，接手时实报；不自行换模型。主控不并行写入。公司电脑 E:\idle-fishing-content 独立工作区；只读核对 origin、完整远端 heads、当前分支、HEAD、upstream、ahead/behind、clean、stash；缺目录允许独立克隆；仅 clean 且可快进时同步，其他工作区不得碰。核对 main PROJECT_CONTEXT、AGENTS、状态/计划/决策/问题、PM-002 §5、PM-004、TASK.md、EVENTS.md、本文件及固定材料。
- 当次负责人明确未同步清单（NONE 或具体项）及实际平台选型确认尚未取得；本次授权归档不替代接手确认。未满足仅只读；取得后追加接手声明、正常提交推送并独立读回才开始。具体基线、证据、已完成/未完成、权限、模型及独立性见事件。

## 2. 裁决与生成输入（优先级：本节修正 > v0.24 最新裁决 > CP0 MAPPING/ID_REGISTER）
- CP0 正式关闭（阶段接受，非独审或发行 PASS）；不整轮返工。GAP-01 批准 ID_AND_RESOURCE_REGISTER.md 稳定 ID/nameKey/标签/diet/引用/派生规则，普通色例外如下。保持每鱼 colorId=normal，正常价格/XP/权重等规则不变，每物种独立普通色 assetKey；本次主控规定机械命名 asset.color.<物种短码>.normal（12 个独立键，短码取登记册 §2），不更改特殊四键、不改 colorLuck 的 normal ID、不产出图片。原对话精确键字面未恢复，此为本次任务制定的工程命名规则，不冒称历史原文；发现既有已批准不同字面/冲突即停止报告。
- GAP-02 schemaVersion=1, configVersion=ifp1.config.0.1.0, engineVersion=engine.v0.3, contentPackId=pack.ifp1.core, experiment=true（config 与 manifest 一致），enabledFeatures=[]，省略 legacyRulesetVersion。engineVersion 是既有公式/语义口径，非新增支持列表；新版本及 pack ID 与旧开发夹具隔离。不生成任何 experiment=false 包，不使用 RELEASE 校验本轮，不复用旧开发身份。不得用同三元组替换已经存在的不同内容。
- GAP-03 world.anchorRealMs=0, anchorGameMs=0, speed=12，实验初值非发行冻结。
- GAP-15 pity.sunk.rod.eligible 明确 ALL[CURRENT_REGION=region.reservoir, OUTCOME=SUCCESS, NOT EQUIPMENT_OWNED=rod.sunk]，与沉湖 EXTRA 事件相同地区/成功/未拥有约束；不改事件概率、曲线、计数实现，运行行为后续验证。
- GAP-14 共享 weather.main（地区状态仍独立）；GAP-16 传承竹竿不设 duplicateRewardId，沉湖重复转换50金币不变；GAP-12/17/18 保留原披露，默认 STOP/不自动售补由运行时承载，禁止新增配置字段。GAP-04/05/06 现实重量、生态保护/钓法、体色依据 EVIDENCE_GAP，不伪造、不关闭，实验采用批准待验证初值；正式候选前须处理。GAP-07 ISS-006 及捕获/概率/成长经济留 SIM/IF-002；GAP-08/09 运行期及广告拒绝待后续授权；GAP-10 迁移另案；GAP-11 资源未制作/P2 阻断；GAP-13 本轮仅真实 SIMULATOR 配置校验，CP2 全量验证未执行。原始 CP0 四份报告保持不变，矛盾以本节明确修正为准，其他无法确定的必填项/实质业务决定停止请主控裁决。

## 3. 唯一写入范围及具体交付
- 仅新增实验专属源目录 config/rules/if-content-p1/ 与 config/content/if-content-p1/，实验产物 config/scenarios/if-content-p1/（均不得覆盖现存路径、不得写入正式默认装配）；tools/if-content-p1/pack/ 最小生成/打包/校验工具；reports/content/IF-CONTENT-P1-CONFIG/CP1_REPORT.md、CP1_MANIFEST.md、evidence/cp1/、EVENTS.md 追加。若与现存结构/所有权冲突停止，禁止自行扩大白名单；不得创建 CP2 测试或修改旧 fixture。所有配置路径须显式隔离、标记实验、无生产装配引用。
- 全部22集合严格依 v0.24、C2.1、CP0映射和本节裁决，源与规范 JSON、manifest（22 摘要 UTF-16 排序、真实 count/hash、contentHash）均可重现。12鱼/2图/9位置/65非零种群/19地区-物种组合、6普通+2特殊竿/4线/7饵/10成就/3事件/14商店/13奖励及容量链；六档连续整数克、零权禁档及R5青鱼RECORD=0；C2.1初值、初始P1/竹竿/基础线饵/0金币、30格/1缸、广告休眠、空 cosmetics/discoveries、条件树和引用逐字段对照。不可照抄旧夹具数值填缺口。
- 复用固定版本 @idle-fishing/game-config 的真实 canonical/hash、computeCollectionDigests、ConfigApi/validateConfig 实际入口，严格 JSON 读取并指定 usage=SIMULATOR，验证最终实际字节并报告 diagnostics、真实返回/快照、ERROR=0、实验警告实际结果；不得以人工推演/自写近似 validator/篡改 diagnostics 代替。核对实际导出、命令与依赖，使用固定锁文件；仅允许必要 npm ci（确有缺依赖、锁文件不变）、npm run build:contracts、npm run typecheck:config、npm run build:config 及本轮打包和真实校验命令；不得执行 CP2 的 verify:be001 全量回归或其他业务测试/长期模拟。工具链版本、命令、退出码、实际输出/耗时留档。无需改根脚本/锁；若必须则停止。
- 两次隔离生成（同一输入、同一版本），核对所有源与产物 SHA-256、规范 JSON/22摘要/总哈希逐字节一致；仅 CP1 的确定性打包复现，不执行 CP2 负向矩阵或 RELEASE。记录版本、源路径/哈希、产物路径/哈希、工具入口与可复跑命令、完整 diagnostics、逐项覆盖矩阵、失败及留存缺口。CP1_MANIFEST.md 为证据索引非第二授权台账；CP1_REPORT.md 简明可恢复。
- 禁止 packages/**、apps/**、docs/**、根构建/锁/CI、其他专项/工作区、原 CP0 报告、正式配置/旧fixture、真实/已保留存档；不改核心、公共契约、验证器、UI/图像/交互、广告SDK，不生成非实验正式发布包，不进行客户端/生产装配、CP2/CP3/长期模拟/BE-010、正式独审、冻结、合并、tag。

## 4. 验收、检查点、停止
- C1-01 固定基线和接手门禁、工作区及所有权；C1-02 全部22集合及裁决一致性/ID引用；C1-03 manifest/version/实验隔离/真实 canonical/hash；C1-04 实际 SIMULATOR 校验无 ERROR 且真实结果证据；C1-05 双次生成可重现及输入输出清单；C1-06 保护路径零差异、CP0历史不改、所有必要记录正常单父提交并 push 授权分支，独立 git ls-remote --heads origin 和 fetch 后实际远端文件读回。全部 PASS 才可 C1_REVIEW_READY（仅 CP1 候选送主控）；失败保留 FAIL/BLOCKED/NOT_RUN，不宣称 CP2、正式配置、运行验证、发行通过。报告当前候选完整 SHA 与实际远端 HEAD（自身 SHA 不自引用）。
- 检查点 H0 接手声明；H1 配置源/工具；H2 实验产物/真实校验与报告。每个关键点提交 Git、正常非 force push、远端核验、追加 EVENTS 保存已完成/未完成/实际命令与证据/角色额度；避免无意义机械提交。禁止 amend/rebase/force、merge/tag。基线漂移、非预期工作区/冲突、需要自主业务决定/核心变更/验证器改动、实际失败需逻辑分析、资产/存档/发行风险、额度不足即停止受影响动作、留档报告；无法同步 GITHUB_SYNC_PENDING 不越门禁。CP1 完成即停，CP2 需另行批准。公司电脑执行者直接读取本地目录及 GitHub，不制作离线包。
