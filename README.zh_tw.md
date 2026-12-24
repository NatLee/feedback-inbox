[English](README.md) | 繁體中文

<p align="center">
  <img src="docs/images/forms-ai-cover.svg" alt="Feedback Inbox：從公開表單，到核對過的回信" width="100%">
</p>

<p align="center">
  <a href="https://github.com/NatLee/feedback-inbox/actions/workflows/ci.yml"><img src="https://github.com/NatLee/feedback-inbox/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/backend-Rust%20%2B%20axum-b7410e" alt="Rust + axum">
  <img src="https://img.shields.io/badge/frontend-React%20%2B%20Tailwind-b5412b" alt="React + Tailwind">
  <img src="https://img.shields.io/badge/docker-nginx%20%2B%20API-2496ed" alt="Docker">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT">
</p>

網站上的「聯絡我們」表單，送出之後通常是寄一封信到某個共用信箱，然後就沒有然後了：誰看過、誰回了、哪幾則還沒人理，都不知道。

Feedback Inbox 是這些表單的後端和收件匣。把表單的 `action` 指到它給的網址，訊息就會進來；每個網站可以指定負責人，有新訊息時寄信或送到 Slack / Discord；每一則訊息有狀態和處理紀錄，總覽頁看得到還有幾則沒處理。

一份 Docker Compose 啟動 nginx 前端與內部 Rust API，資料存於 SQLite。

## 畫面導覽

以朱紅、奶油紙色與信封構成的「來信工作桌」：左側固定導覽，每個畫面只留一個主要動作，內文不小於 13px，淺色與深色各自調過對比。以下畫面都來自隔離的本機執行個體，資料是內建的虛構 demo、fixture 模型與測試信箱；重拍方式見[設計與驗證](#設計與驗證)。

### 總覽：今天先拆哪一封

打開就看到還有幾封在等，主要按鈕「從最舊的來信開始」直接帶到等最久的那一封。右側把待處理來信分成已滿 7 天、1–7 天內、未滿 24 小時三個信封；等待時間從收件時間算起，不是回覆速度或 SLA。下方是最近來信與各網站處理負載，再往下是按瀏覽器時區切日的 30 天來信日曆；點任何數字、日期或網站都會帶著同樣條件進收件匣。

![總覽：待處理封數、三個等待信封、最近來信、網站負載與 30 天日曆](docs/images/screenshot-overview-light.png)

### 收件匣：篩選、整批處理、匯出

搜尋、網站與「收到多久」隨手可用；日期、優先程度、分類、回信狀態與測試來信收在「更多篩選」。條件可以一起使用、留在網址裡，看完一封信回來還是同一份清單。整批改狀態與 CSV 匯出都沿用同一組條件與排序。

![收件匣：狀態分頁、篩選與 CSV 匯出](docs/images/screenshot-inbox-light.png)

### 來信：原文、聯絡方式與處理紀錄

原文放在信紙上，信頭是來信者、收件日期與編號，狀態只有一個地方改。緊接著是只給同事看的備註、誰在什麼時候改了什麼，再來是來源與通知結果。設定了 AI 或寄信之後，摘要與回信排在信的旁邊，可以邊看原文邊寫。

![來信內容、狀態與團隊備註](docs/images/screenshot-detail-light.png)

### 網站與表單

每個網站有自己的表單、來源限制、負責人與通知方式。表單編輯器左邊是欄位清單、一次打開一欄，右邊即時預覽。上方固定的一列會說訪客看到的是不是同一份；發布後產生新版本，每封來信保留當時的欄位版本，移除過的已發布欄位也能加回來。「發布與來源」提供現成連結、iframe／HTML／JavaScript／後端範例，以及可以使用它們的來源。沒儲存的修改在換分頁之後還在，離開頁面之前會先問。

![表單編輯器與即時預覽（合成設定）](docs/images/forms-ai-builder.png)

![網站的通知與負責人設定](docs/images/screenshot-site-light.png)

### 訪客看到的表單

沒有網頁時，直接把現成連結給人填。表單頁由伺服器直接輸出，不需要 JavaScript，跟著系統切換淺色或深色，送出後顯示收件回執。

<img src="docs/images/forms-ai-hosted.png" alt="訪客填寫的公開表單（合成資料）" width="720">

### AI 建議與核對過的回信（選用）

預設關閉。啟用後先明確選擇可以交給模型的欄位，再查看摘要、分類與原文引文；分類建議和回覆草稿分別採用。回信要先儲存版本，再核對確切收件者、主旨與完整內文才寄出。自動模式只寄核准的固定範本，並要求已驗證身分、回覆意願、唯一規則與配額；結果不明的寄送會停止自動重試，交給人查核。

![來信旁的 AI 摘要、分類與原文引文（fixture 模型）](docs/images/forms-ai-detail.png)

![人工核對確切版本與收件者（測試信箱）](docs/images/forms-ai-approval.png)

![客戶回覆與 SMTP 接受紀錄](docs/images/forms-ai-reply.png)

「待審回信」把等人處理、寄送結果不明的來信集中成一張清單：

![待審回信清單](docs/images/forms-ai-review.png)

[圖解設定與操作指南](docs/forms-ai.md) · [瀏覽器、測試信箱與程序重啟驗證](docs/forms-ai-verification.md)

### 連線與存取

綁定 GitHub／Google 登入、建立與撤銷 API 金鑰、管理 OAuth 應用授權，並從實際請求核對用量。`feedback:read` 可讀取既有站台權限內的來信、聯絡資料與內部備註。設定與協定見[存取指南](docs/access.md)，另有[操作錄影](docs/images/access-workflow.webm)與[用量稽核截圖](docs/images/access-03-usage.png)。

![連線與存取：帳號綁定、API 金鑰與用量](docs/images/access-02-credentials.png)

### 登入、深色與手機

第一次打開空白安裝會請你建立管理員，之後才是登入頁。深色模式沿用同一套配色語彙；手機寬度下導覽收進頂端，沒有水平捲動。

| 首次登入 | 登入 |
|---|---|
| ![建立第一位管理員](docs/images/first-login-1440-light.png) | ![登入](docs/images/screenshot-login-light.png) |

![深色總覽](docs/images/screenshot-overview-dark.png)

![深色收件匣](docs/images/screenshot-inbox-dark.png)

<p>
  <img src="docs/images/screenshot-mobile.png" alt="手機總覽" width="260">
  <img src="docs/images/forms-ai-mobile-dark.png" alt="手機深色的來信與 AI 建議" width="260">
  <img src="docs/images/access-mobile-light.png" alt="手機的連線與存取" width="260">
</p>

<details>
<summary>連續操作示範：從等最久的信封到留下備註</summary>

以下三張圖是在隔離的內建 demo 執行個體中，連續操作同一封來信；不是示意頁面。

**1. 從等最久的信封開始。** 在總覽以鍵盤開啟「已滿 7 天」信封，收件匣會保留「待處理／已滿 7 天／最舊來信優先」。

![步驟一：打開逾七天信封，收件匣依最舊來信排序](docs/images/workflow-01.png)

**2. 打開同一封來信。** 閱讀原文與來源，確認信紙上的編號。通知欄是 demo 的歷史紀錄；這段操作沒有送出通知。

![步驟二：閱讀來信與既有處理紀錄](docs/images/workflow-02.png)

**3. 完成分類，留下接手資訊。** 把狀態改成「已完成」，再填入只供同事閱讀的備註。腳本向 API 確認資料已儲存，拍完後恢復原狀。

![步驟三：同一封來信已完成，團隊備註確實儲存](docs/images/workflow-03.png)

[觀看選信、狀態與備註的動態（WebM）](docs/images/feature-motion.webm)。動態只用來回饋選取與儲存；系統啟用「減少動態」時立即呈現最後狀態。重拍方式與驗證範圍見[操作驗證](docs/workflow-verification.md)與[主題動態驗證](docs/themed-motion-verification.md)。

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

表單版本、來源／iframe 設定、會員簽章、AI 用量、回信審核與故障處理見 [表單與 AI 圖解使用指南](docs/forms-ai.md)。[本機完整驗證](docs/forms-ai-verification.md)使用合成資料、fixture 模型與 Mailpit 測試信箱，沒有呼叫付費模型或寄到外部客戶。

## 快速開始

```bash
git clone https://github.com/NatLee/feedback-inbox.git
cd feedback-inbox
docker compose up -d --build
```

只有 nginx 發布 `8787`；前端資產由 nginx 提供，API、OAuth 與 MCP 轉送至內部 `feedback-inbox`。資料仍保存於原本的 SQLite volume。

```mermaid
flowchart LR
  Browser[瀏覽器 / API / MCP] -->|:8787| Nginx[nginx]
  Nginx --> Static[前端靜態檔案]
  Nginx --> API[內部 Rust API]
  API --> SQLite[(SQLite volume)]
```

瀏覽器網址須與 `ACCESS_PUBLIC_URL` 完全相同；預設使用 `http://127.0.0.1:8787`。正式 HTTPS 網域、網址變數、代理路由與升級方式見 [nginx 部署說明](docs/nginx-deployment.md)。

打開 <http://127.0.0.1:8787>，第一次會請你建立管理員帳號。接著：

1. 到「網站」新增網站，在「表單」調整欄位並發布。可直接分享現成連結；從其他網站送出時，先在「發布與來源」加入精確來源。
2. 在同一個分頁複製包含目前欄位及版本的程式碼。以下是只使用基本欄位的相容 HTML 範例：

   ```html
   <form action="http://127.0.0.1:8787/f/你的表單代碼" method="post">
     <input name="name" placeholder="姓名" required>
     <input name="email" type="email" placeholder="電子信箱" required>
     <textarea name="message" placeholder="想說的話" required></textarea>
     <!-- 人看不到、機器人會填的欄位：有填就當成垃圾訊息 -->
     <input name="_gotcha" style="display:none" tabindex="-1" autocomplete="off">
     <button>送出</button>
   </form>
   ```

   基本欄位是 `name`、`email`、`phone`、`company`、`message`。新整合請使用產生的 `_form_version` 與自訂欄位；版本化送出會檢查型別與未知欄位。舊版不帶版本的表單保留額外文字欄位相容性。用 `fetch` 送 JSON 也可以，整合頁有寫法。
3. 送一則試試，它會出現在收件匣。

想先看有資料的樣子，可以在**空的**資料庫裡建立範例帳號、網站和訊息（密碼會印在畫面上）：

```bash
docker compose run --rm feedback-inbox feedback-inbox demo
```

忘記密碼的時候：

```bash
docker compose exec feedback-inbox feedback-inbox reset-password <帳號>
```

### 通知信

寄信需要一個 SMTP 服務，在 `.env` 裡設定（[.env.example](.env.example) 有範例）；沒設定就不寄信，webhook 不受影響。收信的是網站的負責人，信箱在各自的「設定」裡填。

還沒有 SMTP 的話，可以先用內附的假信箱看信長什麼樣子：

```bash
cat >> .env <<'ENV'
FI_SMTP_HOST=mailpit
FI_SMTP_PORT=1025
FI_SMTP_TLS=none
FI_SMTP_FROM=Feedback Inbox <inbox@example.com>
ENV
docker compose --profile mail up -d
```

寄出去的信都會出現在 <http://localhost:8025>，不會真的寄到任何人的信箱。網站設定頁的「送測試通知」可以馬上試。

### 放到網路上

前面放一個有 HTTPS 的反向代理（Caddy、nginx…），然後設定：

- `FI_PUBLIC_URL`：外部看到的網址。表單網址和通知信裡的連結用它組，是 https 時登入 cookie 會加 `Secure`。
- 這個代理放在內建的 nginx 前面時，設 `ACCESS_TRUSTED_PROXIES=2`：表單和登入的次數限制照訪客的 IP 算，這個 IP 也會跟著訊息一起存。沒設的話，所有訪客看起來都是那個代理，共用同一份限制。
- 每個網站的「允許的來源」填上自己的網址，別的網站就不能拿你的表單網址來送。

## 設定

都是環境變數，全部可以不設。用 docker compose 時寫在同一個資料夾的 `.env`。

| 變數 | 預設 | 說明 |
|---|---|---|
| `FI_PORT` | `8787` | docker compose 對外的 port |
| `FI_PUBLIC_URL` | | 外部看到的網址，例如 `https://inbox.example.com` |
| `ACCESS_PUBLIC_URL` | `http://127.0.0.1:8787` | 瀏覽器實際使用的網址，登入、OAuth 與 MCP 以它為準；和 `FI_PUBLIC_URL` 同時設定時必須同 origin |
| `ACCESS_DYNAMIC_CLIENT_REGISTRATION` | `false` | 是否開放公開的 OAuth 應用註冊；管理員註冊不受影響 |
| `ACCESS_GITHUB_CLIENT_ID`、`ACCESS_GITHUB_CLIENT_SECRET` | | GitHub 登入／綁定，沒設就不顯示可用 |
| `ACCESS_GOOGLE_CLIENT_ID`、`ACCESS_GOOGLE_CLIENT_SECRET` | | Google 登入／綁定，沒設就不顯示可用 |
| `FI_COOKIE_SECURE` | 看 `FI_PUBLIC_URL` | `true` / `false`，強制指定 cookie 要不要加 `Secure` |
| `ACCESS_TRUSTED_PROXIES` | `0`；docker compose 為 `1` | 伺服器前面有幾層可信任的反向代理。訪客的 IP 看它們寫在 `X-Forwarded-For` 的位址，訪客自己加的不採用 |
| `FI_RATE_LIMIT` | `10` | 同一個訪客 IP（IPv6 是同一個 /64）一分鐘最多送幾次表單，`0` 是不限制 |
| `FI_SMTP_HOST` | | SMTP 伺服器。沒設就不寄通知信 |
| `FI_SMTP_PORT` | 看 `FI_SMTP_TLS` | `starttls` 是 587、`tls` 是 465、`none` 是 25 |
| `FI_SMTP_USERNAME`、`FI_SMTP_PASSWORD` | | SMTP 的帳號密碼 |
| `FI_SMTP_FROM` | | 寄件人，例如 `Feedback Inbox <inbox@example.com>`。設了 `FI_SMTP_HOST` 就要設 |
| `FI_SMTP_TLS` | `starttls` | `starttls`、`tls` 或 `none` |
| `FI_AI_SECRET_KEY` | | 啟用 AI 與會員簽章時必填：`openssl rand -base64 32` 產生，和 SQLite 分開備份 |
| `FI_AI_ALLOWED_OLLAMA_ORIGINS` | `http://127.0.0.1:11434` | 允許連線的 Ollama 來源，逗號分隔。用 docker compose 時，主機上的 Ollama 是 `http://host.docker.internal:11434` |
| `FI_AI_CONCURRENCY` | `2` | 同時進行的 AI 工作數，1–8 |
| `FI_AI_AUTO_SEND_ENABLED` | `false` | 自動回覆的部署總開關；網站設定與核准規則仍然需要 |
| `FI_DEMO_PASSWORD` | 隨機 | `feedback-inbox demo` 建立範例帳號時使用的密碼 |
| `FI_BIND` | `0.0.0.0:8787` | 伺服器聽的位址 |
| `FI_DATA_DIR` | `data`（映像檔裡是 `/app/data`） | 放 SQLite 資料庫的資料夾 |
| `FI_DATABASE_PATH` | `<FI_DATA_DIR>/feedback-inbox.db` | 資料庫檔案 |
| `FI_STATIC_DIR` | `src/web/dist`（映像檔裡是 `/app/web`） | 前端檔案的位置 |

資料都在 `feedback-inbox-data` 這個 volume 的 SQLite 檔案裡，備份那個檔案就好。

## 開發

需要 Rust（stable）、Node 24、pnpm。開發固定使用 `http://127.0.0.1:5173`；後端的 `ACCESS_PUBLIC_URL` 必須與前端相同。若另設 `FI_PUBLIC_URL`，也必須同 origin。

```bash
# 後端：http://127.0.0.1:8787
ACCESS_PUBLIC_URL=http://127.0.0.1:5173 cargo run

# 前端：http://127.0.0.1:5173，/api 和 /f 會轉給後端
cd src/web && pnpm install && pnpm dev --host 127.0.0.1 --port 5173 --strictPort
```

```bash
cargo fmt --all --check && cargo clippy --workspace --all-targets --locked -- -D warnings && cargo test --workspace --locked
cd src/web && pnpm test && pnpm build                # build 會先跑 tsc 型別檢查；沒有另外的 lint 指令
python docs/frontend_style_audit.py                  # 前端樣式規則：間距、字重、字級、圖示尺寸
bash docs/smoke-test.sh http://127.0.0.1:8787   # 對一個空的執行個體跑一輪
```

API 和 webhook 的格式在 [docs/api.md](docs/api.md)。

## 帳號、首次登入與成員註冊

### 首次登入與建立管理員

第一次開啟空白安裝時，首頁、登入頁和需要登入的頁面都會自動導向 `/first-login`。輸入 3–64 個英文字母、數字或 `. _ -` 的帳號、選填顯示名稱（最多 100 個字元），以及 8–200 個字元的密碼與確認密碼，按「建立管理員」後即以新管理員身份進入工作空間。密碼不一致時不會送出請求。

這個頁面只用來建立第一位管理員。有帳號的安裝會改顯示 `/login`；其他成員可由管理員新增，或依註冊設定自行申請。若另一位管理員已先完成設定，舊頁面會自動轉成登入。透過 OAuth 登入的合法本站授權流程會在建立帳號後接續進行。

Docker 對外網址請維持 `FI_PUBLIC_URL` 與 `ACCESS_PUBLIC_URL` 同源。操作與實際瀏覽器驗證見 [首次登入驗證紀錄](docs/first-login-verification.md)。

### 成員註冊與審核

後續成員可從登入頁的「註冊帳號」進入 `/register`；新安裝預設關閉註冊。管理員可在「設定 → 註冊與審核」選擇關閉、審核後開通，或開放立即註冊。關閉只停止新申請，仍可處理已送出的申請。

密碼註冊包含確認密碼；帳號為 3–64 個英數字或 `. _ -`，密碼為 8–200 個字元（與其他帳號相同），顯示名稱選填、最多 100 個字元。設定 Google／GitHub 後，註冊頁只顯示可用的供應商。第三方註冊會建立一般成員，不會依電子郵件合併既有帳號；原有第三方「登入」入口仍只登入已綁定的帳號。

待審核或已拒絕的帳號無法進入工作區，也無法使用 API／MCP。管理員可依狀態分頁查看申請、核准或填寫原因後拒絕；下方處理紀錄保留申請、審核及註冊設定變更的時間與操作者。既有帳號的停用／啟用不會取代註冊審核。

| 註冊頁 | 管理員審核 |
|---|---|
| ![註冊頁（桌面淺色）](docs/images/registration-register-desktop-light.png) | ![管理員審核（桌面淺色）](docs/images/registration-review-desktop-light.png) |

完整桌面／手機、淺色／深色共八張截圖與測試範圍見 [註冊與審核驗證紀錄](docs/registration-verification.md)。建置後可執行 `python docs/verify-registration.py --binary /path/to/binary` 重現完整流程；需安裝 Python Playwright 與 Google Chrome。

## 設計與驗證

[產業介面設計與驗證](docs/industry-design.md)、[視覺分析設計與驗證](docs/visual-insights.md) 與 [原版型紀錄](docs/design.md) 記錄各階段的設計決定、資料定義與驗證範圍；這些紀錄寫於當時，文中描述的視覺細節可能早於目前的介面。頁首封面是可編輯的 [SVG](docs/images/forms-ai-cover.svg)（另有舊版 [cover.svg](docs/images/cover.svg)）。

應用畫面都對隔離的執行個體重拍，帳密由環境變數提供：

- [capture-screenshots.py](docs/capture-screenshots.py)：總覽、收件匣、來信、網站、登入、深色與手機。
- [capture-workflow.py](docs/capture-workflow.py)：連續操作三張圖與動態錄影。
- [verify-forms-ai.py](docs/verify-forms-ai.py)：表單、AI 建議與回信流程（需要 fixture 模型與 Mailpit）。
- [verify-registration.py](docs/verify-registration.py)：註冊與審核。
- [capture-access.py](docs/capture-access.py)：連線與存取（需要測試用的 mock 供應商建置，見[存取指南](docs/access.md)）。

## 授權

[MIT](LICENSE) © Nat Lee
