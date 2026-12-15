# IF-CONTENT-P1-CONFIG · CP3 交付索引（CP3_DELIVERY_INDEX）

- 性质：L1 可追溯交付索引；不构成新授权、不重打包、不复制历史证据。
- 哈希口径三分：**文件字节 SHA-256**（工作树/blobs 内容哈希，本轮 D01/D05 实测）；**Git 对象身份**（blob OID，SHA-1）；**工程规范 contentHash**（canonical JSON，游戏配置用）。三者不可互换。

## 1. 固定身份

| 项 | 值 |
|---|---|
| 唯一固定实验配置候选 | commit `699846174aff8d575a96938cb094cefbbf226137` |
| 固定 contentHash（config=manifest） | `c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab` |
| 配置身份 | schemaVersion=1 / configVersion=ifp1.config.0.1.0 / engineVersion=engine.v0.3 / contentPackId=pack.ifp1.core / experiment=true / enabledFeatures=[] / 无 legacyRulesetVersion |
| 固定技术基线 | `7a634657e3d404ecef0137f70910b3de1aa7eea5` |
| 固定设计基线 | `7e081c66757fc69a4359785bce5cf7a5f3f8c63e`（PRODUCT_DESIGN v0.24） |
| main | `3c5e8c3dd9bd3ccee3f6b9d82e9da145923b0836`（本轮未变） |
| FE-UI-001 阶段归档 | `82b483af38bfb80ff3e914a01440ab9105491c32` |
| P0 归档 | `96adda3a60da6feb273e79066079f537c35488d5` |
| BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| BE-010（暂停） | `3337c9303d2f4107d13264f8287f83fd6443ceda` |

## 2. 七项固定文件：字节哈希 + Git 对象（实测，evidence/cp3/02-d01-identity-and-fingerprints.txt）

| 文件 | 字节 | 文件字节 SHA-256 | 固定 blob OID（699846174） | HEAD blob OID（3c087de） |
|---|---|---|---|---|
| config/rules/if-content-p1/identity.json | 183 | 6e07f679…569559 | dcd1801c132489b6fb747fb00ebb9634f07232eb | 同左 |
| config/rules/if-content-p1/rules.json | 4545 | ca1946f6…b20793a | b957ce371ed849114353d02f992b260317b28605 | 同左 |
| config/content/if-content-p1/content.json | 92540 | 426914218…e1f7706 | c9a4d90d9b94e54d0dbc7ae57628bd4d8cdd7f43 | 同左 |
| tools/if-content-p1/pack/build-pack.mjs | 5509 | 1f20139f…3f60973 | f484044a24da5df630a16d9dfc033e511c65e5c5 | 同左 |
| config/scenarios/if-content-p1/config.json | 71648 | 7b81ee77…cf974d2b3 | ed94ec9ca80fb080841d824e75491ac667c7eab1 | 同左 |
| config/scenarios/if-content-p1/manifest.json | 2716 | 327448fb…c75699c7d | 9e6245eed57d26ecb4d0f841320bdc51cd3998e8 | 同左 |
| config/scenarios/if-content-p1/validation-report.json | 3728 | d15f6229…b9c67898567 | 106b8c46fd1c59b46edd66eccd229d8aa0ffee79 | 同左 |

- 结论：工作树字节 = 固定 blob 字节 = CP1_MANIFEST 登记值；HEAD blob OID 与候选完全一致（CP1→当前配置/工具零漂移，`git diff --stat 699846174..HEAD -- config tools` 空）。
- 22 项集合摘要（count/sha256）直接读取自固定 manifest（打印于 02 证据文件），未重新运行验证器。

## 3. 阶段交付与治理 SHA（按事件序）

| 阶段 | 角色 | SHA |
|---|---|---|
| CP0 启动归档 | 主控 | `271e01a499fe095507ed1255058e55b6572ec067` |
| CP0 指针登记 | 主控 | `79d9fa7c81f4111292b29d64aabd82f41798f0af` |
| CP0 接手声明 | 执行者 | `02d0a9f544436420010c4de318b5d371f80f8fd8` |
| CP0 交付 | 执行者 | `8e37c48e39bffde3d6ead9fff5b0c09d722d4878` |
| CP0 同步回执 | 执行者 | `d1b8bd677e4a90d546a807b747a9d432f87617b9` |
| CP1 授权归档 | 主控 | `13680d4d84aff1419a872abfef8299f45dfd7808` |
| CP1 接手声明 | 执行者 | `6d67ccf4bc4164b58b3daa2fe1e3d2dec133be15` |
| CP1 H1（源+工具） | 执行者 | `6592720048c60ac9b929fec87dcd83e3a3d00817` |
| CP1 固定候选（H2） | 执行者 | `699846174aff8d575a96938cb094cefbbf226137` |
| CP1 同步回执 | 执行者 | `9b4940df1b2c8ba19ec993ee915042faa12d8afd` |
| CP1 主控预审 | 主控 | `c6f89438ff40b1c0c1f17948821a7ca5f75e59e0` |
| CP2-A 授权归档 | 主控 | `9c2442492f4a5b94ce6335ea578571e5a3ada1f1` |
| CP2-A K0/K1/K2/回执 | 执行者 | `b880bf0` / `75dbcd1` / `6e1d66a6a38fae06eff796235a47403f10f9ad80` / `0a53951b250153f9fa967fb173e9729ead49b19c` |
| CP2-A 主控预审 | 主控 | `7480e7de0b9d6a0c74a2940ea56a5f91367a954d` |
| CP2-B 授权归档 | 主控 | `c999ea1744d92753dff14ad5cc85105a63f5a82c` |
| CP2-B K0/K1/K2/K3/回执 | 执行者 | `834552e4…` / `8c4e2f11…` / `1eacf6fc…` / `8112286ad33d96be01a536323da02d0fe0f19e14` / `b15a55673aad0af5b1864822b56dc1af4bd8afbe` |
| CP2-B 预审 / R1 授权 | 主控 | `a401a155586a81bfae3369cdd7557f36f06a7bd5` / `911498fd99dde37f53be9a47bedc9f80f6cd8e9a` |
| R1 R0/R1C1/R1C2/R1C3/回执 | 执行者 | `f1a2b14` / `1a5d28c` / `1dd93c5` / `0cf9028adae4cdb33b03de6d23d6a95c0db7301e` / `4d379eca1915118dde49980d4d2299729b4b320a` |
| R1 主控复审 | 主控 | `d23dd84656e7c5d3480716da4130ad5ecbf36fd6` |
| CP3 授权归档 | 主控 | `3db4cf8740aabbe97ca4acc859f302dbe353e0b1` |
| CP3 C3-0 | 执行者 | `3c087de5f3afc585551f9c217f249e493d39d352` |
| CP3 C3-1 | 执行者 | 本提交（SHA 由外部 ls-remote 回执给出） |

## 4. 正式材料与任务书路径

| 类别 | 路径 |
|---|---|
| 持久任务入口 | reports/content/IF-CONTENT-P1-CONFIG/TASK.md |
| 阶段任务书 | TASK-CP1.md、TASK-CP2A.md、TASK-CP2B.md、TASK-CP2B-R1.md、TASK-CP3.md |
| 授权/状态事件 | EVENTS.md（仅追加，历史前缀完整） |
| 本阶段正式材料 | IMPLEMENTATION_REPORT.md、TEST_REPORT.md、ISSUE_REPORT.md、CP3_DELIVERY_INDEX.md |
| 历史阶段报告 | CP0_REPORT.md、CP1_REPORT.md/CP1_MANIFEST.md、CP2A_REPORT.md/CP2A_MATRIX.md、CP2B_REPORT.md/CP2B_MATRIX.md、CP2B_R1_REPORT.md/CP2B_R1_MATRIX.md（全部只读未改） |
| 证据索引 | evidence/cp1/（含 04-reproducibility 等）、evidence/cp2-a/07-sha256-index.txt、evidence/cp2-b/10-sha256-index.txt、evidence/cp2-b/r1/11-sha256-index.txt、evidence/cp3/*（本轮） |

## 5. 既有索引逐项复核（D05 实测，evidence/cp3/03-d05-index-hash-verification.txt）

| 索引 | 复核条目 | 匹配 | 缺失 | 失败 | 备注 |
|---|---|---|---|---|---|
| CP1_MANIFEST.md | 8 | 8 | 0 | 0 | repro-run2/* 为相对 evidence/cp1/ 的简写，按该基准解析 |
| evidence/cp2-a/07-sha256-index.txt | 150 | 150 | 0 | 0 | — |
| evidence/cp2-b/10-sha256-index.txt | 59 | 59 | 0 | 0 | — |
| evidence/cp2-b/r1/11-sha256-index.txt | 71 | 71 | 0 | 0 | — |
| **合计** | **288** | **288** | **0** | **0** | 索引自引用与 EVENTS 按既有约定排除 |

- 复核方法：逐条按索引登记的**文件字节 SHA-256**重算比对；任一缺失/不匹配即停止（实际无）。
- 既有已接受的 EVIDENCE_GAP（完整历史终端转录缺失等）继续保留，不在本轮重造。

## 6. 本轮新材料哈希

四份正式材料与关键证据的 SHA-256 见 `evidence/cp3/05-cp3-delivery-sha256.txt`（清单不自引用自身与 EVENTS.md；材料提交 SHA 由独立远端回执给出）。

## 7. 限制

- 历史检查点瞬时 push/ls-remote stdout 未全部逐条独立留存（历史同步证据限制保留）；完整原始终端转录为 EVIDENCE_GAP（8 份 tail 片段已恢复）。
- 时间元数据以本机 mtime/会话记录为准，存在历史不一致观察，不据此推定伪造。
- 本索引不把字节 SHA-256 当作 Git 对象身份或 canonical contentHash；也不代表正式发布、绑定或冻结。
