# IF-TRADE-FILTER · DEC-01 前端相容性唯讀摘要

**狀態：負責人接收唯讀核查，僅作後續技術依據；不是正式獨審、實作授權、CP1 就緒或工程驗收。** 本文件是公開主控摘要，不公開原始回執。

## 固定依據與核查結果

- 唯讀核查任命 `IF-TRADE-FILTER-DEC01-FE-READONLY-AUTH-01`，專項接手基線 `9e369a0dae047e64d1583f43d148f1f5cbc34ae4`；CONFIG `025718fb204b07dab2bcfeeaeb6399b07c9edc16`、BE-009 凍結 `03c64fc6e1057c9cee8c813450d1b43b447384f4`、方案 B `aed04578703717cb1595889ea035e1c0eb8115a5` §2。主控獨立核對遠端基線與相關源碼。Gemini 4 Neon（High）的實際選型與接手確認依回執記載，本次不代為核實平台或額度。
- 建議前端同窗最小範圍僅含 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts` 與 `apps/game-client/assets/scripts/app/ErrorMessages.ts`。前者直接構造 `ReadApi`，應於無可讀狀態時回 `NOT_RUNNING`，就緒的 V1 回 `UNSUPPORTED_FEATURE`；其現檔沒有回執示意的 `hasReadableState()`，不得直接照抄布林條件。後者以 `Record<ErrorCode, string>` 窮舉，新增 `FILTER_VERSION_CONFLICT` 時需同步補鍵；編譯錯誤未實測。
- 現階段沒有增設生產代理的需要，`FormalAppController.ts` 維持不動；舊生產橋接、同步腳本與凍結指紋均不改。

## 主控勘誤與驗證邊界

- 凍結同步要求保護路徑相對 BE-009 零差異。直接比較固定提交可見：CONFIG 已有 `config/rules/if-content-p1/identity.json`，BE-009 凍結點沒有；因此不必等 V2 改類型，專項基線即不滿足舊同步前置。不要在專項檢出直接套用會觸發該同步的舊客戶端流程。源碼顯示同步失敗處理會清理生成的 runtime 與快取，不是玩家存檔；本輪未執行。
- 聲明解析與舊執行產物不一致屬靜態風險；未取得實際生成的聲明、產物或客戶端實證。舊 Cocos 構建、舊 BE-009 橋接、V1 Mock 或宣告編譯不得記為 V2 執行證據。
- 後續方案須分開記錄：① 舊凍結前端在符合其原門禁的隔離基線上的對照；② 當前候選的既定 V1 回歸和獨立窄範圍前端相容檢核；③ 真實 V2 Node/Cocos 構建產物消費。窄檢核不縮減任何已定必驗；Cocos ESM 消費不等於真機或平台覆蓋。

18 組（V01–V04、F01–F08、R01–R06）仍為 `NOT_RUN`，預算未批准。未修改程式或產物，未編譯、構建、測試或啟動 CP1。後續分工、隔離入口、路徑與驗證預算均另行批准。
