# BE-009 独立审核材料归档清单（Evidence Manifest）

- 正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 归档执行状态：`FREEZE_ARCHIVED`

## 1. 来源与归档位置

| 项目 | 值 |
|---|---|
| 原始审核输出目录 | `E:\idle-fishing-review-output\BE-009-R6-OPUS-REVIEW` |
| 仓库归档目录 | `reports/backend/BE-009-FINAL/` |
| 独立报告归档 | `reports/backend/BE-009-FINAL/independent-review/` |
| 原始证据归档 | `reports/backend/BE-009-FINAL/evidence/` |
| 审核者 | Claude Opus 5.5 |
| 审核状态 | `BE-009_R6_REVIEW_PASS` |

## 2. 文件数量

| 分类 | 文件数 | 说明 |
|---|---:|---|
| 独立审核正式报告 | 7 | `REVIEW_REPORT.md`、`REVIEW_SUMMARY.md`、`TEST_VERIFICATION.md`、`ISSUE_CLOSURE_MATRIX.md`、`ISSUE_LIST.md`、`OBJECT_IDENTITY_AND_ALLOCATION_REVIEW.md`、`COMPATIBILITY_AUTHORIZATION_REVIEW.md` |
| 原始证据 | 69 | 环境/Git 元数据、退出码、正式测试日志、独立探针源码与 `.path.diff`、R1 重生成文件与哈希、探针比对 |
| **合计归档文件** | **76** | 不含本清单自身 |

> `evidence/probes/` 保留探针源码（`.mjs`）及其相对 R5 原件的路径适配 diff（`.path.diff`）；`evidence/r1-regenerated/` 保留真实 R1 五个物理文件。

## 3. 完整性与脱敏

- 哈希算法：SHA-256（`sha256sum`）。
- 归档文件与原始审核输出**逐字节一致**：对 76 个文件逐一比对源目录 SHA-256，全部匹配（见 §4 表）。
- 脱敏：经对账号凭证、令牌、私钥、`_authToken`/`npmrc`、用户目录路径等模式扫描，**未发现**凭证或敏感环境信息；归档内容保留原样，**无需脱敏**。报告中出现的仅为公开仓库地址 `https://github.com/Revee1106/idle-fishing.git`。
- 历史 R1～R6 开发/审核报告未被覆盖或改写；Codex 的历史 R6 审核尝试保持独立历史记录，不计入本轮独立验收结果。

## 4. SHA-256 清单

归档机器可校验清单另见 `SHA256SUMS.txt`（`sha256sum -c` 格式，覆盖 76 个文件，不含清单自身与本文件）。

| 归档文件（相对 `BE-009-FINAL/`） | SHA-256 |
|---|---|
| `evidence/README.md` | `55f3d1a163917e206245f6d025cac2709ffb14b6eb689c2e482688b0f91708c6` |
| `evidence/curve-consistency.log` | `a645164cb6db5017897f551ba02eb4b67a34a8ab07f22d79921fc4ef2302b562` |
| `evidence/d02.log` | `1493b011312b12610f9e06000a15145d5bb84657269a3bba1dc04fb611576d85` |
| `evidence/environment.txt` | `0b6a5a025bab6f1a601c96ea4dde9242bf4d4c2682fcfed758a24abcd8a8447f` |
| `evidence/esm-consumer.log` | `05e5da23cb05cca7a7404bc54b14f1164e5d1e557bd74669247ceaa7cef0d071` |
| `evidence/exits.txt` | `7c57b19a8caeef3e31160848a664d1929f06b88d5c44b8bc91bbb82103195fd6` |
| `evidence/git-after.txt` | `97a75aa2255270167a81a85a566b6f29345318c14eac12c90ae1c76bb41b7d6c` |
| `evidence/git-before.txt` | `97a75aa2255270167a81a85a566b6f29345318c14eac12c90ae1c76bb41b7d6c` |
| `evidence/git-scope.txt` | `bf54f1f8c7c45d2de1f973538a7efa91241831d5f2666a15815d08318a5a9e5c` |
| `evidence/npm-ci.log` | `a002695fc79d0d7cfdcc3901f61726d33ecba29d81371ae615ef7c6f6f7af5b1` |
| `evidence/probe-business-ledger.log` | `d9b89f7ba032b5387c6c56a1debd0b756942d8345d776f2484e5b683107e24a8` |
| `evidence/probe-capacity2-independent.log` | `4cd822cd3bc7994f941dcc515ce112147f494fcf32969c8ab259b2dc7a5cfd2e` |
| `evidence/probe-d04-watermark.log` | `da3876081ac376c31decd8cd2e9240f4377f96ea69af68dc626c30c972f12c43` |
| `evidence/probe-independent-boundaries.log` | `9c7f1c4e59f057335185694e1d23fbfa394223a3ff253b1da4a980ab0ccca595` |
| `evidence/probe-independent-original-on-r2.log` | `ef7e504171bdb5100bf146ffb7f9c06de43116702c31f0e06de51b228a601252` |
| `evidence/probe-independent-r2-boundaries.log` | `35d5bdfe90f337572e18e463fb077645cbc00d1d56221e4fbc477d1b649ee821` |
| `evidence/probe-pending-and-allocations.log` | `b65995e3fae347001139faffb3d1cf5cb701479ff3841ee0211ec27a082194a5` |
| `evidence/probe-real-r1-save.log` | `bed04f650bea58c6143d5cb2eac300189e618c8b97eb84b00416a94dfaa31fa2` |
| `evidence/probe-retention-and-d04.log` | `0b9800ccc646318a4b3cab0f3c7d769c244a6fde63121b3d6fafe6c172b07274` |
| `evidence/probes/business-ledger.test.mjs` | `9d05060b8dee88180a18809c546caa9fd2b2bff9370da9ab9ab33be48621c852` |
| `evidence/probes/business-ledger.test.mjs.path.diff` | `1157e2e0e659c38904ceb304295380b04d671bb1c168d703c2a1ed5a0e91140f` |
| `evidence/probes/capacity2-independent.test.mjs` | `e9c1073607e9699b8f4ec61b1a5589752d164d8421a91dc370ca77aea2e7f490` |
| `evidence/probes/capacity2-independent.test.mjs.path.diff` | `bba081c746aeeccc14c33e57a23cb1c69514a762533b3f75a189a57d87619884` |
| `evidence/probes/d04-watermark.test.mjs` | `38ff5238ce3e17688cbb0a38c8a9747703c11d753018fa7c05c87f3068e0abba` |
| `evidence/probes/d04-watermark.test.mjs.path.diff` | `81add38700bd53c776872745d3b44562f9f402c0f5ce6bd8d8be2131e77c9aaa` |
| `evidence/probes/gen-r1-fixed-identities.mjs` | `ff719f8a06a201adf4553ff7114632b249bc727a588375d674e2af3aed1d81f2` |
| `evidence/probes/gen-r1-fixed-identities.mjs.path.diff` | `462bd015186b54e9737de2b11c1431d8b50ea2fb819e6e5da0f8a6a327f301b6` |
| `evidence/probes/independent-boundaries.test.mjs` | `049d62cc2c6ad323fad73db86a2e80656208c955e2ceb225673ffaed1c6bb0cd` |
| `evidence/probes/independent-boundaries.test.mjs.path.diff` | `53afcc2f96d8148a4e59da7f4939363ff38cfd53855c12d463fcb7a2ff28db31` |
| `evidence/probes/independent-original-on-r2.test.mjs` | `4f201e7efef78f8bec3e4f15fab6cbbbabea8dfdbaca1eaf0c9ca8a04f256051` |
| `evidence/probes/independent-original-on-r2.test.mjs.path.diff` | `f1206854d231cfbcc1aa1e1da9ca410a2c2882c7689d058a8b9b00165573d149` |
| `evidence/probes/independent-r2-boundaries.test.mjs` | `00636ea6b7d4ad6b013d533d20364a07f3a8f1767eeed110465ac5b46a2908c7` |
| `evidence/probes/independent-r2-boundaries.test.mjs.path.diff` | `dc9ed85a8174959a26a424c9c5393ec4c2539937625ccdd5c2e06e583f359e0f` |
| `evidence/probes/pending-and-allocations.test.mjs` | `bfff445d710417a8fcfefc233702be09e1890fb5d0eab5a2389644afa6d596c2` |
| `evidence/probes/pending-and-allocations.test.mjs.path.diff` | `09b1c5dd450e1ef629ab54e5de4ab624ead244a548a703ef6097d1ca5b821895` |
| `evidence/probes/r6-vs-r5-probe-comparison.txt` | `7ebc5eb28f973918dc25040685b575868a3e4fd4295ca5fd9fa5eafa0e11549a` |
| `evidence/probes/r6-vs-r5-probe-diff.txt` | `9b6b4ae56607b898d495391008d3c2f07885bc282147faddb71e04990c18853a` |
| `evidence/probes/real-r1-save.test.mjs` | `7cbecfc4dbcd405558544172266b94e233d2cf10d3a47ccccc4be6502f98a67a` |
| `evidence/probes/real-r1-save.test.mjs.path.diff` | `9a957f35851368a15425ae4b4cf30c3274e0d90be9d246ac9b265d7662fc4d30` |
| `evidence/probes/retention-and-d04.test.mjs` | `45533a99a7d7a37e4011b777c4728d209d37e3073c1e5d3d4cd011eda6076dc9` |
| `evidence/probes/retention-and-d04.test.mjs.path.diff` | `d71e2a066393a15c73b266182227a04eb88e1c6efe91e077c8148127baddb712` |
| `evidence/r1-build.log` | `5f4dae766def2031d55dce7be4dcb846ade334217f70c067c466ecea297324c8` |
| `evidence/r1-hashes.json` | `aaeb2e1d099089d3ebb51c4ab1f2ad3cafec21f15036330e5821f7dac9043fce` |
| `evidence/r1-npm-ci.log` | `177f751d6f32040a5e1aced16cbb12192779cb6348febaf603480553a8238530` |
| `evidence/r1-regenerate.log` | `25ffb405405c5c3cf3c3b95b24df891559e380ffe27fded3b9845c5d78d4538c` |
| `evidence/r1-regenerated/save_generation.json` | `b56b0e7f70fecc298d2022013ed30c688e81f749715f0d710a4db9454c18af0e` |
| `evidence/r1-regenerated/save_history_meta.json` | `f25be92cb4496a75776b103929543221343feae7146e8370408768f903ee104a` |
| `evidence/r1-regenerated/save_slot_0.json` | `53a3e967a2562ee4751351bc60c777fa6a54e469279242532139519ad2933fe6` |
| `evidence/r1-regenerated/save_slot_1.json` | `e6226f0826a8c14d754752a2c8d46a3c3c29949786f9156d6c19e92427933363` |
| `evidence/r1-regenerated/save_slot_2.json` | `59985c3a62a2640b67113411b9dcaacf33a0b1d074132fb0690cb7f42035150f` |
| `evidence/r5-retention-matrix.log` | `18ff7d8d64da6d21fb237767438724c9f50c614325eb030f43bebd409ef8657a` |
| `evidence/r6-allocation-attribution.log` | `36182bc05351852a797813e4cbe1aeb38be16b23a3ed13c942eff48a7b9077aa` |
| `evidence/r6-compat-authorization.log` | `26f44509f90c6555f02b287016de5ac9fe34d7e9297220e38624e85c2986d679` |
| `evidence/r6-object-identity.log` | `280294723a318ec4dc8d43b6215303c4780d36076dbcb5255cdc6661b87e748d` |
| `evidence/remote-head.txt` | `3b3c631f1bde4eec501e4f6a637b90d64782becccce89bb5140864fc28027af8` |
| `evidence/review-clone-status.txt` | `1754179db034157d76671533fd746fbf7f81b78b4ce4aa97307f446dbbf44d40` |
| `evidence/save-t06.log` | `ae5e8ad56395ddb8c6d500a84ed3db153cdd11324e14d2722198a506fcba62b8` |
| `evidence/typecheck-cocos.log` | `071e191a4dac39fee4f00048f3537aa734a062dcece0d45b6fa046117261ac6b` |
| `evidence/typecheck.log` | `851cd71d800d03f94559baa1d1eb858b95f8a131081887411ce8a6cadf8523e0` |
| `evidence/verify-be001.log` | `e1823e8a6988682e9fb824bd6da1691329eed8fd0e70bec7de2c42b279d953c5` |
| `evidence/verify-be002.log` | `83e69228f3541f3b9ed991d811260b2e2b4e28003b4673da8a80640abdd7a153` |
| `evidence/verify-be003.log` | `1aff43b9a97c5ffe03b33c14231bffc63898c21361e1d87ee024f074103a51ac` |
| `evidence/verify-be004.log` | `d79faca5b0195ed533aab9e7685ac2949f8468108f2f56ffcc7f5a08b109c076` |
| `evidence/verify-be005.log` | `9ee00671dccf7eca56b2c01f4ebde827203f49cd83d48cf937e99ea493d2baec` |
| `evidence/verify-be006.log` | `2805b95553372e076bd9efa226836aa714e0c327c3e518a6c10452d09b35bacb` |
| `evidence/verify-be007.log` | `e96f763af6fba33c4dd0aed82d004106ae38037cd39e08418bf665be6eb6b988` |
| `evidence/verify-be008.log` | `b8c95a831b1d3c0c5f339591f482eea44104e7be2e865c11629987c6cc34c593` |
| `evidence/verify-be009.log` | `fdb5e0eb2c0299a04a10db5d9ff35c97beabcafb165d0aa999805ccbc1a3435d` |
| `evidence/verify.log` | `8ddd49c20c40df7b0485a1f5135688cccf2c2afae410579f1190d3d689867fec` |
| `independent-review/COMPATIBILITY_AUTHORIZATION_REVIEW.md` | `64b01ce71a448bd5e269a3db4295d2a4624de5f7cb285ab302bbbb30ba72b787` |
| `independent-review/ISSUE_CLOSURE_MATRIX.md` | `738ae6a6eef03386463e5769871988a1e5b660ace1b86a5a031d89b826051522` |
| `independent-review/ISSUE_LIST.md` | `bed3f7709f66f9a0f2926d77ebe826ac77113c0ffb1899273d0e0aa725950625` |
| `independent-review/OBJECT_IDENTITY_AND_ALLOCATION_REVIEW.md` | `bad9e003d9c07b0307a161b0a927c7e7d2a17838740638b8c4b83eb093090378` |
| `independent-review/REVIEW_REPORT.md` | `50b5baee13045f7c58226b2be2c9beb36c662d9f59d85bcd837494b139153fab` |
| `independent-review/REVIEW_SUMMARY.md` | `7f0a115f23fd34174deb00cf326b2fd404f908f8f21aab0e2e3ff5fe5ff3da40` |
| `independent-review/TEST_VERIFICATION.md` | `c12463de838ec62573d9f456171d3980373ca02a4a7fc1a511d66c7e003291e2` |
