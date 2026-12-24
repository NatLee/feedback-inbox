import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { MemoryRouter } from "react-router";
import { expect, test, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";
import { CopyButton, Dialog, useConfirm } from "./ui";

function Editor() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <main>
      <button onClick={() => setOpen(true)}>打開</button>
      <Dialog
        open={open}
        title="編輯"
        onClose={() => setOpen(false)}
        discard={text ? "內容還沒儲存。" : false}
        footer={(close) => <button onClick={close}>取消</button>}
      >
        <input aria-label="內容" value={text} onChange={(e) => setText(e.target.value)} />
      </Dialog>
    </main>
  );
}

test("a dialog starts on its first field, blocks the page behind it and gives focus back", async () => {
  render(<Editor />);
  const opener = screen.getByRole("button", { name: "打開" });
  await userEvent.click(opener);
  expect(screen.getByLabelText("內容")).toHaveFocus();
  expect(opener.closest("[inert]")).not.toBeNull();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(opener.closest("[inert]")).toBeNull();
  expect(opener).toHaveFocus();
});

test("typed text survives Escape and 取消 until the person says to drop it", async () => {
  render(<Editor />);
  await userEvent.click(screen.getByRole("button", { name: "打開" }));
  await userEvent.type(screen.getByLabelText("內容"), "寫到一半");
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("alert")).toHaveTextContent("內容還沒儲存。");
  await userEvent.click(screen.getByRole("button", { name: "回去繼續" }));
  expect(screen.getByLabelText("內容")).toHaveValue("寫到一半");
  await userEvent.click(screen.getByRole("button", { name: "取消" }));
  await userEvent.click(screen.getByRole("button", { name: "放棄並關閉" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("a confirmation starts on 取消 and resolves with the answer", async () => {
  const answered = vi.fn();
  function Page() {
    const [ask, dialog] = useConfirm();
    return (
      <>
        <button onClick={() => void ask({ title: "刪除甲？", body: "不能復原。", confirmLabel: "刪除", danger: true }).then(answered)}>刪</button>
        {dialog}
      </>
    );
  }
  render(<Page />);
  await userEvent.click(screen.getByRole("button", { name: "刪" }));
  const dialog = screen.getByRole("dialog", { name: "刪除甲？" });
  expect(within(dialog).getByRole("button", { name: "取消" })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(answered).toHaveBeenLastCalledWith(false);
  await userEvent.click(screen.getByRole("button", { name: "刪" }));
  await userEvent.click(screen.getByRole("button", { name: "刪除" }));
  expect(answered).toHaveBeenLastCalledWith(true);
});

test("without clipboard access the text is selected and the person is told what to press", async () => {
  function Share() {
    const source = useRef<HTMLElement>(null);
    return (
      <>
        <code ref={source}>https://inbox.example.com/f/abc</code>
        <CopyButton text="https://inbox.example.com/f/abc" label="複製連結" source={source} />
      </>
    );
  }
  const user = userEvent.setup();
  vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
  render(<Share />);
  await user.click(screen.getByRole("button", { name: "複製連結" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Ctrl+C");
  expect(window.getSelection()?.toString()).toBe("https://inbox.example.com/f/abc");
});

test("a page that fails to render explains itself and recovers on the next page", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const Broken = () => {
    throw new Error("Failed to fetch dynamically imported module: /assets/Inbox-old.js");
  };
  const view = render(
    <MemoryRouter>
      <ErrorBoundary resetKey="/inbox">
        <Broken />
      </ErrorBoundary>
    </MemoryRouter>,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("這個頁面有新的版本");
  view.rerender(
    <MemoryRouter>
      <ErrorBoundary resetKey="/sites">
        <p>網站</p>
      </ErrorBoundary>
    </MemoryRouter>,
  );
  expect(screen.getByText("網站")).toBeInTheDocument();
});
