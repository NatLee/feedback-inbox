[English](development.md) | 繁體中文 · [回到 README](../README.zh_tw.md)

# 開發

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

API 和 webhook 的格式在 [docs/api.md](api.md)。

## 設計與驗證

[產業介面設計與驗證](industry-design.md)、[視覺分析設計與驗證](visual-insights.md) 與 [原版型紀錄](design.md) 記錄各階段的設計決定、資料定義與驗證範圍；這些紀錄寫於當時，文中描述的視覺細節可能早於目前的介面。README 的封面是可編輯的 [SVG](images/forms-ai-cover.svg)（另有舊版 [cover.svg](images/cover.svg)）。

應用畫面都對隔離的執行個體重拍，帳密由環境變數提供：

- [capture-screenshots.py](capture-screenshots.py)：總覽、收件匣、來信、網站、登入、深色與手機。
- [capture-workflow.py](capture-workflow.py)：連續操作三張圖與動態錄影。
- [verify-forms-ai.py](verify-forms-ai.py)：表單、AI 建議與回信流程（需要 fixture 模型與 Mailpit）。
- [verify-registration.py](verify-registration.py)：註冊與審核。
- [capture-access.py](capture-access.py)：連線與存取（需要測試用的 mock 供應商建置，見[存取指南](access.md)）。
