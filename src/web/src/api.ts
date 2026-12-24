import type {
  Account,
  AuthState,
  FeedbackDetail,
  FeedbackFilter,
  FeedbackPage,
  Meta,
  Role,
  Site,
  SiteInput,
  Stats,
  Status,
  TestResult,
  User,
} from "./types";

/** session 過期或沒登入會收到 401；App 聽到這個事件就回到登入頁。 */
export const UNAUTHORIZED_EVENT = "fi:unauthorized";

/** 後端回 `{"error": "訊息"}` 時丟出這個，訊息直接給使用者看。 */
export class ApiError extends Error {
  readonly status: number;
  /** 完整的回應內容 */
  readonly data: unknown;
  constructor(status: number, message: string, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/** access-kit 的錯誤訊息是英文；介面一律顯示中文，用錯誤代碼對照。 */
const KIT_MESSAGES: Record<string, string> = {
  access_denied: "沒有權限做這件事",
  access_unavailable: "存取服務暫時無法使用，請稍後再試",
  account_limit: "帳號數量已達上限，請聯絡管理員",
  account_pending: "帳號等待管理員審核，核准後才能登入",
  account_rejected: "帳號申請未獲核准，請聯絡管理員",
  account_unavailable: "這個帳號目前無法使用",
  already_signed_in: "請先登出，再註冊其他帳號",
  client_limit: "已登記的應用數量達到上限",
  credential_limit: "金鑰數量已達上限，請先撤銷不用的金鑰",
  host_unavailable: "伺服器暫時沒有回應，請稍後再試",
  identity_conflict: "這個外部帳號已綁定其他帳號",
  invalid_client_metadata: "應用名稱或回呼網址的格式不符：網址要完整，正式環境只接受 https",
  invalid_credential: "金鑰名稱、有效天數或通道的格式不符",
  invalid_display_name: "顯示名稱要 1 到 100 個字元",
  invalid_password: "密碼需為 8 到 200 個字元",
  invalid_request: "授權請求不完整或已失效，請回到原應用重新開始",
  invalid_token: "登入已過期，請重新登入",
  invalid_username: "帳號要 3 到 64 個字元，只能用英數字和 . _ -",
  last_login_method: "這是目前唯一的登入方式，請先設定密碼或綁定另一個帳號再解除",
  not_found: "找不到這筆資料，可能已經被移除",
  provider_disabled: "部署端尚未設定這個登入供應商",
  registration_already_reviewed: "這筆申請已經處理過了",
  registration_closed: "目前未開放註冊，請聯絡管理員",
  setup_required: "請先建立第一位管理員",
};

/** 伺服器沒有給可以看的訊息時（例如前面的代理伺服器直接回一頁 HTML）。 */
function statusMessage(status: number): string {
  if (status === 401) return "登入已過期，請重新登入";
  if (status === 403) return "沒有權限做這件事";
  if (status === 404) return "找不到這筆資料";
  if (status === 413) return "內容太長了";
  if (status === 429) return "操作太頻繁，請稍後再試";
  if (status >= 502 && status <= 504) return `伺服器暫時沒有回應，請稍後再試（${status}）`;
  if (status >= 500) return `伺服器發生錯誤，請稍後再試（${status}）`;
  return `伺服器回應 ${status}`;
}

function errorMessage(status: number, data: unknown): string {
  if (typeof data !== "object" || data === null || !("error" in data) || typeof data.error !== "string") {
    return statusMessage(status);
  }
  const translated = "code" in data && typeof data.code === "string" ? KIT_MESSAGES[data.code] : undefined;
  return translated && !/[\u4e00-\u9fff]/.test(data.error) ? translated : data.error;
}

/** 所有 `/api` 請求都走這裡，錯誤訊息和登入過期的處理才會一致。 */
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: {}, cache: "no-store" };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { "content-type": "application/json" };
  }
  let res: Response;
  let text: string;
  try {
    res = await fetch(`/api${path}`, init);
    text = res.status === 204 ? "" : await res.text();
  } catch (e) {
    // 瀏覽器只會說 "Failed to fetch"
    if (e instanceof TypeError) throw new Error("連不上伺服器，請檢查網路後再試", { cause: e });
    throw e;
  }
  let data: unknown;
  let readable = true;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
    readable = false;
  }
  // 登入失敗也是 401，那是帳號密碼不對，不是過期
  if (res.status === 401 && path !== "/auth/login") {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  if (!res.ok) throw new ApiError(res.status, errorMessage(res.status, data), data);
  if (!readable) throw new ApiError(res.status, "伺服器回應的內容讀不懂，請稍後再試", data);
  return data as T;
}

const get = <T>(path: string) => request<T>("GET", path);
const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {});
const patch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);
const del = <T = void>(path: string) => request<T>("DELETE", path);

function query(params: object): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** 瀏覽器的時區比 UTC 快幾分鐘（台北是 480）；統計和匯出照這個切日。 */
const tzOffset = () => -new Date().getTimezoneOffset();

export const api = {
  meta: () => get<Meta>("/meta"),

  authState: () => get<AuthState>("/auth/state"),
  // 沒填的欄位就不送，後端會用帳號當名字
  setup: (input: { username: string; display_name: string; email: string; password: string }) =>
    post<User>("/auth/setup", {
      ...input,
      display_name: input.display_name || undefined,
      email: input.email || undefined,
    }),
  login: (username: string, password: string) => post<User>("/auth/login", { username, password }),
  logout: () => post<void>("/auth/logout"),
  updateMe: (input: { display_name?: string; email?: string }) => patch<User>("/auth/me", input),
  changePassword: (currentPassword: string, newPassword: string) =>
    post<void>("/auth/password", { current_password: currentPassword, new_password: newPassword }),

  users: () => get<Account[]>("/users"),
  createUser: (input: { username: string; display_name: string; email: string; password: string; role: Role }) =>
    post<Account>("/users", {
      ...input,
      display_name: input.display_name || undefined,
      email: input.email || undefined,
    }),
  updateUser: (
    id: number,
    input: { display_name?: string; email?: string; role?: Role; disabled?: boolean; password?: string },
  ) => patch<Account>(`/users/${id}`, input),

  sites: () => get<Site[]>("/sites"),
  site: (id: number) => get<Site>(`/sites/${id}`),
  createSite: (input: SiteInput) => post<Site>("/sites", input),
  updateSite: (id: number, input: SiteInput) => patch<Site>(`/sites/${id}`, input),
  deleteSite: (id: number) => del(`/sites/${id}`),
  rotateKey: (id: number) => post<Site>(`/sites/${id}/rotate-key`),
  testNotification: (id: number) => post<TestResult>(`/sites/${id}/test`),

  feedback: (filter: FeedbackFilter = {}) => get<FeedbackPage>(`/feedback${query(filter)}`),
  feedbackDetail: (id: number) => get<FeedbackDetail>(`/feedback/${id}`),
  setStatus: (id: number, status: Status) => patch<FeedbackDetail>(`/feedback/${id}`, { status }),
  bulkStatus: (ids: number[], status: Status) => post<{ updated: number }>("/feedback/bulk", { ids, status }),
  deleteFeedback: (id: number) => del(`/feedback/${id}`),
  addNote: (id: number, body: string) => post<FeedbackDetail>(`/feedback/${id}/notes`, { body }),
  deleteNote: (id: number) => del(`/notes/${id}`),
  exportUrl: (filter: FeedbackFilter) =>
    `/api/feedback/export${query({ ...filter, page: undefined, per_page: undefined, tz_offset: tzOffset() })}`,

  stats: () => get<Stats>(`/stats${query({ tz_offset: tzOffset() })}`),
};
