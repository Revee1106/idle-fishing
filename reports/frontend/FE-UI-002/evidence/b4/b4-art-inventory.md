# FE-UI-002-B4 美术资源清单（`apps/game-client/assets/resources/ui/b4/`）

- 固定候选 SHA：`2b229b80cca74f16051b5d81e99b7f2b76bcbd25`
- 设计依据：基于 UI-001 固定设计候选 `027fe25b21d6c136c1bcf1c93102bc01a612556f` 的 `06-offline-report.png` 与 `08-style-guide-sheet.png`，延续清新治愈水彩插画风；分层 PNG 原创绘制/抠图，零整图贴底套热区，零烘焙示例文字或业务数据，零修改旧资源。
- 制作方式：`b4_report_crest.png` 为水彩插画生成后透明抠图；6 张 `kit/` 九宫格边框 PNG 为超采样程序化水彩纸纹与缝线生成；12 张 `icons/` 图标 PNG 为水彩图标表切分 + 边缘去白底 Alpha 羽化。
- UUID 唯一性：已通过 `B4-T07` 在全仓 `apps/game-client/assets/**/*.meta` 范围内校验无重复 UUID。

| 资源相对路径 | 尺寸 | 格式 | 字节数 | 九宫格 border (T/B/L/R) | Cocos Meta UUID | SHA-256 |
|---|---|---|---:|---|---|---|
| `apps/game-client/assets/resources/ui/b4/bg/b4_report_crest.png` | `280x176` | `RGBA` | 95,364 | `0/0/0/0` | `6fe94454-a4c5-475f-ae86-6569a5be56bf` | `93c31004f2ce2d56214bcd2d3f821ca205db1d8557fd88eaff94b7cafa547931` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_ad_locked.png` | `64x64` | `RGBA` | 6,419 | `0/0/0/0` | `fffa4b0c-a896-4c6c-8863-7ba7555db3ad` | `f16cd49f7c109212f0df0ea1da2fe28f17e1d7ff9e0b6043798041b8ec6ef6ec` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_basket.png` | `64x64` | `RGBA` | 7,131 | `0/0/0/0` | `263e5bcb-1160-44f7-bc50-f6e419280892` | `371462c661781c97fa50ea75cde693d94adc605748beacc58f648c13e5d02aad` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_clock.png` | `64x64` | `RGBA` | 5,335 | `0/0/0/0` | `6d73a7aa-2d55-4f0e-a95e-7747e22e4596` | `449a3095ec5672b30db92a1190a00ea13a2b673f976adf6b9a7d611d6ed1bec1` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_coin.png` | `64x64` | `RGBA` | 7,172 | `0/0/0/0` | `a73d1aca-9c40-4ef1-898e-22e1c9a0e23d` | `f5db94a392b01b5d0545acf5c95885468c42b56c46b80b61003ec79aca0fdf3f` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_danger.png` | `64x64` | `RGBA` | 4,926 | `0/0/0/0` | `e00e06d4-1ff7-40b3-9dca-945bd7cad067` | `aedb1efa84b407c34437d6df9bb1854299ef4b72195a06f1b095118eac38832a` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_fish.png` | `64x64` | `RGBA` | 4,964 | `0/0/0/0` | `f4aab3ea-ae91-4fdb-ba9c-04d5cd8a2b2b` | `efa0a62e81caf0431ab28ce4106fc3feb31c1d02532ca6e493bbc6eaa697cebf` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_postcard.png` | `64x64` | `RGBA` | 5,149 | `0/0/0/0` | `3c39dc8e-4fef-4d4d-8caa-6337c93b4e1a` | `407255a31b8c9f591ff0114f557262790097edc89a0330b5fd5cfdb9ba29eb30` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_shield_ok.png` | `64x64` | `RGBA` | 5,999 | `0/0/0/0` | `ff362524-589c-47a5-ad33-7f1664437862` | `e92d56a6b7c08567e0c42282a61c0e3c8516e9993e5906b4ef6fb02950205ddf` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_shield_warn.png` | `64x64` | `RGBA` | 5,678 | `0/0/0/0` | `ba4d0aba-406b-4481-9631-089a4f240dae` | `e5b2c75265b8ad54268c3838352bfefb0458b2524024fc0fcffa334d4a30bb4f` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_sparkle.png` | `64x64` | `RGBA` | 5,146 | `0/0/0/0` | `2e834ded-4cf4-4c7e-ae7d-6e5ef0b55df5` | `7a754ecc2ba69002f0fc6aedab5a0367b045afb5b06215260020482314667db6` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_star.png` | `64x64` | `RGBA` | 5,291 | `0/0/0/0` | `ef7b59c2-b848-4bdc-b70f-983b9fcda7ad` | `190435e27f86d9348cebb8450939e2ea0c82874b96e1e658dbfd2d5fd5962806` |
| `apps/game-client/assets/resources/ui/b4/icons/b4_icon_tips.png` | `64x64` | `RGBA` | 6,224 | `0/0/0/0` | `3d2630bc-b700-4222-9ddc-2a44932857c2` | `2f107708ceee630ced20662f3a8b41fa9e9b1ba47bee5b09154fc9b429b2f3f6` |
| `apps/game-client/assets/resources/ui/b4/kit/b4_card_cream.png` | `96x96` | `RGBA` | 10,495 | `22/22/22/22` | `053a3cd2-6a43-463e-8a6e-ab0a9dd3b433` | `c4751ec1eb4bc3074fb2116f7836ed5e463148629537d9a57ffaf38109d4cf1c` |
| `apps/game-client/assets/resources/ui/b4/kit/b4_card_danger.png` | `96x96` | `RGBA` | 10,534 | `22/22/22/22` | `9fed0393-937d-4ca1-b757-5121805819a9` | `c6d3a93e5a5fd659748f00ae14fcd4207f63fd0735de8a7e0a91aba770fba2dc` |
| `apps/game-client/assets/resources/ui/b4/kit/b4_dialog_frame.png` | `96x96` | `RGBA` | 12,351 | `26/26/26/26` | `cf90792b-2f46-4dfc-b324-b189cfde5a76` | `d56c5a1b0aa099d15e237fa2a7e6f4f98b2a6807a0b408daf1f49fc06b13073c` |
| `apps/game-client/assets/resources/ui/b4/kit/b4_pill_highlight.png` | `64x64` | `RGBA` | 4,958 | `18/18/18/18` | `cec81363-216f-4c0c-b0b4-6343b5714c5b` | `4d0ad6c9540cc1bf900b328b9f461fc12f1f5c000e7649607ae9bfd8d8d3cac1` |
| `apps/game-client/assets/resources/ui/b4/kit/b4_pill_well.png` | `64x64` | `RGBA` | 4,557 | `18/18/18/18` | `fcfee861-9ea8-4326-9628-56c3c4e775e7` | `8d7a595260d4d95971e481850ebac1a4472d8781a2b32f66d084b5f52e369c2e` |
| `apps/game-client/assets/resources/ui/b4/kit/b4_postcard_frame.png` | `96x96` | `RGBA` | 12,050 | `24/24/24/24` | `240abb0e-0eb4-4e22-af07-8b0cdf76b3c7` | `7ed51a2633cb84359400882678d874905de676e4e5c9a1bdd0bd861dfc723dfc` |

- 合计：**19** 张 PNG，总体积 **219,743 B**（214.6 KiB）
- 最大单张新增资源：`apps/game-client/assets/resources/ui/b4/bg/b4_report_crest.png`（95,364 B）
- 许可与来源：项目自制原创生成资产，仅限本项目使用；未引入第三方付费或未授权素材。
