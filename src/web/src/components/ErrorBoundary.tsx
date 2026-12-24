import { Component, type ReactNode } from "react";

/** 畫面出錯時留下說明和重新載入的按鈕，不要整頁空白。`resetKey` 換了（換頁）就再試一次。 */
export class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  { failed: boolean; stale: boolean }
> {
  state = { failed: false, stale: false };

  static getDerivedStateFromError(error: unknown) {
    // 部署新版後，開著的舊頁面會要不到舊的程式檔
    const message = error instanceof Error ? error.message : "";
    return { failed: true, stale: /dynamically imported module|importing a module script|preload/i.test(message) };
  }

  componentDidUpdate(previous: { resetKey?: string }) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false, stale: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md px-4 py-14 text-center">
        <p className="font-semibold">{this.state.stale ? "這個頁面有新的版本" : "這個畫面沒辦法顯示"}</p>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          {this.state.stale
            ? "重新載入就會換成新版，已經儲存的資料都在。"
            : "已經儲存的資料不受影響。重新載入還是不行的話，請把當時的操作告訴管理員。"}
        </p>
        <button type="button" className="btn btn-primary mt-5" onClick={() => window.location.reload()}>
          重新載入
        </button>
      </div>
    );
  }
}
