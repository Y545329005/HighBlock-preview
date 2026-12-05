# HighBlock 原型預覽

HighBlock Securities Limited 投資人端 App 的互動原型，用於介面與流程演示。

**線上預覽**：https://y545329005.github.io/HighBlock-preview/

## 內容

- 探索 / 投資 / 基金 / 資產四個主分頁，涵蓋登入、問卷、文件上傳、帳戶資料等流程
- 繁體中文與 English 雙語（可在設定切換）
- 嵌入形態：`embed.html?uid=u1`（模擬集團 App WebView 注入身份）
- 後台演示：`#admin`（模擬登入，無真實資料）

## 本地啟動

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # 含文案門禁 check:copy
```

## 目錄

| 路徑 | 說明 |
|---|---|
| `src/` | 頁面、元件、樣式與 i18n |
| `src/mock/` | 演示資料（專案檔案、基金、帳戶、法務文本） |
| `public/` | 圖片與品牌資產 |
| `scripts/check-copy.mjs` | 建置前文案門禁（禁用詞、三語齊備） |

## 說明

本倉庫僅供介面與流程演示：所有專案、基金、帳戶、交易與文件資料均為模擬資料，不構成任何投資建議、要約或要約邀請。實際產品與服務以持牌主體正式文件為準。

技術：React 19 + Vite 6，手動 hash 路由，無後端。
