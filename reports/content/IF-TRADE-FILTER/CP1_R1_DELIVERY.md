# IF-TRADE-FILTER · CP1-R1 交付报告（单轮窗口失败，交主控即停）

- 检查点：CP1-R1（定点返修 + 已批验证）。性质：**单轮验证窗口在执行至第 6 项（应用构建）时非零失败，按规则立即停止；未修复、未续跑、无自动或手动重试。** 交主控预审即停；不宣布验收，不进 CP2/CP3。
- 固定技术候选：`d3fa22653ee18753a806a5216b1800e7ec65b7fa`；接手 HEAD / 本交付唯一父：`657001b7117fde21c1f20b8b3734b066c8c8fcc7`。
- 授权：`TASK.md` 事件 `IF-TRADE-FILTER-CP1-R1-REWORK-AUTH-01`（2026-12-17 18:06:18 +08），负责人本棒确认自 `657001b` 起未同步事项 `NONE`。
- 执行者：DeepSeek 4.1 Flash 1017（Qoder，同模型未更换）。隔离环境：`657001b` 的全新独立克隆（库外），旧工作区与玩家档零触碰。

## 1. 结论

| 项 | 状态 |
| --- | --- |
| 白名单内返修实现（4 源文件 + 6 测试文件） | 已写入并冻结；**未通过构建** |
| 单轮验证窗口 | **FAILED**：`r1-05-build-application` rc=2（TS2300 等），窗口在 10:24:35Z 停止 |
| 窗口后 13 项（cocos:application 构建、生成×2、套件、双消费者、dist 冒烟、DEC-01×3、七指纹、编译守卫、漂移核对） | **NOT_RUN** |
| 冻结清单（r1-00 应在窗口首项产出） | **证据缺失（已披露）**：内层脚本被多层引号破坏，rc=0 但无产物；单轮规则下不可重跑；冻结时哈希 UNKNOWN，以停止后清点存档 |
| 18 组验收矩阵 | `NOT_RUN`；本轮任一 PASS 不得视为验收 |

## 2. 失败根因（首份完整日志已保全）

`packages/game-application/src/save-repository.ts` 中新增的私有字段 `binding` 与类内**既有**的删除证据私有方法 `binding(scan: Scan): DeleteBinding` 重名：

```
src/save-repository.ts(224,20): error TS2300: Duplicate identifier 'binding'.
src/save-repository.ts(857,11): error TS2300: Duplicate identifier 'binding'.
src/save-repository.ts(868,52): error TS2531: Object is possibly 'null'.   // observe() 内 this.binding(scan)
src/save-repository.ts(868,52): error TS2721: Cannot invoke an object which is possibly 'null'.
src/save-repository.ts(868,57): error TS2349: This expression is not callable.
src/save-repository.ts(928,17): error TS2721: Cannot invoke an object which is possibly 'null'.  // clearTask 内 this.binding(scan)
src/save-repository.ts(928,22): error TS2349: This expression is not callable.
```

- 首份完整日志：`evidence/cp1-r1/15-build-application-FAILED.txt`（原日志 SHA-256 `a1d4b2023fa774076db526642428ecf3f2cfd9d7193049ff9282e00cbdaffadb`；命令 stdout `7ab82bfb…5aa9`，stderr `6c97dbd2…cfc5`）。
- **按授权未做任何修复，也未重跑。** 由主控决定是否授权更名后重开单轮（候选将变更，需新窗口）。

## 3. 窗口事实与计时口径

- 冻结命令清单 19 项（0 冻结 … 18 漂移核对），每条仅执行一次；任一非零即停。
- 连续墙钟：首项 `r1-00-freeze` 10:23:07Z → 末执行项 `r1-05` 10:24:35Z = **88 s**（≤600 s 上限，未暂停、未重置）。
- 逐项：0–4 rc=0（5/12/4/6/20 s）；5 rc=2（12 s）；6–18 NOT_RUN。
- 计费：旧 CP1 轮按负责人裁决以 1,477 s 连续墙钟入账；本窗口执行消耗 59 s；阶段累计 **1,536 s / 3,600 s**。R1 余额未用部分随本轮关闭作废（按单轮规则不延续）。
- 账本：`evidence/cp1-r1/02-ledger.txt`；逐项时间：`03-window-plan.txt`。

## 4. 已写入的返修内容（冻结候选，供审阅与接手）

均在 `CP1-R1-REWORK-AUTH-01` 白名单内（10 文件，`git status` 恰为白名单；名单外零改动）：

- `packages/game-application/src/save-repository.ts`：`DomainBinding` 不可伪造凭证（`unique symbol` 品牌，仅 `createDomainBinding` 通过路径/域/锁/用途/三重合验后可铸）；仓储构造仅接受凭证并要求绑定时必须有锁；`scan` 的版本阻断改为**无条件**（UNSUPPORTED 解码、legacy 域内 schemaVersion≥2 槽、绑定域三元组不符；修订高低均同）；`classify` 将整域阻断置于墓碑/恢复预览/未决事务/写入后验证之前；`commit` 拒绝无凭证的 V2 候选（`DOMAIN_BINDING_REQUIRED`）与绑定域内的非绑定三元组；`recoveryClockCandidate`/`recoverScan` 入口先阻断，纯未决事务保持原恢复分类。**（本文件即上述 TS2300 所在，待授权更名修复。）**
- `packages/game-application/src/application.ts`：V2 激活时通用入口与自定义 save 构造器 fail-fast（必须为绑定仓储且三元组一致、用途必须显式 DEVELOPMENT/AUTOMATED_TEST）；`createPersistentGameApplication` 对 V2 直接拒绝；合法 V1 SIMULATOR 路径不变。
- `packages/game-application/src/filter-save-binding.ts`：全量重写 —— 用途、激活版本、注册、应用域=仓库域、位置/域/锁绑定全部先于任何文件调用；返回公开投影 + 不透明凭证（`expectedVersion` 参数单独不构成凭证）。
- `packages/game-application/src/save-validation.ts`：相邻转换全版本索引（草稿+活动+在途）——水位不回退、复用版本同槽同内容、新版本自旧水位连续分配（squat/跳号拒绝）、在途/活动内容不可改写；不引入终态计数替代。
- 测试：`fixtures.ts`（绑定/非绑定仓储助手与双子激活解析器）、`v01`（通用入口拒绝、用途换标拒绝、V1 回归、采纳拒绝矩阵）、`v02`（两域各走新建→重开→删除→显式重建；旧域端口计数为零；应用/仓库域与激活版本不一致拒绝）、`v03`（双向高低混槽、未知版本高低、缺包、**合法签名身份冲突**、纯未决事务原分类、pending+混槽先阻断且恢复零写入）、`v04`（相邻分配/复用/改写矩阵，绑定仓库提交与重开）、`dist-consumer.mjs`（重开后再实读比对）。
- 未触碰：`read-api.test.ts`（无需改动）、旧交付/旧证据、契约、公共 FilePort、旧锁、Gemini 四文件、UI、生产链、main。

证据缺口（如实）：冻结时哈希 UNKNOWN（r1-00 引号缺陷）；`r1-18` 漂移核对 NOT_RUN；窗口内"无源文件写入"依据为命令种类（仅构建类）+ 停止后 `git status`（`01-freeze.txt` 已标注为停止后清点，非冻结时证据）。

## 5. 接手点

1. 待授权的最小修复候选：将 `save-repository.ts` 新增字段更名为 `domainBinding`（或同名方法更名 `deleteBinding`），同步 3 处 `this.binding` 内部引用；不涉语义变化。
2. 修复后需**全新授权单轮窗口**（新 600 s、连续计时、19 项清单复用）；届时冻结项需以不含嵌套引号的脚本实现。
3. 其余不变：Cocos ESM ≠ 真机；R 组、F 组与九个 `verify:be00x` 仍 `NOT_RUN`。

## 6. 证据索引（`evidence/cp1-r1/`，公开版脱敏，原件私留）

| 文件 | 内容 |
| --- | --- |
| `00-baseline.txt` | 交接 SHA、父链、授权事件、模型与隔离声明 |
| `01-freeze.txt` | 冻结证据缺口披露 + 停止后清点（git status 与 10 文件 SHA-256） |
| `02-ledger.txt` | 旧轮 1,477 s 入账 + 本轮账本与口径 |
| `03-window-plan.txt` | 19 项清单、逐项 rc 与 NOT_RUN、起止时间 |
| `10…15-*.txt` | 六个已执行项的首份完整日志（15 为失败项） |
| `16-failure.txt` | 根因摘录、原日志/输出哈希、未修复声明 |
| `SHA256SUMS.txt` | 上述证据文件哈希 |
