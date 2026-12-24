# API

對外 `POST /api/v1/{operation}`、`/mcp` 與 OAuth 的 scopes、Bearer 和真實用量語義見 [存取指南](access.md)。下列既有管理 API 使用原 HttpOnly cookie；Bearer 不可用來管理帳號或綁定。

網址分工：

- `/f/<key>`：收表單的公開網址，不用登入，別的網站可以直接送過來。
- `/api/...`：管理介面用的 API，要先登入（HttpOnly cookie `fi_session`）。

錯誤一律是 `{"error": "給人看的訊息"}` 加上對應的 HTTP 狀態碼。時間都是 UTC 的 RFC 3339（`2026-01-05T08:30:00Z`）。

## 收表單

### `POST /f/<key>`

`Content-Type` 可以是 `application/json` 或 `application/x-www-form-urlencoded`（一般的 HTML 表單），內容最多 64 KB。

| 欄位 | 說明 |
|---|---|
| `name`、`email`、`phone`、`company`、`message` | 基本欄位。哪幾個必填在表單編輯器裡設定（新網站是 `name`、`email`、`message`）；`email` 有填就會檢查格式 |
| 表單的自訂欄位 | 用欄位名稱當鍵。型別、長度、選項依那個版本的設定檢查 |
| `_form_version` | 對應哪一個發布版本。有給就嚴格檢查，出現表單沒有的欄位會回 `400`；沒給就用目前版本，其他欄位最多 30 個、原樣留在 `extra`（名稱最多 100 字、值最多 2000 字）|
| `_submission_id` | 這一則的識別碼，16–80 個英數字或 `. _ : -`（也可以放在 `Idempotency-Key` 標頭）。7 天內用同一個識別碼重送相同內容只收一次，內容不同回 `409` |
| `_identity_token` | 你的網站後端簽署的會員身分，做法見[表單指南](forms-ai.md#可信會員身分) |
| `_test_token` | 安裝測試的憑證；測試來信不通知、不分析，24 小時後清除 |
| `_gotcha` | 藏起來給機器人填的欄位。有值就當成垃圾訊息：照樣回成功，但不存、不通知 |

回應：

- 用 JSON 送，或 `Accept` 裡有 `application/json`：`200 {"ok": true}`，失敗是 `{"error": "..."}`。
- 一般的 HTML 表單：`303` 轉到網站設定的「送出後轉去的網址」，沒設就轉到內建的感謝頁 `/f/<key>/thanks`；失敗時回一頁說明。從本站的表單頁送出時一律先轉到感謝頁，有設網址的話再由那一頁換過去（瀏覽器會用表單頁的 `form-action` 擋下直接轉到外部的回應）。

| 狀態碼 | 什麼時候 |
|---|---|
| `400` | 少了必填欄位、信箱格式不對、內容讀不懂 |
| `403` | `Origin` 不在「允許的來源」裡，也不是本站；或這張表單已經停收、沒有開放嵌入 |
| `404` | 沒有這個 key（換過表單網址之後，舊的也是 404）|
| `409` | 同一個 `_submission_id` 用在不同內容 |
| `410` | `_form_version` 指定的版本已經停用（`code` 是 `form_version_retired`）|
| `413` / `415` | 內容太長／不是上面兩種 `Content-Type` |
| `429` | 同一個訪客 IP（IPv6 是同一個 /64）送得太頻繁（`FI_RATE_LIMIT`，預設一分鐘 10 次；在反向代理後面時看 `ACCESS_TRUSTED_PROXIES`）|

跨站：瀏覽器只能從本站和「允許的來源」名單裡的網站送出，回應的 `Access-Control-Allow-Origin` 是那個來源自己；**名單留白就只收本站的表單頁**。`OPTIONS /f/<key>` 處理 preflight。沒有 `Origin` 標頭的請求（伺服器之間、命令列）不受來源限制。升級前沒有設來源的舊網站會標成 `legacy_public`，維持接受所有來源（`*`），可以在網站設定改成精確來源。

```bash
curl -H 'content-type: application/json' \
  -d '{"name":"王小明","email":"ming@example.org","message":"想了解報價","方案":"企業版"}' \
  https://inbox.example.com/f/<key>
```

### `GET /f/<key>`

一張現成的表單頁，由伺服器依目前發布的版本產生，不需要 JavaScript。沒有自己的網頁時可以直接把這個連結給人填。

### `GET /f/<key>/embed`

同一張表單的 iframe 版本，送出後停在框架裡的 `/f/<key>/embed/thanks`。只有「允許嵌入的來源」可以把它放進框架，名單留白就是 `403`；這份名單和送出用的來源分開設定。

## Webhook

網站設了 webhook 網址的話，每一則新訊息會 `POST` 一份 JSON 過去（15 秒沒回應算失敗，結果記在訊息的「通知」裡，不會重送）。

網址是 Slack（`hooks.slack.com`）或 Discord（`discord.com/api/webhooks`）的 incoming webhook 時，自動改用它們的格式。其他網址收到的是：

```json
{
  "event": "feedback.created",
  "site": "官方網站",
  "feedback": {
    "id": 42,
    "name": "王小明",
    "email": "ming@example.org",
    "phone": "",
    "company": "",
    "message": "想了解報價",
    "extra": [{ "name": "方案", "value": "企業版" }],
    "created_at": "2026-01-05T08:30:00Z"
  },
  "url": "https://inbox.example.com/inbox/42"
}
```

`url` 要有設 `FI_PUBLIC_URL` 才有，否則是 `null`。

## 管理 API

除了 `health`、`meta`、`auth/state`、`auth/setup`、`auth/login` 之外都要登入，沒登入回 `401`。會改資料的請求如果帶了 `Origin` 而且不是本站，回 `403`。

「管理員」欄打勾的只有 `admin` 能用。成員（`member`）只看得到自己負責的網站和那些網站的訊息。

### 基本

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET` | `/api/health` | 回 `ok` |
| `GET` | `/api/meta` | `{version, smtp_configured, public_url}` |

### 登入和帳號

| 方法 | 路徑 | 管理員 | 說明 |
|---|---|---|---|
| `GET` | `/api/auth/state` | | `{setup_required, user}`；`setup_required` 是還沒有任何帳號 |
| `POST` | `/api/auth/setup` | | 建立第一個管理員並登入：`{username, password, display_name?, email?}`。已經有帳號之後回 `409` |
| `GET` | `/api/auth/registration-policy` | | 自助註冊的方式：`{mode, password_enabled, providers, setup_required}`，`mode` 是 `closed`、`approval` 或 `open`。`PATCH` 改 `{mode}`（管理員）|
| `POST` | `/api/auth/register` | | `{username, password, display_name?}`，回 `{status, user_id}`；`status` 是 `pending` 或 `active` |
| `GET` | `/api/auth/registrations` | ✓ | 申請清單：`?status=&limit=&before=`（`status` 是 `pending`、`active` 或 `rejected`），回 `{items, next_cursor}` |
| `POST` | `/api/auth/registrations/<id>/review` | ✓ | `{decision: "approve"}` 或 `{decision: "reject", reason}`；處理過的回 `409` |
| `GET` | `/api/auth/registration-events` | ✓ | 註冊處理紀錄，`?limit=&before=` |
| `POST` | `/api/auth/login` | | `{username, password}`，回使用者並設定 cookie。同一個帳號連續失敗太多次會暫時鎖住 |
| `POST` | `/api/auth/logout` | | |
| `PATCH` | `/api/auth/me` | | `{display_name?, email?}`；`email` 是收通知信的信箱 |
| `POST` | `/api/auth/password` | | `{current_password, new_password}`，其他裝置上的登入會一起登出 |
| `GET` | `/api/users` | ✓ | 所有帳號，含 `disabled`、`site_count` |
| `POST` | `/api/users` | ✓ | `{username, password, role, display_name?, email?}`，`role` 是 `admin` 或 `member` |
| `PATCH` | `/api/users/<id>` | ✓ | `{display_name?, email?, role?, disabled?, password?}`；不能改自己的角色或停用自己 |

帳號為 3 到 64 個英數字或 `. _ -`，顯示名稱 1 到 100 個字元，密碼 8 到 200 個字元（以字元計）；自助註冊用同一組規則。密碼用 Argon2 雜湊。

### 網站

| 方法 | 路徑 | 管理員 | 說明 |
|---|---|---|---|
| `GET` | `/api/sites` | | 看得到的網站，含 `total`、`unhandled`、`members` |
| `POST` | `/api/sites` | ✓ | 至少要 `name`，其他欄位同下。任何一項不合法就整個不建立 |
| `GET` | `/api/sites/<id>` | | |
| `PATCH` | `/api/sites/<id>` | ✓ | 只改有給的欄位 |
| `DELETE` | `/api/sites/<id>` | ✓ | 連同底下的訊息一起刪 |
| `POST` | `/api/sites/<id>/rotate-key` | ✓ | 換一個表單網址，舊的立刻失效 |
| `POST` | `/api/sites/<id>/test` | ✓ | 用存好的設定送一則測試通知，回 `{outcomes, smtp_configured, no_recipients}` |

可以改的欄位：

| 欄位 | 說明 |
|---|---|
| `name` | 1 到 60 個字元，不能重複 |
| `url` | 網站的網址，可以空著 |
| `required_fields` | `name`、`email`、`phone`、`company`、`message` 裡的幾個。修改會**直接發布一個新的表單版本，並用它取代還沒發布的草稿**；一般請改用下面的表單 API |
| `allowed_origins` | 這些網站的瀏覽器可以送表單進來，例如 `["https://www.example.com"]`；空的就只收本站的表單頁。最多 20 個 |
| `embed_origins` | 這些網站可以用 iframe 嵌入表單；空的就不開放。最多 20 個 |
| `origin_mode` | `exact`。舊網站可能是 `legacy_public`，只能改成 `exact`，不能改回去 |
| `redirect_url` | HTML 表單送出之後轉去哪裡 |
| `active` | `false` 就停收 |
| `member_ids` | 負責這個網站的帳號 |
| `notify_email` | 有新訊息時要不要寄信給負責人 |
| `webhook_url` | 只有管理員讀得到；其他人只會看到 `has_webhook` |

### 表單

表單有一份草稿和許多發布過的版本。發布過的版本不會再變；修改都在草稿上，發布時產生下一個版本。

| 方法 | 路徑 | 管理員 | 說明 |
|---|---|---|---|
| `GET` | `/api/sites/<id>/form` | | `{published}`；管理員另有 `draft`（`{revision, schema}`）和 `versions` |
| `PUT` | `/api/sites/<id>/form/draft` | ✓ | `{expected_revision, schema}`。別人先改過就回 `409` |
| `POST` | `/api/sites/<id>/form/publish` | ✓ | `{expected_revision}`，把草稿發布成下一個版本 |
| `POST` | `/api/sites/<id>/form/versions/<version>/retire` | ✓ | 停用舊版本，不能復原：指定它的送出會收到 `410`，用它收到的來信也不能再分析。目前的版本不能停用 |
| `GET` | `/api/sites/<id>/integrations?format=` | | 目前版本的範例程式碼，`format` 是 `iframe`、`html`、`fetch`、`curl` 或 `node` |
| `GET` | `/api/sites/<id>/identity-key` | ✓ | 有沒有會員簽章密鑰；不會回傳密鑰 |
| `POST` | `/api/sites/<id>/identity-key/rotate` | ✓ | 產生新的簽章密鑰，只回傳這一次，舊的立刻失效 |
| `POST` | `/api/sites/<id>/verification-sessions` | ✓ | 開始安裝測試，回 `{id, token, expires_at, max_receipts}` |
| `GET` | `/api/sites/<id>/verification-sessions/<session>` | | 收到幾則：`{received, last_received_at, expires_at}` |

`schema` 是 `{schema_version: 1, title, description, submit_label, success_message, fields}`，`fields` 有 1 到 30 個，每個是 `{id, key, label, type, required, help_text, sensitivity, validation, options, default_value}`：

- `id` 是 32 個小寫十六進位字元。發布過的欄位，`id`、`key`、`type` 都不能再變；要用回移除過的欄位，就把原本的 `id` 放回來。
- `key` 用小寫英文開頭，只能有小寫英文、數字和底線，最多 40 個字。
- `type` 是 `text`、`textarea`、`email`、`number`、`select`、`checkbox` 或 `hidden`。
- `sensitivity` 是 `public`、`personal` 或 `sensitive`；敏感欄位不會交給 AI。

### 訊息

| 方法 | 路徑 | 管理員 | 說明 |
|---|---|---|---|
| `GET` | `/api/feedback` | | 清單，回 `{items, total, page, per_page}` |
| `GET` | `/api/feedback/export` | | 同樣的篩選條件，匯出 CSV（最多 50,000 列）。多一個 `tz_offset`（比 UTC 快幾分鐘，台北是 `480`）決定時間怎麼顯示 |
| `POST` | `/api/feedback/bulk` | | `{ids, status}`，一次最多 200 則，回 `{updated}` |
| `GET` | `/api/feedback/<id>` | | 完整內容，含 `extra`、`notes`、`deliveries`（通知有沒有送出去）|
| `PATCH` | `/api/feedback/<id>` | | `{status}`，會在處理紀錄裡留一筆 |
| `DELETE` | `/api/feedback/<id>` | ✓ | |
| `POST` | `/api/feedback/<id>/notes` | | `{body}`，最多 2000 字 |
| `DELETE` | `/api/notes/<id>` | | 自己寫的備註，或管理員 |

清單的查詢參數：

| 參數 | 說明 |
|---|---|
| `site_id` | 只看某個網站 |
| `status` | `new`、`in_progress`、`done`、`spam`；`open` 是未處理加處理中；`all` 是全部。沒給的話是垃圾訊息以外的全部 |
| `age` | 收件年齡：`fresh` 未滿 24 小時；`waiting` 已滿 24 小時、未滿 7 天；`overdue` 已滿 7 天。可與 `status` 等條件交集，不代表 SLA 逾時 |
| `sort` | `newest`（預設）或 `oldest`，清單與 CSV 使用相同排序 |
| `q` | 在姓名、信箱、電話、公司、訊息裡找 |
| `category`、`urgency` | 採用 AI 分類建議之後才有的分類（要完全相同）與優先程度（`low`、`normal`、`high`）|
| `review_only` | `true` 只看有待審回信草稿的 |
| `test_only` | `true` 只看安裝測試來信；沒給就不含測試來信 |
| `from`、`to` | 時間範圍（RFC 3339），含 `from`、不含 `to` |
| `page`、`per_page` | `per_page` 最多 100 |

### AI 與回信

選用功能，設定與流程見[表單、AI 建議與客戶回覆](forms-ai.md)。每個會改東西的請求都要帶讀到的 `expected_revision`，別人先改過就回 `409`。

| 方法 | 路徑 | 管理員 | 說明 |
|---|---|---|---|
| `GET` `POST` | `/api/ai/providers` | ✓ | 模型供應商。`credential` 只寫不讀，回應只有 `has_credential` |
| `PUT` | `/api/ai/providers/<id>` | ✓ | 沒給 `credential` 就保留原本的，給空字串就清除 |
| `POST` | `/api/ai/providers/<id>/test` | ✓ | 用合成資料測一次連線 |
| `GET` | `/api/sites/<id>/ai` | | 設定、可選的欄位、成員，以及伺服器有沒有設定寄信與加密 |
| `PUT` | `/api/sites/<id>/ai` | ✓ | 改網站的 AI 與自動回覆設定 |
| `GET` | `/api/sites/<id>/ai/knowledge`、`/templates` | | 核准知識、回覆範本 |
| `POST` `PUT` | `/api/sites/<id>/ai/{knowledge,templates}[/<id>]` | ✓ | 新增，或存成新版本（要重新核准）|
| `POST` | `/api/sites/<id>/ai/{knowledge,templates}/<id>/{approve,retire}` | ✓ | 核准或停用這個版本 |
| `GET` | `/api/sites/<id>/ai/rules` | | 自動回覆規則；`POST`、`PUT /<rule>`、`DELETE /<rule>` 要管理員 |
| `POST` | `/api/sites/<id>/ai/auto/dry-run` | ✓ | `{feedback_id}`，檢查一則來信符不符合自動回覆，不寄信 |
| `GET` | `/api/sites/<id>/ai/jobs` | | 最近 100 筆背景工作 |
| `GET` | `/api/feedback/<id>/ai` | | 這則來信的分析、分類建議、草稿與寄送紀錄 |
| `POST` | `/api/feedback/<id>/ai/analyze` | | 開始分析；`POST /api/ai/runs/<run>/cancel` 取消 |
| `POST` | `/api/feedback/<id>/ai/classification` | | `{expected_revision, decision: "accept" 或 "reject", …}` |
| `POST` `PUT` | `/api/feedback/<id>/ai/draft` | | 建立、修改回信草稿：`{recipient, subject, body, knowledge_ids}`；`POST …/draft/reject` 退回 |
| `POST` | `/api/feedback/<id>/ai/send` | | `{expected_revision, content_hash, idempotency_key}`，核准並寄出**這一個**草稿版本 |
| `POST` | `/api/ai/outbound/<id>/cancel` | | 取消還沒開始傳送的回信 |
| `POST` | `/api/ai/outbound/<id>/reconcile` | ✓ | `{resolution, note}`，記錄結果不明的寄送查證後是 `confirmed_sent` 還是 `confirmed_not_sent` |
| `GET` | `/api/ai/review` | | 有草稿或分析的來信，最近 200 則 |

### 統計

`GET /api/stats?tz_offset=480` 回總覽頁用的數字：`by_status`、`open_age`（`fresh`／`waiting`／`overdue` 三個互斥區間，只計 new 與 in_progress）、`last_7_days`、`previous_7_days`、`daily`（最近 30 天每天幾則，不含垃圾訊息）、`sites`、`recent`。
