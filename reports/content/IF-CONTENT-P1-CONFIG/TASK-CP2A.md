# IF-CONTENT-P1-CONFIG · CP2-A 配置可信性专项验收（正式任务书）

日期 2026-12-15 Asia/Taipei；授权事件 IF-CONTENT-P1-CONFIG-OWNER-CP1-CLOSE-CP2A-AUTH-01（EVENTS.md）。TASK.md 仍为唯一持久入口，TASK-CP1.md 为历史 CP1 任务书。本文件仅授权 CP2-A；CP2-B 待另行任务书/授权。L1 隔离配置测试，不接线、不发行；如发现核心/契约/资产/构建信任重大风险，停止升级主控（必要 L2/L3）。

## 1 固定基线、身份及接手
- 负责人固定接手父基线 c6f89438ff40b1c0c1f17948821a7ca5f75e59e0；实际接手 HEAD 为本次主控仅新增本任务书、追加 EVENTS 的远端归档提交，以主控独立读回回执为准。禁止重置回父基线。固定 CP1 产物候选 699846174aff8d575a96938cb094cefbbf226137，交付回执 9b4940df1b2c8ba19ec993ee915042faa12d8afd；main 3c5e8c3dd9bd3ccee3f6b9d82e9da145923b0836；技术 7a634657e3d404ecef0137f70910b3de1aa7eea5；设计 7e081c66757fc69a4359785bce5cf7a5f3f8c63e v0.24；其余依赖按 TASK/TASK-CP1，不合并设计树。BE-010 暂停、ISS-005 PRODUCTION_UNBOUND、ISS-006 等不变。
- 固定 config/scenarios/if-content-p1/{config.json,manifest.json,validation-report.json} 及 CP1 三份源、build-pack.mjs、CP0/CP1原始证据全部只读；contentHash=c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab；文件哈希见 CP1_MANIFEST.md，接手/结束均验证。
- DeepSeek 4.1 Flash 1017 延续唯一事务执行者（专项测试、运行既有回归、证据与Git）；GPT-6.2 主控制定、预审及短归档（减少交接成本）；独审 UNASSIGNED，不把自测/主控预审当独审；Gemini UI独占，本轮不启动；Codex不启动。实际宿主、子档、额度 UNKNOWN，接手如实记录。不自行换模型；主控交出写入权后不并行写。
- E:\idle-fishing-content 公司电脑独立工作区；只读确认 origin、完整远端 heads、分支/HEAD/upstream/ahead/behind/clean/stash，clean且可快进才同步，必要时按原授权独立克隆。不触其他工作区、不清除未知改动。先读实际 main PROJECT_CONTEXT、AGENTS、状态/计划/决策/问题、PM-002 §5、PM-004及本专项 TASK/TASK-CP1/EVENTS/本文件、CP0/CP1报告、固定设计、实际 API/Schema/semantics/manifest/resolver、既有 BE001 入口。若其他 ref 与历史快照变化，记录并判断是否影响固定依赖；目标 HEAD/固定依赖非预期即停。
- 负责人本次 CP2-A 授权不等于接手无未同步变更确认。按 PM-002 §5 取得适用于本次执行会话的明确 NONE/清单及实际选型确认，追加 HANDOVER 记录、正常提交推送并独立读回之后才开展测试。未知不代填。CP1 已关闭，OBS-01~03 保留，严禁重演 H1 未同步进入 H2。

## 2 白名单及隔离
仅允许新增 tests/content/if-content-p1/config/cp2-a/**（本轮唯一专项测试所有权，入口 cp2-a.test.mjs，必要辅助模块），reports/content/IF-CONTENT-P1-CONFIG/CP2A_REPORT.md、CP2A_MATRIX.md、evidence/cp2-a/**（日志、diagnostics、证据清单）、EVENTS.md 仅追加。既有同名文件冲突即停。TASK-CP2A.md 执行者只读。禁止修改 config/**（含源与产物）、tools/**（含 CP1 打包器）、packages/**、apps/**、docs/**、其他 tests/**、根构建/锁/CI、旧fixture、历史报告、其他任务/工作区/main，禁止真实及保留存档、UI/图像/交互。
- 负向输入由固定实验包逐案深复制，只在进程内构造；必要临时文件在本工作区经核实的新隔离目录或 evidence/cp2-a/repro/ 下，禁止指向任意外部路径、覆盖现存文件/固定候选/正式配置；不跟随越界链接。全部变体 experiment=true；无 experiment=false IF-P1 包、无正式候选、无生产绑定、无新旧版本迁移实施。现有 verify:be001 原样运行既有历史夹具（含其自带 RELEASE 正反用例，不创建新非实验内容发布包）；如既有命令产生越界写入风险即停报告。
- 真实 @idle-fishing/game-config 导出 configApi/validateConfig、inspectConfig、ConfigVersionResolver、canonicalStringify、computeCollectionDigests、computeContentHash；从固定锁构建 dist 后调用，不替代验证器。正向用实际固定 JSON_TEXT 字节；结构/语义负向按需重算真实摘要及总哈希，让目标诊断不被错误哈希掩盖；哈希篡改案故意保留对应旧哈希。每个语义负向均从独立合法输入开始，记录实际修改路径/值、预期诊断 code/path、实际完整 issues、ok=false/no data；不得仅凭任意错误或异常算通过。相邻合法对照必须真实 ok=true，预期实验警告不当错误。不要求验证器拒绝本来契约允许的设计偏差：产品固定值断言与通用 API 拒绝分别记录；测试不得伪造 diagnostics 或把设计断言称作引擎拒绝。

## 3 必验矩阵（A01–A12；每项子用例完整保留）
A01 固定包真实 configApi.validate/inspect(JSON_TEXT,SIMULATOR)：ok=true、0 ERROR、唯一 CFG_WARN_EXPERIMENT_PACK，返回冻结快照、identity/hash及22摘要正确；inspect/validate issues 一致，验证不得修改原输入。保存完整返回诊断、快照身份及关键值。
A02 同一合法原始字节 RELEASE 拒绝（CONFIG_INVALID、CFG_RELEASE_EXPERIMENT，无快照），SIMULATOR 正向对照；默认 RELEASE resolver 不能注册该 SIMULATOR 已验证快照，size/active 不变。绝不通过切换 experiment=false 制造 IF-P1 正式包；本轮正式版合法正向仍 NOT_RUN，历史回归结果不能冒充。
A03 strict JSON 重复键、非法 JSON（JSON_DUPLICATE_KEY/JSON_PARSE）；单独测试变更配置内容不重算、篡改集合 sha256/count、总 contentHash、集合缺项/顺序、版本/experiment 不一致（保持实验身份，experiment mismatch 如必须构造 false 则仅使用既有回归证据，不另造非实验候选；本轮不要求新造该反例）、不支持 schemaVersion 或 feature/legacy 映射；断言实际对应诊断。固定包 canonical 及顺序正向。变体不落入发布目录。
A04 CFG01 引用缺失（如种群 speciesId 不存在）、id 与字典键不等；SCHEMA_TYPE 鱼缸 spaceUnits 数字 30 对照合法 "30"（四缸原值均 Nat string），必填/未知字段负向。保留 CP1 首次失败原始 diagnostics EVIDENCE_GAP，新增实测是新证据不是历史补造。
A05 CFG07 仓库/槽位链（根、分叉、容量严格增）、成就 stageOrder 间隙/重复、CFG10 鱼缸零空间/升级循环或降级（容量、单体上限）；原容量链、四缸边界、成就 0..2/0..1 合法正向。超限鱼实际 MOVE_FISH 拒绝属于 CP2-B/后续，NOT_RUN。
A06 CFG02 唯一 FREE、初始免费饵 referenceGold=0/无offer、初始竿/线合法几何及初始可捕获鱼门禁。变体如 FREE 价格非零、缩短初始竿抛距/鱼线、禁用初始位置；CFG07 重复商品/消耗饵参考价不匹配至少各一；真实诊断，固定合法对照。全9位置实际可捕获性留 SIM/ISS-006。
A07 CFG03 六档整数克连续（错位/间隙负向），普通体色正权重/倍率/XP边界（非法普通色负向）；固定12鱼档与设计表、31处零档、池塘青鱼最高完整档10000g、R5青鱼 RECORD=0 且 R4 可配置纪录档、65种群/19组合及12独立普通色/4特殊色断言。对“零档被恢复”仅做设计一致性断言及受控反例，不冒称通用 ConfigApi 会拒绝任意合法正权或已证明真实随机抽取不可复活。
A08 CFG05 条件作用域非法（如区域解锁使用 FISH_COLOR，核对真实白名单）、奖励转换循环；CFG01 event 作用域/引用，CFG10 pity 指向普通竿或递减曲线；固定 3事件、13奖励、沉湖 eligible 地区/成功/未拥有、claimKey、50金币转换、传承无重复转换及成就现场条件结构对照。CFG06 日相间隙、天气非法权重/事件时长（至少各一），共享天气结构合法；事件原子性、保底累计与实际成就触发 NOT_RUN。
A09 CFG08 休眠广告全部批准值（零配额、speedMultiplier=1、goldRate=0/cap=0、baitSupply空、UTC+8等），非法时区/广告正时长/离线上限或起始额度至少各一；CFG09 自动保存间隔/库存上限零值负向（按实际 schema/semantics 诊断）；CFG04 非法工作时长顺序/曲线点顺序及认证反例，覆盖 stage-work/wait-rate/sustain 认证的相关既有回归（明确各证据）。真实广告拒绝及离线/存档行为留 CP2-B/后续。保证 CFG01–10 均有针对本包的正向和至少一实际语义负向，不用结构错误替代语义；若某具体字段被 Schema 先拒绝，另补 shape-valid 反例。
A10 真实 ConfigVersionResolver('SIMULATOR')：未激活 current 抛错；register 不激活、显式 activate 正常；同版本同 hash 幂等；在内存克隆对合法字段做微小合法改变（例如初始 gold 0→1，仍 experiment=true），重算真实摘要/hash，先 validate 确认该变体本身合法，随后同三元组异 hash 注册拒绝且原 snapshot/hash/size/current 不变；另一个不存在版本 get/getManifest/has 无回退、activate 返回 VERSION_UNSUPPORTED 且 current 不变；保留合法版本切换的既有回归或另一个内存实验版本对照，不生成新持久包、不做存档迁移。
A11 现有 npm run verify:be001 全量原样执行（包括 typecheck:contracts/build:contracts/typecheck:config/build:config/typecheck:contracts:consumers/test:be001），实际记录总数、失败、跳过、退出码、耗时，不改历史测试、不臆定数量。若需 npm ci 仅固定锁、不改配置；不跑其他后端全套、Cocos/微信构建、业务模拟。
A12 真实 CP1 build-pack.mjs --out 指向新建并确认隔离的 evidence/cp2-a/repro/（不使用默认输出），与固定三份产物字节及 SHA-256 一致，22摘要/总哈希及3源/工具指纹不变；独立检查白名单、Git diff、历史前缀和当前实际远端。主控此前哈希为背景，本轮仍实际复跑，禁止把旧测试当新 PASS。

## 4 执行、报告与门禁
- 允许命令：必要 npm ci（锁不变）、npm run verify:be001、其必要构建子命令、node --test tests/content/if-content-p1/config/cp2-a/cp2-a.test.mjs、node tools/if-content-p1/pack/build-pack.mjs --out <已核实新隔离目录>；非破坏性 Git/文件哈希/环境命令。不得修改根脚本。先固定实际工具链版本并记录（CP1 Node24.20.0/npm11.4.2）；不符决策或需新依赖即停。
- K0 接手声明与基线（同步后才可执行）；K1 建立专项测试并运行 A01–A10，保留完整结果/预期与实际矩阵，同步后才进入 K2；K2 A11/A12（为 A01–10 必需的构建可在 K1 运行，不能提前运行 K2 全量回归），最终报告 CP2A_REPORT/CP2A_MATRIX 与原始证据，正常提交、推送并独立远端核验。每个检查点实际提交 Git、git ls-remote --heads origin、fetch 后读回对应文件和提交，记录父/候选/实际HEAD、已完成/剩余、模型额度、同步状态。不得 force/amend/rebase/merge/tag。网络中断立即 GITHUB_SYNC_PENDING，停止所有依赖当前检查点的后续操作；只允许保留现场、记录阻塞和重试同步。不得以批量补推掩盖越门禁。恢复前核对预期远端 SHA，若他人前进即停，不自动合并。关键证据同步失败不得宣告 READY。
- CP2A_MATRIX 逐子用例记录 ID、实际变更、验证入口、预期/实际 code+path/结果、证据路径、状态 PASS/FAIL/BLOCKED/NOT_RUN/EVIDENCE_GAP/REUSED_EVIDENCE；全量真实日志（含失败、退出码、耗时）及 SHA-256 清单；报告明示配置层与运行层区别、历史观察、候选 SHA/远端、保护路径零差异、未完与后续门禁。
- 全部必验通过且 K0/K1/K2 同步闭环才 CP2A_REVIEW_READY；任一失败、证据缺失阻断必验、授权/基线/所有权冲突、需要业务/核心改动或自主设计、额度不足即停止受影响动作、报告 CP2A_BLOCKED 或 CP2A_REWORK_REQUIRED，原失败保留，不通过改输入预期/删用例/改验证器换 PASS。测试脚本错误仅可在白名单内据固定契约修正并保留历史失败。CP2-A 结束即停待主控预审/负责人裁决，CP2-B 单独授权，CP2 整体未关闭。
- 保留 CP1-OBS-01~03、GAP-04/05/06、GAP-07/08/09/13 运行验证、GAP-10/11/12、ISS-005/006；正式非实验候选正向、真实资料/长期模拟/P2/BE-010/独审/冻结/合并/tag 未授权。不因配置校验通过声称实际玩法、概率、经济、存档、广告、真机或发行通过。无需离线包，直接本地及 GitHub 恢复。
