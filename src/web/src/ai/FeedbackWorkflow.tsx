import { PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner, Loading } from "../components/ui";
import { useAsync } from "../lib/hooks";
import type { FeedbackDetail } from "../types";
import { aiApi } from "./api";
import { ReplyComposer } from "./ReplyComposer";
import { AiSection } from "./shared";
import { Suggestions } from "./Suggestions";

/**
 * AI 整理和客戶回信。網站沒開 AI、伺服器也沒設定寄信時，這裡什麼都不顯示；
 * `onShown` 讓外面知道右欄是不是已經放滿了，沒有的話來源資訊也排在右欄。
 */
export function FeedbackWorkflow({
  detail,
  admin,
  onClassified,
  onDirty,
  onShown,
}: {
  detail: FeedbackDetail;
  admin: boolean;
  onClassified: () => Promise<void>;
  onShown: (shown: boolean) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const workflow = useAsync(() => aiApi.feedback(detail.id), [detail.id]);
  const context = useAsync(() => aiApi.context(detail.site_id), [detail.site_id]);
  const knowledge = useAsync(() => aiApi.knowledge(detail.site_id), [detail.site_id]);
  const { reload } = workflow;
  const active =
    workflow.data?.runs.some((r) => ["queued", "running"].includes(r.state)) ||
    workflow.data?.outbound.some((o) => ["queued", "sending"].includes(o.state));
  useEffect(() => {
    if (!active) return;
    // 剛開始看得勤一點，久了就放慢；模型或郵件伺服器卡住時不用每兩秒問一次
    let timer = 0;
    let wait = 2500;
    const tick = () => {
      if (document.visibilityState !== "hidden") void reload();
      wait = Math.min(wait * 1.4, 15_000);
      timer = window.setTimeout(tick, wait);
    };
    timer = window.setTimeout(tick, wait);
    return () => window.clearTimeout(timer);
  }, [active, reload]);

  const error = workflow.error ?? context.error ?? knowledge.error;
  const { data } = workflow;
  const settings = context.data;
  const ai = !!data && !!settings && (settings.settings.enabled || data.runs.length > 0);
  const reply = !!data && !!settings && (ai || settings.capabilities.smtp_ready || !!data.draft || data.outbound.length > 0);
  const [writing, setWriting] = useState(false);
  // 只設定了寄信、還沒有人要回的來信：先留一個入口，不要攤開一張空白的表單
  const started = writing || ai || !!data?.draft || !!data?.outbound.length;
  const closed = detail.is_test || detail.status === "spam";
  useEffect(() => onShown(!closed && reply && started), [closed, reply, started, onShown]);
  if (detail.is_test) return <p className="ai-notice">這是安裝測試訊息，不執行 AI、不通知團隊，也不寄送客戶回覆。</p>;
  if (detail.status === "spam") return <p className="ai-notice">垃圾訊息不執行分析，也不能回覆。如果是誤判，先改處理狀態。</p>;

  return (
    <>
      {error && <ErrorBanner message={error} />}
      {(!data || !settings) && !error && <Loading />}
      {ai && (
        <Suggestions
          id={detail.id}
          data={data}
          context={settings}
          onChanged={async () => {
            await reload();
            await onClassified();
          }}
        />
      )}
      {reply && !started && (
        <AiSection eyebrow="客戶回信" title="寫信回覆來信者" hint={detail.email ? `會寄到 ${detail.email}。` : "來信者沒有留 Email，回信前要先問到信箱。"}>
          <button type="button" className="btn btn-primary" onClick={() => setWriting(true)}>
            <PenLine className="size-4" />
            寫回信
          </button>
        </AiSection>
      )}
      {reply && started && (
        <ReplyComposer
          key={detail.id}
          feedbackId={detail.id}
          email={detail.email}
          draft={data.draft}
          outbound={data.outbound}
          knowledge={knowledge.data?.items ?? []}
          smtp={settings.capabilities.smtp_ready}
          admin={admin}
          onChanged={reload}
          onDirty={onDirty}
        />
      )}
    </>
  );
}
