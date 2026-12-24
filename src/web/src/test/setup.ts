import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// 頁面是用到才載入的；第一次載入模組可能超過預設的 1 秒
configure({ asyncUtilTimeout: 5000 });

// Node 25 之後自己有一個 localStorage（沒給 --localstorage-file 時是壞的），會蓋掉 jsdom 的；
// 這裡換成記憶體版，哪個 Node 版本跑起來都一樣。
const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  },
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  store.clear();
});
