# FE-002 独立审核材料归档清单（Evidence Manifest）

- 正式冻结代码 SHA：`66b702425a41a7cd64be2f7a09eac131fb845e39`
- R5 代码与测试提交：`86647d2b26385b28d157f30f60788d7264270f08`
- 项目负责人裁决：`FE-002_FINAL_PASS`
- 归档执行状态：`FREEZE_ARCHIVED`

## 1. 来源与归档位置

| 项目 | 值 |
| --- | --- |
| 原始审核输出目录 | `E:\idle-fishing-review-output\FE-002-R5-REVIEW` |
| 仓库归档目录 | `reports/frontend/FE-002-FINAL/` |
| 独立报告归档 | `reports/frontend/FE-002-FINAL/independent-review/` |
| 原始证据归档 | `reports/frontend/FE-002-FINAL/evidence/` |
| 独立审核方 | Claude Opus 5.5 |
| 独立审核状态 | `FE-002_R5_REVIEW_PASS` |

## 2. 归档文件统计

| 分类 | 文件数 | 总字节数 | 说明 |
| --- | ---: | ---: | --- |
| 独立审核正式报告 | 4 | 25146 | `REVIEW_REPORT.md`、`ISSUE_CLOSURE_MATRIX.md`、`TEST_VERIFICATION.md`、`REVIEW_SUMMARY.md` |
| 原始证据文件 | 107 | 5747479 | 构建/类型检查/Node/探针/隔离审计/Chrome E2E/真实鼠标操作日志、JSON、截图与探针脚本 |
| **合计原样归档文件** | **111** | **5772625** | 不含本清单、`SHA256SUMS.txt` 及本轮新增归档说明文档 |

## 3. 一致性核验与敏感信息扫描

- 核验方法：对源目录 `E:\idle-fishing-review-output\FE-002-R5-REVIEW` 与仓库归档目录 `reports/frontend/FE-002-FINAL/` 逐文件核对文件大小与 SHA-256。
- 核验结果：**111 / 111 文件字节大小与 SHA-256 全部一致，0 差异（Mismatches: 0）**。
- 原样保留：未改写四份独立审核报告及任何原始证据；未覆盖或改写历史 `FE-002` 及 `FE-002-R1`～`FE-002-R5` 目录内容。
- 敏感信息扫描：对非图片文件扫描 `token`、`password`、`secret`、`apikey`、`npmrc`、`cookie`、`bearer`、`credential`、`Authorization` 及 `C:\Users\` 路径，仅命中测试协议字段名（如 `confirmDelete` 的 `challenge.token`、`corruptMarkerPreview.confirmation.token`）与 `RetrySessionToken` 类型名，**未发现账号凭证、私钥或其他敏感环境信息**，无需脱敏，全部原样归档。
- 机器可校验清单：见同目录 [`SHA256SUMS.txt`](SHA256SUMS.txt)（标准 `sha256sum -c` 格式，覆盖全部 111 个原样归档文件）。

## 4. 逐文件来源、大小与 SHA-256 清单（111 项）

| # | 归档路径（相对 `FE-002-FINAL/`） | 原始来源（相对 `FE-002-R5-REVIEW/`） | 大小（Bytes） | SHA-256 |
| ---: | --- | --- | ---: | --- |
| 1 | `evidence/00a-env.log` | `evidence/00a-env.log` | 1585 | `1d7020b214bc898e27ac7ba3ae7e89846108c25d9b14ad045881a65121a76a29` |
| 2 | `evidence/00a-env.txt` | `evidence/00a-env.txt` | 1613 | `9e91d096778a4ff54f27e41caa87f8f621f89a3ef9b7c65aea945d6c7e7d2be7` |
| 3 | `evidence/00b-controller-diff.patch` | `evidence/00b-controller-diff.patch` | 4667 | `0317dba9ce75388305edf1b1e5c84cc67a993212fa16736ef4d19388df6702cc` |
| 4 | `evidence/00-git-provenance.txt` | `evidence/00-git-provenance.txt` | 1058 | `7d662672cf4f730aac9887421e7c34e676798a25c46e723177597d3d18c1fc5e` |
| 5 | `evidence/00-npm-ci.log` | `evidence/00-npm-ci.log` | 29 | `bd6166a2cc39f47d797e5084274e25f62ddb7523723040bf0fa00b4d136bd583` |
| 6 | `evidence/01-contracts.log` | `evidence/01-contracts.log` | 165 | `2cb476c7c0ba6a4a53d0bb889c3d2ddc94f9214a1689a0c2679a1718974d4a55` |
| 7 | `evidence/02-config.log` | `evidence/02-config.log` | 166 | `57fd2dce4fe7b53819a48061d81b797f90cf802a188b6376acfa4c79aa2d1e40` |
| 8 | `evidence/03-cocos.log` | `evidence/03-cocos.log` | 1216 | `bad6c033ef09359eca217f9b46cbb73bf767f52bdab63b18f141103ca8e7597b` |
| 9 | `evidence/04-application.log` | `evidence/04-application.log` | 181 | `0545adf1b2f529a5a4a47fc9658ae52023cc3f0540baea6945d96fdf240cf093` |
| 10 | `evidence/05-cocos-application.log` | `evidence/05-cocos-application.log` | 572 | `4c4a4553ab773d1246f5bff8ecc7e7e7ba59a775eb4297b88f58cf005ba325c2` |
| 11 | `evidence/06-smoke.log` | `evidence/06-smoke.log` | 512 | `1246a9f2ffde13f47d7b00a9ea03b6d2f0ec1697e96ba7a3119895dfe84ac06c` |
| 12 | `evidence/07-sync.log` | `evidence/07-sync.log` | 337 | `f850be7c5eb8c38d1b0d1b67e995f7082bc1a69139de69da088ca10d15d85287` |
| 13 | `evidence/08-typecheck.log` | `evidence/08-typecheck.log` | 954 | `b4290f2ce2590e93f2f386413f677a1727accbc741dc0bb4cbec29eecdec8533` |
| 14 | `evidence/10-fe000-node.log` | `evidence/10-fe000-node.log` | 5720 | `ecdd111013240cd7bd5442d2a1ab62d974f243332298ed124f536167fb7be97e` |
| 15 | `evidence/11-fe001-node.log` | `evidence/11-fe001-node.log` | 5798 | `8c20bd101c0de593b7c64bdfe9b23798096a60e33e196d51082a8c63407b1f82` |
| 16 | `evidence/12-fe002-node.log` | `evidence/12-fe002-node.log` | 3340 | `6c3b628493943f6105df142df78836c73289e2cf8a248e7994bd2d73852474f0` |
| 17 | `evidence/13-fe002-r1-node.log` | `evidence/13-fe002-r1-node.log` | 2261 | `1a608a88f4251efdf5344fff077c92b8c09157df5e13687ad9a283165cbb5209` |
| 18 | `evidence/14b-fe002-r2-node-after-build.log` | `evidence/14b-fe002-r2-node-after-build.log` | 1170 | `dd64b75e434adec0ebe16a60e5bcb07615fa6f43a6ab6019116bd805627a9dc0` |
| 19 | `evidence/14-fe002-r2-node.log` | `evidence/14-fe002-r2-node.log` | 2204 | `15b3a0f0613f39cf4ff0131132686ce9f2d49262b660704c7101f8dbce1b8d7e` |
| 20 | `evidence/15b-fe002-r3-node-after-build.log` | `evidence/15b-fe002-r3-node-after-build.log` | 1093 | `af1346f6f02f55edc3822611c6eb2411062d9aa7b4240e6aae462cab16d150e2` |
| 21 | `evidence/15-fe002-r3-node.log` | `evidence/15-fe002-r3-node.log` | 2097 | `44bd57dc072ed1c5f4bc548f7fcb2ac3c8b69bfc26ade1a3541ca339513d4902` |
| 22 | `evidence/16b-fe002-r4-node-after-build.log` | `evidence/16b-fe002-r4-node-after-build.log` | 1141 | `4fcb27e8977f57e46ac59b1721a21a3bfddc13fae546066346678598f8eccabe` |
| 23 | `evidence/16-fe002-r4-node.log` | `evidence/16-fe002-r4-node.log` | 2185 | `6feedf369e94ccd3cda8357dd44af0ef540a690e3790de78c855a12dd37b3d10` |
| 24 | `evidence/17-fe002-r5-node.log` | `evidence/17-fe002-r5-node.log` | 885 | `14f54142e50a1d4a9ffbe807645f8fb9872ce054bdc3cbeafb88b0bd711514d8` |
| 25 | `evidence/30-red-r4-probe32.log` | `evidence/30-red-r4-probe32.log` | 4464 | `059018d3d87cf8a196b63089e63e4bce8cb3050d2cffc2e19b53a4bd1eba9e6d` |
| 26 | `evidence/31-red-r4-probe33.log` | `evidence/31-red-r4-probe33.log` | 5464 | `1f72729201cf1ba2d8f7b09f06ce9547bd5222729e768e397dea05af72d51494` |
| 27 | `evidence/32-retry-equivalent-handle.log` | `evidence/32-retry-equivalent-handle.log` | 3404 | `f4dc35d1d0cc20927bed5f9cd69e37894718d257c7e604bc137d021ff6fb211d` |
| 28 | `evidence/33-retry-rounds.log` | `evidence/33-retry-rounds.log` | 4854 | `ec920a4712317ccd9f04d90d6d961c28aeb8f5fdf4c13ab39e17d6ca04c521f5` |
| 29 | `evidence/34-retry-boundaries.log` | `evidence/34-retry-boundaries.log` | 474 | `234918a5c43ff97337f6fda3370f0d211e49226d2b764bd423a1da1d31e2d0a0` |
| 30 | `evidence/35-retry-replace-gate.log` | `evidence/35-retry-replace-gate.log` | 444 | `743e8ad5d301749e1dbee5bfad7222870f6e7cb1ed71f0c268201f8ac6d80e1e` |
| 31 | `evidence/36-retry-extra-gc.log` | `evidence/36-retry-extra-gc.log` | 852 | `680086796351da05165e95a4b6b4462aa3402e397727cbe17c04408ea1aa4593` |
| 32 | `evidence/37-replay-probe.log` | `evidence/37-replay-probe.log` | 646 | `92fc695f4be40c36c13dee80f5b77d607c66747b05f2aee0aadc43c4bac872e3` |
| 33 | `evidence/38b-r5-extra-probe.log` | `evidence/38b-r5-extra-probe.log` | 3102 | `b845e6cf50be14dd3c4d95199bc3ae3dde960698db0ca231569b9bf671a12391` |
| 34 | `evidence/38-r5-extra-probe.log` | `evidence/38-r5-extra-probe.log` | 3268 | `cce2d7785fea5704970a97b9cc67580bd5fad8e17a6c01873694e9c389a99075` |
| 35 | `evidence/38-r5-extra-probe-run1-strict-assert.log` | `evidence/38-r5-extra-probe-run1-strict-assert.log` | 3268 | `cce2d7785fea5704970a97b9cc67580bd5fad8e17a6c01873694e9c389a99075` |
| 36 | `evidence/40-build-dev.log` | `evidence/40-build-dev.log` | 4460 | `1c3a8ee9fb67169b10b3c1208e0684a158963df4d4c7a6684d90eb7e0b936b2a` |
| 37 | `evidence/41-build-web.log` | `evidence/41-build-web.log` | 4376 | `f4bccbd29e657924d92a94012377e4873a0a643f9938605c59066a11d92a196b` |
| 38 | `evidence/42-isolation-positive.log` | `evidence/42-isolation-positive.log` | 422 | `13ededb215b6021eaf52b9b191ab39591969c879d1d0407ff7e41d924d652a36` |
| 39 | `evidence/43b-git-status-after-chrome.txt` | `evidence/43b-git-status-after-chrome.txt` | 898 | `ae61db964e1018bb7d5e7a3a80c90b84209d197f4a61751c9933fb6fded011ca` |
| 40 | `evidence/43c-git-status-after-restore.txt` | `evidence/43c-git-status-after-restore.txt` | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| 41 | `evidence/43-chrome-fe002.log` | `evidence/43-chrome-fe002.log` | 149 | `45841f7aa7b739545765bfe6267e54eef67ac2ad1d7726db5f95850e8519a908` |
| 42 | `evidence/44-ui-p1-03.log` | `evidence/44-ui-p1-03.log` | 262 | `e92b9b7e37500c20c015d6ed2ea93379e83b6eb3d8790ddecfb9641c7200eccb` |
| 43 | `evidence/45-ui-player-ops.log` | `evidence/45-ui-player-ops.log` | 232 | `f26d5eda0f311d63d948d8de4967d0b302064e7c5eb2ddae6a6e4d960cea7ffb` |
| 44 | `evidence/46-git-status-final.txt` | `evidence/46-git-status-final.txt` | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| 45 | `evidence/chain-summary.txt` | `evidence/chain-summary.txt` | 1987 | `5499662c0943c02ee06830999503aa147d2e01ce5de6af86e29e8fc1537d3558` |
| 46 | `evidence/chain-summary-rerun.txt` | `evidence/chain-summary-rerun.txt` | 144 | `a02283c043bf4a0b173cf835ba107a693cf6c4eeab4854fd7d362e0f0dde784d` |
| 47 | `evidence/chrome14/runtime-provenance.json` | `evidence/chrome14/runtime-provenance.json` | 50649 | `97c97dfe87db2b7ec3a2402209825f69998a1bb0f8b5e816a66b04650d0e9ca1` |
| 48 | `evidence/chrome14/web-dev-01-home-idle.png` | `evidence/chrome14/web-dev-01-home-idle.png` | 206769 | `5eaac4d7dcef774c5269eb09958a4d985b9fe7b2ee962e436a1acedc384c4332` |
| 49 | `evidence/chrome14/web-dev-02-home-caught.png` | `evidence/chrome14/web-dev-02-home-caught.png` | 220678 | `80fa22311bc4b9dc8dfd7d81cebcffd26ecccd945dd2c5e13fa0593ed616e38e` |
| 50 | `evidence/chrome14/web-dev-03-gear.png` | `evidence/chrome14/web-dev-03-gear.png` | 259520 | `1c5717121f1d3b0308f2d6f3f3037c2dfd05a2f1c36ba22c08ab4139e6fb76dd` |
| 51 | `evidence/chrome14/web-dev-04-stats.png` | `evidence/chrome14/web-dev-04-stats.png` | 202947 | `0c6bd2b6e5d11bf1250b8a6ac4bb3c31c7a28d1125d10df656c1d5bbffeb4eb2` |
| 52 | `evidence/chrome14/web-dev-05-shop.png` | `evidence/chrome14/web-dev-05-shop.png` | 199769 | `4cc29d202e238d1b45c415b7c6994699b40e8f2b60b64d5aa9a832fa2fb5fe92` |
| 53 | `evidence/chrome14/web-dev-06-warehouse.png` | `evidence/chrome14/web-dev-06-warehouse.png` | 193354 | `deebb384cd49282e509a417ff50a9859faba5339bfa7e3e02fb4e9187600685a` |
| 54 | `evidence/chrome14/web-dev-07-aquarium.png` | `evidence/chrome14/web-dev-07-aquarium.png` | 190928 | `93c5500681fdd4797cd4ce1aaf7adbd1335aabf601acc2d506052d80c1a70e6b` |
| 55 | `evidence/chrome14/web-dev-08-policies.png` | `evidence/chrome14/web-dev-08-policies.png` | 180653 | `c7c5526014849365343b4d1da31ab8fb0c0092e23601b875c79ad089715db54a` |
| 56 | `evidence/chrome14/web-dev-09-collection.png` | `evidence/chrome14/web-dev-09-collection.png` | 148378 | `2761af35b30184d51980f548a61549401963571123214fb5ff380b79c94b574b` |
| 57 | `evidence/chrome14/web-dev-10-ads.png` | `evidence/chrome14/web-dev-10-ads.png` | 290639 | `bd35a2c3ffb6e92687fd7cbaaf0d10deb867854aca7eadf6ebf796336c4c5230` |
| 58 | `evidence/chrome14/web-dev-11-reports.png` | `evidence/chrome14/web-dev-11-reports.png` | 233262 | `9b85520975ff99c5d0697a8ad5327b7e31a2d7565f88518faa8c973126b72bd1` |
| 59 | `evidence/chrome14/web-dev-12-frozen.png` | `evidence/chrome14/web-dev-12-frozen.png` | 258490 | `6dfd6c4e823d7d4ea5e18800938ddbd7c7d95889bd4b04f5847a389375635b25` |
| 60 | `evidence/chrome14/web-dev-13-deleted.png` | `evidence/chrome14/web-dev-13-deleted.png` | 198202 | `0d7b3b9586996621ad2370d66ea295c0c3304cad06facad191e86aaaec0f2b90` |
| 61 | `evidence/chrome14/web-e2e-report.json` | `evidence/chrome14/web-e2e-report.json` | 75386 | `99e3ec8bab1e06f293982a38a544d17ec0e5bced388d4d035f4627591efabe0f` |
| 62 | `evidence/chrome14/web-prod-blocked.png` | `evidence/chrome14/web-prod-blocked.png` | 178896 | `44333eedaba56d8d4ef9cab61efda4096e1334c09339be1bf54396d8c7bb7b3e` |
| 63 | `evidence/chrome14/wechat-build-audit.json` | `evidence/chrome14/wechat-build-audit.json` | 1528 | `2f3a15624c4abfcf15ba2ea528cf2667bfe44501be5da42088dae09d97fa85d2` |
| 64 | `evidence/fe002-runtime-provenance.json` | `evidence/fe002-runtime-provenance.json` | 50649 | `5ab4104e4f5473fd223a1d19913c8f8cb8add6b481e190b4a3e0301db9a4e455` |
| 65 | `evidence/isolation-positive.json` | `evidence/isolation-positive.json` | 18174 | `eb8e56805e43d9adf850b53a456819b26628103c245171cea3a0bd5062cd923c` |
| 66 | `evidence/probe-p1-02-review.json` | `evidence/probe-p1-02-review.json` | 10065 | `a1017c537ec9b75c047a7775a265b08611836e8895722ed669fc01f87c89d892` |
| 67 | `evidence/probe-p1-03-ui-review.mjs` | `evidence/probe-p1-03-ui-review.mjs` | 20948 | `610b95cf47b9093a15d5aa186dc40b6679e95ecc50c1dfcbf1780021892e4890` |
| 68 | `evidence/probe-real-ui-player-ops-review.mjs` | `evidence/probe-real-ui-player-ops-review.mjs` | 15177 | `a04dcba823fc884db4ce5074a25763e0ee9c819fb45a07ec6ca4d393eb15e3d2` |
| 69 | `evidence/probes-original/probe-p1-03-ui-review.mjs` | `evidence/probes-original/probe-p1-03-ui-review.mjs` | 20948 | `610b95cf47b9093a15d5aa186dc40b6679e95ecc50c1dfcbf1780021892e4890` |
| 70 | `evidence/probes-original/probe-real-ui-player-ops-review.mjs` | `evidence/probes-original/probe-real-ui-player-ops-review.mjs` | 15177 | `a04dcba823fc884db4ce5074a25763e0ee9c819fb45a07ec6ca4d393eb15e3d2` |
| 71 | `evidence/probes-original/replay-probe-review.mjs` | `evidence/probes-original/replay-probe-review.mjs` | 16428 | `22bc6444d8884c171901f676b1968bbea52743a89b17d523d0b3f6c8b0605765` |
| 72 | `evidence/probes-original/retry-boundaries-review.mjs` | `evidence/probes-original/retry-boundaries-review.mjs` | 11395 | `ab61a64eba11b5565b74e0010d1038c7b2b7e0377122071605cdb51216821d96` |
| 73 | `evidence/probes-original/retry-equivalent-handle-review.mjs` | `evidence/probes-original/retry-equivalent-handle-review.mjs` | 10912 | `6f9d2a9293bd93b74e9bb7688737904a176152213212c3b73bb2a1646bf0df22` |
| 74 | `evidence/probes-original/retry-extra-review.mjs` | `evidence/probes-original/retry-extra-review.mjs` | 3978 | `e4a3013b397e0badfcf6ce1cb5058626745bf8e8d80a2077606f71f390b4511f` |
| 75 | `evidence/probes-original/retry-replace-gate-review.mjs` | `evidence/probes-original/retry-replace-gate-review.mjs` | 3107 | `f8ab0f24279dca13f8467426ebc3f8d9115d25306556f435132cbdccdcc1bf8d` |
| 76 | `evidence/probes-original/retry-rounds-review.mjs` | `evidence/probes-original/retry-rounds-review.mjs` | 9242 | `65f4a4fb2acb3670be26e2d939a29cb443f9d9b87b5d6ada967f79e323dd82af` |
| 77 | `evidence/r5-extra-review.json` | `evidence/r5-extra-review.json` | 4961 | `175adcdfaa6e0f437a3c7981b5328454c7d36cabe1287736108f84c8019d346f` |
| 78 | `evidence/r5-extra-review.mjs` | `evidence/r5-extra-review.mjs` | 16446 | `d91c9890331daeef6f95f788ca012147899e0f98ed0d04b32635f9bdaa0d6a48` |
| 79 | `evidence/r5-extra-review-run1.json` | `evidence/r5-extra-review-run1.json` | 5135 | `54ef312c058866f2c6eb7ced99d062ca0f6df0ac7e12c93b6285b4d7fe97f9c8` |
| 80 | `evidence/red-r4-retry-equivalent-handle-review.json` | `evidence/red-r4-retry-equivalent-handle-review.json` | 7250 | `f38b6e561b4eefe88c497abf29596d95eaf1b298dcd771c36e1160b13a6b2ee1` |
| 81 | `evidence/replay-probe-review.mjs` | `evidence/replay-probe-review.mjs` | 16428 | `22bc6444d8884c171901f676b1968bbea52743a89b17d523d0b3f6c8b0605765` |
| 82 | `evidence/retry-boundaries-review.json` | `evidence/retry-boundaries-review.json` | 4172 | `36abf521a9dc7676113d19c59b57bf89105075fa7f1a3b9b23d3dd7f2ccb9ee3` |
| 83 | `evidence/retry-boundaries-review.mjs` | `evidence/retry-boundaries-review.mjs` | 11395 | `ab61a64eba11b5565b74e0010d1038c7b2b7e0377122071605cdb51216821d96` |
| 84 | `evidence/retry-equivalent-handle-review.json` | `evidence/retry-equivalent-handle-review.json` | 6102 | `d551dca54544fc9884d271ab99222b47533ad16913af39d45acff17ef1c14904` |
| 85 | `evidence/retry-equivalent-handle-review.mjs` | `evidence/retry-equivalent-handle-review.mjs` | 10912 | `6f9d2a9293bd93b74e9bb7688737904a176152213212c3b73bb2a1646bf0df22` |
| 86 | `evidence/retry-extra.json` | `evidence/retry-extra.json` | 1460 | `d30f2d9567941ab06334b77d665b6a802a1c73342e33e87abde5d3f2053b1aac` |
| 87 | `evidence/retry-extra-review.mjs` | `evidence/retry-extra-review.mjs` | 4030 | `14fd27ff55dd5a3ec127817159ddfc067ab4233df90a3055ba9643661a91a5af` |
| 88 | `evidence/retry-replace-gate-review.json` | `evidence/retry-replace-gate-review.json` | 526 | `3dcccaaa9b93b40c2fdb23fdc55bd1d700af30f4464d8f79d77238f5aebe30b0` |
| 89 | `evidence/retry-replace-gate-review.mjs` | `evidence/retry-replace-gate-review.mjs` | 3107 | `f8ab0f24279dca13f8467426ebc3f8d9115d25306556f435132cbdccdcc1bf8d` |
| 90 | `evidence/retry-rounds-review.json` | `evidence/retry-rounds-review.json` | 8299 | `719dcee47d63dca2773e1edc265ba10f3784ecae60db60f9e1e3011127aee1af` |
| 91 | `evidence/retry-rounds-review.mjs` | `evidence/retry-rounds-review.mjs` | 9242 | `65f4a4fb2acb3670be26e2d939a29cb443f9d9b87b5d6ada967f79e323dd82af` |
| 92 | `evidence/retry-rounds-review-red-r4.json` | `evidence/retry-rounds-review-red-r4.json` | 9297 | `26d1983456c3f0d8a4f77ad01b75e6b573c4d9015e14ac6b4cf4ba7b0d5ef1bd` |
| 93 | `evidence/run-chain.ps1` | `evidence/run-chain.ps1` | 4636 | `eff66963a634cdbcba2dc5c86d37c5bdbc099d60378e0a7a5e5ab87ddc105d40` |
| 94 | `evidence/ui-p1-03-review/A-drift-B-local-refusal-and-UI-updates.png` | `evidence/ui-p1-03-review/A-drift-B-local-refusal-and-UI-updates.png` | 263738 | `4550e5f5c561f6fcf89146aa43dcef48c98df4735181862ec3a0488dd84bf3bc` |
| 95 | `evidence/ui-p1-03-review/B-dialog-shows-B-summary-then-drift-C-on-recover.png` | `evidence/ui-p1-03-review/B-dialog-shows-B-summary-then-drift-C-on-recover.png` | 264890 | `f0b121ab5b6581ef8d909778ded7960f2f87b0bda851582a6ef22a74e5622b34` |
| 96 | `evidence/ui-p1-03-review/chrome-errors.json` | `evidence/ui-p1-03-review/chrome-errors.json` | 2 | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |
| 97 | `evidence/ui-p1-03-review/manual-C-confirm-recovers-to-running.png` | `evidence/ui-p1-03-review/manual-C-confirm-recovers-to-running.png` | 206700 | `9e7c6c7d828b16005cba0252655c00e7df3657a5f746058dac7f65fd2af6f8f6` |
| 98 | `evidence/ui-p1-03-review/non-corrupt-standard-recovery-still-works.png` | `evidence/ui-p1-03-review/non-corrupt-standard-recovery-still-works.png` | 222705 | `71256d738d977efc2a61296f17518bff3b8608b0dd75493414b00907c750905c` |
| 99 | `evidence/ui-p1-03-review/old-A-and-STANDARD-attacks-blocked-without-recover-calls.png` | `evidence/ui-p1-03-review/old-A-and-STANDARD-attacks-blocked-without-recover-calls.png` | 264890 | `f0b121ab5b6581ef8d909778ded7960f2f87b0bda851582a6ef22a74e5622b34` |
| 100 | `evidence/ui-p1-03-review/results.json` | `evidence/ui-p1-03-review/results.json` | 10028 | `1eabb2bfda14aeebd4ef14eb4e7b34966c2caa13a94489225792b58b90905f7e` |
| 101 | `evidence/ui-player-ops-review/chrome-errors.json` | `evidence/ui-player-ops-review/chrome-errors.json` | 2 | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |
| 102 | `evidence/ui-player-ops-review/dev-real-clicks-dialog-background-navigation-P2.png` | `evidence/ui-player-ops-review/dev-real-clicks-dialog-background-navigation-P2.png` | 205105 | `dd01650d43d2cb05d15820ce36b163120c9f3c091e6a60accd1222cd353652bd` |
| 103 | `evidence/ui-player-ops-review/dev-real-clicks-fishing-start-stop.png` | `evidence/ui-player-ops-review/dev-real-clicks-fishing-start-stop.png` | 219195 | `12742f7a74e0ce9a1a59eb682752abd8aac1bcc37233a5ff6bf9cafaa3dc4f5f` |
| 104 | `evidence/ui-player-ops-review/dev-real-clicks-shop-buy.png` | `evidence/ui-player-ops-review/dev-real-clicks-shop-buy.png` | 199344 | `1d65a16fc2ff7657b0739c42690aba1a0cf57896b8b47b3334f41d33d70b3d36` |
| 105 | `evidence/ui-player-ops-review/dev-real-clicks-tank-slot-second-upgrade-P2.png` | `evidence/ui-player-ops-review/dev-real-clicks-tank-slot-second-upgrade-P2.png` | 204722 | `eee0d581deefe5d4704f4dd572ff30bf836bc53cba081032c0e285ee448cc747` |
| 106 | `evidence/ui-player-ops-review/formal-web-production-unbound-fail-closed.png` | `evidence/ui-player-ops-review/formal-web-production-unbound-fail-closed.png` | 178896 | `44333eedaba56d8d4ef9cab61efda4096e1334c09339be1bf54396d8c7bb7b3e` |
| 107 | `evidence/ui-player-ops-review/results.json` | `evidence/ui-player-ops-review/results.json` | 3497 | `005c20e7fe3b435167aa812986ce3f03dbe9831fc2d9510dd8fad4655f67acd3` |
| 108 | `independent-review/ISSUE_CLOSURE_MATRIX.md` | `ISSUE_CLOSURE_MATRIX.md` | 5312 | `610afc652e087f92195b2b69ebd839c24ff4139687f8b6b3f1556aa6b2aa46c6` |
| 109 | `independent-review/REVIEW_REPORT.md` | `REVIEW_REPORT.md` | 8187 | `045d61cff5e9daa56c4494ddb3a482348732d408056c7dde428da4ce650dbe25` |
| 110 | `independent-review/REVIEW_SUMMARY.md` | `REVIEW_SUMMARY.md` | 1446 | `4585a03ca7a5b22bbd548086465d2412893b12f1026407a602e91608d3e30a49` |
| 111 | `independent-review/TEST_VERIFICATION.md` | `TEST_VERIFICATION.md` | 10201 | `e7cf7be296dbe986239808660209dbd77d5bba5e4782b482264ba94736ca3b22` |
