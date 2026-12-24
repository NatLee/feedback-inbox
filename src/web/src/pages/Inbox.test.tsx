import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { fakeApi } from "../test/fakeApi";
import { admin, detail, item, member, meta, site } from "../test/fixtures";
import { renderApp } from "../test/render";
import type { FeedbackDetail } from "../types";

const signedIn = (user = admin) => ({
  "GET /meta": () => meta,
  "GET /auth/state": () => ({ setup_required: false, user }),
  "GET /sites": () => [site],
});

test("網址上的篩選條件會送給後端，匯出連結也帶著", async () => {
  const queries: string[] = [];
  fakeApi({
    ...signedIn(),
    "GET /feedback": (_body, url) => {
      queries.push(url.search);
      return { items: [item(1)], total: 1, page: 1, per_page: 25 };
    },
  });
  renderApp("/inbox?status=open&site_id=7&q=報價");

  expect(await screen.findByText("第 1 則訊息")).toBeInTheDocument();
  const sent = new URLSearchParams(queries[0]);
  expect(sent.get("status")).toBe("open");
  expect(sent.get("site_id")).toBe("7");
  expect(sent.get("q")).toBe("報價");
  expect(screen.getByRole("tab", { name: "待處理" })).toHaveAttribute("aria-selected", "true");

  const exportHref = screen.getByRole("link", { name: "匯出 CSV" }).getAttribute("href") ?? "";
  expect(exportHref).toMatch(/^\/api\/feedback\/export\?/);
  const exported = new URLSearchParams(exportHref.split("?")[1]);
  expect(exported.get("status")).toBe("open");
  expect(exported.has("tz_offset")).toBe(true);
  expect(exported.has("page")).toBe(false);
});

test("勾選幾則之後可以一次改狀態", async () => {
  const calls = fakeApi({
    ...signedIn(),
    "GET /feedback": () => ({ items: [item(1), item(2), item(3)], total: 3, page: 1, per_page: 25 }),
    "POST /feedback/bulk": () => ({ updated: 2 }),
  });
  renderApp("/inbox");

  await userEvent.click(await screen.findByLabelText("選取 訪客 1 的訊息"));
  await userEvent.click(screen.getByLabelText("選取 訪客 3 的訊息"));
  expect(screen.getByText("選了 2 則")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "已完成" }));

  expect(await screen.findByRole("status")).toHaveTextContent("2 則改成「已完成」");
  expect(calls.find((c) => c.path === "/feedback/bulk")?.body).toEqual({ ids: [1, 3], status: "done" });
  // 改完重新載入，勾選也清掉
  await waitFor(() => expect(screen.getByText("共 3 則")).toBeInTheDocument());
});

test("訊息頁可以改狀態、加備註，成員看不到刪除", async () => {
  let current: FeedbackDetail = detail;
  const calls = fakeApi({
    ...signedIn(member),
    "GET /feedback/5": () => current,
    "PATCH /feedback/5": (body) => {
      current = { ...current, status: (body as { status: FeedbackDetail["status"] }).status };
      return current;
    },
    "POST /feedback/5/notes": (body) => {
      current = {
        ...current,
        notes: [
          { id: 1, user_id: member.id, author: member.display_name, kind: "note", body: (body as { body: string }).body, created_at: new Date().toISOString() },
        ],
      };
      return current;
    },
  });
  renderApp("/inbox/5");

  expect(await screen.findByRole("heading", { name: /王小明/ })).toBeInTheDocument();
  expect(screen.getByText("budget")).toBeInTheDocument();
  // 失敗的通知要看得到原因
  expect(screen.getByText("HTTP 500")).toBeInTheDocument();
  expect(screen.queryByTitle("刪除訊息")).not.toBeInTheDocument();

  await userEvent.selectOptions(screen.getByLabelText("狀態"), "in_progress");
  await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ status: "in_progress" }));

  await userEvent.type(screen.getByLabelText("新增備註"), "  已經回電  ");
  await userEvent.click(screen.getByRole("button", { name: "新增備註" }));
  expect(await screen.findByText("已經回電")).toBeInTheDocument();
  expect(calls.find((c) => c.path === "/feedback/5/notes")?.body).toEqual({ body: "已經回電" });
  // 自己寫的備註可以刪
  expect(screen.getByTitle("刪除備註")).toBeInTheDocument();
});

test("最後一頁的訊息都處理完，會退到還有訊息的那一頁", async () => {
  const pages: string[] = [];
  fakeApi({
    ...signedIn(),
    "GET /feedback": (_body, url) => {
      const page = url.searchParams.get("page") ?? "1";
      pages.push(page);
      return page === "2"
        ? { items: [], total: 25, page: 2, per_page: 25 }
        : { items: [item(1)], total: 25, page: 1, per_page: 25 };
    },
  });
  renderApp("/inbox?status=new&page=2");
  expect(await screen.findByText("第 1 則訊息")).toBeInTheDocument();
  expect(pages).toEqual(["2", "1"]);
});

test("點側欄的收件匣會清掉搜尋，框裡的字也一起清掉", async () => {
  fakeApi({ ...signedIn(), "GET /feedback": () => ({ items: [item(1)], total: 1, page: 1, per_page: 25 }) });
  renderApp("/inbox?q=報價");
  expect(await screen.findByLabelText("搜尋")).toHaveValue("報價");
  await userEvent.click(screen.getByRole("link", { name: "收件匣" }));
  await waitFor(() => expect(screen.getByLabelText("搜尋")).toHaveValue(""));
});

test("分類打完才查一次，不是每個字查一次", async () => {
  const queries: (string | null)[] = [];
  fakeApi({
    ...signedIn(),
    "GET /feedback": (_body, url) => {
      queries.push(url.searchParams.get("category"));
      return { items: [item(1)], total: 1, page: 1, per_page: 25 };
    },
  });
  renderApp("/inbox");
  await userEvent.click(await screen.findByRole("button", { name: "更多篩選" }));
  await userEvent.type(screen.getByLabelText("分類篩選"), "產品問題");
  await waitFor(() => expect(queries).toContain("產品問題"));
  expect(queries).toEqual([null, "產品問題"]);
  expect(screen.getByRole("button", { name: "更多篩選（1）" })).toHaveAttribute("aria-expanded", "true");
});

test("換了條件、新的還沒回來時，不會把舊的筆數當成新的", async () => {
  let finish!: (value: unknown) => void;
  const slow = new Promise((resolve) => (finish = resolve));
  fakeApi({
    ...signedIn(),
    "GET /feedback": (_body, url) =>
      url.searchParams.get("status") === "done" ? slow : { items: [item(1)], total: 43, page: 1, per_page: 25 },
  });
  renderApp("/inbox");
  expect(await screen.findByText("共 43 則")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: "已完成" }));
  expect(await screen.findByText("正在套用新的條件…")).toBeInTheDocument();
  expect(screen.queryByText("共 43 則")).not.toBeInTheDocument();
  finish({ items: [item(2, { status: "done" })], total: 1, page: 1, per_page: 25 });
  expect(await screen.findByText("共 1 則")).toBeInTheDocument();
});

test("從篩選過的清單打開訊息，返回時還是同一份清單", async () => {
  fakeApi({
    ...signedIn(),
    "GET /feedback": () => ({ items: [item(5)], total: 1, page: 1, per_page: 25 }),
    "GET /feedback/5": () => detail,
  });
  renderApp("/inbox?status=open&site_id=7");
  await userEvent.click(await screen.findByText("第 5 則訊息"));
  await screen.findByRole("heading", { name: /王小明/ });
  const back = screen.getAllByRole("link", { name: "收件匣" }).at(-1);
  expect(back).toHaveAttribute("href", "/inbox?status=open&site_id=7");
});
