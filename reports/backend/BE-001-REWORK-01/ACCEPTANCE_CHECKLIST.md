# BE-001-REWORK-01 验收清单（ACCEPTANCE_CHECKLIST）

- 起始提交：`9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`
- 整改后：17/17 缺陷 CLOSED；48/48 适配对抗 PASS；78/78 开发测试；82/82 S0；WP-A 172 探针 PASS
- 本清单不宣称 BE-001 正式验收通过；最终由独立复验确认

## 1. 缺陷关闭（D01–D17）

| 缺陷 | 级别 | 状态 | 回归/探针 |
|---|---|---|---|
| D01 register 信任边界/RELEASE 绕过 | P0 | CLOSED | R01-VER×2、AUD-VER-02 |
| D02 -0/稀疏数组崩溃 | P0 | CLOSED | R01-STRICT×2、AUD-BUG-01/02 |
| D03 current 被注册覆盖 | P1 | CLOSED | R01-VER、AUD-VER-01 |
| D04 夹具映射/可变表 | P1 | CLOSED | R01-LEG、AUD-LEG-01/02 |
| D05 标准 JSON Schema/顶层严格 | P1 | CLOSED | R01-SCHEMA、R01-STRICT、AUD-BUG-03/04 |
| D06 装备奖励/保底误杀 | P1 | CLOSED | R01-EQUIP、AUD-CFG01-01/02/03 |
| D07 初始生态 8 项 | P1 | CLOSED | CFG-T02、AUD-CFG02-01～08 |
| D08 概率/分辨率 | P1 | CLOSED | CFG-T03、R01-RES、AUD-CFG03-01～07 |
| D09 物理/时间/曲线 | P1 | CLOSED | CFG-T04、AUD-CFG04-01～05 |
| D10 条件作用域/TEMP 种群 | P1 | CLOSED | R01-COND、AUD-CFG05-01/02 |
| D11 天气/商店/广告 | P1 | CLOSED | CFG-T06/07/08、AUD-CFG06/07/08 |
| D12 水族馆/鱼缸容量 | P1 | CLOSED | CFG-T10、AUD-CFG10-01/02 |
| D13 versionKey 碰撞 | P2 | CLOSED | R01-VER、AUD-VER-03 |
| D14 静态 ID 冒号 | P2 | CLOSED | TOOL-05、AUD-ID-01 |
| D15 byWeather 路径 | P2 | CLOSED | R01-PATH、AUD-CFG03-08 |
| D16 经济/持久化数值域 | P2 | CLOSED | CFG-T09、AUD-CFG09-01/02 |
| D17 可变常量/路径 | P3 | CLOSED | TOOL-05/06、R01-STRICT |

## 2. 工程门禁

| 门禁 | 结果 |
|---|---|
| `npm ci`（干净安装） | PASS（EXIT=0） |
| 契约/配置构建与独立类型检查 | PASS |
| NodeNext/Bundler 消费 | PASS |
| BE-001 测试 | 78/78 PASS |
| S0 回归 | 82/82 PASS |
| WP-A 172 声明探针 | PASS |
| 48 项独立对抗（适配） | 48/48 PASS |
| 原审核基线复现 | 4 PASS / 44 DEFECT（证据保留） |

## 3. 范围与保护

- 仅修改 `packages/game-config/`、`tests/backend/be-001/`、`reports/backend/BE-001-REWORK-01/`。
- `packages/contracts/`、`docs/`、`config/`、`apps/game-client/`、`tests/frontend/`、S0 实现与测试、工作包 A/B 原始报告、独立审核归档均未修改。
- 未 commit / push / merge；未移动 `candidate/be-001`；未修改 `handoff/be-001-contracts`。

## 4. 非目标 / NOT_RUN

- Cocos/微信真机运行（NOT_RUN，不在本轮）。
- 正式内容与数值、S3 动态指标（NOT_CLAIMED）。
- 正式历史映射、P0 特性白名单、schemaVersion 列表（OPEN，待设计）。

## 5. 判定

- 工作包 B 整改：`READY_FOR_CANDIDATE_FREEZE_AND_INDEPENDENT_REVIEW`。
- BE-001 整体：不宣布通过；由公司 LLM 冻结候选后交独立复验。
