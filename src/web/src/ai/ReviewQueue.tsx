import { ArrowRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { PageBody } from "../components/Layout";
import { ErrorBanner, Loading, PageHeader, TabBar } from "../components/ui";
import { dateTime, timeAgo } from "../lib/format";
import { useAsync, useRefreshOnReturn } from "../lib/hooks";
import { aiApi } from "./api";
import { StateStamp } from "./shared";
import type { ReviewItem } from "./types";

type Filter = "pending" | "unknown" | "all";

/** 還需要人做點什麼：上次寄失敗了，或還沒有任何一封寄出去（或正在寄）而草稿、分析在等人。 */
export function needsAttention(item: ReviewItem): boolean {
  if (item.outbound_state === "failed") return true;
  if (["queued", "sending", "sent", "delivery_unknown"].includes(item.outbound_state ?? "")) return false;
  return item.draft_state === "draft" || ["failed", "superseded"].includes(item.run_state ?? "") || !!item.fallback_reason;
}

const MATCH: Record<Filter, (item: ReviewItem) => boolean> = {
  pending: needsAttention,
  unknown: (item) => item.outbound_state === "delivery_unknown",
  all: () => true,
};
const EMPTY: Record<Filter, string> = {
  pending: "沒有等著處理的回信。有新的草稿、寄送失敗或分析失敗時會出現在這裡。",
  unknown: "沒有寄送結果不明的信。",
  all: "還沒有任何草稿或分析。打開一則來信就可以開始寫回信。",
};

export function ReviewQueue() {
  const { data, error, loading, reload } = useAsync(aiApi.review, []);
  useRefreshOnReturn(reload);
  const [filter, setFilter] = useState<Filter>("pending");
  const items = data?.items.filter(MATCH[filter]);
  const count = (key: Filter) => data?.items.filter(MATCH[key]).length;
  return (
    <PageBody>
      <PageHeader
        title="待審回信"
        subtitle="逐封核對內容和收件者，再寄給來信者。"
        actions={
          <button type="button" className="btn btn-secondary" disabled={loading} onClick={() => void reload()}>
            <RefreshCw className="size-4" />
            重新整理
          </button>
        }
      />
      <TabBar
        label="回覆篩選"
        value={filter}
        onChange={setFilter}
        tabs={[
          { key: "pending", label: "待人工處理", count: count("pending") },
          { key: "unknown", label: "寄送結果不明", count: count("unknown") },
          { key: "all", label: "全部工作紀錄", count: count("all") },
        ]}
      />
      {error && <ErrorBanner message={error} />}
      {!data && !error && <Loading />}
      {items?.length === 0 && <p className="ai-empty">{EMPTY[filter]}</p>}
      {!!items?.length && (
        <ul className="card review-list">
          {items.map((item) => (
            <li key={item.feedback_id}>
              <Link to={`/inbox/${item.feedback_id}`}>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <strong>{item.sender || "未具名來信"}</strong>
                    {item.outbound_state ? (
                      <StateStamp state={item.outbound_state} />
                    ) : item.draft_state ? (
                      <StateStamp state={item.draft_state} />
                    ) : (
                      item.run_state && <StateStamp state={item.run_state} />
                    )}
                  </span>
                  <span className="hint mt-1 block">
                    {item.site_name}・#{String(item.feedback_id).padStart(5, "0")}・
                    <span title={dateTime(item.created_at)}>{timeAgo(item.created_at)}</span>
                    {item.outbound_state === "failed" && "・上次沒有寄出，需要重新核對"}
                    {!item.outbound_state && item.fallback_reason && `・沒有自動回覆：${item.fallback_reason}`}
                  </span>
                </span>
                <ArrowRight className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageBody>
  );
}
