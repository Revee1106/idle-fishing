# BE-001-REWORK-01 配置规则覆盖（CONFIG_RULE_COVERAGE）

- 实现：`packages/game-config/src/{json-schema,schema,manifest,config-api,version-resolver,semantics,util,canonical}.ts`
- 开发测试：`npm run test:be001` 78/78
- 独立对抗：经裁决适配的 48 项探针 48/48

## CFG01–CFG10

| 规则 | 关键实现 | 开发测试 | 独立探针 | 状态 |
|---|---|---|---|---|
| CFG01 ID/外键/装备池/普通竿/特殊竿 | `semantics.ts:78-86,499-725` | CFG-01、CFG-T01a–d、R01-EQUIP | AUD-CFG01-01/02（接受）、03（拒绝，裁决） | PASS |
| CFG02 初始准入/几何/条件/可捕获/空池 | `semantics.ts:727-886`（`evalInitialCondition`、`physicsOk`） | CFG-T02、R01-ECO physical、R01-INI geometry | AUD-CFG02-01～08 | PASS |
| CFG03 六档/参考重/普通色/权重/分辨率 | `semantics.ts:888-1043`（`inverseCdfMinMass`） | CFG-T03、R01-RES、R01-ECO zero weights | AUD-CFG03-01～08 | PASS |
| CFG04 时间/物理/曲线/节点 | `semantics.ts:1045-1144` | CFG-T04 | AUD-CFG04-01～05 | PASS |
| CFG05 条件预算/作用域/引用/环 | `semantics.ts:88-433,1146-1159` | CFG-T05a–c、R01-COND×4 | AUD-CFG05-01/02 | PASS |
| CFG06 日相/天气/事件 | `semantics.ts:1161-1265` | CFG-T06 | AUD-CFG06-01 | PASS |
| CFG07 商品/参考价/扩容链 | `semantics.ts:1267-1301` | CFG-T07、R01-SHOP | AUD-CFG07-01/02 | PASS |
| CFG08 离线/广告/时区 | `semantics.ts:1303-1370` | CFG-T08、R01-AD、R01-SPEED | AUD-CFG08-01/02（02 裁决为合法） | PASS |
| CFG09 经济/成长/持久化 | `semantics.ts:1372-1395` | CFG-T09、R01-ECO legal zeros | AUD-CFG09-01/02 | PASS |
| CFG10 水族馆/鱼缸/成就/保底 | `semantics.ts:1397-1470` | CFG-T10 | AUD-CFG10-01/02 | PASS |

## CFG-T01–T15

| 验收 | 覆盖（测试 / 探针） | 状态 |
|---|---|---|
| CFG-T01 | CFG-T01a–d、R01-EQUIP、AUD-ID-01 | PASS |
| CFG-T02 | CFG-T02、AUD-CFG02-01～08 | PASS |
| CFG-T03 | CFG-T03、R01-RES、AUD-CFG03-01～08 | PASS |
| CFG-T04 | CFG-T04、AUD-CFG04-01～05 | PASS |
| CFG-T05 | CFG-T05a–c、R01-COND、AUD-CFG05-01/02 | PASS |
| CFG-T06 | CFG-T06、AUD-CFG06-01 | PASS |
| CFG-T07 | CFG-T07、R01-SHOP、AUD-CFG07-01/02 | PASS |
| CFG-T08 | CFG-T08、R01-AD、R01-SPEED、AUD-CFG08-01/02 | PASS |
| CFG-T09 | CFG-T09、R01-ECO、AUD-CFG09-01/02 | PASS |
| CFG-T10 | CFG-T10、AUD-CFG10-01/02 | PASS |
| CFG-T11 | CFG-T11a–n、R01-STRICT、R01-SCHEMA、R01-SNAP | PASS |
| CFG-T12 | CFG-T12a–c、R01-VER×2、AUD-VER-01/03 | PASS |
| CFG-T13 | CFG-T13a–e、AUD-CANON-01 | PASS |
| CFG-T14 | CFG-T14a–d、AUD-JSON-01、R01-STRICT | PASS |
| CFG-T15 | CFG-T15a–c、R01-LEG、AUD-LEG-01/02 | PASS |

## 说明

- `CFG-T13` 的 22 集合摘要与 `contentHash` 已由独立 `node:crypto` 交叉验证。
- 数值平衡、初始成功率、长期经济与多设备性能不属于静态校验（S3 / IF-002+）。
