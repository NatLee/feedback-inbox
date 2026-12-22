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

**Feedback Inbox 是可以自己架設的表單後端和收件匣。** 把表單的 `action` 指到它給的網址，或直接分享它提供的表單頁，訊息就會進來。每個網站有負責人，每一則訊息有狀態和處理紀錄，總覽會告訴你哪一封等最久。

整套系統用一份 Docker Compose 啟動，資料都在一個 SQLite 檔案裡。

## 它能做什麼

| 功能 | 做什麼 |
|---|---|
| **什麼表單都收** | 一般的 HTML 表單和 `fetch` 送的 JSON 都收，網站不用寫後端；也附現成的表單頁 |
| **用畫面編輯表單** | 自訂欄位、即時預覽；每封來信保留送出當時的表單版本 |
| **一封一封處理完** | 未處理 → 處理中 → 已完成，可以寫團隊備註，也查得到誰在什麼時候改了什麼 |
| **看得到誰在等** | 待處理來信依等待時間分流，加上 30 天來信日曆和各網站的處理負載 |
| **通知對的人** | Email、Slack、Discord 或任何 webhook，每一則訊息都看得到通知結果 |
| **管理多個網站** | 各有自己的表單、負責人和通知方式；成員只看得到自己負責的網站 |
| **擋垃圾訊息** | 隱藏欄位（honeypot）、同一個 IP 的次數限制、限定來源網站 |
| **多一雙眼睛** | 選用的 AI 摘要、分類和回覆草稿，可接 OpenAI、Claude 或本機 Ollama，預設關閉 |

## 畫面

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/screenshot-overview-light.png"><img src="docs/images/gallery/overview.webp" alt="總覽：待處理封數、三個等待信封、30 天日曆與網站負載" width="100%"></a>
      <br><b>總覽</b><br>還有幾封在等，今天先拆哪一封
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/screenshot-inbox-light.png"><img src="docs/images/gallery/inbox.webp" alt="收件匣：狀態分頁、篩選與 CSV 匯出" width="100%"></a>
      <br><b>收件匣</b><br>篩選、整批改狀態、匯出 CSV
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/screenshot-detail-light.png"><img src="docs/images/gallery/message.webp" alt="來信內容、狀態與通知結果" width="100%"></a>
      <br><b>來信</b><br>原文、來源，以及之後發生的事
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/forms-ai-builder.png"><img src="docs/images/gallery/form-editor.webp" alt="表單編輯器與即時預覽（合成設定）" width="100%"></a>
      <br><b>表單編輯器</b><br>左邊調欄位，右邊即時預覽
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/forms-ai-detail.png"><img src="docs/images/gallery/ai-suggestion.webp" alt="AI 摘要、分類與原文引文（fixture 模型）" width="100%"></a>
      <br><b>AI 建議</b><br>摘要附上它引用的原文
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/forms-ai-approval.png"><img src="docs/images/gallery/reply-approval.webp" alt="人工核對確切版本與收件者（測試信箱）" width="100%"></a>
      <br><b>核對回信</b><br>寄出前由人確認收件者和內文
    </td>
  </tr>
</table>

畫面中都是虛構的示範資料，點圖片可以看完整畫面。深色模式、手機版和其他畫面見[畫面導覽](docs/tour.zh_tw.md)。

## 快速開始

```bash
git clone https://github.com/NatLee/feedback-inbox.git
cd feedback-inbox
docker compose up -d --build
```

打開 <http://127.0.0.1:8787>，建立管理員帳號。系統沒有預設帳號或密碼。接著新增網站、發布表單，就可以分享連結，或把產生的程式碼貼進自己的網頁。

想先看有資料的樣子，可以在**空的**資料庫裡建立範例資料，密碼會印在畫面上：

```bash
docker compose run --rm feedback-inbox feedback-inbox demo
```

接下來：[接上自己的表單](docs/configuration.zh_tw.md#快速開始)、[設定通知信](docs/configuration.zh_tw.md#通知信)，或[放到網路上](docs/configuration.zh_tw.md#放到網路上)。

## 文件

| 文件 | 內容 |
|---|---|
| [畫面導覽](docs/tour.zh_tw.md) | 每個畫面、三步操作示範、完整功能清單 |
| [安裝與設定](docs/configuration.zh_tw.md) | 接上表單、通知信、HTTPS、環境變數、備份 |
| [帳號與註冊](docs/accounts.zh_tw.md) | 第一位管理員、成員註冊與審核 |
| [開發](docs/development.zh_tw.md) | 本機執行、檢查指令、截圖怎麼來的 |
| [表單與 AI 指南](docs/forms-ai.md) | 表單版本、嵌入、AI 供應商、回信審核、故障處理 |
| [存取指南](docs/access.md) | GitHub／Google 登入、API 金鑰、OAuth 與 MCP |
| [nginx 部署](docs/nginx-deployment.md) | HTTPS 網域、代理路由、升級方式 |
| [API 與 webhook](docs/api.md) | 請求和通知的格式 |
| [變更紀錄](CHANGELOG.md) | 各版本改了什麼 |

## 授權

[MIT](LICENSE) © Nat Lee
