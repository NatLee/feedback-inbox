import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { ToastProvider } from "./components/ui";
import { AppProvider } from "./context";

// 中文字型的宣告有 100 多段、佔掉樣式表的大半；分開下載，不擋第一次顯示。
void import("@fontsource-variable/noto-sans-tc");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AppProvider>
          <App />
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
