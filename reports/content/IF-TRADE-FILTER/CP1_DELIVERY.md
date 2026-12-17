# IF-TRADE-FILTER · CP1 交付报告（候选，供主控预审）

- 检查点：CP1（版本和存档）。性质：**单一齐备候选交付，交主控预审后即停**；不进入 CP2/CP3，不接入生产，不冻结、不合并。
- 18 组验收矩阵（V01–V04 全量、F01–F08、R01–R06）**仍为 `NOT_RUN`**；本报告仅覆盖 CP1 窗口批准的子集。
- 执行者：DeepSeek 4.1 Flash 1017（实验配置、非 UI 实现、集成验证）。所有权与环境按 `TASK.md` C 项执行。
- 实验包：`contentHash=68978eb6cf61ee5beb676f4dfd0ab707db54d11cfc71c62438536f17ed3231ea`（V1 原哈希 `c0c27879…b6ab` 未沿用）。
- 结果：V01、V02、V03、V04 结构子集、DEC-01、真实读取/三槽重开、Node 与 Cocos ESM 真产物消费 **PASS**；V1 七项指纹 **PASS（不变）**。
- 预算：CP1 累计 **201 s / 1,200 s**（阶段 3,600 s），全部命令经受外层 Job Object 看门狗（单命令上限取 900 s 与两级余额最小值），零自动重试。

## 1. 交接与基线核实

| 项 | 实际值 |
| --- | --- |
| 负责人当次确认 | 自 `8f0a4b80f7cc8c27fb3e67706ceb792461aa4661` 至本棒接手未同步事项 `NONE` |
| 专项实际 HEAD | `8f0a4b80f7cc8c27fb3e67706ceb792461aa4661`（普通推送，独立远端读回确认） |
| 唯一父提交 | `4b197f27629088ccea96279a86ce9361cfb0fc35`（三文件契约提交，非接手 HEAD） |
| 授权锚点 | `f5b1db4b3d8c8ce2a0c3e1ffc187ef82bafd0e12`（A–D）；`060e1676d68c636b7b751675f020beaf93e8fffd`（仅改 B 交付方式） |
| 读材 | `TASK.md`、`CP1_PLAN.md`、`DEC01_FE_READONLY_SUMMARY.md`、方案 B 任务书 `aed0457…`（§4 V01–V04、§2 DEC-01） |
| 隔离检出 | 干净独立克隆于库外 `<iso-root>/repo`，独立 `npm ci` 依赖；旧游离检出与旧档未触碰 |

## 2. 交付范围（逐文件白名单）

新增：
- `config/rules/if-trade-filter/{identity.json,rules.json}` —— V2 源；31 个内容/规则集合自 V1 包逐值复制并核对，仅新增 `inventory.catchFilterLimits={6,8,4096}`。
- `config/scenarios/if-trade-filter/{config.json,manifest.json,validation-report.json}` —— 双次独立生成逐字节一致后落盘。
- `tools/if-trade-filter/pack/build-pack.mjs` —— 复用正式 `parseStrictJson`/`computeCollectionDigests`/`computeContentHash`/`canonicalStringify`/`validateConfig`，usage=AUTOMATED_TEST，无第二校验器/第二哈希。
- `packages/game-application/src/filter-save-binding.ts` —— V2 装配入口：位置/域/锁不可分绑定，文件访问前拒绝。
- `tests/backend/if-trade-filter/cp1/` 全套（5 个测试文件 + fixtures + 两个消费者 tsconfig + Node/Cocos 消费者 + dist 冒烟）。
- 本报告与 `evidence/cp1/`。

修改（仅列举，均在本白名单）：
- `packages/game-config/src/schema.ts`：`inventory.catchFilterLimits` 结构。
- `packages/game-config/src/manifest.ts`：`SUPPORTED_SCHEMA_VERSIONS=[1,2]`；`V2_IDENTITY`；V2 精确身份/包名/功能/实验/限额/无 legacy 校验；V1 禁 `catchFilterLimits`（V1 其余校验逐字不变）。
- `packages/game-config/src/config-api.ts`：V2 用途分派（仅 DEVELOPMENT/AUTOMATED_TEST）。
- `packages/game-core/src/engine/state.ts`：V2 初始 `catchFilter={nextVersion:"1",presets:[],active:{mode:"OFF"}}`；V1 无该字段。
- `packages/game-application/src/save-schema.ts`：`catchFilter`/`filterAtCast`/回执 `filter` 结构；错误码 `FILTER_VERSION_CONFLICT`。
- `packages/game-application/src/save-validation.ts`：V1/V2 版本分派；V1 禁过滤字段/回执（SAVE_CORRUPT）；V2 结构不变量（槽唯一升序、版本水位、同版本同槽同内容、confirmedEmpty 等式、活动槽存在、在途副本独立、限额字节按 `canonicalStringify` UTF-8）；**D04 兼容仅限 V1**；相邻提交锁定在途快照与水线。
- `packages/game-application/src/save-repository.ts`：`expectedVersion` 域级目标版本——任一未退役槽不兼容整域 `UNSUPPORTED`（修订高低均不回退）；提交候选三重核验；无 `expectedVersion` 的 V1 仓储行为不变。
- `packages/game-application/src/views.ts`：`ReadApi.catchFilter()` 真实投影（槽升序深拷贝、`inFlight`、`reservedSlots`、限额；`NOT_RUNNING` / V1 `UNSUPPORTED_FEATURE`；零副作用）。

未改（保持冻结）：`application.ts`、`ports.ts`、`save-format.ts`、`save-migration.ts`、`version-resolver.ts`、公共 `FilePort`、旧锁、旧迁移、`apps/`、旧测试、Gemini 四文件、main。

## 3. 验证结果

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 实验包两次独立生成逐字节一致（config/manifest/report） | PASS | `evidence/cp1/03-pack-run1.txt`、`04-pack-run2.txt`、`05-pack-compare.txt` |
| V01 · V1 七项指纹不变 + V2 可重现 + 四层单改拒绝（配置验证/版本解析/应用初始化/存档采纳） | PASS | `20-tests-cp1.txt` V01-1…V01-7 |
| V02 · 绑定在文件操作前拒绝（同址异名/同名异址/父子覆盖/逃逸/不可证明/锁缺失）；两可丢弃域真实新建、重开、删除、显式重建；旧域字节与清单不变、应用零越界访问 | PASS | `20-tests-cp1.txt` V02-1…V02-4 |
| V03 · V1 遇 V2、V2 遇 V1（不支持槽修订高/低于合法槽）、未知版本、缺原包、世代冲突、历史异常、墓碑不自动复活、V2 不走 D04、V1 冻结回归 | PASS | `20-tests-cp1.txt` V03-1…V03-8 |
| V04 结构子集 · 缺字段/重复槽/水位与内容歧义/伪造空确认/V1 混入 V2 字段与回执、合法在途独立副本重开与相邻提交不可改写 | PASS（结构子集） | `20-tests-cp1.txt` V04-1…V04-6 |
| 真实读取投影（V2 深拷贝、OFF/在途/预留、NOT_RUNNING/V1 UNSUPPORTED_FEATURE、零副作用） | PASS | `20-tests-cp1.txt` READ-1…READ-4 |
| DEC-01 · 窄配置 `--noEmit --traceResolution --listFiles`（真实导入解析至 `packages/contracts/dist/index.d.ts`）；独立临时输出实际运行 Mock 两态 3/3 | PASS | `30-dec01-tsc-trace.txt`、`31-dec01-compile.txt`、`32-dec01-mock-run.txt` |
| Node 实际产物消费 | PASS | `21-consumer-node-tsc.txt`、`23-dist-consumer.txt` |
| Cocos ESM 实际产物消费 | PASS（不等于真机） | `22-consumer-cocos-tsc.txt`、`23-dist-consumer.txt` |
| V1 七项指纹终验、旧测试树编译守卫（`tsc -p tsconfig.test.json`，仅类型不改执行状态） | PASS | `40-v1-fingerprints.txt`、`41-v1-compile-guard.txt` |
| 既定后续回归 `verify:be001…be009`、根 `verify`、原 CONFIG 三套仓库外回归 | NOT_RUN（依任务书留后续检查点） | — |
| F01–F08、R01–R06、V04 全量（过滤写入/玩法闭环） | NOT_RUN（CP2/CP3 范围） | — |
| 真机、真实广告 SDK、多标签、24h 性能、发布 | NOT_RUN | — |

### 产物解析路径与哈希（本候选构建）

| 产物 | 路径（相对仓库） | SHA-256 |
| --- | --- | --- |
| Node 应用 | `packages/game-application/dist/index.js` | `53f89a151565c770a9ad402e989c2a1d1596c18b6f2813670161a26bb46766d2` |
| Node 绑定入口 | `packages/game-application/dist/filter-save-binding.js` | `7615df4b94f8be784b1539bd869c64d580a7b0d3af165a224d197c8b6155bd71` |
| Node 配置 | `packages/game-config/dist/index.js` | `6c88a69a6ec7b0730f8d1a2f1b61d9edcb66a61a4b87e3ade30f524d0fe6b245` |
| Node 引擎 | `packages/game-core/dist/engine/index.js` | `e94f5f777d79b517535b1ec1aeaf00eca5cb10ad910aaabe15770da4fd6a81eb` |
| Cocos 应用 | `packages/game-application/dist/cocos/index.mjs` | `394cf22b60eae93057a364c7f0d3438f107e5ac98f20f2f7de2cd81096ffa059` |
| Cocos 绑定入口 | `packages/game-application/dist/cocos/filter-save-binding.mjs` | `01301ae4ebe8a5a2befbaa82b7130dae051dd6e95f17ca4691e68b882e6291a7` |
| Cocos 配置 | `packages/game-config/dist/cocos/index.mjs` | `a3f5ca6147b3ae7cf032cff707651fe70983720eaedc39ad582001682ec20679` |
| Cocos 引擎 | `packages/game-core/dist/cocos/engine/index.mjs` | `36e7fd5490918091538ac90387af0571f7bd789b77fc40f0c3e78cb68cdfee5a` |

解析路径（`import.meta.resolve` 实测）：`@idle-fishing/game-application → <repo>/packages/game-application/dist/index.js`；`@idle-fishing/game-config → <repo>/packages/game-config/dist/index.js`；`@idle-fishing/game-core/engine → <repo>/packages/game-core/dist/engine/index.js`；Cocos 走库内相对产物路径（见 `23-dist-consumer.txt` 的 `RESOLUTION flavor=cocos`）。

## 4. 命令、耗时与预算（L3）

隔离检出自 `npm ci` 起累计；单命令超时 = min(900 s, CP1 余额, 阶段余额)，预留终止清理；零自动重试。完整账见 `evidence/cp1/02-ledger.txt`；关键最终命令：

| 命令（工作目录=隔离检出根） | rc | 秒 |
| --- | --- | --- |
| `npm ci` | 0 | 6 |
| `npm run build:contracts` / `build:config` / `build:cocos` / `build:application` / `build:cocos:application` | 0 | 8 / 9 / 24 / 7 / 7 |
| `node tools/if-trade-filter/pack/build-pack.mjs --out <iso-root>/out/pack-run1`（run2 同） | 0 | 2 / 2 |
| `node --test "tests/backend/if-trade-filter/**/*.test.ts"`（最终轮，29 用例） | 0 | 11 |
| `npx tsc -p tests/backend/if-trade-filter/cp1/tsconfig.node-consumer.json` | 0 | 5 |
| `npx tsc -p tests/backend/if-trade-filter/cp1/tsconfig.cocos-consumer.json` | 0 | 7 |
| `node tests/backend/if-trade-filter/cp1/dist-consumer.mjs` | 0 | 2 |
| `npx tsc -p tests/frontend/if-trade-filter/tsconfig.dec01.json --noEmit --traceResolution --listFiles` | 0 | 9 |
| `npx tsc -p …tsconfig.dec01.json --noEmit false --outDir <iso-root>/out/dec01` + `node --test …/mock-v1.test.js`（NODE_PATH 指向隔离依赖） | 0 / 0 | 9 / 1 |
| `sha256sum`（V1 七项终验） | 0 | <1 |
| `npx tsc -p tsconfig.test.json`（旧测试树编译守卫） | 0 | 10 |
| **CP1 累计** | — | **201 s ≤ 1,200 s** |

说明：期间存在实现/夹具失败的开发迭代轮（构建 1 轮、套件 6 轮，均 rc≠0），每轮完整日志私留未删、未隐藏；上述为最终验证轮。所有正式命令均经 Job Object 外层看门狗，未发生硬超时。

## 5. 已知边界与后续交接

- Cocos ESM 在 Node 内消费**不等于**真机/平台覆盖；R06 真机结论未提前给。
- 前端仅窄检查与 Mock 两态；旧冻结前端同步链不在专项运行（依 CP1_PLAN §3.1）。
- `tsconfig.dec01.json` 为 CommonJS 声明检查；Mock 实跑用其独立临时输出（不改原配置、不放宽 tsconfig）。
- V04 为结构子集；过滤写入、满仓/售回执、F08 边界实测属 CP2；离线/恢复/R 组属 CP3。
- 18 组中本窗口外项目维持 `NOT_RUN`；既定回归（九个 `verify:be00x` + 根 `verify` + 原 CONFIG 仓库外副本）未删减、留待后续授权执行。
- 下一条安全操作：主控预审本候选（diff、证据、预算），决定是否进入 CP2 窗口；不合并、不冻结。

## 6. 证据索引

`evidence/cp1/`（公开版已去除私人主机/路径；原始日志私留于执行环境）：

| 文件 | 内容 |
| --- | --- |
| `00-baseline.txt` | 交接 SHA、父提交、授权锚点、NONE 确认 |
| `01-toolchain.txt` | 宿主与工具链（脱敏） |
| `02-ledger.txt` | L3 账本（含迭代轮） |
| `03/04/05-pack-*.txt` | 双次生成、逐字节对比 |
| `10…15-*.txt` | 五步构建（最终轮） |
| `20-tests-cp1.txt` | CP1 套件 29/29 |
| `21/22/23-*.txt` | 双消费者类型检查与真产物冒烟（含解析路径/哈希） |
| `30/31/32-dec01-*.txt` | DEC-01 窄检查、临时编译、Mock 实跑 |
| `40-v1-fingerprints.txt` / `41-v1-compile-guard.txt` | V1 七指纹终验 / 旧测试树编译守卫 |
| `SHA256SUMS.txt` | 上述证据文件哈希 |
