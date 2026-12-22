[English](tour.md) | 繁體中文 · [回到 README](../README.zh_tw.md)

# Feedback Inbox 畫面導覽

以朱紅、奶油紙色與信封構成的「來信工作桌」：左側固定導覽，每個畫面只留一個主要動作，內文不小於 13px，淺色與深色各自調過對比。以下畫面都來自隔離的本機執行個體，資料是內建的虛構 demo、fixture 模型與測試信箱；重拍方式見[設計與驗證](development.zh_tw.md#設計與驗證)。

## 總覽：今天先拆哪一封

打開就看到還有幾封在等，主要按鈕「從最舊的來信開始」直接帶到等最久的那一封。右側把待處理來信分成已滿 7 天、1–7 天內、未滿 24 小時三個信封；等待時間從收件時間算起，不是回覆速度或 SLA。下方是按瀏覽器時區切日的 30 天來信日曆、各網站處理負載與最近來信，點任何數字、日期或網站都會帶著同樣條件進收件匣。

![總覽：待處理封數、三個等待信封、30 天日曆與網站負載](images/screenshot-overview-light.png)

## 收件匣：篩選、整批處理、匯出

狀態分頁、網站、日期與「收到多久」可以一起篩選，搜尋、整批改狀態與 CSV 匯出都沿用同一組條件與排序。

![收件匣：狀態分頁、篩選與 CSV 匯出](images/screenshot-inbox-light.png)

## 來信：原文、聯絡方式與處理紀錄

原文放在帶收件日期與編號的信紙上；旁邊是聯絡方式、狀態、只給同事看的備註、通知結果，以及誰在什麼時候改了什麼。

![來信內容、狀態與團隊備註](images/screenshot-detail-light.png)

## 網站與表單

每個網站有自己的表單、來源限制、負責人與通知方式。表單編輯器左邊調欄位、右邊即時預覽，發布後產生新版本；每封來信保留當時的欄位版本。「發布與嵌入」提供現成連結與 iframe／HTML／JavaScript／後端範例。

![表單編輯器與即時預覽（合成設定）](images/forms-ai-builder.png)

![網站的通知與負責人設定](images/screenshot-site-light.png)

## 訪客看到的表單

沒有網頁時，直接把現成連結給人填。表單頁由伺服器直接輸出，不需要 JavaScript，跟著系統切換淺色或深色，送出後顯示收件回執。

<img src="images/forms-ai-hosted.png" alt="訪客填寫的公開表單（合成資料）" width="720">

## AI 建議與核對過的回信（選用）

預設關閉。啟用後先明確選擇可以交給模型的欄位，再查看摘要、分類與原文引文；分類建議和回覆草稿分別採用。回信要先儲存版本，再核對確切收件者、主旨與完整內文才寄出。自動模式只寄核准的固定範本，並要求已驗證身分、回覆意願、唯一規則與配額；結果不明的寄送會停止自動重試，交給人查核。

![來信旁的 AI 摘要、分類與原文引文（fixture 模型）](images/forms-ai-detail.png)

![人工核對確切版本與收件者（測試信箱）](images/forms-ai-approval.png)

![客戶回覆與 SMTP 接受紀錄](images/forms-ai-reply.png)

「待審回信」把等人處理、寄送結果不明的來信集中成一張清單：

![待審回信清單](images/forms-ai-review.png)

[圖解設定與操作指南](forms-ai.md) · [瀏覽器、測試信箱與程序重啟驗證](forms-ai-verification.md)

## 連線與存取

綁定 GitHub／Google 登入、建立與撤銷 API 金鑰、管理 OAuth 應用授權，並從實際請求核對用量。`feedback:read` 可讀取既有站台權限內的來信、聯絡資料與內部備註。設定與協定見[存取指南](access.md)，另有[操作錄影](images/access-workflow.webm)與[用量稽核截圖](images/access-03-usage.png)。

![連線與存取：帳號綁定、API 金鑰與用量](images/access-02-credentials.png)

## 登入、深色與手機

第一次打開空白安裝會請你建立管理員，之後才是登入頁。深色模式沿用同一套配色語彙；手機寬度下導覽收進頂端，沒有水平捲動。

| 首次登入 | 登入 |
|---|---|
| ![建立第一位管理員](images/first-login-1440-light.png) | ![登入](images/screenshot-login-light.png) |

![深色總覽](images/screenshot-overview-dark.png)

![深色收件匣](images/screenshot-inbox-dark.png)

<p>
  <img src="images/screenshot-mobile.png" alt="手機總覽" width="260">
  <img src="images/forms-ai-mobile-dark.png" alt="手機深色的來信與 AI 建議" width="260">
  <img src="images/access-mobile-light.png" alt="手機的連線與存取" width="260">
</p>

<details>
<summary>連續操作示範：從等最久的信封到留下備註</summary>

以下三張圖是在隔離的內建 demo 執行個體中，連續操作同一封來信；不是示意頁面。

**1. 從等最久的信封開始。** 在總覽以鍵盤開啟「已滿 7 天」信封，收件匣會保留「待處理／已滿 7 天／最舊來信優先」。

![步驟一：打開逾七天信封，收件匣依最舊來信排序](images/workflow-01.png)

**2. 打開同一封來信。** 閱讀原文與來源，確認信紙上的編號。通知欄是 demo 的歷史紀錄；這段操作沒有送出通知。

![步驟二：閱讀來信與既有處理紀錄](images/workflow-02.png)

**3. 完成分類，留下接手資訊。** 把狀態改成「已完成」，再填入只供同事閱讀的備註。腳本向 API 確認資料已儲存，拍完後恢復原狀。

![步驟三：同一封來信已完成，團隊備註確實儲存](images/workflow-03.png)

[觀看選信、狀態與備註的動態（WebM）](images/feature-motion.webm)。動態只用來回饋選取與儲存；系統啟用「減少動態」時立即呈現最後狀態。重拍方式與驗證範圍見[操作驗證](workflow-verification.md)與[主題動態驗證](themed-motion-verification.md)。

</details>

## 功能

- **一個網址就能收表單**：一般的 HTML 表單和 `fetch` 送的 JSON 都收，不用在自己的網站寫後端。也有一張現成的表單頁，沒有網頁時直接把連結給人填。
- **可版本化的表單**：編輯 email、會員編號與自訂欄位，發布現成連結或 iframe／HTML／JavaScript／後端範例；舊來信保留當時欄位版本。
- **可選 AI 建議**：OpenAI Platform API Key、Claude API 或本機 Ollama，明確選擇資料欄位，提供可核對的摘要、分類、風險與回覆草稿；預設關閉。
- **客戶回信與受控自動回覆**：先核對確切收件者與內容再人工寄出；自動模式只寄核准固定範本，要求可信已驗證 email、明確回覆意願、唯一規則與配額。
- **多個網站**：每個網站有自己的表單網址、必填欄位、負責人和通知方式。成員只看得到自己負責的網站。
- **通知**：寄信給負責人（直接按「回覆」就是回給留言的人），以及 webhook。Slack 和 Discord 的 webhook 網址會自動用它們的格式，其他網址收到完整的 JSON。每一則通知有沒有送出去都查得到。
- **處理流程**：未處理 → 處理中 → 已完成，或標成垃圾訊息。可以寫備註給同事看，誰在什麼時候改了狀態都留著。
- **擋垃圾訊息**：藏起來的欄位（honeypot）、同一個 IP 的次數限制、限定只收哪些網站送來的表單。
- **來信工作桌**：狀態登錄、信封式等待分流、30 天來信日曆、網站處理負載。點圖表直接進入對應來信；等待最久的信件可優先處理。
- **搜尋、篩選、整批處理、CSV 匯出**：網站、狀態、日期與收到多久的篩選可一起使用，CSV 保留同樣的條件與排序。
- **帳號**：第一個打開網頁的人建立管理員，沒有預設帳號，也沒有預設密碼。密碼用 Argon2 雜湊，登入是 HttpOnly cookie。
- 淺色和深色模式。

表單版本、來源／iframe 設定、會員簽章、AI 用量、回信審核與故障處理見 [表單與 AI 圖解使用指南](forms-ai.md)。[本機完整驗證](forms-ai-verification.md)使用合成資料、fixture 模型與 Mailpit 測試信箱，沒有呼叫付費模型或寄到外部客戶。
