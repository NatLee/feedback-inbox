import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ExternalLink,
  Mail,
  Phone,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { FeedbackWorkflow } from "../ai/FeedbackWorkflow";
import { api } from "../api";
import { initial, senderName } from "../components/feedback";
import { PageBody } from "../components/Layout";
import { ErrorBanner, Loading, Spinner, useConfirm, useToast } from "../components/ui";
import { useUser } from "../context";
import { STATUSES, STATUS_LABEL, dateTime, timeAgo } from "../lib/format";
import { errorText, useAsync } from "../lib/hooks";
import { useLeaveGuard } from "../lib/leaveGuard";
import type { Delivery, FeedbackDetail, Note, Status } from "../types";

const CHANNEL_LABEL: Record<Delivery["channel"], string> = {
  email: "通知信",
  webhook: "Webhook",
};

function Contact({ detail }: { detail: FeedbackDetail }) {
  const rows = [
    detail.email && {
      icon: Mail,
      text: detail.email,
      href: `mailto:${detail.email}`,
    },
    detail.phone && {
      icon: Phone,
      text: detail.phone,
      href: `tel:${detail.phone.replace(/[^\d+]/g, "")}`,
    },
    detail.company && { icon: Building2, text: detail.company },
  ].filter((r) => !!r);
  if (rows.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {rows.map(({ icon: Icon, text, href }) => (
        <li
          key={text}
          className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300"
        >
          <Icon className="size-4 text-zinc-500 dark:text-zinc-400" />
          {href ? (
            <a
              className="hover:text-brand-700 hover:underline dark:hover:text-brand-300"
              href={href}
            >
              {text}
            </a>
          ) : (
            text
          )}
        </li>
      ))}
    </ul>
  );
}

function Notes({
  detail,
  onChange,
  onDirty,
}: {
  detail: FeedbackDetail;
  onChange: (next?: FeedbackDetail) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const me = useUser();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, dialog] = useConfirm();
  const dirty = body.trim() !== "";
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const add = async () => {
    setBusy(true);
    try {
      onChange(await api.addNote(detail.id, body.trim()));
      setBody("");
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (note: Note) => {
    const ok = await ask({
      title: `刪除 ${note.author} 的備註？`,
      body: <>「{note.body.length > 60 ? `${note.body.slice(0, 60)}…` : note.body}」刪掉之後不能復原。</>,
      confirmLabel: "刪除備註",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteNote(note.id);
      onChange();
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  return (
    <section className="handling-notes card" aria-label="處理歷史">
      <header className="card-heading">
        <h2>處理紀錄</h2>
        <p>只有團隊看得到，不會寄給來信者。</p>
      </header>
      <ol className="flex flex-col gap-4 px-4 py-4 sm:px-5">
        <li className="flex gap-3 text-sm text-zinc-500 dark:text-zinc-400">
          <span className="mt-2 size-2 shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-600" />
          <span>
            從「{detail.site_name}」送進來・{dateTime(detail.created_at)}
          </span>
        </li>
        {detail.notes.map((note) =>
          note.kind === "status" ? (
            <li
              key={note.id}
              className="flex gap-3 text-sm text-zinc-500 dark:text-zinc-400"
            >
              <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-400" />
              <span>
                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                  {note.author}
                </span>{" "}
                改成「
                {STATUS_LABEL[note.body as Status] ?? note.body}」・
                {timeAgo(note.created_at)}
              </span>
            </li>
          ) : (
            <li key={note.id} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                {initial(note.author)}
              </span>
              <div className="min-w-0 flex-1 rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-800/60">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>
                    <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                      {note.author}
                    </span>
                    ・
                    <span title={dateTime(note.created_at)}>
                      {timeAgo(note.created_at)}
                    </span>
                  </span>
                  {(note.user_id === me.id || me.role === "admin") && (
                    <button
                      className="btn btn-ghost -mr-2 px-1 py-1"
                      title="刪除備註"
                      onClick={() => void remove(note)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
                <p className="prose-message mt-1">{note.body}</p>
              </div>
            </li>
          ),
        )}
      </ol>
      <form
        className="border-t border-zinc-100 p-4 sm:px-5 dark:border-zinc-800"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label className="sr-only" htmlFor="note-body">
          新增備註
        </label>
        <textarea
          id="note-body"
          className="input min-h-20"
          maxLength={2000}
          placeholder="聯絡過了嗎、對方怎麼說、接下來誰處理…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="mt-2 flex justify-end">
          <button className="btn btn-secondary" disabled={busy || !body.trim()}>
            {busy ? <Spinner /> : <Send className="size-4" />} 新增備註
          </button>
        </div>
      </form>
      {dialog}
    </section>
  );
}

function Side({ detail }: { detail: FeedbackDetail }) {
  return (
    <div className="letter-side">
      <section className="card p-5 text-sm">
        <h2 className="mb-3 text-sm font-semibold">來源</h2>
        <dl className="flex flex-col gap-3">
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">網站</dt>
            <dd>
              <Link
                className="text-brand-700 hover:underline dark:text-brand-300"
                to={`/sites/${detail.site_id}`}
              >
                {detail.site_name}
              </Link>
            </dd>
          </div>
          {detail.page_url && (
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                從哪一頁送出
              </dt>
              <dd className="break-all">
                {/^https?:\/\//.test(detail.page_url) ? (
                  <a
                    className="inline-flex items-start gap-1 text-brand-700 hover:underline dark:text-brand-300"
                    href={detail.page_url}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {detail.page_url}{" "}
                    <ExternalLink className="mt-1 size-4 shrink-0" />
                  </a>
                ) : (
                  detail.page_url
                )}
              </dd>
            </div>
          )}
          {detail.form && (
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">表單版本</dt>
              <dd>v{detail.form.version}</dd>
            </div>
          )}
          {detail.ip && (
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">IP</dt>
              <dd className="font-mono text-xs">{detail.ip}</dd>
            </div>
          )}
          {detail.user_agent && (
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                瀏覽器
              </dt>
              <dd className="text-xs break-words text-zinc-600 dark:text-zinc-400">
                {detail.user_agent}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section className="card p-5 text-sm">
        <h2 className="mb-3 text-sm font-semibold">通知</h2>
        {detail.deliveries.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            這則訊息沒有送出通知。
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {detail.deliveries.map((d, i) => (
              <li key={i} className="flex items-start gap-2">
                {d.ok ? (
                  <CheckCircle2 className="mt-1 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <XCircle className="mt-1 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
                <span className="min-w-0">
                  <span className="block">
                    {CHANNEL_LABEL[d.channel] ?? d.channel}
                    <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">
                      {d.ok ? "已送出" : "失敗"}
                    </span>
                  </span>
                  <span className="block text-xs break-all text-zinc-500 dark:text-zinc-400">
                    {d.target}
                  </span>
                  {!d.ok && d.detail && (
                    <span className="block text-xs break-words text-rose-600 dark:text-rose-400">
                      {d.detail}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** 表單的其他欄位；基本欄位已經顯示在信件上方。 */
function Answers({ detail }: { detail: FeedbackDetail }) {
  const rows = detail.form
    ? detail.form.schema.fields
        .filter((f) => !["name", "email", "phone", "company", "message"].includes(f.key))
        .map((f) => {
          const answer = detail.answers[f.id];
          const text =
            typeof answer === "boolean"
              ? answer
                ? "是"
                : "否"
              : ((f.type === "select" ? f.options.find((o) => o.value === answer)?.label : undefined) ?? String(answer ?? "—"));
          return { key: f.id, name: f.label, value: text };
        })
    : detail.extra.map((f) => ({ key: f.name, name: f.name, value: f.value }));
  if (rows.length === 0) return null;
  return (
    <dl className="letter-answers">
      {rows.map((row) => (
        <div key={row.key}>
          <dt>{row.name}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function FeedbackDetailView({ id }: { id: number }) {
  const me = useUser();
  const toast = useToast();
  const navigate = useNavigate();
  // 從收件匣點進來時帶著當時的篩選和頁數，回去才會是同一份清單
  const back = `/inbox${(useLocation().state as { inbox?: string } | null)?.inbox ?? ""}`;
  const { data, setData, error, reload } = useAsync(() => api.feedbackDetail(id), [id]);
  const [busy, setBusy] = useState(false);
  const [noteDirty, setNoteDirty] = useState(false);
  const [replyDirty, setReplyDirty] = useState(false);
  /** 右欄有 AI 或回信表單時，來源資訊排在信的下面；否則放在右欄 */
  const [workflow, setWorkflow] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  const leaveDialog = useLeaveGuard(noteDirty || replyDirty);

  const setStatus = async (status: Status) => {
    if (busy) return;
    setBusy(true);
    try {
      setData(await api.setStatus(id, status));
      toast(`改成「${STATUS_LABEL[status]}」`);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (detail: FeedbackDetail) => {
    const ok = await ask({
      title: `刪除「${senderName(detail)}」的來信？`,
      body: "備註、回信草稿和通知紀錄會一起刪掉，不能復原。",
      confirmLabel: "刪除來信",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteFeedback(id);
      toast("訊息刪除了");
      navigate(back);
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  return (
    <PageBody>
      <Link to={back} className="back-link">
        <ArrowLeft className="size-4" /> 收件匣
      </Link>
      {error && <ErrorBanner message={error} />}
      {!data && !error && <Loading />}
      {data && (
        <div className="letter-workspace">
          <div className="letter-column">
            <section className="message-paper card" aria-label="來信閱讀">
              <header className="letter-heading">
                <div className="min-w-0">
                  <h1>{senderName(data)}</h1>
                  <p className="hint">
                    {data.site_name}・{dateTime(data.created_at)}・#{String(data.id).padStart(5, "0")}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <label className="letter-state">
                    <span key={data.status} className="letter-state-mark" data-status={data.status} aria-hidden="true" />
                    <select
                      className="input w-auto"
                      aria-label="狀態"
                      value={data.status}
                      aria-busy={busy}
                      onChange={(e) => void setStatus(e.target.value as Status)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {me.role === "admin" && (
                    <button type="button" className="btn btn-ghost px-2" title="刪除訊息" onClick={() => void remove(data)}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </header>
              <Contact detail={data} />
              <p className="hint">
                {data.identity.email_verified ? "會員 Email 已由網站後端驗證" : "聯絡資料由訪客自行填寫，尚未驗證"}
                {data.identity.subject && `・會員 ${data.identity.subject}`}
              </p>
              {data.is_test && <span className="ai-stamp mt-2">安裝測試訊息</span>}
              <p className="prose-message">
                {data.message || <span className="text-zinc-500 dark:text-zinc-400">（沒有寫訊息）</span>}
              </p>
              <Answers detail={data} />
            </section>
            <Notes detail={data} onChange={(next) => (next ? setData(next) : void reload())} onDirty={setNoteDirty} />
            {workflow && <Side detail={data} />}
          </div>
          <aside className="letter-column" aria-label="回信與來源">
            <FeedbackWorkflow detail={data} admin={me.role === "admin"} onClassified={reload} onDirty={setReplyDirty} onShown={setWorkflow} />
            {!workflow && <Side detail={data} />}
          </aside>
        </div>
      )}
      {confirmDialog}
      {leaveDialog}
    </PageBody>
  );
}

export function FeedbackDetailPage() {
  const id = Number(useParams().id);
  return <FeedbackDetailView key={id} id={id} />;
}
