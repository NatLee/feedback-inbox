import { expect, test, vi } from "vitest";
import { accessRequest } from "./access/api";
import { ApiError, UNAUTHORIZED_EVENT, api, request } from "./api";
import { registrationRequest } from "./registration/api";

const reply = (body: string, status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));

// 三個模組走同一個 request()，所以同樣的情況要得到同樣的結果
const callers = [
  ["admin API", () => request("GET", "/sites")],
  ["access module", () => accessRequest("/overview")],
  ["registration module", () => registrationRequest("registrations")],
] as const;

test.each(callers)("%s: a proxy's HTML error page becomes a readable message", async (_name, call) => {
  reply("<html>502 Bad Gateway</html>", 502);
  await expect(call()).rejects.toThrow("伺服器暫時沒有回應，請稍後再試（502）");
});

test.each(callers)("%s: an expired session signs the person out", async (_name, call) => {
  const signedOut = vi.fn();
  window.addEventListener(UNAUTHORIZED_EVENT, signedOut);
  reply(JSON.stringify({ error: "Authentication required", code: "invalid_token" }), 401);
  await expect(call()).rejects.toThrow("登入已過期，請重新登入");
  expect(signedOut).toHaveBeenCalledTimes(1);
  window.removeEventListener(UNAUTHORIZED_EVENT, signedOut);
});

test("a wrong password is not an expired session", async () => {
  const signedOut = vi.fn();
  window.addEventListener(UNAUTHORIZED_EVENT, signedOut);
  reply(JSON.stringify({ error: "帳號或密碼不對" }), 401);
  await expect(api.login("nat", "x")).rejects.toThrow("帳號或密碼不對");
  expect(signedOut).not.toHaveBeenCalled();
  window.removeEventListener(UNAUTHORIZED_EVENT, signedOut);
});

test("English access-kit messages are shown in Chinese, server messages stay as they are", async () => {
  reply(JSON.stringify({ error: "Credential limit reached", code: "credential_limit" }), 400);
  await expect(accessRequest("/credentials", "POST", {})).rejects.toThrow("金鑰數量已達上限");
  reply(JSON.stringify({ error: "找不到這個網站" }), 404);
  await expect(request("GET", "/sites/1")).rejects.toMatchObject({ status: 404, message: "找不到這個網站" } satisfies Partial<ApiError>);
});

test("no connection is explained, not shown as Failed to fetch", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  await expect(request("GET", "/sites")).rejects.toThrow("連不上伺服器，請檢查網路後再試");
});

test("a success that is not JSON is an error, not data", async () => {
  reply("<!doctype html>", 200);
  await expect(request("GET", "/sites")).rejects.toThrow("伺服器回應的內容讀不懂");
});
