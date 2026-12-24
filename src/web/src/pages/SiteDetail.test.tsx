import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { fakeApi } from "../test/fakeApi";
import { accounts, admin, emptyStats, member, meta, site } from "../test/fixtures";
import { renderApp } from "../test/render";

const signedIn = (user = admin) => ({
  "GET /meta": () => meta,
  "GET /auth/state": () => ({ setup_required: false, user }),
  "GET /sites/7": () => site,
  "GET /sites/7/form": () => ({published:{id:1,site_id:7,version:1,schema:{schema_version:1,title:site.name,description:"",submit_label:"送出",success_message:"收到",fields:[]}},draft:{revision:1,schema:{schema_version:1,title:site.name,description:"",submit_label:"送出",success_message:"收到",fields:[]}}}),
  "GET /sites/7/integrations": () => ({version:1,code:"<form></form>"}),
});

const tab = (name: string) => screen.findByRole("button", { name });

test("表單網址用對外的網址組；來源在發布頁改，負責人在通知頁改，各自只送自己的欄位", async () => {
  let current = site;
  const calls = fakeApi({
    ...signedIn(),
    "GET /sites/7": () => current,
    "GET /users": () => accounts,
    "PATCH /sites/7": (body) => {
      const { member_ids, ...rest } = body as { member_ids?: number[] };
      current = {
        ...current,
        ...rest,
        ...(member_ids && {
          members: accounts
            .filter((a) => member_ids.includes(a.id))
            .map((a) => ({ id: a.id, username: a.username, display_name: a.display_name, has_email: !!a.email })),
        }),
      };
      return current;
    },
  });
  renderApp("/sites/7");

  await userEvent.click(await tab("發布與來源"));
  expect(await screen.findByText("https://inbox.example.com/f/abcd1234abcd1234")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "儲存設定" })).toBeDisabled();
  await userEvent.type(screen.getByLabelText("允許的來源"), "\nhttps://example.com");
  await userEvent.click(screen.getByRole("button", { name: "儲存設定" }));
  expect(await screen.findByRole("status")).toHaveTextContent("設定存好了");
  const patches = () => calls.filter((c) => c.method === "PATCH").map((c) => c.body);
  expect(patches()).toEqual([
    {
      active: true,
      origin_mode: "exact",
      allowed_origins: ["https://www.example.com", "https://example.com"],
      embed_origins: [],
      redirect_url: "",
    },
  ]);

  await userEvent.click(await tab("通知與負責人"));
  await userEvent.click(await screen.findByLabelText(/Amy/));
  // Amy 沒填信箱，開著通知信要提醒
  expect(screen.getByText(/Amy 還沒填信箱/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "儲存設定" }));
  await waitFor(() => expect(patches()).toHaveLength(2));
  expect(patches()[1]).toEqual({ member_ids: [1, 2], notify_email: true, webhook_url: "" });
  await waitFor(() => expect(screen.getByRole("button", { name: "儲存設定" })).toBeDisabled());
});

test("分頁在網址裡：直接打開就是那一頁", async () => {
  fakeApi({ ...signedIn(), "GET /users": () => accounts });
  renderApp("/sites/7?tab=people");
  expect(await screen.findByLabelText("Webhook 網址")).toBeInTheDocument();
  expect(await tab("通知與負責人")).toHaveAttribute("aria-current", "page");
});

test("沒儲存的修改在換分頁之後還在，離開這一頁之前會先問", async () => {
  const calls = fakeApi({ ...signedIn(), "GET /users": () => accounts, "GET /stats": () => emptyStats });
  renderApp("/sites/7");
  await userEvent.type(await screen.findByLabelText("表單標題"), "（草稿）");
  await userEvent.click(await tab("通知與負責人"));
  expect(await screen.findByLabelText("Webhook 網址")).toBeInTheDocument();
  await userEvent.click(await tab("表單（未儲存）"));
  expect(screen.getByLabelText("表單標題")).toHaveValue("官方網站（草稿）");

  await userEvent.click(screen.getByRole("link", { name: "收件匣" }));
  const ask = await screen.findByRole("dialog", { name: "離開這一頁？" });
  await userEvent.click(within(ask).getByRole("button", { name: "取消" }));
  expect(screen.getByLabelText("表單標題")).toHaveValue("官方網站（草稿）");
  expect(calls.some((c) => c.path === "/feedback")).toBe(false);

  await userEvent.click(screen.getByRole("link", { name: "收件匣" }));
  await userEvent.click(await screen.findByRole("button", { name: "放棄並離開" }));
  await waitFor(() => expect(calls.some((c) => c.path === "/feedback")).toBe(true));
});

test("刪除網站要照著打一次名字", async () => {
  const calls = fakeApi({ ...signedIn(), "GET /users": () => accounts, "DELETE /sites/7": () => ({ ok: true }), "GET /sites": () => [] });
  renderApp("/sites/7");
  await userEvent.click(await screen.findByRole("button", { name: "編輯網站" }));
  await userEvent.click(screen.getByRole("button", { name: "刪除網站" }));
  const ask = await screen.findByRole("dialog", { name: "刪除網站「官方網站」？" });
  expect(ask).toHaveTextContent("12 則訊息");
  const confirm = within(ask).getByRole("button", { name: "刪除網站" });
  expect(confirm).toBeDisabled();
  await userEvent.type(within(ask).getByRole("textbox"), "官方網站");
  await userEvent.click(confirm);
  expect(await screen.findByText("還沒有網站")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE")).toBe(true);
});

test("測試通知會列出每個目標的結果", async () => {
  fakeApi({
    ...signedIn(),
    "GET /users": () => accounts,
    "POST /sites/7/test": () => ({
      outcomes: [
        { channel: "email", target: "nat@example.com", ok: true, detail: "" },
        { channel: "webhook", target: "hooks.example.com", ok: false, detail: "HTTP 404" },
      ],
      smtp_configured: true,
      no_recipients: false,
    }),
  });
  renderApp("/sites/7");

  await userEvent.click(await screen.findByRole("button",{name:"通知與負責人"}));
  await userEvent.click(await screen.findByRole("button", { name: "送測試通知" }));
  expect(await screen.findByText(/nat@example.com/)).toBeInTheDocument();
  expect(screen.getByText("HTTP 404")).toBeInTheDocument();
});

test("成員只能看設定，不能改", async () => {
  fakeApi(signedIn(member));
  renderApp("/sites/7");

  await userEvent.click(await screen.findByRole("button",{name:"通知與負責人"}));
  expect(await screen.findByText("只有管理員可以改。")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "儲存設定" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /換網址/ })).not.toBeInTheDocument();
});
