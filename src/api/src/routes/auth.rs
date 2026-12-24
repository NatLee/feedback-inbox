use access_kit::ClientAddr;
use axum::{
    extract::{FromRequestParts, State},
    http::{header, request::Parts, HeaderMap},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    auth::{self, CurrentUser},
    error::{AppError, AppResult},
    state::AppState,
};

/// 對方的位址，登入次數限制用。
pub struct Client(ClientAddr);

impl FromRequestParts<AppState> for Client {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let peer = access_kit::socket_peer(&parts.extensions);
        Ok(Self(state.config.clients.resolve(&parts.headers, peer)))
    }
}

#[derive(sqlx::FromRow)]
struct LoginRow {
    id: i64,
    username: String,
    display_name: String,
    email: String,
    role: String,
    password_hash: String,
    disabled: i64,
    account_status: String,
    password_login_enabled: bool,
}

async fn user_count(state: &AppState) -> AppResult<i64> {
    Ok(sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(&state.db)
        .await?)
}

/// 前端一開始問的：要不要先建立管理員、現在是誰登入。
pub async fn state(State(state): State<AppState>, headers: HeaderMap) -> AppResult<Json<Value>> {
    let user = auth::optional_user(&state.db, &headers).await?;
    Ok(Json(json!({
        "setup_required": user_count(&state).await? == 0,
        "user": user,
    })))
}

async fn signed_in(state: &AppState, user: CurrentUser) -> AppResult<Response> {
    let token = auth::create_session(&state.db, user.id).await?;
    let cookie = auth::session_cookie(&token, state.config.cookie_secure);
    Ok(([(header::SET_COOKIE, cookie)], Json(user)).into_response())
}

#[derive(Deserialize)]
pub struct SetupBody {
    username: String,
    display_name: Option<String>,
    email: Option<String>,
    password: String,
}

/// 第一次使用：建立管理員。已經有帳號之後這個 API 就關掉。
pub async fn setup(
    State(state): State<AppState>,
    Json(body): Json<SetupBody>,
) -> AppResult<Response> {
    if user_count(&state).await? > 0 {
        return Err(AppError::conflict("已經設定過了，請直接登入"));
    }
    let username = body.username.trim().to_lowercase();
    let display_name = body
        .display_name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| username.clone());
    let email = auth::clean_email(body.email.as_deref().unwrap_or_default())?;
    auth::validate_username(&username)?;
    auth::validate_password(&body.password)?;
    let display_name = auth::clean_display_name(&display_name)?;
    let hash = access_kit::hash_password(body.password).await?;
    // The empty-database check and insertion must be one SQLite statement: two
    // first-time requests can both pass the early check while hashing passwords.
    let created = sqlx::query(
        "INSERT INTO users (username, display_name, email, password_hash, role, created_at)
         SELECT ?, ?, ?, ?, 'admin', ? WHERE NOT EXISTS (SELECT 1 FROM users)",
    )
    .bind(&username)
    .bind(&display_name)
    .bind(&email)
    .bind(hash)
    .bind(crate::db::now())
    .execute(&state.db)
    .await?;
    if created.rows_affected() == 0 {
        return Err(AppError::conflict("已經設定過了，請直接登入"));
    }
    let id = created.last_insert_rowid();
    tracing::info!("建立了第一個管理員：{username}");
    let user = CurrentUser {
        id,
        username,
        display_name: display_name.trim().to_owned(),
        email,
        role: "admin".into(),
    };
    signed_in(&state, user).await
}

#[derive(Deserialize)]
pub struct LoginBody {
    username: String,
    password: String,
}

fn login_error(error: access_kit::AccessError) -> AppError {
    auth::password_error(error, "登入失敗太多次，請 5 分鐘後再試")
}

pub async fn login(
    State(state): State<AppState>,
    Client(client): Client,
    Json(body): Json<LoginBody>,
) -> AppResult<Response> {
    let username = body.username.trim().to_lowercase();
    // 先記一次再去查帳號、算雜湊；密碼對了才會退回
    let attempt = state
        .login_guard
        .attempt(client, &username)
        .map_err(login_error)?;
    let row = sqlx::query_as::<_, LoginRow>(
        "SELECT id, username, display_name, email, role, password_hash, disabled, account_status, password_login_enabled
         FROM users WHERE username = ?",
    )
    .bind(&username)
    .fetch_optional(&state.db)
    .await?;
    // 帳號不存在或沒有密碼登入時一樣會花時間算一次，回應時間才不會洩漏帳號存不存在
    let stored = row
        .as_ref()
        .filter(|row| row.password_login_enabled)
        .map(|row| row.password_hash.clone());
    let ok = attempt
        .verify(body.password, stored)
        .await
        .map_err(login_error)?;
    let Some(row) = row.filter(|_| ok) else {
        return Err(AppError::Unauthorized("帳號或密碼不對".into()));
    };
    if row.account_status != "active" {
        return Err(AppError::forbidden(if row.account_status == "pending" {
            "帳號正等待管理員審核"
        } else {
            "帳號申請已被拒絕"
        }));
    }
    if row.disabled != 0 {
        return Err(AppError::forbidden("這個帳號已經停用"));
    }
    let user = CurrentUser {
        id: row.id,
        username: row.username,
        display_name: row.display_name,
        email: row.email,
        role: row.role,
    };
    signed_in(&state, user).await
}

pub async fn logout(State(state): State<AppState>, headers: HeaderMap) -> AppResult<Response> {
    auth::delete_session(&state.db, &headers).await?;
    let cookie = auth::clear_cookie(state.config.cookie_secure);
    Ok(([(header::SET_COOKIE, cookie)], Json(json!({ "ok": true }))).into_response())
}

#[derive(Deserialize)]
pub struct MeBody {
    display_name: Option<String>,
    email: Option<String>,
}

pub async fn update_me(
    State(state): State<AppState>,
    mut user: CurrentUser,
    Json(body): Json<MeBody>,
) -> AppResult<Json<CurrentUser>> {
    if let Some(name) = &body.display_name {
        user.display_name = auth::clean_display_name(name)?;
    }
    if let Some(email) = &body.email {
        user.email = auth::clean_email(email)?;
    }
    sqlx::query("UPDATE users SET display_name = ?, email = ? WHERE id = ?")
        .bind(&user.display_name)
        .bind(&user.email)
        .bind(user.id)
        .execute(&state.db)
        .await?;
    Ok(Json(user))
}

#[derive(Deserialize)]
pub struct PasswordBody {
    current_password: String,
    new_password: String,
}

pub async fn change_password(
    State(state): State<AppState>,
    user: CurrentUser,
    Client(client): Client,
    headers: HeaderMap,
    Json(body): Json<PasswordBody>,
) -> AppResult<Json<Value>> {
    // 拿到別人的 session 也不能在這裡一直猜密碼
    let limited = |error| auth::password_error(error, "密碼錯誤太多次，請 5 分鐘後再試");
    let attempt = state
        .login_guard
        .attempt(client, &user.username)
        .map_err(limited)?;
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = ?")
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
    if !attempt
        .verify(body.current_password, Some(hash))
        .await
        .map_err(limited)?
    {
        return Err(AppError::bad("目前的密碼不對"));
    }
    auth::set_password(&state.db, user.id, &body.new_password).await?;
    // 其他裝置上的登入全部失效，這個瀏覽器留著
    let current = auth::read_cookie(&headers, auth::COOKIE_NAME);
    auth::delete_sessions_of(&state.db, user.id, current.as_deref()).await?;
    Ok(Json(json!({ "ok": true })))
}
