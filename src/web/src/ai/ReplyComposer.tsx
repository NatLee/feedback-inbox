import { MailCheck, Save, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog } from "../components/ui";
import { dateTime } from "../lib/format";
import { randomId } from "../lib/id";
import { aiApi } from "./api";
import { ActionStatus, AiSection, Field, StateStamp, failureText, useAction } from "./shared";
import type { Draft, DraftInput, Knowledge, Outbound } from "./types";

const inputFrom = (draft: Draft | null, email: string): DraftInput => ({
  recipient: draft?.recipient || email,
  subject: draft?.subject ?? "",
  body: draft?.body ?? "",
  knowledge_ids: draft?.knowledge_ids ?? [],
});

/** 一封寄出（或等著寄出）的信：寄給誰、寄了什麼、現在怎麼樣。 */
function Receipt({
  item,
  admin,
  busy,
  onCancel,
  onReconcile,
}: {
  item: Outbound;
  admin: boolean;
  busy: boolean;
  onCancel: () => void;
  onReconcile: () => void;
}) {
  return (
    <article className="reply-receipt">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="break-all">{item.recipient}</strong>
        <StateStamp state={item.state} />
      </div>
      <p className="mt-1">{item.subject}</p>
      <p className="hint">
        {item.mode === "human" ? "人工核准" : "核准範本自動回覆"}・{dateTime(item.sent_at ?? item.created_at)}
      </p>
      {item.state === "sent" && <p className="hint">郵件伺服器已接受；這不代表收件者已收到或閱讀。</p>}
      {item.state === "delivery_unknown" && <p className="ai-notice mt-3">寄送結果不明；請先到郵件服務確認，系統不會自動重寄。</p>}
      {item.error_code && item.state !== "delivery_unknown" && <p className="hint">{failureText(item.error_code)}</p>}
      <details className="mt-3">
        <summary className="cursor-pointer text-zinc-500 dark:text-zinc-400">查看寄出的內容</summary>
        <p className="prose-message mt-3">{item.body}</p>
        <p className="hint mt-3 font-mono break-all">Message-ID {item.message_id}</p>
      </details>
      {item.state === "queued" && (
        <button type="button" className="btn btn-secondary mt-3" disabled={busy} onClick={onCancel}>
          取消尚未開始的寄送
        </button>
      )}
      {admin && item.state === "delivery_unknown" && (
        <button type="button" className="btn btn-secondary mt-3" onClick={onReconcile}>
          記錄人工查證結果
        </button>
      )}
    </article>
  );
}

function ReconcileDialog({ item, onClose, onSaved }: { item: Outbound; onClose: () => void; onSaved: () => Promise<void> }) {
  const [resolution, setResolution] = useState("confirmed_sent");
  const [note, setNote] = useState("");
  const action = useAction();
  return (
    <Dialog
      open
      title="記錄郵件服務查證結果"
      onClose={onClose}
      discard={note.trim() ? "查證說明還沒儲存。" : false}
      footer={(requestClose) => (
        <>
          <button type="button" className="btn btn-secondary" onClick={requestClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={action.busy || !note.trim()}
            onClick={() =>
              void action.run(async () => {
                await aiApi.reconcile(item.id, resolution, note);
                onClose();
                await onSaved();
              })
            }
          >
            儲存查證結果
          </button>
        </>
      )}
    >
      <p className="hint mb-4">請先在郵件服務查詢 Message-ID。這個操作只更新紀錄，不會寄送郵件。</p>
      <div className="space-y-4">
        <Field label="查證結果">
          <select className="input" value={resolution} onChange={(e) => setResolution(e.target.value)}>
            <option value="confirmed_sent">已確認郵件服務接受</option>
            <option value="confirmed_not_sent">已確認未寄出</option>
          </select>
        </Field>
        <Field label="查證說明">
          <textarea className="input" maxLength={1000} required value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ActionStatus action={action} />
      </div>
    </Dialog>
  );
}

export function ReplyComposer({
  feedbackId,
  email,
  draft: incomingDraft,
  outbound,
  knowledge,
  smtp,
  admin,
  onChanged,
  onDirty,
}: {
  feedbackId: number;
  email: string;
  draft: Draft | null;
  outbound: Outbound[];
  knowledge: Knowledge[];
  smtp: boolean;
  admin: boolean;
  onChanged: () => Promise<void>;
  onDirty?: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState(incomingDraft);
  const [form, setForm] = useState<DraftInput>(() => inputFrom(incomingDraft, email));
  const [confirm, setConfirm] = useState<Draft | null>(null);
  const [key, setKey] = useState(randomId);
  const [reconcile, setReconcile] = useState<Outbound | null>(null);
  const action = useAction();
  const change = (patch: Partial<DraftInput>) => setForm((f) => ({ ...f, ...patch }));

  const dirty = JSON.stringify(form) !== JSON.stringify(inputFrom(draft, email));
  const serverChanged = incomingDraft?.id !== draft?.id || incomingDraft?.revision !== draft?.revision;
  const loadIncoming = () => {
    setDraft(incomingDraft);
    setForm(inputFrom(incomingDraft, email));
    setKey(randomId());
  };
  useEffect(() => {
    if (!dirty) loadIncoming();
    else if (!serverChanged) setDraft(incomingDraft);
  }, [incomingDraft?.id, incomingDraft?.revision, incomingDraft?.state]);
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);

  const active = outbound.find((o) => ["queued", "sending", "sent", "delivery_unknown"].includes(o.state));
  // 寄出之後表單就沒有用了，換成回執。還有沒存的字時留著表單，讓人把字救回去。
  const showForm = !active || dirty;
  const history = outbound.filter((o) => o !== active);
  const failed = !active && outbound[0]?.state === "failed" ? outbound[0] : undefined;
  const locked = !!active && active.state !== "queued";
  const valid = !!form.recipient.trim() && !!form.subject.trim() && !!form.body.trim();
  const confirmationCurrent =
    !!confirm &&
    draft?.id === confirm.id &&
    draft.revision === confirm.revision &&
    draft.content_hash === confirm.content_hash &&
    draft.state === "draft" &&
    !serverChanged &&
    !active;

  const approved = knowledge.filter((k) => k.state === "approved");
  const staleReference = form.knowledge_ids.some((id) => !approved.some((k) => k.id === id));

  const save = () =>
    action.run(async () => {
      const saved = await aiApi.saveDraft(feedbackId, draft, {
        ...form,
        recipient: form.recipient.trim(),
        subject: form.subject.trim(),
      });
      setDraft(saved);
      setForm(inputFrom(saved, email));
      setKey(randomId());
      await onChanged();
    });
  const send = () =>
    action.run(async () => {
      if (!confirm || !confirmationCurrent) return;
      await aiApi.send(feedbackId, confirm, key);
      setConfirm(null);
      await onChanged();
    });

  const receipt = (item: Outbound) => (
    <Receipt
      key={item.id}
      item={item}
      admin={admin}
      busy={action.busy}
      onCancel={() =>
        void action.run(async () => {
          await aiApi.cancelOutbound(item.id);
          await onChanged();
        })
      }
      onReconcile={() => setReconcile(item)}
    />
  );

  return (
    <AiSection
      eyebrow="客戶回信"
      title={active?.state === "sent" ? "已經回覆來信者" : "這封信，會寄給來信者"}
      hint={showForm ? "先儲存草稿，再核對收件者與完整內容後寄出。處理紀錄裡的備註不會寄出。" : undefined}
      action={
        !active && draft ? (
          <StateStamp state={draft.state} />
        ) : (
          <MailCheck className="size-5 text-brand-600 dark:text-brand-300" />
        )
      }
    >
      {active && receipt(active)}
      {showForm && (
        <div className={active ? "mt-5" : ""}>
          {failed && (
            <div className="ai-notice mb-4" role="status">
              <strong>上一次沒有寄出。</strong>
              {failed.error_code && failureText(failed.error_code)}確認內容後按「建立新審核版本」，就可以再核對並寄出。
            </div>
          )}
          {!smtp && <p className="ai-notice mb-4">伺服器還沒設定寄信（SMTP）。可以先寫好並儲存草稿，設定好之後再寄出。</p>}
          {serverChanged && (
            <p className="ai-notice mb-4">
              伺服器已有新草稿版本；你的未儲存內容仍保留。請先複製要保留的文字，再
              <button type="button" className="ml-1 underline" onClick={loadIncoming}>
                載入新版本並放棄未儲存修改
              </button>
              。
            </p>
          )}
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={locked || action.busy} className="space-y-4">
              <Field label="回覆收件者">
                <input
                  className="input"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="off"
                  value={form.recipient}
                  onChange={(e) => change({ recipient: e.target.value })}
                />
              </Field>
              <Field label="回覆主旨">
                <input className="input" required maxLength={200} value={form.subject} onChange={(e) => change({ subject: e.target.value })} />
              </Field>
              <Field
                label="客戶回覆內文"
                hint={draft?.origin === "ai" ? "這是 AI 建議的草稿，請核對事實再寄。" : undefined}
              >
                <textarea
                  className="input min-h-56 leading-7"
                  required
                  maxLength={10000}
                  value={form.body}
                  onChange={(e) => change({ body: e.target.value })}
                />
              </Field>
              {(approved.length > 0 || form.knowledge_ids.length > 0) && (
                <fieldset>
                  <legend className="label">引用的核准知識</legend>
                  {approved.map((k) => (
                    <label key={k.id} className="mb-2 flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={form.knowledge_ids.includes(k.id)}
                        onChange={(e) =>
                          change({
                            knowledge_ids: e.target.checked
                              ? [...form.knowledge_ids, k.id]
                              : form.knowledge_ids.filter((id) => id !== k.id),
                          })
                        }
                      />
                      <span>
                        {k.title} <span className="text-xs text-zinc-500 dark:text-zinc-400">v{k.revision}</span>
                      </span>
                    </label>
                  ))}
                  {staleReference && (
                    <p className="ai-notice">
                      有引用版本已失效。
                      <button
                        type="button"
                        className="ml-2 underline"
                        onClick={() => change({ knowledge_ids: form.knowledge_ids.filter((id) => approved.some((k) => k.id === id)) })}
                      >
                        移除失效引用並重新審核
                      </button>
                    </p>
                  )}
                </fieldset>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn btn-secondary" disabled={serverChanged || !valid || (!dirty && draft?.state === "draft")}>
                  <Save className="size-4" />
                  {draft && draft.state !== "draft" ? "建立新審核版本" : "儲存回覆草稿"}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!draft || draft.state !== "draft" || dirty || serverChanged || !smtp || !!active}
                  onClick={() => setConfirm(draft)}
                >
                  <Send className="size-4" />
                  核對並寄出
                </button>
                {draft && ["draft", "approved"].includes(draft.state) && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      void action.run(async () => {
                        await aiApi.rejectDraft(feedbackId, draft);
                        await onChanged();
                      })
                    }
                  >
                    退回草稿
                  </button>
                )}
              </div>
              <p className="hint">
                {dirty
                  ? "有尚未儲存的修改；儲存後才能寄出。"
                  : draft
                    ? `已儲存版本 ${draft.revision}・${draft.origin === "ai" ? "AI 建議" : "人工整理"}`
                    : "寫好之後先儲存草稿。"}
              </p>
            </fieldset>
          </form>
        </div>
      )}
      {!confirm && <ActionStatus action={action} />}
      {history.length > 0 && (
        <details className="mt-5 text-sm">
          <summary className="cursor-pointer font-semibold">先前的寄送紀錄（{history.length}）</summary>
          <div className="mt-3 space-y-3">{history.map(receipt)}</div>
        </details>
      )}
      <Dialog
        open={!!confirm}
        title="核對這封客戶回信"
        wide
        onClose={() => {
          if (!action.busy) setConfirm(null);
        }}
        footer={(requestClose) => (
          <>
            <button type="button" className="btn btn-secondary" disabled={action.busy} onClick={requestClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" disabled={action.busy || dirty || !confirmationCurrent} onClick={() => void send()}>
              <Send className="size-4" />
              核准並寄出這個版本
            </button>
          </>
        )}
      >
        {!confirmationCurrent && (
          <p className="ai-notice mb-4">草稿或寄送狀態已變更，這個預覽不能核准。請關閉後重新核對目前版本。</p>
        )}
        <p className="mb-2 text-sm">
          收件者：<strong className="break-all">{confirm?.recipient}</strong>
        </p>
        <p className="mb-4 text-sm">
          主旨：<strong>{confirm?.subject}</strong>
        </p>
        <div className="ai-reply-sheet max-h-80 overflow-auto">{confirm?.body}</div>
        <p className="hint mt-4">寄出的就是這個版本（{confirm?.revision}）的收件者與內容，開始傳送後無法撤回。</p>
        <ActionStatus action={action} />
      </Dialog>
      {reconcile && <ReconcileDialog item={reconcile} onClose={() => setReconcile(null)} onSaved={onChanged} />}
    </AiSection>
  );
}
