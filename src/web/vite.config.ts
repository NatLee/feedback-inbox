/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 開發時把 /api 和收表單的 /f 轉給後端；後端預設在 8787（FI_BIND），要換 port 就設 FI_API_URL。
const apiTarget = process.env.FI_API_URL ?? "http://127.0.0.1:8787";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Preserve the browser Host so the API same-origin guard accepts dev writes.
    proxy: {
      "/oauth": { target: apiTarget, changeOrigin: false },
      "/.well-known": { target: apiTarget, changeOrigin: false },
      "/mcp": { target: apiTarget, changeOrigin: false },
      "/api": { target: apiTarget, changeOrigin: false },
      "^/f(?:/|$)": { target: apiTarget, changeOrigin: false },
    },
  },
  build: {
    outDir: "dist",
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    testTimeout: 15_000,
  },
});
