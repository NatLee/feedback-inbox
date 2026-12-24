/**
 * 32 個十六進位字元的隨機識別碼。
 * `crypto.randomUUID` 只存在於 HTTPS 或 localhost；用區網 IP 走 HTTP 開啟時沒有它，
 * `getRandomValues` 則到處都有。
 */
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
