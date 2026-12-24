import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useConfirm } from "../components/ui";

/**
 * 有沒儲存的內容時，點站內連結先問一次；關分頁或重新整理由瀏覽器詢問。
 * 回傳的對話框要放進畫面裡。
 */
export function useLeaveGuard(unsaved: boolean) {
  const navigate = useNavigate();
  const [ask, dialog] = useConfirm();
  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      const plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
      if (!link?.href || !plain || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void ask({
        title: "離開這一頁？",
        body: "這一頁有還沒儲存的內容，離開之後就沒有了。",
        confirmLabel: "放棄並離開",
        danger: true,
      }).then((ok) => {
        if (ok) navigate(url.pathname + url.search);
      });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved, ask, navigate]);
  return dialog;
}
