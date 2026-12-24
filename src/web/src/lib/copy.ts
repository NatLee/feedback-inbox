/**
 * 複製文字。沒有剪貼簿權限時（例如用 HTTP 開區網 IP），改成選取畫面上的 `source` 再複製；
 * 連這樣都不行就回 false，文字會維持在選取狀態，使用者按快捷鍵就能複製。
 */
export async function copyText(text: string, source: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!source) return false;
    selectText(source);
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

function selectText(element: HTMLElement) {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    element.focus();
    element.select();
    return;
  }
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.removeAllRanges();
  selection.addRange(range);
}
