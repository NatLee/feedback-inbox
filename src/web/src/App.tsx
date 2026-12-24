import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { ContinueAuthorization } from "./access/ContinueAuthorization";
import { providerErrorMessage, safeAuthorizeNext } from "./access/navigation";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Layout, PageBody } from "./components/Layout";
import { ErrorBanner, Loading } from "./components/ui";
import { useApp } from "./context";
import { Dashboard } from "./pages/Dashboard";
import { FirstLogin } from "./pages/FirstLogin";
import { Login } from "./pages/Login";

// 登入頁和總覽直接載入，其他頁面打開時才下載
const Authorize = lazy(() => import("./access/Authorize").then((m) => ({ default: m.Authorize })));
const Connections = lazy(() => import("./access/Connections").then((m) => ({ default: m.Connections })));
const FeedbackDetailPage = lazy(() => import("./pages/FeedbackDetail").then((m) => ({ default: m.FeedbackDetailPage })));
const InboxPage = lazy(() => import("./pages/Inbox").then((m) => ({ default: m.InboxPage })));
const Register = lazy(() => import("./pages/Register").then((m) => ({ default: m.Register })));
const ReviewQueue = lazy(() => import("./ai/ReviewQueue").then((m) => ({ default: m.ReviewQueue })));
const Settings = lazy(() => import("./pages/Settings").then((m) => ({ default: m.Settings })));
const SiteDetailPage = lazy(() => import("./pages/SiteDetail").then((m) => ({ default: m.SiteDetailPage })));
const Sites = lazy(() => import("./pages/Sites").then((m) => ({ default: m.Sites })));

/** 沒有側欄的整頁畫面用的載入與錯誤外框；有側欄的在 Layout 裡處理。 */
export function App() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense
        fallback={
          <div className="calm-loading mx-auto max-w-md px-4 py-10">
            <Loading />
          </div>
        }
      >
        <Screens />
      </Suspense>
    </ErrorBoundary>
  );
}

function Screens() {
  const { auth, authError } = useApp();
  const location = useLocation();
  const next = safeAuthorizeNext(location.search);
  if (!auth) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        {authError ? (
          <>
            <ErrorBanner message={authError} />
            <button type="button" className="btn btn-primary mt-4" onClick={() => window.location.reload()}>
              重新連線
            </button>
          </>
        ) : (
          <Loading />
        )}
      </div>
    );
  }
  if (!auth.user && !auth.setup_required && location.pathname === "/register") return <Register />;
  if (!auth.user) {
    const path = auth.setup_required ? "/first-login" : "/login";
    const params = new URLSearchParams();
    if (next) params.set("next", next);
    if (!auth.setup_required && providerErrorMessage(location.search)) {
      params.set("access_error", new URLSearchParams(location.search).get("access_error")!);
    }
    if (!auth.setup_required && new URLSearchParams(location.search).get("registration") === "pending") params.set("registration", "pending");
    const search = params.size ? `?${params}` : "";
    // Canonicalize entry and drop untrusted continuation parameters.
    if (location.pathname !== path || location.search !== search) return <Navigate to={path + search} replace />;
    return auth.setup_required ? <FirstLogin /> : <Login />;
  }
  if (next) return <ContinueAuthorization to={next} />;
  if (["/login", "/first-login", "/register"].includes(location.pathname)) return <Navigate to="/" replace />;
  return (
    <Routes>
      <Route path="access/authorize" element={<Authorize />} />
      <Route element={<Layout />}>
        <Route path="connections" element={<PageBody><Connections isAdmin={auth.user.role === "admin"} /></PageBody>} />
        <Route index element={<Dashboard />} />
        <Route path="review" element={<ReviewQueue />} />
        <Route path="inbox" element={<InboxPage />} />
        <Route path="inbox/:id" element={<FeedbackDetailPage />} />
        <Route path="sites" element={<Sites />} />
        <Route path="sites/:id" element={<SiteDetailPage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
