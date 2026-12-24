import { AlertTriangle, Check, Copy, Loader2, X, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { copyText } from "../lib/copy";
import { useModal } from "../lib/modal";

export function Spinner({ className = "size-4" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden />;
}

export function Loading({ label = "載入中…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-zinc-500 dark:text-zinc-400">
      <Spinner /> {label}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
    >
      <AlertTriangle className="mt-1 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="grid size-12 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
        <Icon className="size-6" />
      </div>
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-md text-sm text-zinc-500 dark:text-zinc-400">{children}</div>}
    </div>
  );
}

const BADGE_TONES = {
  neutral: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  brand: "bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-200",
  green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  red: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  sky: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = "neutral", children, title }: { tone?: BadgeTone; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0 text-xs leading-6 font-semibold whitespace-nowrap ${BADGE_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * 對話框。給了 `discard`（會失去什麼）時，按 Esc、按背景或關閉鈕都會先問一次，不會把打好的內容直接丟掉；
 * 頁尾的「取消」要用傳進來的 `requestClose` 才有同樣的保護。
 */
export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
  discard,
  returnFocusId,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode | ((requestClose: () => void) => ReactNode);
  wide?: boolean;
  discard?: string | false;
  returnFocusId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);
  const requestClose = () => {
    if (asking) setAsking(false);
    else if (discard) setAsking(true);
    else onClose();
  };
  useModal(ref, open, requestClose, returnFocusId);
  useEffect(() => {
    if (!open) setAsking(false);
  }, [open]);
  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);
  if (!open) return null;
  return createPortal(
    <div ref={ref} className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:pt-20">
      <div className="fixed inset-0 bg-zinc-950/50" onClick={requestClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`card dialog-panel relative w-full ${wide ? "max-w-2xl" : "max-w-md"} p-6`}
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" className="btn btn-ghost -mt-2 -mr-2 px-2" onClick={requestClose} aria-label="關閉">
            <X className="size-4" />
          </button>
        </div>
        {children}
        {asking ? (
          <div role="alert" className="dialog-discard">
            <p>{discard}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button ref={keep} type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
                回去繼續
              </button>
              <button type="button" className="btn btn-danger" onClick={onClose}>
                放棄並關閉
              </button>
            </div>
          </div>
        ) : (
          footer && (
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {typeof footer === "function" ? footer(requestClose) : footer}
            </div>
          )
        )}
      </div>
    </div>,
    document.body,
  );
}

interface Question {
  /** 要指名是哪一個東西，例如「停用版本 3？」 */
  title: string;
  /** 按下去之後會發生什麼事 */
  body: ReactNode;
  confirmLabel: string;
  /** 刪除、撤銷這類不能復原的動作 */
  danger?: boolean;
  /** 要照著打一次才能按下去的文字 */
  typed?: string;
}

/** 刪除、撤銷、停用前的確認。`ask()` 回傳使用者有沒有同意；`dialog` 要放進畫面裡。 */
export function useConfirm() {
  const [question, setQuestion] = useState<(Question & { resolve: (ok: boolean) => void }) | null>(null);
  const [text, setText] = useState("");
  const ask = useCallback((q: Question) => {
    setText("");
    return new Promise<boolean>((resolve) => setQuestion({ ...q, resolve }));
  }, []);
  const answer = (ok: boolean) => {
    question?.resolve(ok);
    setQuestion(null);
  };
  const blocked = question?.typed !== undefined && text.trim() !== question.typed;
  const dialog = (
    <Dialog
      open={question !== null}
      title={question?.title ?? ""}
      onClose={() => answer(false)}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            data-autofocus={question?.typed === undefined || undefined}
            onClick={() => answer(false)}
          >
            取消
          </button>
          <button
            type="button"
            className={`btn ${question?.danger ? "btn-danger" : "btn-primary"}`}
            disabled={blocked}
            onClick={() => answer(true)}
          >
            {question?.confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm leading-7">{question?.body}</div>
      {question?.typed !== undefined && (
        <label className="label mt-4">
          要繼續的話，請打一次「{question.typed}」
          <input className="input mt-1" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
    </Dialog>
  );
  return [ask, dialog] as const;
}

/** 複製按鈕：成功就在按鈕上說「已複製」；不能複製時選取 `source` 的文字並說明怎麼做。 */
export function CopyButton({
  text,
  label,
  source,
  className = "btn btn-secondary",
  onCopied,
}: {
  text: string;
  label: string;
  /** 畫面上顯示同一段文字的元素 */
  source: RefObject<HTMLElement | null>;
  className?: string;
  onCopied?: () => void;
}) {
  const [state, setState] = useState<"idle" | "done" | "manual">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), state === "done" ? 2000 : 10_000);
    return () => window.clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    const ok = await copyText(text, source.current);
    setState(ok ? "done" : "manual");
    if (ok) onCopied?.();
  };
  return (
    <>
      <button type="button" className={className} onClick={() => void copy()}>
        {state === "done" ? <Check className="size-4" /> : <Copy className="size-4" />}
        {state === "done" ? "已複製" : label}
      </button>
      {state === "manual" && (
        <span role="status" className="hint mt-0 basis-full">
          瀏覽器不讓這個頁面自動複製。文字已經選好了，按 Ctrl+C（Mac 是 ⌘C）就能複製。
        </span>
      )}
    </>
  );
}

export interface Tab<K extends string> {
  key: K;
  label: string;
  count?: number;
  /** 這一頁有還沒儲存的修改 */
  unsaved?: boolean;
}

/** 分頁列。全站同一種樣式；`nav` 用在換頁（內容跟著網址走），其他是同一份資料的不同檢視。 */
export function TabBar<K extends string>({
  label,
  tabs,
  value,
  onChange,
  nav = false,
}: {
  label: string;
  tabs: readonly Tab<K>[];
  value: K;
  onChange: (key: K) => void;
  nav?: boolean;
}) {
  const buttons = tabs.map((tab) => {
    const selected = tab.key === value;
    return (
      <button
        key={tab.key}
        type="button"
        role={nav ? undefined : "tab"}
        aria-selected={nav ? undefined : selected}
        aria-current={nav && selected ? "page" : undefined}
        onClick={() => onChange(tab.key)}
      >
        {tab.label}
        {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
        {tab.unsaved && (
          <span className="tab-unsaved">
            <span className="sr-only">（未儲存）</span>
          </span>
        )}
      </button>
    );
  });
  return nav ? (
    <nav className="tab-bar" aria-label={label}>
      {buttons}
    </nav>
  ) : (
    <div className="tab-bar" role="tablist" aria-label={label}>
      {buttons}
    </div>
  );
}

/** 分頁的內容：沒在看的就卸下，但還有沒儲存的修改時留在原地，切回來東西都還在。 */
export function TabPanel({ active, unsaved = false, children }: { active: boolean; unsaved?: boolean; children: ReactNode }) {
  return active || unsaved ? <div hidden={!active}>{children}</div> : null;
}

// ───────────────────────────── 提示訊息 ─────────────────────────────

interface Toast {
  id: number;
  message: string;
  tone: "ok" | "error";
}

const ToastContext = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((message: string, tone: Toast["tone"] = "ok") => {
    const id = next.current++;
    setToasts((t) => [...t, { id, message, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div data-toasts className="pointer-events-none fixed right-4 bottom-4 z-[60] flex flex-col items-end gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto max-w-sm rounded-lg px-4 py-3 text-sm ${
              t.tone === "error"
                ? "bg-rose-600 text-white"
                : "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
