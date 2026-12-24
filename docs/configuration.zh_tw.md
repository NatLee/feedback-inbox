[English](configuration.md) | 繁體中文 · [回到 README](../README.zh_tw.md)

# 安裝與設定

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

瀏覽器網址須與 `ACCESS_PUBLIC_URL` 完全相同；預設使用 `http://127.0.0.1:8787`。正式 HTTPS 網域、既有 URL 變數、代理路由與升級方式見 [nginx 部署說明](nginx-deployment.md)。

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

寄信需要一個 SMTP 服務，在 `.env` 裡設定（[.env.example](../.env.example) 有範例）；沒設定就不寄信，webhook 不受影響。收信的是網站的負責人，信箱在各自的「設定」裡填。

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
