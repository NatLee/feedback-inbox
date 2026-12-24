import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { fakeApi } from "../test/fakeApi";
import { admin, detail, meta } from "../test/fixtures";
import { renderApp } from "../test/render";

const context = (enabled: boolean, smtp: boolean) => ({
  settings: { revision: 1, enabled, categories: ["一般"], tags: [] },
  providers: [],
  fields: [],
  members: [],
  capabilities: { smtp_ready: smtp, encryption_ready: true, auto_send_enabled: false },
});
const routes = (enabled: boolean, smtp: boolean) => ({
  "GET /meta": () => meta,
  "GET /auth/state": () => ({ setup_required: false, user: admin }),
  "GET /feedback/5": () => detail,
  "GET /feedback/5/ai": () => ({ runs: [], proposal: null, draft: null, outbound: [], auto_decision: null }),
  "GET /sites/7/ai": () => context(enabled, smtp),
  "GET /sites/7/ai/knowledge": () => ({ items: [] }),
});

test("a site without AI or outgoing mail shows only the letter, notes and source", async () => {
  fakeApi(routes(false, false));
  renderApp("/inbox/5");
  expect(await screen.findByRole("heading", { name: "王小明" })).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText("載入中…")).not.toBeInTheDocument());
  expect(screen.queryByText("AI 來信整理")).not.toBeInTheDocument();
  expect(screen.queryByText("客戶回信")).not.toBeInTheDocument();
  // 狀態只在一個地方
  expect(screen.getAllByText("未處理")).toHaveLength(1);
});

test("with outgoing mail only, the reply form opens when someone wants to write", async () => {
  fakeApi(routes(false, true));
  renderApp("/inbox/5");
  const start = await screen.findByRole("button", { name: "寫回信" });
  expect(screen.queryByLabelText("客戶回覆內文")).not.toBeInTheDocument();
  await userEvent.click(start);
  expect(screen.getByLabelText("回覆收件者")).toHaveValue(detail.email);
  expect(screen.queryByText("AI 來信整理")).not.toBeInTheDocument();
});

test("an unfinished reply is not lost by clicking away, and deleting asks with the sender's name", async () => {
  const calls = fakeApi(routes(true, true));
  renderApp("/inbox/5");
  await userEvent.type(await screen.findByLabelText("客戶回覆內文"), "寫到一半");
  await userEvent.click(screen.getByRole("link", { name: "網站" }));
  const leave = await screen.findByRole("dialog", { name: "離開這一頁？" });
  await userEvent.click(within(leave).getByRole("button", { name: "取消" }));
  expect(screen.getByLabelText("客戶回覆內文")).toHaveValue("寫到一半");

  await userEvent.click(screen.getByTitle("刪除訊息"));
  expect(screen.getByRole("dialog", { name: "刪除「王小明」的來信？" })).toHaveTextContent("不能復原");
  await userEvent.keyboard("{Escape}");
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
});
