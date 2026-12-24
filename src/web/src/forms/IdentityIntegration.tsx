import { KeyRound, Radio } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ActionStatus, AiSection, useAction } from "../ai/shared";
import { request } from "../api";
import { CopyButton, ErrorBanner, Loading, useConfirm } from "../components/ui";
import { dateTime } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { randomId } from "../lib/id";
import { formsApi } from "./api";
import type { FormField, FormSchema } from "./types";

interface IdentityInfo {
  configured: boolean;
  encryption_ready: boolean;
  example: string;
}
interface Session {
  id: number;
  token: string;
  expires_at: number;
  max_receipts: number;
}
interface Receipt {
  id: number;
  expires_at: number;
  received: number;
  last_received_at: string | null;
}

function sampleValue(f: FormField): unknown {
  if (f.type === "checkbox") return true;
  if (f.type === "number") return Math.max(f.validation.min ?? 0, Math.min(f.validation.max ?? 1, 1));
  if (f.type === "select") return f.options[0]?.value ?? "";
  if (f.type === "email") return "integration@example.invalid";
  const text = f.default_value ?? (f.key === "message" ? "這是一則安裝測試訊息。" : "安裝測試");
  return text.slice(0, f.validation.max_length ?? 1000);
}
const sample = (schema: FormSchema) => Object.fromEntries(schema.fields.map((f) => [f.key, sampleValue(f)]));

function Verification({ siteId, endpoint }: { siteId: number; endpoint: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [html, setHtml] = useState("");
  const [expired, setExpired] = useState(false);
  const code = useRef<HTMLPreElement>(null);
  const action = useAction();
  const receiptPath = (s: Session) => `/sites/${siteId}/verification-sessions/${s.id}`;

  useEffect(() => {
    if (!session) return;
    let live = true;
    const load = async () => {
      if (Date.now() / 1000 >= session.expires_at) {
        setExpired(true);
        return;
      }
      try {
        const value = await request<Receipt>("GET", receiptPath(session));
        if (live) setReceipt(value);
      } catch {
        // 下一輪會再試；已經顯示的回執和操作的錯誤訊息都留著
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void load();
    }, 2000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [session, siteId]);

  const create = () =>
    action.run(async () => {
      const created = await request<Session>("POST", `/sites/${siteId}/verification-sessions`, {});
      const snippet = await formsApi.integration(siteId, "html");
      setSession(created);
      setExpired(false);
      setReceipt(null);
      setHtml(snippet.code.replace(/(<form[^>]*>)/, `$1\n  <input type="hidden" name="_test_token" value="${created.token}">`));
    });
  const send = () =>
    action.run(async () => {
      if (!session) return;
      const form = await formsApi.get(siteId);
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          ...sample(form.published.schema),
          _form_version: form.published.version,
          _submission_id: randomId(),
          _test_token: session.token,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error || `測試沒有送出去（伺服器回應 ${response.status}）`);
      setReceipt(await request<Receipt>("GET", receiptPath(session)));
    });

  return (
    <AiSection
      eyebrow="安裝回執"
      title="確認真的收到一則測試來信"
      hint="每次測試 10 分鐘、最多 5 則。測試來信不計入統計、不寄通知、不執行 AI，24 小時後自動清除。"
    >
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-secondary" disabled={action.busy} onClick={() => void create()}>
          <Radio className="size-4" />
          {session ? "重新建立測試窗口" : "開始安裝測試"}
        </button>
        {session && <span className="ai-stamp">{expired ? "測試已到期" : `已收到 ${receipt?.received ?? 0} / ${session.max_receipts} 則`}</span>}
      </div>
      {session && (
        <div className="mt-4 space-y-4">
          <p className="text-sm">
            最後收到：{receipt?.last_received_at ? dateTime(receipt.last_received_at) : "等待第一則測試"}
            <span className="hint block">測試到 {dateTime(new Date(session.expires_at * 1000).toISOString())} 為止</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={action.busy || expired || (receipt?.received ?? 0) >= session.max_receipts}
              onClick={() => void send()}
            >
              從本站送出合成測試
            </button>
            <Link className="btn btn-ghost" to={`/inbox?site_id=${siteId}&test_only=true`}>
              查看測試來信
            </Link>
          </div>
          <p className="hint">本站測試只確認收件端可用。要確認你的網站接好了，把下面這張表單放上去送一則，再回來看這裡的數字。</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">外站測試表單</h3>
            <CopyButton text={html} label="複製外站測試表單" source={code} />
          </div>
          <pre ref={code} className="code-block max-h-48" tabIndex={0} aria-label="外站測試表單程式碼">
            {html}
          </pre>
        </div>
      )}
      <ActionStatus action={action} />
    </AiSection>
  );
}

function TrustedIdentity({ siteId }: { siteId: number }) {
  const { data, error, reload } = useAsync(() => request<IdentityInfo>("GET", `/sites/${siteId}/identity-key`), [siteId]);
  const [secret, setSecret] = useState<string | null>(null);
  const shown = useRef<HTMLElement>(null);
  const [ask, dialog] = useConfirm();
  const action = useAction();
  const rotate = async () => {
    const ok =
      !data?.configured ||
      (await ask({
        title: "輪替會員簽章密鑰？",
        body: "舊密鑰簽的資料會立刻失效。換成新密鑰之前，你的網站後端送來的會員身分都不會被接受。",
        confirmLabel: "輪替密鑰",
        danger: true,
      }));
    if (!ok) return;
    await action.run(async () => {
      const response = await request<{ secret: string }>("POST", `/sites/${siteId}/identity-key/rotate`, {});
      setSecret(response.secret);
      await reload();
    });
  };
  return (
    <AiSection
      eyebrow="會員身分"
      title="用網站後端簽署真正的會員資料"
      hint="member_id 隱藏欄位只是訪客輸入。由你自己的登入後端產生短效簽章，才能標記已驗證的身分與 Email。"
      action={<KeyRound className="size-5 text-brand-600 dark:text-brand-300" />}
    >
      {error && <ErrorBanner message={error} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          <p className="mb-4 text-sm">
            {data.configured ? "這個網站已有簽章密鑰。" : "尚未建立會員簽章密鑰。"}簽章有效期最多 10 分鐘，單次使用；建議 5 分鐘。
          </p>
          {!data.encryption_ready && <p className="ai-notice mb-4">請先在部署設定有效的 FI_AI_SECRET_KEY，才能安全保存簽章密鑰。</p>}
          <button type="button" className="btn btn-secondary" disabled={action.busy || !data.encryption_ready} onClick={() => void rotate()}>
            {data.configured ? "輪替會員簽章密鑰" : "建立會員簽章密鑰"}
          </button>
          {secret && (
            <div className="ai-editor mt-4">
              <strong className="text-sm">只顯示這一次：請存到網站後端的環境變數</strong>
              <code ref={shown} className="my-3 block text-xs break-all select-all">
                {secret}
              </code>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={secret} label="複製密鑰" source={shown} />
                <button type="button" className="btn btn-ghost" onClick={() => setSecret(null)}>
                  我已保存，隱藏密鑰
                </button>
              </div>
              <p className="hint mt-3">不要放到前端程式、網址或公開的程式碼庫。</p>
            </div>
          )}
          <details className="mt-5">
            <summary className="cursor-pointer text-sm font-semibold">Node 後端簽署範例</summary>
            <pre className="code-block mt-3" tabIndex={0} aria-label="Node 後端簽署範例程式碼">
              {data.example}
            </pre>
          </details>
        </>
      )}
      <ActionStatus action={action} />
      {dialog}
    </AiSection>
  );
}

export function IdentityIntegration({ siteId, endpoint, admin }: { siteId: number; endpoint: string; admin: boolean }) {
  return admin ? (
    <>
      <Verification siteId={siteId} endpoint={endpoint} />
      <TrustedIdentity siteId={siteId} />
    </>
  ) : (
    <p className="ai-notice">安裝測試與會員簽章由管理員設定。訪客自行填入的會員編號不等於已驗證的身分。</p>
  );
}
