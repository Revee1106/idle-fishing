# BE-001-REWORK-01 测试报告（TEST_REPORT）

- 分支：`dev/be-001`；起始提交 `9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`
- 环境：Windows 10.0.19045 x64 / Git Bash / Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3`
- 原则：不删除、不弱化既有测试；原审核脚本与证据永久保留；对抗测试按负责人裁决适配并逐项记录。

## 1. 完整命令与退出码

| # | 命令 | 退出码 | 结果 | 证据 |
|---:|---|---:|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | 0 | 干净安装，锁文件未变 | `evidence/01-npm-ci.txt` |
| 2 | `npm run build:contracts` | 0 | 契约产物 | `evidence/02-build-contracts.txt` |
| 3 | `npm run typecheck:contracts` | 0 | 0 错误 | `evidence/03-typecheck-contracts.txt` |
| 4 | `npm run typecheck:config` | 0 | 0 错误 | `evidence/04-typecheck-config.txt` |
| 5 | `npm run build:config` | 0 | ESM + `.d.ts` | `evidence/05-build-config.txt` |
| 6 | `npm run typecheck:contracts:consumers` | 0 | NodeNext + Bundler | `evidence/06-typecheck-consumers.txt` |
| 7 | `npm run test:be001` | 0 | **78/78**（0 fail / 0 skip / 0 todo） | `evidence/07-test-be001.txt` |
| 8 | `npm run verify:be001` | 0 | 全链路通过 | `evidence/08-verify-be001.txt` |
| 9 | `npm run verify`（S0） | 0 | **82/82** | `evidence/09-verify-s0.txt` |
| 10 | WP-A 172 声明独立消费探针 | 0 | PASS（172/172，NodeNext+Bundler，4 负例，0 禁依） | `evidence/10-wpa-172-consumer-probe-rework01.log` |
| 11 | 经裁决适配的 48 项独立对抗 | 0 | **48/48 PASS** | `evidence/11-wpb-adversarial-audit-rework01.log` / `.json` |
| 12 | 契约身份 | 0 | 冻结源/工程源一致，172 声明 | `evidence/12-contract-identity.txt` |

## 2. 测试规模

| 文件 | 数量 | 说明 |
|---|---:|---|
| `contracts-mapping.test.ts` | 3 | 工作包 A 回归（未修改） |
| `config-tools.test.ts` | 6 | 工具/规范 JSON/SHA/严格解析 |
| `config-schema.test.ts` | 9 | 结构、严格输入、联合、JSON_TEXT/PARSED_PACK |
| `config-manifest.test.ts` | 7 | 摘要/内容哈希/版本/集合 |
| `config-usage-version.test.ts` | 8 | 四场景、resolver、legacy、时区 |
| `config-semantics.test.ts` | 17 | CFG-01/02、CFG-T01～T12 |
| `config-api.test.ts` | 4 | 同流程、快照、诊断排序 |
| `rework01-regressions.test.ts` | 24 | 本轮新增：D01–D17 边界与裁决修正 |
| **合计** | **78** | 0 失败 |

## 3. 独立对抗结果

- 原候选基线复现：**4 PASS / 44 DEFECT**（`evidence/00-original-audit-baseline.log`、`.json`），与审核归档一致。
- 整改后（适配脚本）：**48/48 PASS**（`evidence/11-wpb-adversarial-audit-rework01.*`）。
- 适配 7 项：BUG-02、VER-01、VER-03、LEG-02、CFG01-03、CFG08-02、CFG03-05；原因与裁决见 `DEFECT_CLOSURE_MATRIX.md`。
- 原审核脚本与结果保留在 `archive/be-001-r1-review`，未修改。

## 4. 未执行项（NOT_RUN）

| 项 | 原因 |
|---|---|
| Cocos Creator 3.8.8 / 微信真机运行 `@idle-fishing/game-config` | 本包无平台运行时；仅 Node + tsc（NodeNext/Bundler）验证 |
| 正式 `config/rules`、`config/content` 全量校验 | 正式内容未就绪（DI-02） |
| 数值平衡、成功率、长期经济、回本周期 | S3 / IF-002+ |
| T09 真实广告、真机内存/多设备性能 | 沿用既有 BLOCKED/OPEN（ISS-001/002/003） |

## 5. 复跑

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:be001
npm run verify
node reports/backend/BE-001-REWORK-01/evidence/11-wpb-adversarial-audit-rework01.mjs
```
