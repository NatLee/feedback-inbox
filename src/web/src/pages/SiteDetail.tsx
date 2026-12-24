import { ArrowLeft, BellRing, CheckCircle2, Inbox, Pencil, Trash2, XCircle } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { SiteAi } from "../ai/SiteAi";
import { api } from "../api";
import { PageBody } from "../components/Layout";
import { Badge, Dialog, ErrorBanner, Loading, PageHeader, Spinner, TabBar, TabPanel, useConfirm, useToast } from "../components/ui";
import { useApp, useUser } from "../context";
import { FormBuilder } from "../forms/FormBuilder";
import { Integrations } from "../forms/Integrations";
import { FIELD_LABEL } from "../lib/format";
import { errorText, useAsync } from "../lib/hooks";
import { useLeaveGuard } from "../lib/leaveGuard";
import type { Account, Site, TestResult } from "../types";

function TestOutcome({ result }: { result: TestResult }) {
  return (
    <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
      {result.outcomes.length === 0 && (
        <p className="text-zinc-600 dark:text-zinc-300">
          {result.no_recipients
            ? "沒有寄出：負責人都還沒填電子信箱（到「設定」裡填）。"
            : !result.smtp_configured
              ? "沒有東西可以送：伺服器沒有設定寄信（FI_SMTP_HOST），也沒有填 Webhook。"
              : "沒有東西可以送：通知信和 Webhook 都沒開。"}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {result.outcomes.map((o, i) => (
          <li key={i} className="flex items-start gap-2">
            {o.ok ? (
              <CheckCircle2 className="mt-1 size-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="mt-1 size-4 text-rose-600 dark:text-rose-400" />
            )}
            <span className="min-w-0">
              <span className="break-all">
                {o.channel === "email" ? "通知信" : "Webhook"} → {o.target}
              </span>
              {!o.ok && <span className="block text-xs break-words text-rose-600 dark:text-rose-400">{o.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const peopleOf = (site: Site) => ({
  members: site.members.map((m) => m.id).sort((a, b) => a - b),
  notifyEmail: site.notify_email,
  webhook: site.webhook_url,
});

/** 誰負責這個網站、有新訊息時通知誰。 */
function PeopleSettings({
  site,
  accounts,
  onSaved,
  onDirty,
}: {
  site: Site;
  accounts: Account[];
  onSaved: (site: Site) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const { meta } = useApp();
  const toast = useToast();
  const [form, setForm] = useState(() => peopleOf(site));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);
  const change = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = JSON.stringify(form) !== JSON.stringify(peopleOf(site));
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const toggle = (id: number) =>
    change({
      members: form.members.includes(id) ? form.members.filter((m) => m !== id) : [...form.members, id].sort((a, b) => a - b),
    });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = await api.updateSite(site.id, {
        member_ids: form.members,
        notify_email: form.notifyEmail,
        webhook_url: form.webhook.trim(),
      });
      setForm(peopleOf(saved));
      onSaved(saved);
      setTest(null);
      toast("設定存好了");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      setTest(await api.testNotification(site.id));
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setTesting(false);
    }
  };

  const withoutEmail = accounts.filter((a) => form.members.includes(a.id) && !a.email);
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void save(e)}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card">
          <header className="card-heading">
            <h2>負責人</h2>
            <p>負責人看得到這個網站的訊息；管理員每個網站都看得到。</p>
          </header>
          <div className="max-h-96 overflow-y-auto py-2">
            {accounts
              .filter((a) => !a.disabled || form.members.includes(a.id))
              .map((a) => (
                <label
                  key={a.id}
                  className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-zinc-50 sm:px-5 dark:hover:bg-zinc-800/50"
                >
                  <input type="checkbox" className="size-4" checked={form.members.includes(a.id)} onChange={() => toggle(a.id)} />
                  {a.display_name}
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{a.username}</span>
                  {!a.email && <Badge tone="amber">沒填信箱</Badge>}
                  {a.disabled && <Badge tone="red">已停用</Badge>}
                </label>
              ))}
          </div>
        </section>

        <section className="card">
          <header className="card-heading">
            <h2>通知</h2>
            <p>有新訊息的時候通知誰。</p>
          </header>
          <div className="flex flex-col gap-4 p-4 sm:p-5">
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-4"
                checked={form.notifyEmail}
                onChange={(e) => change({ notifyEmail: e.target.checked })}
              />
              <span>
                寄信給負責人
                {meta && !meta.smtp_configured && (
                  <span className="block text-xs text-amber-700 dark:text-amber-400">
                    伺服器還沒設定寄信（FI_SMTP_HOST），現在開了也寄不出去。
                  </span>
                )}
                {form.notifyEmail && withoutEmail.length > 0 && (
                  <span className="block text-xs text-amber-700 dark:text-amber-400">
                    {withoutEmail.map((a) => a.display_name).join("、")} 還沒填信箱，收不到信。
                  </span>
                )}
              </span>
            </label>
            <div>
              <label className="label" htmlFor="site-webhook">
                Webhook 網址
              </label>
              <input
                id="site-webhook"
                className="input font-mono text-xs"
                type="url"
                autoComplete="off"
                placeholder="https://hooks.slack.com/services/…"
                value={form.webhook}
                onChange={(e) => change({ webhook: e.target.value })}
              />
              <p className="hint">Slack 和 Discord 會自動用它們的格式；其他網址收到完整的 JSON。</p>
            </div>
            <div>
              <button type="button" className="btn btn-secondary" disabled={testing || dirty} onClick={() => void sendTest()}>
                {testing ? <Spinner /> : <BellRing className="size-4" />} 送測試通知
              </button>
              <p className="hint">{dirty ? "先儲存設定，再送測試通知。" : "依目前的設定送一則，不會出現在收件匣。"}</p>
              {test && <TestOutcome result={test} />}
            </div>
          </div>
        </section>
      </div>
      {error && <ErrorBanner message={error} />}
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={busy || !dirty}>
          {busy && <Spinner />}儲存設定
        </button>
        {dirty && <span className="hint mt-0">有還沒儲存的修改</span>}
      </div>
    </form>
  );
}

/** 網站的名稱和網址；刪除網站也在這裡，平常不會碰到。 */
function SiteInfoDialog({
  site,
  onClose,
  onSaved,
  onDelete,
}: {
  site: Site;
  onClose: () => void;
  onSaved: (site: Site) => void;
  onDelete: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [name, setName] = useState(site.name);
  const [url, setUrl] = useState(site.url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = name.trim() !== site.name || url.trim() !== site.url;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSaved(await api.updateSite(site.id, { name: name.trim(), url: url.trim() }));
      toast("網站資料存好了");
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title="編輯網站資料"
      onClose={onClose}
      discard={dirty ? "名稱或網址改了還沒儲存。" : false}
      footer={(requestClose) => (
        <>
          <button type="button" className="btn btn-secondary" onClick={requestClose}>
            取消
          </button>
          <button className="btn btn-primary" form={id} disabled={busy || !name.trim() || !dirty}>
            {busy && <Spinner />}儲存
          </button>
        </>
      )}
    >
      <form id={id} className="flex flex-col gap-3" onSubmit={(e) => void save(e)}>
        <div>
          <label className="label" htmlFor="site-name">
            名稱
          </label>
          <input id="site-name" className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <p className="hint">收件匣和通知裡用這個名字。訪客看到的標題在「表單」裡改。</p>
        </div>
        <div>
          <label className="label" htmlFor="site-url">
            網址
          </label>
          <input
            id="site-url"
            className="input"
            type="url"
            placeholder="https://www.example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <p className="hint">感謝頁會有一個回到這裡的連結。</p>
        </div>
        {error && <ErrorBanner message={error} />}
      </form>
      <button type="button" className="btn btn-ghost mt-3 -ml-3 text-rose-700 dark:text-rose-300" onClick={onDelete}>
        <Trash2 className="size-4" /> 刪除網站
      </button>
    </Dialog>
  );
}

/** 不是管理員的人看到的：只看不能改。 */
function Summary({ site }: { site: Site }) {
  return (
    <section className="card">
      <header className="card-heading">
        <h2>設定</h2>
        <p>只有管理員可以改。</p>
      </header>
      <dl className="grid gap-x-6 gap-y-3 p-4 text-sm sm:grid-cols-2 sm:p-5">
        <div>
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">負責人</dt>
          <dd>{site.members.map((m) => m.display_name).join("、") || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">必填欄位</dt>
          <dd>{site.required_fields.map((f) => FIELD_LABEL[f]).join("、") || "沒有"}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">通知</dt>
          <dd>{[site.notify_email && "寄信給負責人", site.has_webhook && "Webhook"].filter(Boolean).join("、") || "沒有開"}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">允許的來源</dt>
          <dd className="break-all">
            {site.allowed_origins.join("、") || (site.origin_mode === "legacy_public" ? "舊版公開模式" : "只接受本站表單")}
          </dd>
        </div>
      </dl>
    </section>
  );
}

const TABS = [
  { key: "form", label: "表單" },
  { key: "publish", label: "發布與來源" },
  { key: "people", label: "通知與負責人" },
  { key: "ai", label: "AI 與回覆" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function SiteDetail({ id }: { id: number }) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: TabKey = TABS.find((t) => t.key === requested)?.key ?? "form";
  const admin = useUser().role === "admin";
  const toast = useToast();
  const navigate = useNavigate();
  const { data: site, setData, error } = useAsync(() => api.site(id), [id]);
  // 只有管理員拿得到帳號清單
  const accounts = useAsync(() => (admin ? api.users() : Promise.resolve(undefined)), [admin]);
  const [editing, setEditing] = useState(false);
  const [ask, confirmDialog] = useConfirm();

  const [formDirty, setFormDirty] = useState(false);
  const [publishDirty, setPublishDirty] = useState(false);
  const [peopleDirty, setPeopleDirty] = useState(false);
  const [aiDirty, setAiDirty] = useState(false);
  const unsaved: Record<TabKey, boolean> = { form: formDirty, publish: publishDirty, people: peopleDirty, ai: aiDirty };
  const leaveDialog = useLeaveGuard(Object.values(unsaved).some(Boolean));

  const remove = async (target: Site) => {
    const ok = await ask({
      title: `刪除網站「${target.name}」？`,
      body: `它的 ${target.total.toLocaleString()} 則訊息、備註和表單設定會一起刪掉，網站上的表單也會立刻失效。不能復原。`,
      confirmLabel: "刪除網站",
      danger: true,
      typed: target.name,
    });
    if (!ok) return;
    try {
      await api.deleteSite(target.id);
      toast(`刪除了「${target.name}」`);
      navigate("/sites");
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  return (
    <PageBody>
      <Link to="/sites" className="back-link">
        <ArrowLeft className="size-4" /> 網站
      </Link>
      {(error || accounts.error) && <ErrorBanner message={error ?? accounts.error ?? ""} />}
      {!site && !error && <Loading />}
      {site && (
        <>
          <PageHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                {site.name} {site.active ? <Badge tone="green">收件中</Badge> : <Badge>已停收</Badge>}
              </span>
            }
            subtitle={`共 ${site.total.toLocaleString()} 則訊息，${site.unhandled.toLocaleString()} 則待處理`}
            actions={
              <>
                {admin && (
                  <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
                    <Pencil className="size-4" /> 編輯網站
                  </button>
                )}
                <Link className="btn btn-secondary" to={`/inbox?site_id=${site.id}`}>
                  <Inbox className="size-4" /> 看訊息
                </Link>
              </>
            }
          />
          <TabBar
            nav
            label="網站設定分頁"
            value={tab}
            onChange={(key) => setParams(key === "form" ? {} : { tab: key })}
            tabs={TABS.map((t) => ({ ...t, unsaved: unsaved[t.key] }))}
          />
          <TabPanel active={tab === "form"} unsaved={formDirty}>
            <FormBuilder siteId={site.id} admin={admin} onDirty={setFormDirty} />
          </TabPanel>
          <TabPanel active={tab === "publish"} unsaved={publishDirty}>
            <Integrations site={site} admin={admin} onChanged={setData} onDirty={setPublishDirty} />
          </TabPanel>
          <TabPanel active={tab === "people"} unsaved={peopleDirty}>
            {!admin ? (
              <Summary site={site} />
            ) : accounts.data ? (
              <PeopleSettings site={site} accounts={accounts.data} onSaved={setData} onDirty={setPeopleDirty} />
            ) : (
              !accounts.error && <Loading />
            )}
          </TabPanel>
          <TabPanel active={tab === "ai"} unsaved={aiDirty}>
            <SiteAi siteId={site.id} admin={admin} onDirty={setAiDirty} />
          </TabPanel>
          {editing && (
            <SiteInfoDialog
              site={site}
              onClose={() => setEditing(false)}
              onSaved={setData}
              onDelete={() => {
                setEditing(false);
                void remove(site);
              }}
            />
          )}
        </>
      )}
      {confirmDialog}
      {leaveDialog}
    </PageBody>
  );
}

export function SiteDetailPage() {
  const id = Number(useParams().id);
  return <SiteDetail key={id} id={id} />;
}
