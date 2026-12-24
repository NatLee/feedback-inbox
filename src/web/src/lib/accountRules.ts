// 帳號和顯示名稱的規則；和伺服器一致（src/api/src/auth.rs 的 validate_username / clean_display_name，
// 自助註冊在 crates/access-kit/src/registration.rs）。密碼規則在 passwordRules.ts。

export const USERNAME = { min: 3, max: 64 } as const;
export const USERNAME_HINT = `${USERNAME.min} 到 ${USERNAME.max} 個字元：英文字母、數字、. _ -`;
export const USERNAME_ERROR = `帳號要 ${USERNAME.min} 到 ${USERNAME.max} 個字元，只能用英數字和 . _ -`;
export const usernameOk = (name: string) =>
  name.length >= USERNAME.min && name.length <= USERNAME.max && /^[A-Za-z0-9._-]+$/.test(name);

export const DISPLAY_NAME_MAX = 100;
export const DISPLAY_NAME_ERROR = `顯示名稱最多 ${DISPLAY_NAME_MAX} 個字元`;
/** 字數以 Unicode 字元計算，和伺服器相同；空白代表「用帳號當名字」。 */
export const displayNameOk = (name: string) => [...name.trim()].length <= DISPLAY_NAME_MAX;
