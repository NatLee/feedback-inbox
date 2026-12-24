import { KeyRound, Link, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Badge, CopyButton, Dialog, useConfirm } from "../components/ui";
import { dateTime } from "../lib/format";
import type { Account } from "../types";
import { accessRequest } from "./api";
import { disabledText, providerErrorMessage } from "./navigation";
import type { AuditEvent, Client, Credential, Grant, Identity, Overview, Provider, Transport, Usage } from "./types";
import "./access.css";

const date = (value: string | null) => value ? dateTime(value) : "尚無紀錄";
const status = (item: { revoked_at: string | null; expires_at: string }) => item.revoked_at ? "已撤銷" : Date.parse(item.expires_at) <= Date.now() ? "已到期" : "有效";

const OUTCOME: Record<string, string> = { pending: "待完成", success: "成功", failure: "失敗", interrupted: "中斷" };
const CHANNEL: Record<string, string> = { api: "一般 API", mcp: "MCP 工具" };

/** 金鑰原值只有這一次看得到：還沒複製就要關掉時先問一次。 */
function Secret({ token, onClose }: { token: string; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      open
      wide
      title="一次性 API 金鑰"
      onClose={onClose}
      returnFocusId="access-key-name"
      discard={copied ? false : "還沒複製金鑰。關掉之後就看不到原值了，只能撤銷後重新建立。"}
      footer={
        <>
          <CopyButton text={token} label="複製金鑰" source={input} className="btn btn-primary" onCopied={() => setCopied(true)} />
          <button type="button" className="btn btn-secondary" onClick={onClose}>關閉並清除金鑰原值</button>
        </>
      }
    >
      <p className="text-sm leading-7">原值只在這次建立後顯示，關閉後無法取回。請先存到安全的位置。</p>
      <label className="label mt-4" htmlFor="access-secret">金鑰原值</label>
      <input ref={input} id="access-secret" className="input font-mono" value={token} readOnly autoComplete="off" spellCheck={false} />
    </Dialog>
  );
}

export function Connections({ isAdmin }: { isAdmin: boolean }) {
  const generation = useRef(0);
  const auditGeneration = useRef(0);
  const appliedPage = useRef<{ generation: number; query: string; cursor: string | null } | null>(null);
  const paging = useRef(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [expires, setExpires] = useState(30);
  const [audiences, setAudiences] = useState<Transport[]>(["api", "mcp"]);
  const [secret, setSecret] = useState<string | null>(null);
  const [days, setDays] = useState(7);
  const [transport, setTransport] = useState("");
  const [outcome, setOutcome] = useState("");
  const [auditUser, setAuditUser] = useState("self");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [auditError, setAuditError] = useState("");
  /** 畫面上的用量和紀錄屬於哪一組條件；和目前選的不同時不能當成新的結果。 */
  const [shownFor, setShownFor] = useState("");
  const [ask, confirmDialog] = useConfirm();
  const [clientName, setClientName] = useState("");
  const [redirects, setRedirects] = useState("");
  const closeSecret = useCallback(() => setSecret(null), []);
  const query = useCallback((event = false, cursor?: string) => {
    const q = new URLSearchParams(event ? { limit: "25" } : { days: String(days) });
    if (transport) q.set("transport", transport);
    if (event && outcome) q.set("outcome", outcome);
    if (isAdmin && auditUser !== "self") q.set("user_id", auditUser);
    if (cursor) q.set("cursor", cursor);
    return q.toString();
  }, [days, transport, outcome, isAdmin, auditUser]);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setError("");
    const [o, p, c] = await Promise.all([
      accessRequest<Overview>("/overview"), accessRequest<{ items: Provider[] }>("/providers"),
      isAdmin ? accessRequest<{ items: Client[] }>("/clients") : Promise.resolve({ items: [] as Client[] }),
    ]);
    if (request !== generation.current) return;
    setOverview(o); setProviders(p.items); setClients(c.items);
  }, [isAdmin]);
  const auditKey = query() + query(true);
  const stale = !!usage && shownFor !== auditKey;
  const loadAudit = useCallback(async () => {
    const request = ++auditGeneration.current;
    const eventQuery = query(true);
    appliedPage.current = null; setNextCursor(null); setAuditLoading(true);
    setAuditError("");
    try {
      const [u, e] = await Promise.all([
        accessRequest<Usage>(`/usage?${query()}`), accessRequest<{ items: AuditEvent[]; next_cursor: string | null }>(`/events?${eventQuery}`),
      ]);
      if (request !== auditGeneration.current) return;
      appliedPage.current = { generation: request, query: eventQuery, cursor: e.next_cursor };
      setUsage(u); setEvents(e.items); setNextCursor(e.next_cursor); setShownFor(auditKey);
    } finally {
      if (request === auditGeneration.current) setAuditLoading(false);
    }
  }, [query]);
  // 帳號清單只用來把編號換成名字和挑選帳號；拿不到時仍可看紀錄
  useEffect(() => { let current = true; if (isAdmin) api.users().then(list => { if (current) setAccounts(list); }).catch(() => {}); return () => { current = false; }; }, [isAdmin]);
  useEffect(() => { let current = true; load().catch(e => { if (current) setError(e.message); }); return () => { current = false; generation.current += 1; }; }, [load]);
  useEffect(() => { let current = true; loadAudit().catch(e => { if (current) setAuditError(e.message); }); return () => { current = false; auditGeneration.current += 1; }; }, [loadAudit]);
  const perform = async (work: () => Promise<void>, refresh: false | "overview" | "clients" | "audit" | "all" = "overview") => {
    setError(""); setNotice(""); setBusy(true);
    try {
      await work();
      if (refresh === "overview") setOverview(await accessRequest<Overview>("/overview"));
      if (refresh === "clients") setClients((await accessRequest<{ items: Client[] }>("/clients")).items);
      if (refresh === "audit") await loadAudit();
      if (refresh === "all") await Promise.all([load(), loadAudit()]);
    } catch (e) { setError(e instanceof Error ? e.message : "請求未完成"); }
    finally { setBusy(false); }
  };
  const createKey = () => perform(async () => {
    const created = await accessRequest<{ credential: Credential; token: string }>("/credentials", "POST", { name: name.trim(), scopes: ["feedback:read"], audiences, expires_in_days: expires });
    setSecret(created.token); setName("");
  });
  const bind = (provider: Provider) => perform(async () => {
    const flow = await accessRequest<{ authorization_url: string }>(`/identities/${provider.provider}/link`, "POST", {});
    window.location.assign(flow.authorization_url);
  }, false);
  const more = () => {
    const applied = appliedPage.current;
    if (!applied?.cursor || auditLoading || paging.current || applied.query !== query(true) || applied.generation !== auditGeneration.current) return;
    paging.current = true;
    return perform(async () => {
      try {
        const params = new URLSearchParams(applied.query); params.set("cursor", applied.cursor!);
        const page = await accessRequest<{ items: AuditEvent[]; next_cursor: string | null }>(`/events?${params}`);
        if (appliedPage.current !== applied || applied.generation !== auditGeneration.current) return;
        setEvents(items => [...new Map([...items, ...page.items].map(item => [item.id, item])).values()]);
        appliedPage.current = { ...applied, cursor: page.next_cursor }; setNextCursor(page.next_cursor);
      } catch (e) {
        if (appliedPage.current === applied && applied.generation === auditGeneration.current) throw e;
      } finally { paging.current = false; }
    }, false);
  };
  const register = () => perform(async () => {
    const client = await accessRequest<Client>("/clients", "POST", { client_name: clientName.trim(), redirect_uris: redirects.split("\n").map(v => v.trim()).filter(Boolean), token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] });
    setNotice(`已註冊 ${client.client_name} · ${client.client_id}`); setClientName(""); setRedirects("");
  }, "clients");
  const accountName = (id: number | null) => { const account = accounts.find(item => item.id === id); return account ? account.display_name : id === null ? "—" : `帳號 #${id}`; };
  const toolName = (event: AuditEvent) => {
    const key = overview?.credentials.find(item => item.id === event.credential_id);
    if (key) return `金鑰 ${key.name}`;
    const client = clients.find(item => item.client_id === event.client_id) ?? overview?.grants.find(item => item.client_id === event.client_id);
    return client ? client.client_name : event.credential_id ? "其他金鑰" : event.client_id ? "其他應用" : "—";
  };
  const revokeKey = async (item: Credential) => {
    if (await ask({ title: `撤銷金鑰「${item.name}」？`, body: "使用這把金鑰的工具下一次請求就會被拒絕。撤銷後不能恢復，要再用只能建立新的金鑰。", confirmLabel: "撤銷金鑰", danger: true }))
      await perform(() => accessRequest<void>(`/credentials/${encodeURIComponent(item.id)}`, "DELETE"));
  };
  const revokeGrant = async (item: Grant) => {
    if (await ask({ title: `撤銷「${item.client_name}」的授權？`, body: "這個應用會立刻失去存取權，要再使用得重新走一次授權。", confirmLabel: "撤銷授權", danger: true }))
      await perform(() => accessRequest<void>(`/grants/${encodeURIComponent(item.id)}`, "DELETE"));
  };
  const removeClient = async (client: Client) => {
    if (await ask({ title: `刪除應用「${client.client_name}」？`, body: "所有人給它的授權會一起刪掉，它會立刻連不上。要再使用得重新註冊，每個人也要重新授權。", confirmLabel: "刪除應用", danger: true }))
      await perform(() => accessRequest<void>(`/clients/${encodeURIComponent(client.client_id)}`, "DELETE"), "all");
  };
  const unlink = async (identity: Identity, name: string) => {
    if (await ask({ title: `解除 ${name} 綁定？`, body: `之後不能用這個 ${name} 帳號登入，仍可使用原本的密碼。之後可以重新綁定。`, confirmLabel: "解除綁定", danger: true }))
      await perform(() => accessRequest<void>(`/identities/${encodeURIComponent(identity.id)}`, "DELETE"));
  };
  return <div className="access-workspace">
    <header className="access-heading"><p className="access-rubric">帳號與權限</p><h1>連線與存取</h1><p>替工作桌登記登入方式與工具權限，從收據核對每次存取。</p></header>
    {providerErrorMessage(window.location.search) && <p className="access-error" role="alert">{providerErrorMessage(window.location.search)}</p>}
    {error && <p className="access-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!overview ? (error ? <button className="btn btn-secondary" onClick={() => void perform(async () => {}, "all")}>重新載入</button> : <p role="status">正在載入連線紀錄…</p>) : <>
      <section className="access-section" aria-labelledby="access-identities"><header><p className="access-rubric">帳號綁定</p><h2 id="access-identities"><Link size={20}/>保留原帳號，增加登入方式</h2><p>只綁定目前本人。解除後仍可使用原密碼登入，不依相同 email 合併帳號。</p></header><div>
        <div className="access-provider-grid">{providers.map(provider => {
          const identity = overview.identities.find(item => item.provider === provider.provider);
          return <div className="access-provider" key={provider.provider}><h3>{provider.name}</h3>{identity ? <><p>已綁定 · {identity.subject_mask}</p><p className="access-meta">綁定 {date(identity.linked_at)}<br/>最後登入 {date(identity.last_login_at)}</p><button className="btn btn-secondary" disabled={busy} onClick={() => void unlink(identity, provider.name)}>解除 {provider.name} 綁定</button></> : <><p>{provider.enabled ? "尚未綁定" : disabledText(provider.disabled_code)}</p><button className="btn btn-secondary" disabled={busy || !provider.enabled} onClick={() => void bind(provider)}>綁定 {provider.name}</button></>}</div>;
        })}</div>
      </div></section>
      <section className="access-section" aria-labelledby="access-credentials"><header><p className="access-rubric">API 金鑰</p><h2 id="access-credentials"><KeyRound size={20}/>把權限交給指定工具</h2><p>金鑰承接目前帳號的資料權限。停用帳號、移除資料權限或撤銷金鑰後，下一次請求即拒絕。</p></header><div>
        <form className="access-form" onSubmit={e => { e.preventDefault(); void createKey(); }}>
          <label className="label">金鑰名稱<input id="access-key-name" className="input" value={name} onChange={e => setName(e.target.value)} maxLength={80} required placeholder="例如：研究終端"/></label>
          <label className="label">有效天數<input className="input" type="number" min={1} max={90} required value={expires} onChange={e => setExpires(Number(e.target.value))}/></label>
          <fieldset><legend>允許的通道</legend><div className="access-actions">{([ ["api", "一般 API"], ["mcp", "MCP 工具"] ] as const).map(([value, label]) => <label key={value}><input type="checkbox" checked={audiences.includes(value)} onChange={e => setAudiences(items => e.target.checked ? [...items, value] : items.filter(item => item !== value))}/> {label}</label>)}</div></fieldset>
          <p>範圍：feedback:read · 可讀取可見訊息、聯絡資料與內部備註；不包含表單金鑰、投遞設定或通知。</p>
          <button className="btn btn-primary" disabled={busy || !name.trim() || !audiences.length || expires < 1 || expires > 90}>建立 API 金鑰</button>
        </form>
        {!overview.credentials.length ? <p className="access-empty">尚未建立 API 金鑰。</p> : <ul className="access-ledger">{overview.credentials.map(item => <li key={item.id}><div><h3>{item.name} <span className="access-meta">{status(item)}</span></h3><p className="access-wrap">{item.prefix} · {item.audiences.join(" / ")} · {item.scopes.join("、")}</p><p className="access-meta">到期 {date(item.expires_at)}<br/>最後使用 {date(item.last_used_at)}</p></div><button className="btn btn-secondary" disabled={busy || !!item.revoked_at} aria-label={`撤銷金鑰 ${item.name}`} onClick={() => void revokeKey(item)}>撤銷</button></li>)}</ul>}
      </div></section>
      <section className="access-section" aria-labelledby="access-grants"><header><p className="access-rubric">應用授權</p><h2 id="access-grants"><ShieldCheck size={20}/>讓應用使用限定資源</h2><p>每份 OAuth 授權限定一個資源；撤銷會一併停用該授權的 access 與 refresh token。</p></header><div>
        {!overview.grants.length ? <p className="access-empty">目前沒有應用授權。</p> : <ul className="access-ledger">{overview.grants.map(item => <li key={item.id}><div><h3>{item.client_name} <span className="access-meta">{status(item)}</span></h3><p>{item.scopes.join("、")}</p><p className="access-wrap">{item.resource}</p><p className="access-meta">到期 {date(item.expires_at)}<br/>最後使用 {date(item.last_used_at)}</p></div><button className="btn btn-secondary" disabled={busy || !!item.revoked_at} aria-label={`撤銷授權 ${item.client_name}`} onClick={() => void revokeGrant(item)}>撤銷</button></li>)}</ul>}
      </div></section>
      <section className="access-section access-audit" aria-labelledby="access-usage"><header><p className="access-rubric">用量與稽核</p><h2 id="access-usage">從請求核對使用情況</h2><p>每次一般 API 操作或 MCP 工具執行算一次；列出工具這類協定動作不算。</p></header><div>
        <div className="access-filters"><label>範圍<select className="input" value={days} onChange={e => setDays(Number(e.target.value))}><option value={7}>最近 7 天</option><option value={30}>最近 30 天</option><option value={90}>最近 90 天</option></select></label><label>通道<select className="input" value={transport} onChange={e => setTransport(e.target.value)}><option value="">全部通道</option><option value="api">一般 API</option><option value="mcp">MCP 工具</option></select></label>{isAdmin && <label>查看帳號<select className="input" value={auditUser} onChange={e => setAuditUser(e.target.value)}><option value="self">僅本人</option><option value="all">所有帳號</option>{accounts.map(account => <option key={account.id} value={account.id}>{account.display_name}（{account.username}）</option>)}</select></label>}</div>
        {auditError && <p className="access-error" role="alert">{auditError}</p>}
        {auditLoading && <p role="status" className="access-meta mt-3">正在更新稽核紀錄…</p>}
        {usage && !stale && <><p className="access-meta mt-3">{usage.from.slice(0, 10)} – {usage.to.slice(0, 10)}（不含最後一天，以 UTC 切日）</p><div className="access-totals"><strong>嘗試 {usage.totals.attempts}</strong><span>成功 {usage.totals.successes}</span><span>失敗 {usage.totals.failures}</span><span>待完成 {usage.totals.pending}</span></div>{usage.totals.attempts === 0 && <p className="access-empty">這段期間尚無工具執行，統計為 0。</p>}{usage.totals.attempts > 0 && <div className="access-table-scroll" tabIndex={0} role="region" aria-label="UTC 分日用量"><table><thead><tr><th>UTC 日期</th><th>嘗試</th><th>成功</th><th>失敗</th><th>待完成</th></tr></thead><tbody>{usage.daily.map(day => <tr key={day.date}><td>{day.date}</td><td>{day.attempts}</td><td>{day.successes}</td><td>{day.failures}</td><td>{day.pending}</td></tr>)}</tbody></table></div>}</>}
        <div className="access-log-heading"><h3>近期請求紀錄</h3><div className="access-filters"><label>結果<select className="input" value={outcome} onChange={e => setOutcome(e.target.value)}><option value="">全部結果</option><option value="pending">待完成</option><option value="success">成功</option><option value="failure">失敗</option><option value="interrupted">中斷</option></select></label><button className="btn btn-secondary" disabled={busy} onClick={() => void perform(async () => {}, "audit")}>更新稽核紀錄</button></div></div>
        {stale ? null : !events.length ? <p className="access-empty">沒有符合條件的請求紀錄。</p> : <div className="access-table-scroll access-events" tabIndex={0} role="region" aria-label="請求稽核紀錄"><table><thead><tr><th>時間</th><th>操作</th><th>由誰</th><th>結果</th><th>耗時</th></tr></thead><tbody>{events.map(event => <tr key={event.id}><td>{date(event.at)}</td><td><span>{event.operation}</span><small>{event.transport ? CHANNEL[event.transport] : event.kind}</small></td><td><span>{toolName(event)}</span>{isAdmin && <small>{accountName(event.user_id)}</small>}</td><td><span>{OUTCOME[event.outcome] ?? event.outcome}</span><small>{event.status === null ? "" : `HTTP ${event.status}`}</small></td><td>{event.duration_ms === null ? "—" : `${event.duration_ms} ms`}<small title={event.request_id}>追蹤 {event.request_id.slice(0, 8)}</small></td></tr>)}</tbody></table></div>}
        {nextCursor && <button className="btn btn-secondary" disabled={busy || auditLoading} onClick={() => void more()}>載入更多紀錄</button>}
      </div></section>
      {isAdmin && <section className="access-section" aria-labelledby="access-clients"><header><p className="access-rubric">管理員・應用註冊</p><h2 id="access-clients">登記 OAuth 公開應用</h2><p>只支援 Authorization Code + PKCE。回呼網址必須精確符合登記值；不能用金鑰管理帳號或應用。</p></header><div><form className="access-form" onSubmit={e => { e.preventDefault(); void register(); }}><label className="label">應用名稱<input className="input" maxLength={80} required value={clientName} onChange={e => setClientName(e.target.value)}/></label><label className="label">回呼網址（每行一個）<textarea className="input" required value={redirects} onChange={e => setRedirects(e.target.value)} rows={3}/></label><button className="btn btn-secondary" disabled={busy || !clientName.trim() || !redirects.trim()}>註冊 OAuth 應用</button></form><ul className="access-ledger">{clients.map(client => <li key={client.client_id}><div><h3>{client.client_name} {client.self_registered && <Badge tone="amber">自行登記</Badge>}</h3><p className="access-wrap">{client.client_id}</p>{client.redirect_uris.map(uri => <p className="access-wrap access-meta" key={uri}>{uri}</p>)}</div><button className="btn btn-secondary" disabled={busy} aria-label={`刪除應用 ${client.client_name}`} onClick={() => void removeClient(client)}>刪除</button></li>)}</ul></div></section>}
    </>}
    {secret && <Secret token={secret} onClose={closeSecret}/>}
    {confirmDialog}
  </div>;
}
