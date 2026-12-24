import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const FIELD = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])';

/**
 * 對話框和手機選單共用的行為：打開時焦點移到第一個欄位（沒有欄位就是第一個按鈕），
 * Tab 不會跑出去，後面的畫面不能操作，Esc 關閉，關掉後焦點回到原處。
 */
export function useModal(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
  returnFocusId?: string,
) {
  // onClose 每次 render 都可能是新的函式；放在 ref 裡，才不會每打一個字就把焦點搶回第一個欄位
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const root = ref.current;
    if (!open || !root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // 除了這一層和提示訊息，其他都不能點、不能聚焦、也不會被念出來
    const blocked: Element[] = [];
    for (let node: Element = root; node !== document.body && node.parentElement; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || sibling.hasAttribute("inert") || sibling.hasAttribute("data-toasts")) continue;
        sibling.setAttribute("inert", "");
        blocked.push(sibling);
      }
    }

    const items = () => Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
      if (e.key !== "Tab") return;
      const list = items();
      const first = list[0];
      const last = list.at(-1);
      if (!first || !last) return;
      const outside = !root.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    (root.querySelector<HTMLElement>("[data-autofocus]") ?? root.querySelector<HTMLElement>(FIELD) ?? items()[0])?.focus();

    return () => {
      window.removeEventListener("keydown", onKey);
      blocked.forEach((element) => element.removeAttribute("inert"));
      if (previous?.isConnected) previous.focus();
      // 打開對話框的按鈕可能已經停用或消失：退到指定的欄位，焦點不要掉到頁首
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && returnFocusId) document.getElementById(returnFocusId)?.focus();
    };
  }, [open, ref, returnFocusId]);
}
