# 暖暖身心日記

溫馨繪本卡通風的每日身心狀況紀錄工具（React + Vite + TypeScript），支援手機與電腦 RWD 自適應，並可對接五層部署架構：

```
Google AI Studio → GitHub → Cloudflare → Google Apps Script (Web App) → Google Drive / 試算表
```

## 安全提醒（非常重要）

- **請勿將個人病況紀錄或匯出的 JSON 備份檔提交至公開的 GitHub 儲存庫。**
- **請勿將 GAS Web App 網址或同步金鑰（`SYNC_TOKEN`）硬編碼進程式碼或 `.env` 變數中。**
- 所有每日紀錄、GAS 網址與選填的同步金鑰皆僅儲存在使用者的瀏覽器 `localStorage` 中；設定頁會預設遮罩顯示已儲存的 GAS 網址，匯出 JSON 備份時也會自動排除 GAS 網址與金鑰。

## 五層部署步驟

### 1. GitHub → Cloudflare Pages 部署
- `vite.config.ts` 已設定 `base: './'`，確保打包後的相對資源路徑在 Cloudflare 部署環境下不會白屏。
- 建置設定：
  - Build command：`npm run build`
  - Build output directory：`dist`

### 2. Google Apps Script (GAS) Web App 設定
1. 開啟 [Google Apps Script](https://script.google.com/) 建立新專案。
2. 點選右上角「設定」→「Apps Script 範例」，複製內附的 `doPost` 與 `doGet` 程式碼並貼上。
3. 前往 GAS「專案設定」→「指令碼屬性」，新增屬性：
   - `SYNC_TOKEN`：自行設定一組難以猜測的同步金鑰（選填，但強烈建議設定）。
4. 點選「部署」→「新增部署作業」→ 類型選「網頁應用程式」：
   - 執行身分：「我」
   - 誰可以存取：「所有人」
5. 複製產生的 `https://script.google.com/macros/s/.../exec` 網址，回到本網頁右上角「設定」貼上並儲存即可。

### 3. 前後端同步協定
- **上傳每週報表（`doPost`）**：
  - 使用 `POST` 並固定標頭 `Content-Type: text/plain;charset=utf-8`，避免瀏覽器觸發 CORS 預檢。
  - JSON 內容格式：
    ```json
    {
      "action": "upload_weekly_md",
      "token": "你的同步金鑰（若有設定）",
      "filename": "身心紀錄週報_YYYY-MM-DD_至_YYYY-MM-DD.md",
      "content": "# Markdown 報表內容..."
    }
    ```
- **拉取雲端狀態／同步紀錄（`doGet`）**：
  - 一律自動附加 `?t=<timestamp>` 時間戳記（與選填的 `token` 參數），防止瀏覽器與 Cloudflare 邊緣快取回傳舊資料。

## 緊急協助資源

本工具僅供個人自我觀察與回診整理參考，不能取代專業醫療診斷。若當下感到非常痛苦或有自傷念頭，請立即聯繫信任的親友或撥打台灣 **24 小時免費安心專線 1925**。
