# IF-CONTENT-P1-CONFIG · CP1 证据索引（CP1_MANIFEST）

- 性质：证据索引（非第二授权台账、非正式配置、非冻结材料）。
- 生成时间：2026-12-15（Asia/Taipei；具体时分秒 UNKNOWN）；执行者 DeepSeek 4.1 Flash 1017。
- 生成基线：dev/if-content-p1 @ 13680d4d84aff1419a872abfef8299f45dfd7808 之上（本索引所在提交的父提交见 git 历史；自身 SHA 不自引用）。
- 全部 SHA-256 为文件字节哈希；contentHash 为工程规范（canonical）用途哈希。

## 1. 配置源（实验专属）

| 文件 | SHA-256 |
|---|---|
| config/rules/if-content-p1/identity.json | 6e07f679c2e9435ca78f1d096f026b3f92ec4a01e7e93d995a86c89ec9569559 |
| config/rules/if-content-p1/rules.json | ca1946f6c973701b9cd97bf84ef9c307f241464001e762d68cef468acb20793a |
| config/content/if-content-p1/content.json | 426914218ae134a5cd700eb1cfc7cdc3ac85565e2081d981c8b9932a9e1f7706 |

## 2. 打包/校验工具

| 文件 | SHA-256 |
|---|---|
| tools/if-content-p1/pack/build-pack.mjs | 1f20139f623f4218671405dceabcb73cb225d50e0f40ceec1b7d463853f60973 |

工具行为：strict JSON 读取三份源（真实 parseStrictJson）→ 组装 GameConfig/ConfigManifest → 真实 computeCollectionDigests（22 项 UTF-16 排序）与 computeContentHash → 真实 canonicalStringify 写出 → `validateConfig(JSON_TEXT, 'SIMULATOR')` 校验并落盘 validation-report.json；ERROR>0 时退出码 1。

## 3. 实验产物（规范 JSON）

| 文件 | 字节 | SHA-256 |
|---|---|---|
| config/scenarios/if-content-p1/config.json | 71648 | 7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3 |
| config/scenarios/if-content-p1/manifest.json | 2716 | 327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d |
| config/scenarios/if-content-p1/validation-report.json | 3728 | d15f62297798f4c023a5a352c1e20c76d887da2531794dab98092b9c67898567 |

- contentHash（config=manifest）= `c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab`
- 身份：schemaVersion=1 / configVersion=ifp1.config.0.1.0 / engineVersion=engine.v0.3 / contentPackId=pack.ifp1.core / experiment=true / enabledFeatures=[] / 无 legacyRulesetVersion。
- 校验：usage=SIMULATOR，ok=true，ERROR=0，WARNING=1（CFG_WARN_EXPERIMENT_PACK，预期）。

## 4. 报告

| 文件 | SHA-256 |
|---|---|
| reports/content/IF-CONTENT-P1-CONFIG/CP1_REPORT.md | b0964cf9455c2b9b33a8f77261d83f1b677746e750ec84b5ed464dc7a2701787 |

## 5. 原始证据（evidence/cp1/）

| 文件 | SHA-256 | 内容 |
|---|---|---|
| 00-remote-heads.txt | 70f0b90df3477e0ff3f26ba3bc12b63b07fb8cf2a273c63c4fd9ceb1688e3ba8 | 58 远端 heads 原始快照 |
| 01-workspace-verification.txt | a6a9a117c1ee79abce4d1710a52441b6ef92e9386b2f71d21a6cf00a74172ac9 | 克隆/基线/环境/负责人当次确认原始记录 |
| 02-toolchain-and-builds.txt | 235b6df6e876de390e41eea0e17423e9b86c24d884bcb730075f39997d0a1321 | npm ci/构建/typecheck 命令与退出码 |
| 03-pack-run1.txt | 806ab82a32a841df4f7d57ef4569882f544bcf19211ba0d208e0368125a4a32e | 生成 1 原始 stdout（校验/摘要/哈希） |
| 04-pack-run2.txt | 6df6b1b8706a45d7bfb2d362f001c96f5d4070a254a33d3bdea768ad317ce1e4 | 生成 2 原始 stdout |
| 04-reproducibility.txt | 01f25a1bdf8cf0d73a8d3c606d33e47a28b3d1068ae771a25231ee1318148d2f | cmp 逐字节一致与双次 SHA-256 |
| 05-coverage-checks.txt | ac04c3be73a2ec965b3cac5de550409939b9b5f01a5ffadb729edbcfb0ead691 | 22 集合计数/19 组合/禁档/初值核对输出 |
| 06-protected-paths-and-scope.txt | a6a2e87647a8460888b9c7875238e817b79d961b3051474b46fa5de37fe94e06 | 变更范围与受保护路径零差异 |
| repro-run2/config.json | 7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3 | 第二次生成产物（与 run1 逐字节一致） |
| repro-run2/manifest.json | 327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d | 同上 |
| repro-run2/validation-report.json | d15f62297798f4c023a5a352c1e20c76d887da2531794dab98092b9c67898567 | 同上 |

## 6. 关键哈希摘要

- contentHash：c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab
- 输入源：identity 6e07f679… / rules ca1946f6… / content 426914218…（全文见 §1）
- 例外说明：本索引不收录 CP1_MANIFEST.md 自身与 EVENTS.md 的哈希（自引用与追加型文件）；其历史以 Git 提交为准。
