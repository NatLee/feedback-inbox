import {
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  MessageSquare,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { api } from "../api";
import { StatusBadge, initial, senderName } from "../components/feedback";
import { PageBody } from "../components/Layout";
import {
  Empty,
  ErrorBanner,
  Loading,
  PageHeader,
  Spinner,
  TabBar,
  useToast,
} from "../components/ui";
import { STATUSES, STATUS_LABEL, timeAgo, dateTime } from "../lib/format";
import { errorText, useAsync, useDebounced, useRefreshOnReturn } from "../lib/hooks";
import type {
  FeedbackAge,
  FeedbackFilter,
  Status,
  StatusFilter,
} from "../types";

const PER_PAGE = 25;

const TABS: { key: StatusFilter | ""; label: string }[] = [
  { key: "", label: "全部" },
  { key: "open", label: "待處理" },
  { key: "new", label: STATUS_LABEL.new },
  { key: "in_progress", label: STATUS_LABEL.in_progress },
  { key: "done", label: STATUS_LABEL.done },
  { key: "spam", label: STATUS_LABEL.spam },
];

/** 收在「更多篩選」裡的條件 */
const EXTRA_FILTERS = ["from", "to", "test_only", "urgency", "category", "review_only"];

/** 日期欄位（當地的 YYYY-MM-DD）換成 API 要的時間；`addDays` 用來把結束日算到隔天零點。 */
function localMidnight(date: string, addDays = 0): string | undefined {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d + addDays).toISOString();
}

/**
 * 和網址同步的文字篩選：輸入框自己記著正在打的字（注音組字才不會被打斷），停一下才寫進網址；
 * 網址從別的地方改掉（按「清除」、點側欄的收件匣）時，輸入框跟著更新。
 */
function useTextParam(value: string, onCommit: (value: string) => void) {
  const [text, setText] = useState(value);
  const known = useRef(value);
  const settled = useDebounced(text, 300);
  useEffect(() => {
    if (value === known.current) return;
    known.current = value;
    setText(value);
  }, [value]);
  useEffect(() => {
    const next = settled.trim();
    if (settled !== text || next === known.current) return;
    known.current = next;
    onCommit(next);
    // 只在打完字的時候寫進網址
  }, [settled]);
  return [text, setText] as const;
}

export function InboxPage() {
  const toast = useToast();
  const location = useLocation();
  const moreId = useId();
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") ?? "") as StatusFilter | "";
  const siteId = Number(params.get("site_id")) || undefined;
  const age = (params.get("age") || undefined) as FeedbackAge | undefined;
  const sort = (params.get("sort") || "newest") as "newest" | "oldest";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);

  /** 改篩選條件：寫進網址（重新整理、分享連結都還在），並回到第一頁。 */
  const set = (changes: Record<string, string | undefined>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (!("page" in changes)) next.delete("page");
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  const [search, setSearch] = useTextParam(params.get("q") ?? "", (q) => set({ q: q || undefined }));
  const [category, setCategory] = useTextParam(params.get("category") ?? "", (c) => set({ category: c || undefined }));

  const extraCount = EXTRA_FILTERS.filter((key) => params.get(key)).length;
  const [more, setMore] = useState(extraCount > 0);
  useEffect(() => {
    // 從別的頁面帶著條件進來時要看得到是哪個條件
    if (extraCount > 0) setMore(true);
  }, [extraCount]);

  const filter: FeedbackFilter = {
    test_only: params.get("test_only") === "true" ? true : undefined,
    category: params.get("category") || undefined,
    urgency: params.get("urgency") || undefined,
    review_only: params.get("review_only") === "true" ? true : undefined,
    age,
    sort: sort === "newest" ? undefined : sort,
    site_id: siteId,
    status: status || undefined,
    q: params.get("q") ?? undefined,
    from: localMidnight(from),
    to: localMidnight(to, 1),
  };
  const filterKey = JSON.stringify(filter);

  const sites = useAsync(() => api.sites(), []);
  const list = useAsync(() => api.feedback({ ...filter, page, per_page: PER_PAGE }), [filterKey, page]);
  useRefreshOnReturn(list.reload);

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  // 換了條件或頁數，之前勾的就不算了
  useEffect(() => setSelected(new Set()), [filterKey, page]);

  const items = list.data?.items ?? [];
  const chosen = items.filter((i) => selected.has(i.id));
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const allSelected = items.length > 0 && chosen.length === items.length;
  const filtered = Boolean(status || siteId || filter.q || age || sort !== "newest" || extraCount > 0);

  // 最後一頁的信都改完狀態之後，這一頁就空了：退到還有信的那一頁
  useEffect(() => {
    if (list.data && !list.stale && list.data.items.length === 0 && total > 0 && page > pages) set({ page: String(pages) });
  }, [list.data, list.stale, page, pages, total]);

  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const bulk = async (next: Status) => {
    setBusy(true);
    try {
      const { updated } = await api.bulkStatus(
        chosen.map((i) => i.id),
        next,
      );
      toast(`${updated} 則改成「${STATUS_LABEL[next]}」`);
      setSelected(new Set());
      await list.reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageBody>
      <PageHeader
        title="收件匣"
        actions={
          <a className="btn btn-secondary" href={api.exportUrl(filter)} download>
            <Download className="size-4" /> 匯出 CSV
          </a>
        }
      />
      <TabBar label="狀態" tabs={TABS} value={status} onChange={(key) => set({ status: key || undefined })} />

      <div className="mail-tools">
        <div className="mail-search">
          <Search className="size-4" />
          <input
            className="input"
            type="search"
            aria-label="搜尋"
            placeholder="搜尋姓名、信箱、電話、公司或內容"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input"
          aria-label="網站"
          value={siteId ?? ""}
          onChange={(e) => set({ site_id: e.target.value || undefined })}
        >
          <option value="">所有網站</option>
          {sites.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select className="input" aria-label="收到多久" value={age ?? ""} onChange={(e) => set({ age: e.target.value || undefined })}>
          <option value="">不限收件時間</option>
          <option value="fresh">未滿 24 小時</option>
          <option value="waiting">1–7 天內</option>
          <option value="overdue">已滿 7 天</option>
        </select>
        <select
          className="input"
          aria-label="排序"
          value={sort}
          onChange={(e) => set({ sort: e.target.value === "newest" ? undefined : e.target.value })}
        >
          <option value="newest">最新來信優先</option>
          <option value="oldest">最舊來信優先</option>
        </select>
        <button type="button" className="btn btn-secondary" aria-expanded={more} aria-controls={moreId} onClick={() => setMore(!more)}>
          <SlidersHorizontal className="size-4" /> 更多篩選{extraCount > 0 && `（${extraCount}）`}
        </button>
        {filtered && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setSearch("");
              setCategory("");
              setParams({}, { replace: true });
            }}
          >
            <X className="size-4" /> 清除
          </button>
        )}
        <div id={moreId} className="mail-more" hidden={!more}>
          <div>
            <span className="label">收件日期</span>
            <div className="flex items-center gap-2">
              <input
                className="input"
                type="date"
                aria-label="從哪一天"
                value={from}
                max={to || undefined}
                onChange={(e) => set({ from: e.target.value || undefined })}
              />
              到
              <input
                className="input"
                type="date"
                aria-label="到哪一天"
                value={to}
                min={from || undefined}
                onChange={(e) => set({ to: e.target.value || undefined })}
              />
            </div>
          </div>
          <label>
            <span className="label">優先程度</span>
            <select
              className="input"
              aria-label="優先程度篩選"
              value={filter.urgency ?? ""}
              onChange={(e) => set({ urgency: e.target.value || undefined })}
            >
              <option value="">所有優先程度</option>
              <option value="high">高優先</option>
              <option value="normal">一般</option>
              <option value="low">低優先</option>
            </select>
          </label>
          <label>
            <span className="label">分類</span>
            <input
              className="input"
              aria-label="分類篩選"
              placeholder="完整的分類名稱"
              maxLength={60}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </label>
          <label>
            <span className="label">回信</span>
            <select
              className="input"
              aria-label="回覆草稿篩選"
              value={filter.review_only ? "review" : ""}
              onChange={(e) => set({ review_only: e.target.value ? "true" : undefined })}
            >
              <option value="">全部回覆狀態</option>
              <option value="review">有待審草稿</option>
            </select>
          </label>
          <label>
            <span className="label">來源</span>
            <select
              className="input"
              aria-label="來信來源"
              value={filter.test_only ? "test" : "normal"}
              onChange={(e) => set({ test_only: e.target.value === "test" ? "true" : undefined })}
            >
              <option value="normal">正式來信</option>
              <option value="test">安裝測試來信</option>
            </select>
          </label>
        </div>
      </div>

      {list.error && (
        <div className="mb-4">
          <ErrorBanner message={list.error} />
        </div>
      )}
      {!list.data && !list.error && <Loading />}
      {list.data && !(list.stale && list.error) && (
        <div className="mail-list card overflow-hidden" aria-busy={list.stale}>
          <div className="mail-list-head">
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="size-4"
                aria-label="全選這一頁"
                checked={allSelected}
                disabled={items.length === 0 || list.stale}
                onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
              />
              {list.stale ? (
                <span className="text-zinc-500 dark:text-zinc-400" role="status">
                  正在套用新的條件…
                </span>
              ) : chosen.length > 0 ? (
                <span className="font-semibold">選了 {chosen.length} 則</span>
              ) : (
                <span className="text-zinc-500 dark:text-zinc-400">共 {total.toLocaleString()} 則</span>
              )}
            </label>
            {chosen.length > 0 && !list.stale && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">改成</span>
                {STATUSES.map((s) => (
                  <button type="button" key={s} className="btn btn-secondary px-2 py-1 text-xs" disabled={busy} onClick={() => void bulk(s)}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
                {busy && <Spinner />}
              </div>
            )}
          </div>

          {items.length === 0 ? (
            !list.stale && (
              <Empty icon={Inbox} title={filtered ? "沒有符合條件的訊息" : "還沒有訊息"}>
                {filtered ? "換個條件試試，或按「清除」看全部。" : "表單一有人送出，就會出現在這裡。"}
              </Empty>
            )
          ) : (
            <ul className="mail-register">
              {items.map((item) => (
                <li key={item.id} data-selected={selected.has(item.id)} className="mail-row">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0"
                    aria-label={`選取 ${senderName(item)} 的訊息`}
                    checked={selected.has(item.id)}
                    onChange={() => toggle(item.id)}
                  />
                  <span className="sender-seal" aria-hidden="true">
                    {initial(item.name || item.email)}
                  </span>
                  <Link to={`/inbox/${item.id}`} state={{ inbox: location.search }} className="mail-link">
                    <span className="mail-sender">
                      <span className={item.status === "new" ? "font-semibold" : ""}>{senderName(item)}</span>
                      <small>{item.company || (item.name && item.email)}</small>
                    </span>
                    <span className="mail-preview">{item.preview || "（沒有內容）"}</span>
                    <span className="mail-tags">
                      <span className="mail-routing">{item.site_name}</span>
                      {item.is_test && <span>安裝測試</span>}
                      {item.category && <span>{item.category}</span>}
                      {item.urgency === "high" && <span className="mail-routing">高優先</span>}
                      {item.note_count > 0 && (
                        <span className="inline-flex items-center gap-1" title={`${item.note_count} 則備註`}>
                          <MessageSquare className="size-4" /> {item.note_count}
                        </span>
                      )}
                    </span>
                    <span className="mail-state">
                      <StatusBadge status={item.status} />
                      <span title={dateTime(item.created_at)}>{timeAgo(item.created_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && !list.stale && (
            <div className="mail-pager">
              <span className="tabular-nums">
                第 {page} / {pages} 頁
              </span>
              <span className="flex gap-1">
                <button type="button" className="btn btn-secondary px-2" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
                  <ChevronLeft className="size-4" /> 上一頁
                </button>
                <button type="button" className="btn btn-secondary px-2" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}>
                  下一頁 <ChevronRight className="size-4" />
                </button>
              </span>
            </div>
          )}
        </div>
      )}
    </PageBody>
  );
}
