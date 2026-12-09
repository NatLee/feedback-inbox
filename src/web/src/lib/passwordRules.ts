// 密碼長度規則（2026-12-09 owner 決定統一）：第一次設定、自助註冊、帳號設定改密碼、管理員新增或重設，
// 一律 8 到 200 個字元。伺服器端分別在 src/api/src/auth.rs 的 validate_password 與
// crates/access-kit/src/registration.rs 檢查；改規則時兩邊與這裡要一起改。

export const PASSWORD = { min: 8, max: 200 } as const;

/** 每個密碼欄位下方顯示的同一句提示。 */
export const PASSWORD_HINT = `${PASSWORD.min} 到 ${PASSWORD.max} 個字元。`;

/** 送出前檢查不通過時顯示的訊息。 */
export const PASSWORD_ERROR = `密碼需為 ${PASSWORD.min} 到 ${PASSWORD.max} 個字元`;

/** 字數以 Unicode 字元計算，和伺服器相同。 */
export const passwordLengthOk = (password: string) => {
  const length = [...password].length;
  return length >= PASSWORD.min && length <= PASSWORD.max;
};
