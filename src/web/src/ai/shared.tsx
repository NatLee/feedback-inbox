import { cloneElement, useId, useState, type ReactElement, type ReactNode } from "react";
import { ErrorBanner, Spinner } from "../components/ui";
import { errorText } from "../lib/hooks";

const STATE_LABEL: Record<string, string> = {
  queued: "待執行",
  running: "分析中",
  succeeded: "分析完成",
  failed: "失敗",
  cancelled: "已取消",
  superseded: "已被取代",
  draft: "待審草稿",
  approved: "已核准",
  rejected: "已退回",
  pending: "待確認",
  accepted: "已採用",
  sending: "傳送中",
  sent: "SMTP 已接受",
  delivery_unknown: "寄送結果不明",
  retired: "已停用",
};

/** 寄送或工作沒成功的原因，以及接下來可以怎麼做。 */
const ERROR_TEXT: Record<string, string> = {
  smtp_rejected: "郵件伺服器拒收，信沒有寄出。請核對收件者信箱是否正確。",
  smtp_rejected_transient: "郵件伺服器暫時不收信，試了三次都沒有成功，信沒有寄出。",
  smtp_missing: "伺服器沒有設定寄信（SMTP），信沒有寄出。",
  invalid_message: "收件者或主旨的格式寄不出去，請修改後再寄。",
  confirmed_not_sent: "管理員查證過，這封信沒有寄出。",
  smtp_result_unknown: "寄到一半斷線，郵件伺服器有沒有收下不確定。",
  worker_lost: "傳送途中伺服器重新啟動，有沒有寄出不確定。",
  worker_lease_expired: "工作執行到一半中斷了。",
  authority_policy_or_source_changed: "來信、範本或寄送設定在寄出前變更了，為了安全沒有寄出。",
  authority_or_source_changed: "來信或設定在執行前變更了，沒有執行。",
  authority_changed: "核准的人已經沒有權限，沒有執行。",
  policy_changed: "網站的 AI 與回覆設定變更了，沒有執行。",
  source_retired: "引用的知識或範本已停用，沒有執行。",
  encryption_key_rotated: "加密金鑰更換後工作停止，請重新執行。",
  daily_budget: "今天的 AI 用量已達上限。",
  invalid_evidence: "模型引用的內容和原文對不上，結果沒有採用。",
  user_cancelled: "寄出前由人取消。",
  draft_edited: "草稿在寄出前修改過，這個版本沒有寄出。",
  draft_rejected: "草稿退回了，這個版本沒有寄出。",
  job_failed: "工作沒有完成，請再試一次。",
};
export const failureText = (code: string) => ERROR_TEXT[code] ?? `沒有完成（代碼 ${code}）。`;

export function StateStamp({ state }: { state: string }) {
  const alert = state === "failed" || state === "delivery_unknown";
  return <span className={`ai-stamp ${alert ? "ai-stamp-alert" : ""}`}>{STATE_LABEL[state] || state}</span>;
}

export function AiSection({
  eyebrow,
  title,
  hint,
  children,
  action,
}: {
  eyebrow: string;
  title: string;
  hint?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card ai-section">
      <header className="ai-section-heading">
        <div className="min-w-0">
          <span className="section-index">{eyebrow}</span>
          <h2>{title}</h2>
          {hint && <p>{hint}</p>}
        </div>
        {action}
      </header>
      <div className="ai-section-body">{children}</div>
    </section>
  );
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function ActionStatus({ action }: { action: ReturnType<typeof useAction> }) {
  return (
    <>
      {action.error && (
        <div className="mt-4">
          <ErrorBanner message={action.error} />
        </div>
      )}
      {action.busy && (
        <span className="sr-only" role="status">
          正在處理
        </span>
      )}
    </>
  );
}

export function SaveButton({ busy, children, disabled }: { busy: boolean; children: ReactNode; disabled?: boolean }) {
  return (
    <button className="btn btn-primary" disabled={busy || disabled}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactElement<{ id?: string }>; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {cloneElement(children, { id })}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
