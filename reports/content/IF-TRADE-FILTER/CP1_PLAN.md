# IF-TRADE-FILTER · CP1 同窗执行与验证待批方案

**状态：只归档待批方案，不是开工令。** 本文全部角色、写入路径、检出、验证等级和预算均为提案；不批准正式映射、实施、派发、检出、构建或测试。任命与各项执行权限须另行明确归档。

## 1. 基线和 CP1 范围

- 专项 `dev/if-trade-filter`；本方案归档父提交 `4123ab0346391125fc13886f9771fa6c813ef027`，不是后续实施者接手 SHA。启动 `109a5562f7a573f0e71404b20959b9579f3a614a`，CONFIG 固定 `025718fb204b07dab2bcfeeaeb6399b07c9edc16`，main 导航 `b74567c933ec55631583414c7b9daf09999bac64`，SIM 文稿接受 `66a971566cfef4787b5115ec54d9372903656914`。冻结 BE-009 `03c64fc6e1057c9cee8c813450d1b43b447384f4`。
- [方案 B 任务书](https://github.com/Revee1106/idle-fishing/blob/aed04578703717cb1595889ea035e1c0eb8115a5/reports/content/IF-CONTENT-P1-SIM/TRADE_STAGE1_TASK_R1_B.md)与同提交契约 §2；专项 [CP0 摘要](CP0_READONLY_SUMMARY.md)、[DEC-01 摘要](DEC01_FE_READONLY_SUMMARY.md)仅作技术依据。
- 本窗仅落地阶段 1 正式类型、V2 实验包、版本/用途分派、独立物理位置/域/锁、三槽校验与真实同步只读投影。V2 仅 DEVELOPMENT 或 AUTOMATED_TEST，旧域零读/枚举/写/删；可信 EMPTY 才新建，不迁移、清档、复活墓碑或回落至旧槽。原包七项指纹与 V1 行为保护不变。无可读状态返回 NOT_RUNNING，就绪 V1 返回 UNSUPPORTED_FEATURE；V2 返回业务修订、限额及真实状态深拷贝，不读钟、不推进、不写盘、不用 RNG。旧 ReadAccess 与 createReadApi(access) 调用方式保留。
- 本窗只映射过滤命令类型，不开通过滤编辑或成功回执；完整 V04、过滤写入、满仓和手售实现留 CP2；离线、R01–R06 与完整历史回归留 CP3，均须另批。市场、UI、旧模拟器、BE-010、发布、冻结与合并均不在本窗。

## 2. 拟定单一写入责任与同窗

| 拟任责任人 | 拟允许写入（等待分项授权） | 禁止与依赖 |
| --- | --- | --- |
| 主控／设计契约 | 新增 `docs/interfaces/24-鱼护过滤与存档隔离.md`；同笔同步 `docs/interfaces/contracts.ts`、`packages/contracts/src/index.ts`（逐字节一致） | 仅 B 阶段 1 类型增量；复核编号，不改 15–23；契约提交不是可集成候选 |
| Gemini 4 Neon（High） | `apps/game-client/assets/scripts/testing/MockApplicationApi.ts`、`apps/game-client/assets/scripts/app/ErrorMessages.ts`；测试专权另列 `tests/frontend/if-trade-filter/tsconfig.dec01.json`、`tests/frontend/if-trade-filter/mock-v1.test.ts` | V1 Mock 不造 V2；错误码表补 FILTER_VERSION_CONFLICT；不新增生产代理，不改冻结桥、指纹、旧测试或 UI；不可照抄不存在的 hasReadableState() |
| DeepSeek 4.1 Flash 1017 | 单独配置委托：新增 `config/rules/if-trade-filter/`、`config/scenarios/if-trade-filter/`、`tools/if-trade-filter/pack/`；非 UI：只限经列名批准的 `packages/game-config/src/`、`packages/game-application/src/` 中 CP1 所需版本/用途、三槽/恢复/绑定及读取文件，和 `packages/game-core/src/engine/state.ts` 的 V2 初始结构；只增 `tests/backend/if-trade-filter/cp1/`。集成验证与专项证据需另行授权 | 不代修前端，不放宽 V1 校验，不做 CP2 过滤算法；不得修改冻结模块外的无关文件、旧开发检出、旧包或旧证据。新增必要路径先停报。 |

开窗前固定职责、具体路径、同窗入口、实际选型与额度、工作区、各棒本次 NONE 或差异、预算及可强制终止的宿主；任何一项不具备即停。拟顺序：主控契约 → Gemini 适配和窄测试 → 1017 独立配置与后端、集成验证。每棒以前一棒实际远端读回 SHA 接手，分角色提交，正常非强制推送并读回；中间提交标 INTEGRATION_PENDING，不作为可集成或候选证据。仅同窗齐全后固定单一 CP1 候选。建议独立审核另任，实施者不自审。

## 3. 隔离检出、验证与停止条件

1. 在满足原冻结门禁的隔离前端基线记录 V1 历史对照；不得在 CONFIG/专项检出上跑依赖冻结同步的旧前端 typecheck/build。CONFIG 已不满足冻结源零差异，保留原门禁和产物指纹。当前候选的 V1 回归另列，旧对照不能抵扣。
2. 候选隔离检出使用锁文件与独立依赖/输出目录。拟用现有入口 `npm ci`、`npm run build:contracts`、`npm run build:config`、`npm run build:cocos`、`npm run build:application`、`npm run build:cocos:application`。拟新增的包生成器需两次独立输出复算。以专项目录实际测试入口验证 V01–V03、V04 结构样本及本窗真实读取：原 V1 七指纹、V2 身份及用途拒绝、域/物理位置/锁碰撞在文件访问前拒绝、跨版本混槽阻断及重开、合法副本与非法结构、深拷贝和零副作用。用两个可丢弃域，禁止访问玩家档。
3. 前端窄类型检查拟用本地 TypeScript 的 `--noEmit --traceResolution --listFiles` 和 `tests/frontend/if-trade-filter/tsconfig.dec01.json`，跟随真实导入，锁定候选声明；不能拉入冻结 runtime-dist、不使用宽 app 通配、空桩或放宽旧 tsconfig。独立临时输出须实际运行 Mock 两态用例；只声明编译或可运行入口未核定，记 BLOCKED。此检查不替代既定回归。
4. 在同一固定候选分别从实际 Node 包、Cocos ESM 的独立构建产物验证正式引擎、配置校验、真实三槽和读取/重开。记录解析路径、哈希、命令、退出码与证据。Cocos ESM 不等于真机，不提前通过 R06。阶段 1 必验不削减：九个 `verify:be001` 至 `verify:be009` 加根 `verify`，以及原 CONFIG 三套仓库外独立副本回归，依 B 任务书后续执行。不得用历史 PASS 自动复用；证据与原目录隔离。
5. 建议 PM-004 L3 受影响专项；阶段验证总墙钟上限 **3,600 秒**，CP1 子上限 **1,200 秒**，其余 **2,400 秒**暂不动用。隔离检出的 npm ci 起，生成、构建、验证无论成败均计入；单命令取 900 秒、CP1 余量、阶段余量之最小；跨阶段不重置、零自动重试。宿主须能终止整棵进程树；Node 的 --test-timeout 不是外层硬超时。预算、入口、隔离或证据不足，停下保留首份完整日志，不删用例、不自动延时。以上均待批准。
6. 固定候选、逐笔 Git 普通推送和独立远端读回，保留来源、差异、证据和下一个接手点。PASS、FAIL、BLOCKED、NOT_RUN、EVIDENCE_GAP 分列。只交 CP1 候选供主控预审，不进入 CP2，不宣布阶段 1 验收。**本次归档没有执行任何测试，18 组仍全部 NOT_RUN，预算未批准。**
